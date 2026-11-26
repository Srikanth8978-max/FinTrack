"""Unit and integration tests for EMI Calculator and EMI Management System."""

from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.repositories.emi_loans_repo import emi_repo
from app.services.calculation_service import (
    validate_and_calculate_duration_months,
    calculate_emi_schedule,
)
from datetime import date

client = TestClient(app)

USER_1_TOKEN = "test_token_11111111-1111-1111-1111-111111111111"
USER_2_TOKEN = "test_token_22222222-2222-2222-2222-222222222222"

USER_1_AUTH = {"Authorization": f"Bearer {USER_1_TOKEN}"}
USER_2_AUTH = {"Authorization": f"Bearer {USER_2_TOKEN}"}

EMI_CALC_URL = "/api/calculations/emi"
EMI_LOANS_URL = "/api/emi-loans"


@pytest.fixture(autouse=True)
def clean_emi_store():
    """Reset in-memory storage before and after each test."""
    emi_repo.use_mock = True
    emi_repo.clear_mock_db()
    yield
    emi_repo.clear_mock_db()


def test_calendar_date_duration_calculation():
    """Verify calendar-month duration calculations and month-end conventions."""
    # Standard 24-month duration
    start = date(2025, 5, 12)
    end = date(2027, 5, 12)
    assert validate_and_calculate_duration_months(start, end) == 24

    # Month-end convention (Jan 31 to Jan 31 next year is 12 months)
    start_eom = date(2025, 1, 31)
    end_eom = date(2026, 1, 31)
    assert validate_and_calculate_duration_months(start_eom, end_eom) == 12

    # End date not matching exact month boundary raises ValueError
    with pytest.raises(ValueError, match="must be an exact whole number of calendar months"):
        validate_and_calculate_duration_months(date(2025, 5, 12), date(2027, 5, 15))

    # End date before or equal to start date
    with pytest.raises(ValueError, match="must be after loan start date"):
        validate_and_calculate_duration_months(date(2025, 5, 12), date(2025, 5, 12))


def test_reducing_balance_emi_calculation_formula():
    """
    Test standard reducing-balance EMI formula:
    Principal ₹5,00,000 at 12% yearly for 24 months.
    Expected monthly EMI: ₹23,536.74.
    """
    res = calculate_emi_schedule(
        loan_purpose="Car Loan",
        start_date=date(2025, 5, 12),
        end_date=date(2027, 5, 12),
        principal=Decimal("500000"),
        interest_rate=Decimal("12"),
        rate_period="annual",
    )

    assert res["loan_purpose"] == "Car Loan"
    assert res["duration_months"] == 24
    assert res["monthly_emi"] == "23536.74"
    assert len(res["payment_schedule"]) == 24

    # First instalment checks
    first = res["payment_schedule"][0]
    assert first["instalment_number"] == 1
    assert first["due_date"] == "2025-06-12"
    assert first["opening_principal"] == "500000.00"
    assert first["interest_component"] == "5000.00"  # 500000 * 0.01
    assert first["principal_component"] == "18536.74"  # 23536.74 - 5000.00
    assert first["closing_principal"] == "481463.26"

    # Final instalment checks (closes exactly to 0.00)
    last = res["payment_schedule"][-1]
    assert last["instalment_number"] == 24
    assert last["due_date"] == "2027-05-12"
    assert last["closing_principal"] == "0.00"

    # Principal components sum to original principal
    principal_sum = sum(Decimal(entry["principal_component"]) for entry in res["payment_schedule"])
    assert principal_sum == Decimal("500000.00")


def test_zero_interest_emi_calculation():
    """Test 0% interest loan divides principal cleanly across months."""
    res = calculate_emi_schedule(
        loan_purpose="Family Support",
        start_date=date(2025, 1, 1),
        end_date=date(2025, 7, 1),
        principal=Decimal("60000"),
        interest_rate=Decimal("0"),
        rate_period="annual",
    )

    assert res["duration_months"] == 6
    assert res["monthly_emi"] == "10000.00"
    assert res["total_interest"] == "0.00"
    assert res["total_repayment"] == "60000.00"

    for entry in res["payment_schedule"]:
        assert entry["interest_component"] == "0.00"
        assert entry["emi_amount"] == "10000.00"

    assert res["payment_schedule"][-1]["closing_principal"] == "0.00"


def test_api_emi_calculation_endpoint():
    """Verify POST /api/calculations/emi returns full schedule."""
    payload = {
        "loan_purpose": "Bike Loan",
        "start_date": "2025-03-10",
        "end_date": "2026-03-10",
        "principal": 120000,
        "interest_rate": 10.5,
        "rate_period": "annual",
    }
    res = client.post(EMI_CALC_URL, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["loan_purpose"] == "Bike Loan"
    assert data["duration_months"] == 12
    assert Decimal(data["monthly_emi"]) > 0
    assert len(data["payment_schedule"]) == 12
    assert data["payment_schedule"][0]["due_date"] == "2025-04-10"
    assert data["payment_schedule"][-1]["due_date"] == "2026-03-10"


def test_auth_required_for_emi_loans():
    """Verify unauthenticated requests to /api/emi-loans are rejected with 401."""
    assert client.get(EMI_LOANS_URL).status_code == 401
    assert client.post(EMI_LOANS_URL, json={}).status_code == 401
    assert client.get(f"{EMI_LOANS_URL}/some-id").status_code == 401
    assert client.patch(f"{EMI_LOANS_URL}/some-id/installments/inst-1/pay").status_code == 401


def test_save_emi_loan_and_persistence():
    """Save an EMI loan, verify initial metrics and persistence across listing."""
    payload = {
        "loan_purpose": "Home Renovation",
        "start_date": "2025-01-15",
        "end_date": "2026-01-15",
        "principal": 240000,
        "interest_rate": 12,
        "rate_period": "annual",
    }

    res = client.post(EMI_LOANS_URL, json=payload, headers=USER_1_AUTH)
    assert res.status_code == 201
    loan = res.json()
    loan_id = loan["id"]

    assert loan["loan_purpose"] == "Home Renovation"
    assert loan["duration_months"] == 12
    assert loan["status"] == "active"
    assert loan["total_instalments"] == 12
    assert loan["paid_instalments"] == 0
    assert loan["pending_instalments"] == 12
    assert loan["estimated_outstanding_principal"] == "240000.00"
    assert loan["remaining_scheduled_payments"] == loan["total_repayment"]
    assert loan["next_unpaid_due_date"] == "2025-02-15"
    assert len(loan["installments"]) == 12

    # Verify listing includes the saved loan
    list_res = client.get(EMI_LOANS_URL, headers=USER_1_AUTH)
    assert list_res.status_code == 200
    summary = list_res.json()
    assert summary["active_loans_count"] == 1
    assert summary["total_estimated_outstanding_principal"] == "240000.00"
    assert summary["next_upcoming_emi_date"] == "2025-02-15"


def test_chronological_payment_and_outstanding_updates():
    """
    Test paying instalments in strict chronological order and
    verifying outstanding principal & remaining payments decrease accurately.
    """
    payload = {
        "loan_purpose": "Personal Loan",
        "start_date": "2025-06-01",
        "end_date": "2025-09-01",
        "principal": 30000,
        "interest_rate": 0,
        "rate_period": "annual",
    }
    # 3 instalments of ₹10,000 each
    create_res = client.post(EMI_LOANS_URL, json=payload, headers=USER_1_AUTH)
    loan = create_res.json()
    loan_id = loan["id"]
    inst_1 = loan["installments"][0]
    inst_2 = loan["installments"][1]
    inst_3 = loan["installments"][2]

    # Attempting to pay instalment 2 first must be rejected with 400
    pay_2_fail = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_2['id']}/pay",
        headers=USER_1_AUTH,
    )
    assert pay_2_fail.status_code == 400
    assert "chronological order" in pay_2_fail.json()["detail"]

    # Pay instalment 1
    pay_1 = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/pay",
        headers=USER_1_AUTH,
    )
    assert pay_1.status_code == 200
    loan_updated = pay_1.json()
    assert loan_updated["paid_instalments"] == 1
    assert loan_updated["pending_instalments"] == 2
    assert loan_updated["estimated_outstanding_principal"] == "20000.00"
    assert loan_updated["remaining_scheduled_payments"] == "20000.00"
    assert loan_updated["next_unpaid_due_date"] == inst_2["due_date"]

    # Duplicate payment on instalment 1 must be rejected
    dup_res = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/pay",
        headers=USER_1_AUTH,
    )
    assert dup_res.status_code == 400
    assert "already marked as paid" in dup_res.json()["detail"]

    # Pay instalment 2
    pay_2 = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_2['id']}/pay",
        headers=USER_1_AUTH,
    )
    assert pay_2.status_code == 200
    assert pay_2.json()["estimated_outstanding_principal"] == "10000.00"
    assert pay_2.json()["remaining_scheduled_payments"] == "10000.00"

    # Pay instalment 3 (Final instalment -> Loan completes!)
    pay_3 = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_3['id']}/pay",
        headers=USER_1_AUTH,
    )
    assert pay_3.status_code == 200
    completed_loan = pay_3.json()
    assert completed_loan["status"] == "completed"
    assert completed_loan["paid_instalments"] == 3
    assert completed_loan["pending_instalments"] == 0
    assert completed_loan["estimated_outstanding_principal"] == "0.00"
    assert completed_loan["remaining_scheduled_payments"] == "0.00"
    assert completed_loan["next_unpaid_due_date"] is None


def test_undo_payment_order():
    """Test undoing payment allows only the most recently paid instalment."""
    payload = {
        "loan_purpose": "Laptop Loan",
        "start_date": "2025-01-01",
        "end_date": "2025-04-01",
        "principal": 30000,
        "interest_rate": 0,
        "rate_period": "annual",
    }
    loan = client.post(EMI_LOANS_URL, json=payload, headers=USER_1_AUTH).json()
    loan_id = loan["id"]
    inst_1 = loan["installments"][0]
    inst_2 = loan["installments"][1]

    # Pay 1 and 2
    client.patch(f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/pay", headers=USER_1_AUTH)
    client.patch(f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_2['id']}/pay", headers=USER_1_AUTH)

    # Attempting to undo 1 while 2 is paid must fail
    undo_1_fail = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/undo-payment",
        headers=USER_1_AUTH,
    )
    assert undo_1_fail.status_code == 400
    assert "most recently paid" in undo_1_fail.json()["detail"]

    # Undo 2 succeeds
    undo_2 = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_2['id']}/undo-payment",
        headers=USER_1_AUTH,
    )
    assert undo_2.status_code == 200
    assert undo_2.json()["paid_instalments"] == 1
    assert undo_2.json()["estimated_outstanding_principal"] == "20000.00"

    # Now undo 1 succeeds
    undo_1 = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/undo-payment",
        headers=USER_1_AUTH,
    )
    assert undo_1.status_code == 200
    assert undo_1.json()["paid_instalments"] == 0
    assert undo_1.json()["estimated_outstanding_principal"] == "30000.00"


def test_multi_user_isolation():
    """Verify User 2 cannot access, list, or mutate User 1's loans."""
    payload = {
        "loan_purpose": "User 1 Secret Loan",
        "start_date": "2025-01-01",
        "end_date": "2025-07-01",
        "principal": 50000,
        "interest_rate": 10,
        "rate_period": "annual",
    }
    loan_u1 = client.post(EMI_LOANS_URL, json=payload, headers=USER_1_AUTH).json()
    loan_id = loan_u1["id"]
    inst_id = loan_u1["installments"][0]["id"]

    # User 2 list should be empty
    list_u2 = client.get(EMI_LOANS_URL, headers=USER_2_AUTH).json()
    assert list_u2["active_loans_count"] == 0
    assert len(list_u2["loans"]) == 0

    # User 2 getting User 1's loan returns 404
    assert client.get(f"{EMI_LOANS_URL}/{loan_id}", headers=USER_2_AUTH).status_code == 404

    # User 2 attempting to pay User 1's instalment returns 404
    assert client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_id}/pay",
        headers=USER_2_AUTH,
    ).status_code == 404


def test_schedule_mathematical_consistency():
    """Verify CHECK constraint rules on schedule calculations."""
    payload = {
        "loan_purpose": "Math Verification Loan",
        "start_date": "2025-05-12",
        "end_date": "2027-05-12",
        "principal": 500000,
        "interest_rate": 12,
        "rate_period": "annual",
    }
    res = client.post(EMI_CALC_URL, json=payload)
    assert res.status_code == 200
    data = res.json()

    # Rule 1: total_repayment = principal + total_interest
    principal = Decimal(data["principal"])
    total_interest = Decimal(data["total_interest"])
    total_repayment = Decimal(data["total_repayment"])
    assert total_repayment == principal + total_interest

    for entry in data["payment_schedule"]:
        emi = Decimal(entry["emi_amount"])
        p_comp = Decimal(entry["principal_component"])
        i_comp = Decimal(entry["interest_component"])
        opening = Decimal(entry["opening_principal"])
        closing = Decimal(entry["closing_principal"])

        # Rule 2: emi_amount = principal_component + interest_component
        assert emi == p_comp + i_comp
        # Rule 3: opening_principal - principal_component = closing_principal
        assert opening - p_comp == closing
        # Rule 4: principal_component <= opening_principal
        assert p_comp <= opening


def test_concurrent_payment_race_condition_rejected():
    """Verify optimistic concurrency check prevents double-spending / race conditions."""
    payload = {
        "loan_purpose": "Concurrency Loan",
        "start_date": "2025-01-01",
        "end_date": "2025-03-01",
        "principal": 20000,
        "interest_rate": 0,
        "rate_period": "annual",
    }
    loan = client.post(EMI_LOANS_URL, json=payload, headers=USER_1_AUTH).json()
    loan_id = loan["id"]
    inst_1 = loan["installments"][0]

    # Pre-set row in repository to simulate a concurrent thread having updated it
    from app.repositories.emi_loans_repo import _mock_emi_installments_db
    _mock_emi_installments_db[inst_1["id"]]["is_paid"] = True

    # Concurrent request must be rejected
    res = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/pay",
        headers=USER_1_AUTH,
    )
    assert res.status_code in (400, 409)


def test_concurrent_multithreaded_duplicate_payments():
    """
    Test 5 concurrent threads attempting to mark the same instalment as paid.
    Ensures exactly ONE thread succeeds with 200 and all others fail with 400 or 409.
    """
    import concurrent.futures

    payload = {
        "loan_purpose": "Parallel Concurrency Loan",
        "start_date": "2025-01-01",
        "end_date": "2025-04-01",
        "principal": 30000,
        "interest_rate": 0,
        "rate_period": "annual",
    }
    loan = client.post(EMI_LOANS_URL, json=payload, headers=USER_1_AUTH).json()
    loan_id = loan["id"]
    inst_1 = loan["installments"][0]

    def attempt_pay():
        return client.patch(
            f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/pay",
            headers=USER_1_AUTH,
        )

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        futures = [executor.submit(attempt_pay) for _ in range(5)]
        responses = [f.result() for f in futures]

    status_codes = [r.status_code for r in responses]
    success_count = status_codes.count(200)
    conflict_or_error_count = sum(1 for code in status_codes if code in (400, 409))

    assert success_count == 1, f"Expected exactly 1 success, got {status_codes}"
    assert conflict_or_error_count == 4, f"Expected 4 conflicts/errors, got {status_codes}"

    # Verify final loan state
    refreshed = client.get(f"{EMI_LOANS_URL}/{loan_id}", headers=USER_1_AUTH).json()
    assert refreshed["paid_instalments"] == 1
    assert refreshed["installments"][0]["is_paid"] is True


def test_concurrent_multithreaded_duplicate_undos():
    """
    Test 5 concurrent threads attempting to undo the same instalment payment.
    Ensures exactly ONE thread succeeds with 200 and all others fail.
    """
    import concurrent.futures

    payload = {
        "loan_purpose": "Parallel Undo Loan",
        "start_date": "2025-01-01",
        "end_date": "2025-04-01",
        "principal": 30000,
        "interest_rate": 0,
        "rate_period": "annual",
    }
    loan = client.post(EMI_LOANS_URL, json=payload, headers=USER_1_AUTH).json()
    loan_id = loan["id"]
    inst_1 = loan["installments"][0]

    # First pay instalment 1
    pay_res = client.patch(
        f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/pay",
        headers=USER_1_AUTH,
    )
    assert pay_res.status_code == 200

    def attempt_undo():
        return client.patch(
            f"{EMI_LOANS_URL}/{loan_id}/installments/{inst_1['id']}/undo-payment",
            headers=USER_1_AUTH,
        )

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        futures = [executor.submit(attempt_undo) for _ in range(5)]
        responses = [f.result() for f in futures]

    status_codes = [r.status_code for r in responses]
    success_count = status_codes.count(200)
    conflict_or_error_count = sum(1 for code in status_codes if code in (400, 409))

    assert success_count == 1, f"Expected exactly 1 success, got {status_codes}"
    assert conflict_or_error_count == 4, f"Expected 4 conflicts/errors, got {status_codes}"

    # Verify final loan state
    refreshed = client.get(f"{EMI_LOANS_URL}/{loan_id}", headers=USER_1_AUTH).json()
    assert refreshed["paid_instalments"] == 0
    assert refreshed["installments"][0]["is_paid"] is False
