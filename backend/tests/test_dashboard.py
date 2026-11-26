"""Unit and integration tests for Unified Financial Dashboard API."""

import pytest
from datetime import date, timedelta
from fastapi.testclient import TestClient
from app.main import app
from app.repositories.borrowed_records_repo import borrowed_repo
from app.repositories.lent_records_repo import lent_repo
from app.repositories.compound_borrowed_records_repo import compound_borrowed_repo
from app.repositories.emi_loans_repo import emi_repo

client = TestClient(app)

USER_1_TOKEN = "test_token_11111111-1111-1111-1111-111111111111"
USER_2_TOKEN = "test_token_22222222-2222-2222-2222-222222222222"

USER_1_AUTH = {"Authorization": f"Bearer {USER_1_TOKEN}"}
USER_2_AUTH = {"Authorization": f"Bearer {USER_2_TOKEN}"}

DASHBOARD_URL = "/api/dashboard/summary"


@pytest.fixture(autouse=True)
def clean_all_repos():
    """Ensure all in-memory mock repositories are reset before and after each test."""
    borrowed_repo.use_mock = True
    lent_repo.use_mock = True
    compound_borrowed_repo.use_mock = True
    emi_repo.use_mock = True

    borrowed_repo.clear_mock_db()
    lent_repo.clear_mock_db()
    compound_borrowed_repo.clear_mock_db()
    emi_repo.clear_mock_db()
    yield
    borrowed_repo.clear_mock_db()
    lent_repo.clear_mock_db()
    compound_borrowed_repo.clear_mock_db()
    emi_repo.clear_mock_db()


def test_auth_required_for_dashboard():
    """Test 12: Verify that requests without valid Authorization header are rejected with 401."""
    res = client.get(DASHBOARD_URL)
    assert res.status_code == 401
    assert "detail" in res.json()


def test_dashboard_with_no_records():
    """Test 1: Verify dashboard response when a user has no records across any calculator."""
    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    assert res.status_code == 200
    data = res.json()

    assert data["total_borrowed_principal"] == "0.00"
    assert data["total_lent_principal"] == "0.00"
    assert data["outstanding_borrowed_principal"] == "0.00"
    assert data["outstanding_lent_principal"] == "0.00"
    assert data["active_loans_count"] == 0
    assert data["next_emi_payment"] is None
    assert data["upcoming_emi_payments"] == []
    assert len(data["borrowing_distribution"]) == 3
    assert all(item["percentage"] == 0.0 for item in data["borrowing_distribution"])
    assert data["emi_repayment_progress"] == []
    assert data["recent_activities"] == []


def test_dashboard_with_si_borrowing_records():
    """Test 2 & 10: Verify dashboard reflects active vs repaid Simple Interest borrowing records."""
    # Create an active SI borrowed record: ₹50,000
    client.post(
        "/api/borrowed-records",
        json={
            "lender_name": "Ramesh",
            "principal": "50000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    # Create a repaid SI borrowed record: ₹30,000
    res_b = client.post(
        "/api/borrowed-records",
        json={
            "lender_name": "Suresh",
            "principal": "30000",
            "rate": "1.5",
            "rate_period": "monthly",
            "duration_months": 4,
        },
        headers=USER_1_AUTH,
    )
    b_id = res_b.json()["id"]
    client.patch(f"/api/borrowed-records/{b_id}/repay", headers=USER_1_AUTH)

    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    assert res.status_code == 200
    data = res.json()

    # Historical total includes completed: 50,000 + 30,000 = 80,000
    assert data["total_borrowed_principal"] == "80000.00"
    assert data["si_borrowed_principal"] == "80000.00"

    # Outstanding principal includes only active: 50,000
    assert data["outstanding_borrowed_principal"] == "50000.00"
    assert data["si_outstanding_principal"] == "50000.00"

    # Active loans count: 1
    assert data["active_loans_count"] == 1
    assert data["si_active_count"] == 1


def test_dashboard_with_lent_records():
    """Test 3: Verify dashboard with active and received Simple Interest lending records."""
    # Active lent loan: ₹1,00,000
    client.post(
        "/api/lent-records",
        json={
            "borrower_name": "Karthik",
            "principal": "100000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )

    # Received lent loan: ₹40,000
    res_l = client.post(
        "/api/lent-records",
        json={
            "borrower_name": "Priya",
            "principal": "40000",
            "rate": "1",
            "rate_period": "monthly",
            "duration_months": 3,
        },
        headers=USER_1_AUTH,
    )
    l_id = res_l.json()["id"]
    client.patch(f"/api/lent-records/{l_id}/receive", headers=USER_1_AUTH)

    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    assert res.status_code == 200
    data = res.json()

    # Total lent principal: 1,40,000
    assert data["total_lent_principal"] == "140000.00"
    # Outstanding lent principal: 1,00,000
    assert data["outstanding_lent_principal"] == "100000.00"


def test_dashboard_with_compound_interest_records():
    """Test 4: Verify dashboard with Compound Interest borrow records."""
    client.post(
        "/api/compound-interest/borrowed-records",
        json={
            "lender_name": "HDFC Creditor",
            "principal": "75000",
            "rate": "12",
            "compounding_frequency": "quarterly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )

    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    assert res.status_code == 200
    data = res.json()

    assert data["total_borrowed_principal"] == "75000.00"
    assert data["ci_borrowed_principal"] == "75000.00"
    assert data["outstanding_borrowed_principal"] == "75000.00"
    assert data["ci_outstanding_principal"] == "75000.00"
    assert data["active_loans_count"] == 1
    assert data["ci_active_count"] == 1


def test_dashboard_with_partially_paid_emi_loan():
    """Test 5 & 6: Verify EMI loan with 0 payments vs partial payment uses closing_principal."""
    # Create a 3-month EMI loan of ₹30,000 (2025-06-01 to 2025-09-01)
    create_res = client.post(
        "/api/emi-loans",
        json={
            "loan_purpose": "Laptop Loan",
            "start_date": "2025-06-01",
            "end_date": "2025-09-01",
            "principal": 30000,
            "interest_rate": 12,
            "rate_period": "annual",
        },
        headers=USER_1_AUTH,
    )
    assert create_res.status_code == 201
    loan_data = create_res.json()
    loan_id = loan_data["id"]
    inst_1_id = loan_data["installments"][0]["id"]
    closing_p_inst_1 = loan_data["installments"][0]["closing_principal"]

    # Before payment: outstanding = full principal (30,000.00)
    res_before = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    assert res_before.json()["outstanding_borrowed_principal"] == "30000.00"
    assert res_before.json()["emi_outstanding_principal"] == "30000.00"
    assert res_before.json()["emi_repayment_progress"][0]["paid_instalments"] == 0

    # Pay first instalment
    pay_res = client.patch(
        f"/api/emi-loans/{loan_id}/installments/{inst_1_id}/pay",
        headers=USER_1_AUTH,
    )
    assert pay_res.status_code == 200

    # After payment: outstanding = latest paid instalment closing_principal
    res_after = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    data = res_after.json()
    assert data["outstanding_borrowed_principal"] == closing_p_inst_1
    assert data["emi_outstanding_principal"] == closing_p_inst_1
    assert data["emi_repayment_progress"][0]["paid_instalments"] == 1
    assert data["emi_repayment_progress"][0]["estimated_outstanding_principal"] == closing_p_inst_1
    assert data["emi_repayment_progress"][0]["progress_percentage"] == 33.3


def test_dashboard_with_fully_paid_emi_loan():
    """Test 7: Verify completed EMI loan has zero outstanding principal."""
    create_res = client.post(
        "/api/emi-loans",
        json={
            "loan_purpose": "Phone Loan",
            "start_date": "2025-01-01",
            "end_date": "2025-03-01",
            "principal": 10000,
            "interest_rate": 0,
            "rate_period": "annual",
        },
        headers=USER_1_AUTH,
    )
    assert create_res.status_code == 201
    loan_data = create_res.json()
    loan_id = loan_data["id"]

    # Pay both instalments
    for inst in loan_data["installments"]:
        patch_res = client.patch(
            f"/api/emi-loans/{loan_id}/installments/{inst['id']}/pay",
            headers=USER_1_AUTH,
        )
        assert patch_res.status_code == 200

    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    data = res.json()

    # Historical borrowed principal still includes completed loan (10,000.00)
    assert data["total_borrowed_principal"] == "10000.00"
    assert data["emi_borrowed_principal"] == "10000.00"

    # Outstanding principal is zero
    assert data["outstanding_borrowed_principal"] == "0.00"
    assert data["emi_outstanding_principal"] == "0.00"

    # Active loans count is 0
    assert data["active_loans_count"] == 0
    assert data["emi_active_count"] == 0


def test_dashboard_with_multiple_emi_loans():
    """Test 8: Verify multiple concurrent EMI loans aggregate correctly."""
    res1 = client.post(
        "/api/emi-loans",
        json={
            "loan_purpose": "Car Loan",
            "start_date": "2025-01-01",
            "end_date": "2026-01-01",
            "principal": 500000,
            "interest_rate": 9.5,
            "rate_period": "annual",
        },
        headers=USER_1_AUTH,
    )
    assert res1.status_code == 201

    res2 = client.post(
        "/api/emi-loans",
        json={
            "loan_purpose": "Home Improvement",
            "start_date": "2025-02-01",
            "end_date": "2025-08-01",
            "principal": 200000,
            "interest_rate": 10,
            "rate_period": "annual",
        },
        headers=USER_1_AUTH,
    )
    assert res2.status_code == 201

    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    data = res.json()

    assert data["total_borrowed_principal"] == "700000.00"
    assert data["outstanding_borrowed_principal"] == "700000.00"
    assert data["active_loans_count"] == 2
    assert len(data["emi_repayment_progress"]) == 2


def test_upcoming_and_overdue_emi_payments():
    """Test 9: Verify overdue vs upcoming EMI payments ordering and status labels."""
    # Past loan: 2024-01-01 to 2024-04-01 (due dates in 2024, definitely overdue)
    res_past = client.post(
        "/api/emi-loans",
        json={
            "loan_purpose": "Overdue Loan",
            "start_date": "2024-01-01",
            "end_date": "2024-04-01",
            "principal": 50000,
            "interest_rate": 10,
            "rate_period": "annual",
        },
        headers=USER_1_AUTH,
    )
    assert res_past.status_code == 201

    # Future loan: 2028-01-01 to 2028-04-01 (due dates in 2028, upcoming)
    res_fut = client.post(
        "/api/emi-loans",
        json={
            "loan_purpose": "Future Loan",
            "start_date": "2028-01-01",
            "end_date": "2028-04-01",
            "principal": 80000,
            "interest_rate": 10,
            "rate_period": "annual",
        },
        headers=USER_1_AUTH,
    )
    assert res_fut.status_code == 201

    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    data = res.json()

    next_payment = data["next_emi_payment"]
    assert next_payment is not None
    # Earliest due date should be first (overdue from 2024)
    assert next_payment["status"] == "overdue"
    assert next_payment["loan_purpose"] == "Overdue Loan"

    upcoming_list = data["upcoming_emi_payments"]
    assert len(upcoming_list) > 0
    # Overdue should appear before future
    assert upcoming_list[0]["status"] == "overdue"
    assert upcoming_list[-1]["status"] == "upcoming"


def test_user_data_isolation():
    """Test 11: Verify strict isolation between different authenticated users."""
    # User 1 creates records
    client.post(
        "/api/borrowed-records",
        json={
            "lender_name": "User 1 Lender",
            "principal": "100000",
            "rate": "2",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    # User 2 dashboard should show zero
    res_user_2 = client.get(DASHBOARD_URL, headers=USER_2_AUTH)
    data_2 = res_user_2.json()
    assert data_2["total_borrowed_principal"] == "0.00"
    assert data_2["outstanding_borrowed_principal"] == "0.00"
    assert data_2["active_loans_count"] == 0

    # User 1 dashboard shows their record
    res_user_1 = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    data_1 = res_user_1.json()
    assert data_1["total_borrowed_principal"] == "100000.00"
    assert data_1["outstanding_borrowed_principal"] == "100000.00"
    assert data_1["active_loans_count"] == 1


def test_financial_aggregation_and_distribution_accuracy():
    """Test 13 & 14: Verify exact decimal aggregation and INR distribution percentages."""
    # SI: 1,00,000 (50%)
    client.post(
        "/api/borrowed-records",
        json={
            "lender_name": "SI Friend",
            "principal": "100000",
            "rate": "1",
            "rate_period": "monthly",
            "duration_months": 6,
        },
        headers=USER_1_AUTH,
    )

    # CI: 60,000 (30%)
    client.post(
        "/api/compound-interest/borrowed-records",
        json={
            "lender_name": "CI Banker",
            "principal": "60000",
            "rate": "10",
            "compounding_frequency": "yearly",
            "duration_months": 12,
        },
        headers=USER_1_AUTH,
    )

    # EMI: 40,000 (20%)
    res_emi = client.post(
        "/api/emi-loans",
        json={
            "loan_purpose": "EMI Equipment",
            "start_date": "2025-01-01",
            "end_date": "2025-05-01",
            "principal": 40000,
            "interest_rate": 8,
            "rate_period": "annual",
        },
        headers=USER_1_AUTH,
    )
    assert res_emi.status_code == 201

    res = client.get(DASHBOARD_URL, headers=USER_1_AUTH)
    data = res.json()

    assert data["total_borrowed_principal"] == "200000.00"
    dist_map = {item["category"]: item for item in data["borrowing_distribution"]}

    assert dist_map["Simple Interest"]["total_principal"] == "100000.00"
    assert dist_map["Simple Interest"]["percentage"] == 50.0

    assert dist_map["Compound Interest"]["total_principal"] == "60000.00"
    assert dist_map["Compound Interest"]["percentage"] == 30.0

    assert dist_map["EMI Loans"]["total_principal"] == "40000.00"
    assert dist_map["EMI Loans"]["percentage"] == 20.0
