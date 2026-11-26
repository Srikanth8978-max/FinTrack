"""Comprehensive tests for Database Failure Handling and Fallback Elimination (Phase 1.2).

Verifies that:
1. Failed database writes do NOT silently fall back to in-memory dictionaries.
2. Failed database writes return appropriate HTTP 500/503 errors and no false successes.
3. Failed database reads do NOT silently return fabricated or empty data.
4. Failed database updates (repayment/payment) do NOT report success.
5. Failed database deletes do NOT report success.
6. Supabase connection and timeout errors map cleanly to HTTP 503 Service Unavailable.
7. EMI loan and installment schedule persistence failures fail cleanly with compensating cleanup.
8. Safe logging occurs without leaking SQL, schema details, or credentials in client responses.
"""

from unittest.mock import MagicMock
import pytest
from fastapi.testclient import TestClient
from fastapi import HTTPException
from app.main import app
from app.repositories.borrowed_records_repo import borrowed_repo, _mock_records_db
from app.repositories.lent_records_repo import lent_repo, _mock_lent_records_db
from app.repositories.compound_borrowed_records_repo import compound_borrowed_repo, _mock_ci_borrowed_records_db
from app.repositories.emi_loans_repo import emi_repo, _mock_emi_loans_db, _mock_emi_installments_db
from app.db.errors import handle_db_exception

client = TestClient(app)

USER_AUTH = {"Authorization": "Bearer test_token_11111111-1111-1111-1111-111111111111"}


@pytest.fixture(autouse=True)
def ensure_db_stores_clean():
    """Ensure in-memory mock databases remain clean before and after each test."""
    borrowed_repo.clear_mock_db()
    lent_repo.clear_mock_db()
    compound_borrowed_repo.clear_mock_db()
    emi_repo.clear_mock_db()
    yield
    borrowed_repo.clear_mock_db()
    lent_repo.clear_mock_db()
    compound_borrowed_repo.clear_mock_db()
    emi_repo.clear_mock_db()


# ==============================================================================
# 1. Failed Database Writes (Simple Interest, Compound Interest, Lent)
# ==============================================================================


def test_failed_borrowed_write_returns_503_and_no_in_memory_fallback(monkeypatch):
    """
    Simulate a network timeout during borrowed loan creation.
    Must return HTTP 503 and MUST NOT save to in-memory dictionary.
    """
    # Force production database execution mode (use_mock=False)
    borrowed_repo.use_mock = False

    mock_client = MagicMock()
    mock_client.table.return_value.insert.return_value.execute.side_effect = Exception(
        "Connection timed out to Supabase host: port 443"
    )
    monkeypatch.setattr(
        "app.repositories.borrowed_records_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    payload = {
        "lender_name": "Test Lender",
        "principal": "50000",
        "rate": "2.0",
        "rate_period": "monthly",
        "duration_months": 6,
    }

    res = client.post("/api/borrowed-records", json=payload, headers=USER_AUTH)

    assert res.status_code == 503
    assert "temporarily unavailable" in res.json()["detail"]
    # CRITICAL: Verify zero in-memory fallback
    assert len(_mock_records_db) == 0


def test_failed_lent_write_returns_500_and_no_in_memory_fallback(monkeypatch):
    """
    Simulate an unexpected internal database error during lent record creation.
    Must return HTTP 500 without leaking raw SQL and MUST NOT save to memory.
    """
    lent_repo.use_mock = False

    mock_client = MagicMock()
    mock_client.table.return_value.insert.return_value.execute.side_effect = Exception(
        "relation 'simple_interest_lent_records' does not exist"
    )
    monkeypatch.setattr(
        "app.repositories.lent_records_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    payload = {
        "borrower_name": "Test Borrower",
        "principal": "30000",
        "rate": "2.0",
        "rate_period": "monthly",
        "duration_months": 3,
    }

    res = client.post("/api/lent-records", json=payload, headers=USER_AUTH)

    assert res.status_code == 500
    # Confirm SQL table details are NOT leaked to the user
    assert "relation" not in res.json()["detail"]
    assert "database error occurred" in res.json()["detail"]
    assert len(_mock_lent_records_db) == 0


def test_failed_compound_write_returns_error_and_no_in_memory_fallback(monkeypatch):
    """
    Simulate database DNS failure during compound interest loan creation.
    Must return HTTP 503 and must not save to in-memory store.
    """
    compound_borrowed_repo.use_mock = False

    mock_client = MagicMock()
    mock_client.table.return_value.insert.return_value.execute.side_effect = Exception(
        "name resolution failure (DNS lookup failed)"
    )
    monkeypatch.setattr(
        "app.repositories.compound_borrowed_records_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    payload = {
        "lender_name": "Compound Lender",
        "principal": "100000",
        "rate": "12.0",
        "compounding_frequency": "monthly",
        "duration_months": 12,
    }

    res = client.post("/api/compound-interest/borrowed-records", json=payload, headers=USER_AUTH)

    assert res.status_code == 503
    assert "temporarily unavailable" in res.json()["detail"]
    assert len(_mock_ci_borrowed_records_db) == 0


# ==============================================================================
# 2. Failed Database Reads
# ==============================================================================


def test_failed_borrowed_read_returns_503_not_empty_success(monkeypatch):
    """
    When the database is unreachable, GET /api/borrowed-records must return 503,
    NOT an empty 200 OK list that falsely implies the user has no records.
    """
    borrowed_repo.use_mock = False

    mock_client = MagicMock()
    mock_client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.side_effect = (
        Exception("Connection reset by peer: network down")
    )
    monkeypatch.setattr(
        "app.repositories.borrowed_records_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    res = client.get("/api/borrowed-records", headers=USER_AUTH)

    assert res.status_code == 503
    assert "temporarily unavailable" in res.json()["detail"]


def test_failed_dashboard_read_returns_503(monkeypatch):
    """
    When fetching the unified dashboard fails due to database unavailability,
    it must return HTTP 503, never a false 'All Clear' summary.
    """
    borrowed_repo.use_mock = False

    mock_client = MagicMock()
    mock_client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.side_effect = (
        Exception("503 Service Unavailable from PostgREST upstream")
    )
    monkeypatch.setattr(
        "app.repositories.borrowed_records_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    res = client.get("/api/dashboard/summary", headers=USER_AUTH)

    assert res.status_code == 503


# ==============================================================================
# 3. Failed Database Updates (Repayment & Status Updates)
# ==============================================================================


def test_failed_repayment_update_returns_error_and_does_not_mutate(monkeypatch):
    """
    When marking a loan as repaid fails at the database level, the endpoint must
    return an error and must not report success.
    """
    borrowed_repo.use_mock = False

    # Simulate get_by_id returning an active loan
    mock_client = MagicMock()
    mock_get_res = MagicMock()
    mock_get_res.data = [{
        "id": "11111111-2222-3333-4444-555555555555",
        "user_id": "11111111-1111-1111-1111-111111111111",
        "lender_name": "Narasimha",
        "principal": 50000.0,
        "interest_rate": 2.0,
        "rate_period": "monthly",
        "duration_months": 6,
        "interest_amount": 6000.0,
        "total_repayment": 56000.0,
        "status": "active",
        "repaid_at": None,
        "created_at": "2026-11-24T00:00:00Z",
    }]
    mock_client.table.return_value.select.return_value.eq.return_value.eq.return_value.execute.return_value = mock_get_res

    # But the update operation fails
    mock_client.table.return_value.update.return_value.eq.return_value.eq.return_value.execute.side_effect = (
        Exception("Connection refused")
    )
    monkeypatch.setattr(
        "app.repositories.borrowed_records_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    res = client.patch("/api/borrowed-records/11111111-2222-3333-4444-555555555555/repay", headers=USER_AUTH)

    assert res.status_code == 503
    assert len(_mock_records_db) == 0


# ==============================================================================
# 4. Failed Database Deletions
# ==============================================================================


def test_failed_delete_returns_error_and_does_not_report_success(monkeypatch):
    """
    When deleting a record fails at the database level, the endpoint must return
    an error and must not report success.
    """
    borrowed_repo.use_mock = False

    mock_client = MagicMock()
    mock_get_res = MagicMock()
    mock_get_res.data = [{
        "id": "22222222-3333-4444-5555-666666666666",
        "user_id": "11111111-1111-1111-1111-111111111111",
        "lender_name": "Delete Target",
        "principal": 10000.0,
        "interest_rate": 1.0,
        "rate_period": "monthly",
        "duration_months": 2,
        "interest_amount": 200.0,
        "total_repayment": 10200.0,
        "status": "active",
        "repaid_at": None,
        "created_at": "2026-11-24T00:00:00Z",
    }]
    mock_client.table.return_value.select.return_value.eq.return_value.eq.return_value.execute.return_value = mock_get_res
    mock_client.table.return_value.delete.return_value.eq.return_value.eq.return_value.execute.side_effect = (
        Exception("Database timeout on delete")
    )
    monkeypatch.setattr(
        "app.repositories.borrowed_records_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    res = client.delete("/api/borrowed-records/22222222-3333-4444-5555-666666666666", headers=USER_AUTH)

    assert res.status_code == 503


# ==============================================================================
# 5. EMI Loan & Installment Schedule Persistence Failures
# ==============================================================================


def test_failed_emi_loan_parent_write_fails_cleanly(monkeypatch):
    """
    When inserting the parent EMI loan fails, return 503 and do not save to mock store.
    """
    emi_repo.use_mock = False

    mock_client = MagicMock()
    mock_client.table.return_value.insert.return_value.execute.side_effect = Exception(
        "network unreachable"
    )
    monkeypatch.setattr(
        "app.repositories.emi_loans_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    payload = {
        "loan_purpose": "Home Improvement",
        "start_date": "2026-01-01",
        "end_date": "2027-01-01",
        "principal": "120000",
        "interest_rate": "10.0",
        "rate_period": "annual",
    }

    res = client.post("/api/emi-loans", json=payload, headers=USER_AUTH)

    assert res.status_code == 503
    assert len(_mock_emi_loans_db) == 0
    assert len(_mock_emi_installments_db) == 0


def test_failed_emi_installments_batch_triggers_cleanup(monkeypatch):
    """
    When the parent loan succeeds but the child installment schedule insert fails,
    a compensating rollback delete must be executed on the parent loan to prevent orphans.
    """
    emi_repo.use_mock = False

    mock_client = MagicMock()
    mock_loan_res = MagicMock()
    mock_loan_res.data = [{
        "id": "loan-uuid-1234",
        "user_id": "11111111-1111-1111-1111-111111111111",
        "loan_purpose": "Test Loan",
        "principal": 50000.0,
        "interest_rate": 10.0,
        "rate_period": "per_annum",
        "start_date": "2026-01-01",
        "end_date": "2026-07-01",
        "duration_months": 6,
        "monthly_emi": 8578.0,
        "total_interest": 1471.0,
        "total_repayment": 51471.0,
        "status": "active",
        "created_at": "2026-11-24T00:00:00Z",
    }]

    # First insert (loan) succeeds; second insert (installments) raises
    mock_client.table.return_value.insert.return_value.execute.side_effect = [
        mock_loan_res,
        Exception("Failed to insert installment batch into PostgreSQL"),
    ]
    monkeypatch.setattr(
        "app.repositories.emi_loans_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    payload = {
        "loan_purpose": "Test Loan",
        "start_date": "2026-01-01",
        "end_date": "2026-07-01",
        "principal": "50000",
        "interest_rate": "10.0",
        "rate_period": "annual",
    }

    res = client.post("/api/emi-loans", json=payload, headers=USER_AUTH)

    assert res.status_code == 500
    assert "database error occurred" in res.json()["detail"]
    # Compensating delete was triggered on emi_loans
    mock_client.table.return_value.delete.return_value.eq.return_value.execute.assert_called()
    assert len(_mock_emi_loans_db) == 0


def test_failed_emi_installment_payment_update_returns_error(monkeypatch):
    """
    When paying an installment fails at the database level, return error and do not update.
    """
    emi_repo.use_mock = False

    fake_loan = {
        "id": "loan-1111",
        "user_id": "11111111-1111-1111-1111-111111111111",
        "loan_purpose": "Car Loan",
        "principal": "100000.00",
        "interest_rate": "8",
        "rate_period": "annual",
        "start_date": "2026-01-01",
        "end_date": "2027-01-01",
        "duration_months": 12,
        "monthly_emi": "8698.84",
        "total_interest": "4386.08",
        "total_repayment": "104386.08",
        "status": "active",
        "created_at": "2026-11-24T00:00:00Z",
    }
    fake_inst = [{
        "id": "inst-1",
        "loan_id": "loan-1111",
        "instalment_number": 1,
        "due_date": "2026-02-01",
        "opening_principal": "100000.00",
        "emi_amount": "8698.84",
        "interest_component": "666.67",
        "principal_component": "8032.17",
        "closing_principal": "91967.83",
        "is_paid": False,
        "paid_at": None,
    }]

    monkeypatch.setattr(emi_repo, "get_loan_by_id", lambda loan_id, user_id, access_token: fake_loan)
    monkeypatch.setattr(emi_repo, "get_installments_for_loan", lambda loan_id, access_token: fake_inst)

    mock_client = MagicMock()
    mock_client.table.return_value.update.return_value.eq.return_value.eq.return_value.eq.return_value.execute.side_effect = (
        Exception("Connection timed out on write")
    )
    monkeypatch.setattr(
        "app.repositories.emi_loans_repo.get_authenticated_supabase_client",
        lambda token: mock_client,
    )

    res = client.patch("/api/emi-loans/loan-1111/installments/inst-1/pay", headers=USER_AUTH)

    assert res.status_code == 503
    assert len(_mock_emi_loans_db) == 0
