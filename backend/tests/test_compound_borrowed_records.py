"""Unit and integration tests for Compound Interest Calculation and Borrowed Records API."""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.repositories.compound_borrowed_records_repo import compound_borrowed_repo
from app.repositories.borrowed_records_repo import borrowed_repo
from app.repositories.lent_records_repo import lent_repo

client = TestClient(app)

USER_1_TOKEN = "test_token_11111111-1111-1111-1111-111111111111"
USER_2_TOKEN = "test_token_22222222-2222-2222-2222-222222222222"

USER_1_AUTH = {"Authorization": f"Bearer {USER_1_TOKEN}"}
USER_2_AUTH = {"Authorization": f"Bearer {USER_2_TOKEN}"}

CALC_URL = "/api/calculations/compound-interest"
RECORDS_URL = "/api/compound-interest/borrowed-records"


@pytest.fixture(autouse=True)
def clean_records():
    """Ensure in-memory mock repositories are reset before each test."""
    compound_borrowed_repo.use_mock = True
    compound_borrowed_repo.clear_mock_db()
    borrowed_repo.use_mock = True
    borrowed_repo.clear_mock_db()
    lent_repo.use_mock = True
    lent_repo.clear_mock_db()
    yield
    compound_borrowed_repo.clear_mock_db()
    borrowed_repo.clear_mock_db()
    lent_repo.clear_mock_db()


def test_compound_interest_calculation_monthly():
    """
    Test 1: Compound interest with monthly compounding:
    Principal: ₹1,00,000, Annual Rate: 10%, Monthly Compounding, 12 Months.
    Expected Total: ₹1,10,471.31, Interest: ₹10,471.31.
    """
    payload = {
        "principal": "100000",
        "rate": "10",
        "compounding_frequency": "monthly",
        "duration_months": 12,
    }
    res = client.post(CALC_URL, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["principal"] == "100000.00"
    assert data["rate"] == "10"
    assert data["compounding_frequency"] == "monthly"
    assert data["duration_months"] == 12
    assert data["interest"] == "10471.31"
    assert data["total_repayment"] == "110471.31"


def test_compound_interest_calculation_quarterly():
    """
    Test 2: Compound interest with quarterly compounding:
    Principal: ₹1,00,000, Annual Rate: 10%, Quarterly Compounding, 12 Months.
    Expected Total: ₹1,10,381.29, Interest: ₹10,381.29.
    """
    payload = {
        "principal": "100000",
        "rate": "10",
        "compounding_frequency": "quarterly",
        "duration_months": 12,
    }
    res = client.post(CALC_URL, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["interest"] == "10381.29"
    assert data["total_repayment"] == "110381.29"


def test_compound_interest_zero_rate():
    """Test 3: Compound interest with 0% interest rate."""
    payload = {
        "principal": "50000",
        "rate": "0",
        "compounding_frequency": "yearly",
        "duration_months": 24,
    }
    res = client.post(CALC_URL, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["interest"] == "0.00"
    assert data["total_repayment"] == "50000.00"


def test_compound_interest_validation_errors():
    """Test 4: Invalid parameters should be rejected with 422."""
    # Zero principal
    res1 = client.post(CALC_URL, json={"principal": "0", "rate": "10", "compounding_frequency": "monthly", "duration_months": 12})
    assert res1.status_code == 422

    # Negative rate
    res2 = client.post(CALC_URL, json={"principal": "1000", "rate": "-5", "compounding_frequency": "monthly", "duration_months": 12})
    assert res2.status_code == 422

    # Invalid frequency
    res3 = client.post(CALC_URL, json={"principal": "1000", "rate": "5", "compounding_frequency": "daily", "duration_months": 12})
    assert res3.status_code == 422


def test_auth_required_for_compound_endpoints():
    """Verify that requests without Authorization header are rejected with 401."""
    res_post = client.post(RECORDS_URL, json={})
    assert res_post.status_code == 401

    res_get = client.get(RECORDS_URL)
    assert res_get.status_code == 401

    res_patch = client.patch(f"{RECORDS_URL}/some-id/repay")
    assert res_patch.status_code == 401

    res_delete = client.delete(f"{RECORDS_URL}/some-id")
    assert res_delete.status_code == 401


def test_save_compound_borrowed_record_recalculates_on_backend():
    """
    Test saving a compound borrowed record:
    Principal: ₹1,00,000 at 10% annual monthly compounding for 12 months.
    Authoritative backend calculation:
    Interest: ₹10,471.31, Total Repayment: ₹1,10,471.31.
    """
    payload = {
        "lender_name": "Narasimha",
        "principal": "100000",
        "rate": "10",
        "compounding_frequency": "monthly",
        "duration_months": 12,
    }
    response = client.post(RECORDS_URL, json=payload, headers=USER_1_AUTH)
    assert response.status_code == 201
    data = response.json()
    assert data["lender_name"] == "Narasimha"
    assert data["principal"] == "100000.00"
    assert data["interest_rate"] == "10"
    assert data["compounding_frequency"] == "monthly"
    assert data["duration_months"] == 12
    assert data["interest_amount"] == "10471.31"
    assert data["total_repayment"] == "110471.31"
    assert data["status"] == "active"
    assert data["repaid_at"] is None
    assert "id" in data
    assert data["user_id"] == "11111111-1111-1111-1111-111111111111"


def test_fetch_saved_compound_borrowed_records_and_outstanding_amount():
    """Test listing saved compound borrowed records and calculating correct total outstanding."""
    client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "100000",
            "rate": "10",
            "compounding_frequency": "monthly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )
    client.post(
        RECORDS_URL,
        json={
            "lender_name": "Ramesh",
            "principal": "50000",
            "rate": "12",
            "compounding_frequency": "yearly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )

    get_res = client.get(RECORDS_URL, headers=USER_1_AUTH)
    assert get_res.status_code == 200
    summary = get_res.json()
    assert summary["active_count"] == 2
    assert summary["repaid_count"] == 0
    # Record 1: 1,10,471.31, Record 2: 50000 * 1.12 = 56,000.00 -> Total: 1,66,471.31
    assert summary["total_outstanding"] == "166471.31"
    assert len(summary["records"]) == 2


def test_mark_compound_loan_as_repaid_excludes_from_outstanding():
    """Test marking compound loan as repaid excludes amount from total_outstanding."""
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "100000",
            "rate": "10",
            "compounding_frequency": "monthly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    repay_res = client.patch(f"{RECORDS_URL}/{record_id}/repay", headers=USER_1_AUTH)
    assert repay_res.status_code == 200
    assert repay_res.json()["status"] == "repaid"
    assert repay_res.json()["repaid_at"] is not None

    get_res = client.get(RECORDS_URL, headers=USER_1_AUTH)
    summary = get_res.json()
    assert summary["active_count"] == 0
    assert summary["repaid_count"] == 1
    assert summary["total_outstanding"] == "0.00"
    assert len(summary["records"]) == 1
    assert summary["records"][0]["status"] == "repaid"


def test_cannot_repay_already_repaid_compound_loan():
    """Cannot repay an already repaid record."""
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "50000",
            "rate": "10",
            "compounding_frequency": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    res1 = client.patch(f"{RECORDS_URL}/{record_id}/repay", headers=USER_1_AUTH)
    assert res1.status_code == 200

    res2 = client.patch(f"{RECORDS_URL}/{record_id}/repay", headers=USER_1_AUTH)
    assert res2.status_code == 400
    assert "already marked as fully repaid" in res2.json()["detail"].lower()


def test_delete_active_compound_record():
    """Deleting active record permanently removes it."""
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "50000",
            "rate": "10",
            "compounding_frequency": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    del_res = client.delete(f"{RECORDS_URL}/{record_id}", headers=USER_1_AUTH)
    assert del_res.status_code == 200

    get_res = client.get(RECORDS_URL, headers=USER_1_AUTH)
    assert len(get_res.json()["records"]) == 0
    assert get_res.json()["total_outstanding"] == "0.00"


def test_delete_repaid_compound_record():
    """Deleting repaid record permanently removes it."""
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "50000",
            "rate": "10",
            "compounding_frequency": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    client.patch(f"{RECORDS_URL}/{record_id}/repay", headers=USER_1_AUTH)

    del_res = client.delete(f"{RECORDS_URL}/{record_id}", headers=USER_1_AUTH)
    assert del_res.status_code == 200

    get_res = client.get(RECORDS_URL, headers=USER_1_AUTH)
    assert len(get_res.json()["records"]) == 0


def test_users_cannot_access_or_modify_other_users_compound_records():
    """Multi-tenant security isolation between User 1 and User 2."""
    res1 = client.post(
        RECORDS_URL,
        json={
            "lender_name": "User1_Lender",
            "principal": "100000",
            "rate": "10",
            "compounding_frequency": "monthly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )
    user1_record_id = res1.json()["id"]

    user2_list = client.get(RECORDS_URL, headers=USER_2_AUTH)
    assert user2_list.status_code == 200
    assert len(user2_list.json()["records"]) == 0

    user2_repay = client.patch(f"{RECORDS_URL}/{user1_record_id}/repay", headers=USER_2_AUTH)
    assert user2_repay.status_code == 404

    user2_del = client.delete(f"{RECORDS_URL}/{user1_record_id}", headers=USER_2_AUTH)
    assert user2_del.status_code == 404


def test_simple_and_compound_records_isolation():
    """Ensure simple interest records and compound interest records stay isolated."""
    # Create simple interest borrow record
    client.post(
        "/api/borrowed-records",
        json={
            "lender_name": "Simple_Lender",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    # Create compound interest borrow record
    client.post(
        RECORDS_URL,
        json={
            "lender_name": "Compound_Lender",
            "principal": "100000",
            "rate": "10",
            "compounding_frequency": "monthly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )

    simple_summary = client.get("/api/borrowed-records", headers=USER_1_AUTH).json()
    assert simple_summary["active_count"] == 1
    assert simple_summary["records"][0]["lender_name"] == "Simple_Lender"

    compound_summary = client.get(RECORDS_URL, headers=USER_1_AUTH).json()
    assert compound_summary["active_count"] == 1
    assert compound_summary["records"][0]["lender_name"] == "Compound_Lender"
