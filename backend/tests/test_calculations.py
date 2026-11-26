"""Unit and integration tests for Simple Interest calculations API."""

from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.services.calculation_service import calculate_simple_interest

client = TestClient(app)

CALCULATION_ENDPOINT = "/api/calculations/simple-interest"


# ==============================================================================
# Service-Level Direct Unit Tests
# ==============================================================================


def test_service_monthly_interest():
    """Verify exact calculation for monthly interest."""
    res = calculate_simple_interest(
        principal=Decimal("50000"),
        rate=Decimal("2"),
        rate_period="monthly",
        duration_months=6,
    )
    assert res["principal"] == "50000.00"
    assert res["interest"] == "6000.00"
    assert res["total_repayment"] == "56000.00"
    assert res["rate"] == "2"
    assert res["rate_period"] == "monthly"
    assert res["duration_months"] == 6


def test_service_annual_interest():
    """Verify exact calculation for annual interest."""
    res = calculate_simple_interest(
        principal=Decimal("50000"),
        rate=Decimal("12"),
        rate_period="annual",
        duration_months=6,
    )
    assert res["principal"] == "50000.00"
    assert res["interest"] == "3000.00"
    assert res["total_repayment"] == "53000.00"
    assert res["rate_period"] == "annual"


def test_service_rounding_half_up():
    """Verify ROUND_HALF_UP rounding for fractional cents/paise."""
    # 100 * 1.155% for 1 month = 1.155 -> rounds half up to 1.16
    res = calculate_simple_interest(
        principal=Decimal("100"),
        rate=Decimal("1.155"),
        rate_period="monthly",
        duration_months=1,
    )
    assert res["interest"] == "1.16"
    assert res["total_repayment"] == "101.16"


# ==============================================================================
# HTTP API Endpoint Integration Tests
# ==============================================================================


def test_api_monthly_simple_interest():
    """Test 1: Monthly interest calculation (₹50,000 at 2% monthly for 6 months)."""
    payload = {
        "principal": "50000",
        "rate": "2",
        "rate_period": "monthly",
        "duration_months": 6,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["principal"] == "50000.00"
    assert data["rate"] == "2"
    assert data["rate_period"] == "monthly"
    assert data["duration_months"] == 6
    assert data["interest"] == "6000.00"
    assert data["total_repayment"] == "56000.00"


def test_api_annual_simple_interest():
    """Test 2: Annual interest calculation (₹50,000 at 12% per year for 6 months)."""
    payload = {
        "principal": "50000",
        "rate": "12",
        "rate_period": "annual",
        "duration_months": 6,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["principal"] == "50000.00"
    assert data["rate"] == "12"
    assert data["rate_period"] == "annual"
    assert data["duration_months"] == 6
    assert data["interest"] == "3000.00"
    assert data["total_repayment"] == "53000.00"


def test_api_zero_interest():
    """Test 3: Zero interest rate (0% interest)."""
    payload = {
        "principal": "25000",
        "rate": "0",
        "rate_period": "monthly",
        "duration_months": 12,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["principal"] == "25000.00"
    assert data["interest"] == "0.00"
    assert data["total_repayment"] == "25000.00"


def test_api_decimal_interest_rate():
    """Test 4: Decimal interest rate (2.5% per month)."""
    payload = {
        "principal": "10000",
        "rate": "2.5",
        "rate_period": "monthly",
        "duration_months": 3,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["principal"] == "10000.00"
    assert data["rate"] == "2.5"
    assert data["interest"] == "750.00"
    assert data["total_repayment"] == "10750.00"


@pytest.mark.parametrize("invalid_principal", ["0", "-5000", "invalid"])
def test_api_invalid_principal(invalid_principal):
    """Test 5: Validation error for non-positive or non-numeric principal."""
    payload = {
        "principal": invalid_principal,
        "rate": "2",
        "rate_period": "monthly",
        "duration_months": 6,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 422


def test_api_negative_rate():
    """Test 6: Validation error for negative interest rate."""
    payload = {
        "principal": "50000",
        "rate": "-1.5",
        "rate_period": "monthly",
        "duration_months": 6,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 422


@pytest.mark.parametrize("invalid_duration", [0, -4, "not_int", 3.5])
def test_api_invalid_duration(invalid_duration):
    """Test 7: Validation error for non-positive or non-integer duration."""
    payload = {
        "principal": "50000",
        "rate": "2",
        "rate_period": "monthly",
        "duration_months": invalid_duration,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 422


def test_api_currency_rounding():
    """Test 8: Precise ROUND_HALF_UP currency rounding."""
    # 100 * 1.155% * 1 month / 100 = 1.155 -> 1.16
    payload = {
        "principal": "100",
        "rate": "1.155",
        "rate_period": "monthly",
        "duration_months": 1,
    }
    response = client.post(CALCULATION_ENDPOINT, json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["interest"] == "1.16"
    assert data["total_repayment"] == "101.16"
