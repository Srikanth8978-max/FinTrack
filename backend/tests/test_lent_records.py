"""Unit and integration tests for Simple Interest Lent Records API."""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.repositories.lent_records_repo import lent_repo
from app.repositories.borrowed_records_repo import borrowed_repo

client = TestClient(app)

USER_1_TOKEN = "test_token_11111111-1111-1111-1111-111111111111"
USER_2_TOKEN = "test_token_22222222-2222-2222-2222-222222222222"

USER_1_AUTH = {"Authorization": f"Bearer {USER_1_TOKEN}"}
USER_2_AUTH = {"Authorization": f"Bearer {USER_2_TOKEN}"}

LENT_URL = "/api/lent-records"
BORROWED_URL = "/api/borrowed-records"


@pytest.fixture(autouse=True)
def clean_records():
    """Ensure in-memory mock repositories are reset before each test."""
    lent_repo.use_mock = True
    lent_repo.clear_mock_db()
    borrowed_repo.use_mock = True
    borrowed_repo.clear_mock_db()
    yield
    lent_repo.clear_mock_db()
    borrowed_repo.clear_mock_db()


def test_auth_required_for_lent_endpoints():
    """Verify that requests without Authorization header are rejected with 401."""
    res_post = client.post(LENT_URL, json={})
    assert res_post.status_code == 401

    res_get = client.get(LENT_URL)
    assert res_get.status_code == 401

    res_patch = client.patch(f"{LENT_URL}/some-id/receive")
    assert res_patch.status_code == 401

    res_delete = client.delete(f"{LENT_URL}/some-id")
    assert res_delete.status_code == 401


def test_save_lent_record_recalculates_on_backend():
    """
    Test saving a lent record:
    Principal: ₹1,00,000 at 2% monthly for 6 months.
    Authoritative backend calculation:
    Interest: ₹12,000.00, Total Receivable: ₹1,12,000.00.
    """
    payload = {
        "borrower_name": "Ramesh",
        "principal": "100000",
        "rate": "2",
        "rate_period": "monthly",
        "duration_months": 6,
    }
    response = client.post(LENT_URL, json=payload, headers=USER_1_AUTH)
    assert response.status_code == 201
    data = response.json()
    assert data["borrower_name"] == "Ramesh"
    assert data["principal"] == "100000.00"
    assert data["interest_rate"] == "2"
    assert data["rate_period"] == "monthly"
    assert data["duration_months"] == 6
    assert data["interest_amount"] == "12000.00"
    assert data["total_receivable"] == "112000.00"
    assert data["status"] == "active"
    assert data["received_at"] is None
    assert "id" in data
    assert data["user_id"] == "11111111-1111-1111-1111-111111111111"


def test_fetch_saved_lent_records_and_receivable_amount():
    """
    Test listing saved lent records and verifying Total Amount Receivable.
    Record 1: ₹1,00,000 principal -> ₹1,12,000 receivable
    Record 2: ₹50,000 principal -> ₹56,000 receivable
    Total Receivable: ₹1,68,000.00
    """
    client.post(
        LENT_URL,
        json={
            "borrower_name": "Ramesh",
            "principal": "100000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    client.post(
        LENT_URL,
        json={
            "borrower_name": "Suresh",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    get_res = client.get(LENT_URL, headers=USER_1_AUTH)
    assert get_res.status_code == 200
    summary = get_res.json()
    assert summary["active_count"] == 2
    assert summary["received_count"] == 0
    assert summary["total_receivable"] == "168000.00"
    assert summary["total_principal"] == "150000.00"
    assert summary["total_interest"] == "18000.00"
    assert len(summary["records"]) == 2


def test_mark_loan_as_received_excludes_from_receivable():
    """
    Test marking loan as received:
    - Status changes from 'active' to 'received'.
    - received_at timestamp is populated.
    - Excluded from total_receivable amount.
    - Preserved in history under 'received'.
    """
    create_res = client.post(
        LENT_URL,
        json={
            "borrower_name": "Ramesh",
            "principal": "100000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    # Mark as received
    receive_res = client.patch(f"{LENT_URL}/{record_id}/receive", headers=USER_1_AUTH)
    assert receive_res.status_code == 200
    received_data = receive_res.json()
    assert received_data["status"] == "received"
    assert received_data["received_at"] is not None

    # Summary check
    get_res = client.get(LENT_URL, headers=USER_1_AUTH)
    summary = get_res.json()
    assert summary["active_count"] == 0
    assert summary["received_count"] == 1
    assert summary["total_receivable"] == "0.00"
    assert len(summary["records"]) == 1
    assert summary["records"][0]["status"] == "received"


def test_cannot_receive_already_received_loan():
    """Repeated calls to mark as received must return 400 Bad Request."""
    create_res = client.post(
        LENT_URL,
        json={
            "borrower_name": "Ramesh",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    res1 = client.patch(f"{LENT_URL}/{record_id}/receive", headers=USER_1_AUTH)
    assert res1.status_code == 200

    res2 = client.patch(f"{LENT_URL}/{record_id}/receive", headers=USER_1_AUTH)
    assert res2.status_code == 400
    assert "already marked as received" in res2.json()["detail"].lower()


def test_delete_active_lent_record():
    """Deleting an active lent record permanently removes it."""
    create_res = client.post(
        LENT_URL,
        json={
            "borrower_name": "Ramesh",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    del_res = client.delete(f"{LENT_URL}/{record_id}", headers=USER_1_AUTH)
    assert del_res.status_code == 200

    get_res = client.get(LENT_URL, headers=USER_1_AUTH)
    assert len(get_res.json()["records"]) == 0
    assert get_res.json()["total_receivable"] == "0.00"


def test_delete_received_lent_record():
    """Deleting a received record permanently removes it."""
    create_res = client.post(
        LENT_URL,
        json={
            "borrower_name": "Ramesh",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    record_id = create_res.json()["id"]

    client.patch(f"{LENT_URL}/{record_id}/receive", headers=USER_1_AUTH)

    del_res = client.delete(f"{LENT_URL}/{record_id}", headers=USER_1_AUTH)
    assert del_res.status_code == 200

    get_res = client.get(LENT_URL, headers=USER_1_AUTH)
    assert len(get_res.json()["records"]) == 0


def test_users_cannot_access_or_modify_other_users_lent_records():
    """Multi-tenant security isolation between User 1 and User 2."""
    res1 = client.post(
        LENT_URL,
        json={
            "borrower_name": "User1_Borrower",
            "principal": "100000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )
    user1_record_id = res1.json()["id"]

    # User 2 cannot see User 1's records
    user2_list = client.get(LENT_URL, headers=USER_2_AUTH)
    assert user2_list.status_code == 200
    assert len(user2_list.json()["records"]) == 0

    # User 2 cannot mark User 1's record as received
    user2_receive = client.patch(f"{LENT_URL}/{user1_record_id}/receive", headers=USER_2_AUTH)
    assert user2_receive.status_code == 404

    # User 2 cannot delete User 1's record
    user2_del = client.delete(f"{LENT_URL}/{user1_record_id}", headers=USER_2_AUTH)
    assert user2_del.status_code == 404


def test_borrow_and_lent_records_are_isolated():
    """Ensure borrow and lent data endpoints remain completely isolated."""
    # Create borrowed record
    client.post(
        BORROWED_URL,
        json={
            "lender_name": "Narasimha",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    # Create lent record
    client.post(
        LENT_URL,
        json={
            "borrower_name": "Ramesh",
            "principal": "100000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    borrowed_summary = client.get(BORROWED_URL, headers=USER_1_AUTH).json()
    assert borrowed_summary["active_count"] == 1
    assert borrowed_summary["records"][0]["lender_name"] == "Narasimha"

    lent_summary = client.get(LENT_URL, headers=USER_1_AUTH).json()
    assert lent_summary["active_count"] == 1
    assert lent_summary["records"][0]["borrower_name"] == "Ramesh"
