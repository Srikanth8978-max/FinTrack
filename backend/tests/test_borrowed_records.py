"""Unit and integration tests for Simple Interest Borrowed Records API."""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.repositories.borrowed_records_repo import borrowed_repo

client = TestClient(app)

USER_1_TOKEN = "test_token_11111111-1111-1111-1111-111111111111"
USER_2_TOKEN = "test_token_22222222-2222-2222-2222-222222222222"

USER_1_AUTH = {"Authorization": f"Bearer {USER_1_TOKEN}"}
USER_2_AUTH = {"Authorization": f"Bearer {USER_2_TOKEN}"}

RECORDS_URL = "/api/borrowed-records"


@pytest.fixture(autouse=True)
def clean_records():
    """Ensure in-memory mock repository is reset before each test."""
    borrowed_repo.use_mock = True
    borrowed_repo.clear_mock_db()
    yield
    borrowed_repo.clear_mock_db()


def test_auth_required_for_endpoints():
    """Verify that requests without Authorization header are rejected with 401."""
    res_post = client.post(RECORDS_URL, json={})
    assert res_post.status_code == 401

    res_get = client.get(RECORDS_URL)
    assert res_get.status_code == 401

    res_patch = client.patch(f"{RECORDS_URL}/some-id/repay")
    assert res_patch.status_code == 401

    res_delete = client.delete(f"{RECORDS_URL}/some-id")
    assert res_delete.status_code == 401


def test_save_borrowed_record_recalculates_on_backend():
    """
    Test 1: Save a borrowed record.
    Verifies that backend authoritative calculation is used:
    ₹2,00,000 at 2% monthly for 6 months -> ₹24,000 interest, ₹2,24,000 repayment.
    """
    payload = {
        "lender_name": "Narasimha",
        "principal": "200000",
        "rate": "2",
        "rate_period": "monthly",
        "duration_months": 6,
    }
    response = client.post(RECORDS_URL, json=payload, headers=USER_1_AUTH)
    assert response.status_code == 201
    data = response.json()
    assert data["lender_name"] == "Narasimha"
    assert data["principal"] == "200000.00"
    assert data["interest_rate"] == "2"
    assert data["rate_period"] == "monthly"
    assert data["duration_months"] == 6
    assert data["interest_amount"] == "24000.00"
    assert data["total_repayment"] == "224000.00"
    assert data["status"] == "active"
    assert data["repaid_at"] is None
    assert "id" in data
    assert data["user_id"] == "11111111-1111-1111-1111-111111111111"


def test_fetch_saved_records_and_outstanding_amount():
    """
    Test 2 & 3: Fetching saved records and calculating correct outstanding amount.
    Creates 2 active records:
    - Record A: ₹2,24,000 total
    - Record B: ₹56,000 total
    Expected Total Outstanding: ₹2,80,000.00
    """
    client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "200000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    client.post(
        RECORDS_URL,
        json={
            "lender_name": "Ramesh",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    get_res = client.get(RECORDS_URL, headers=USER_1_AUTH)
    assert get_res.status_code == 200
    summary = get_res.json()
    assert summary["active_count"] == 2
    assert summary["repaid_count"] == 0
    assert summary["total_outstanding"] == "280000.00"
    assert len(summary["records"]) == 2


def test_mark_loan_as_repaid_excludes_from_outstanding():
    """
    Test 4, 5, 6:
    - Marking a loan as repaid updates status and repaid_at.
    - Repaid record remains in history.
    - Repaid loans are excluded from total_outstanding.
    """
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "200000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    # Mark as repaid
    repay_res = client.patch(f"{RECORDS_URL}/{record_id}/repay", headers=USER_1_AUTH)
    assert repay_res.status_code == 200
    repaid_data = repay_res.json()
    assert repaid_data["status"] == "repaid"
    assert repaid_data["repaid_at"] is not None

    # Fetch summary: record should still exist in history, but outstanding = 0.00
    get_res = client.get(RECORDS_URL, headers=USER_1_AUTH)
    summary = get_res.json()
    assert summary["active_count"] == 0
    assert summary["repaid_count"] == 1
    assert summary["total_outstanding"] == "0.00"
    assert len(summary["records"]) == 1
    assert summary["records"][0]["status"] == "repaid"


def test_cannot_repay_already_repaid_loan():
    """Prevent repeated repayment calls on an already repaid record."""
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    # First repayment -> Success
    res1 = client.patch(f"{RECORDS_URL}/{record_id}/repay", headers=USER_1_AUTH)
    assert res1.status_code == 200

    # Second repayment -> 400 Bad Request
    res2 = client.patch(f"{RECORDS_URL}/{record_id}/repay", headers=USER_1_AUTH)
    assert res2.status_code == 400
    assert "already marked as fully repaid" in res2.json()["detail"].lower()


def test_delete_active_record():
    """Test 7 & 9: Deleting an active record permanently removes it from storage."""
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    del_res = client.delete(f"{RECORDS_URL}/{record_id}", headers=USER_1_AUTH)
    assert del_res.status_code == 200

    # Verify record is gone from list
    get_res = client.get(RECORDS_URL, headers=USER_1_AUTH)
    summary = get_res.json()
    assert len(summary["records"]) == 0
    assert summary["total_outstanding"] == "0.00"


def test_delete_repaid_record():
    """Test 8: Deleting a repaid record."""
    create_res = client.post(
        RECORDS_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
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


def test_users_cannot_access_or_modify_other_users_records():
    """
    Test 10: Multi-tenant security isolation.
    User 1 creates a record. User 2 must NOT be able to view, repay, or delete User 1's record.
    """
    res1 = client.post(
        RECORDS_URL,
        json={
            "lender_name": "User1_Lender",
            "principal": "100000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    user1_record_id = res1.json()["id"]

    # User 2 lists records -> should see 0 records
    user2_list = client.get(RECORDS_URL, headers=USER_2_AUTH)
    assert user2_list.status_code == 200
    assert len(user2_list.json()["records"]) == 0

    # User 2 attempts to repay User 1's record -> 404 Not Found
    user2_repay = client.patch(f"{RECORDS_URL}/{user1_record_id}/repay", headers=USER_2_AUTH)
    assert user2_repay.status_code == 404

    # User 2 attempts to delete User 1's record -> 404 Not Found
    user2_del = client.delete(f"{RECORDS_URL}/{user1_record_id}", headers=USER_2_AUTH)
    assert user2_del.status_code == 404

    # User 1's record should remain completely untouched
    user1_check = client.get(RECORDS_URL, headers=USER_1_AUTH)
    assert len(user1_check.json()["records"]) == 1
    assert user1_check.json()["records"][0]["status"] == "active"


def test_existing_simple_interest_api_continues_working():
    """Test 13: Ensure POST /api/calculations/simple-interest continues working without regressions."""
    payload = {
        "principal": "50000",
        "rate": "2",
        "rate_period": "monthly",
        "duration_months": 6,
    }
    res = client.post("/api/calculations/simple-interest", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["interest"] == "6000.00"
    assert data["total_repayment"] == "56000.00"
