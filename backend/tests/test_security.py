"""Security and authentication tests for FinTrack backend.

Verifies that:
1. Requests without Authorization headers are rejected.
2. Malformed Bearer tokens are rejected.
3. Fake test tokens ('test_token_*') are strictly rejected by the real get_current_user dependency.
4. Invalid or expired JWTs are rejected by the real get_current_user dependency.
5. Valid Supabase authenticated tokens successfully authenticate through the real dependency.
6. Untrusted client identifiers cannot impersonate another user.
7. All protected endpoints strictly require authentication.
"""

from typing import Dict, Any
from unittest.mock import MagicMock
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from fastapi.security import HTTPAuthorizationCredentials
from app.main import app
from app.core.security import get_current_user
import app.core.security as security_module

client = TestClient(app)

PROTECTED_ENDPOINTS = [
    ("GET", "/api/borrowed-records"),
    ("POST", "/api/borrowed-records"),
    ("PATCH", "/api/borrowed-records/dummy-id/repay"),
    ("DELETE", "/api/borrowed-records/dummy-id"),
    ("GET", "/api/lent-records"),
    ("POST", "/api/lent-records"),
    ("PATCH", "/api/lent-records/dummy-id/receive"),
    ("DELETE", "/api/lent-records/dummy-id"),
    ("GET", "/api/compound-interest/borrowed-records"),
    ("POST", "/api/compound-interest/borrowed-records"),
    ("PATCH", "/api/compound-interest/borrowed-records/dummy-id/repay"),
    ("DELETE", "/api/compound-interest/borrowed-records/dummy-id"),
    ("GET", "/api/emi-loans"),
    ("POST", "/api/emi-loans"),
    ("PATCH", "/api/emi-loans/dummy-id/installments/1/pay"),
    ("PATCH", "/api/emi-loans/dummy-id/installments/1/undo-payment"),
    ("GET", "/api/dashboard/summary"),
]


# ==============================================================================
# 1. Verification of Missing Authorization Headers
# ==============================================================================


@pytest.mark.parametrize("method,endpoint", PROTECTED_ENDPOINTS)
def test_missing_auth_header_rejected_on_all_protected_endpoints(method: str, endpoint: str):
    """Confirm that every protected route rejects unauthenticated requests with HTTP 401."""
    if method == "GET":
        res = client.get(endpoint)
    elif method == "POST":
        res = client.post(endpoint, json={})
    elif method == "PATCH":
        res = client.patch(endpoint)
    elif method == "DELETE":
        res = client.delete(endpoint)
    else:
        pytest.fail(f"Unsupported HTTP method: {method}")

    assert res.status_code == 401
    assert "detail" in res.json()
    assert res.headers.get("www-authenticate") == "Bearer"


# ==============================================================================
# 2. Verification of Malformed Authorization Headers
# ==============================================================================


@pytest.mark.parametrize(
    "malformed_header",
    [
        {"Authorization": "Basic dXNlcjpwYXNz"},
        {"Authorization": "Token 1234567890"},
        {"Authorization": "Bearer"},
        {"Authorization": "Bearer    "},
        {"Authorization": "JustSomeRandomString"},
        {"Authorization": ""},
    ],
)
def test_malformed_auth_headers_rejected(malformed_header: Dict[str, str]):
    """Confirm that non-Bearer, empty, or improperly formatted headers return 401."""
    res = client.get("/api/dashboard/summary", headers=malformed_header)
    assert res.status_code == 401
    assert "detail" in res.json()


# ==============================================================================
# 3. Verification That Fake test_token_* Tokens Are REJECTED by Real Dependency
# ==============================================================================


@pytest.mark.real_auth
@pytest.mark.anyio
async def test_real_dependency_rejects_fake_test_token(monkeypatch):
    """
    Critical Security Test:
    Ensures the production get_current_user dependency does NOT contain a test_token_ bypass.
    When a fake token is supplied, Supabase rejects it and get_current_user must raise 401.
    """
    fake_token = "test_token_11111111-1111-1111-1111-111111111111"
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=fake_token)

    # Mock the Supabase client to simulate Supabase Auth rejecting the invalid test token
    mock_supabase = MagicMock()
    mock_supabase.auth.get_user.side_effect = Exception("Invalid JWT: token signature is invalid")
    monkeypatch.setattr(security_module, "get_supabase_client", lambda: mock_supabase)

    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(creds)

    assert exc_info.value.status_code == 401
    assert "Authentication token verification failed" in exc_info.value.detail
    mock_supabase.auth.get_user.assert_called_once_with(fake_token)


@pytest.mark.real_auth
@pytest.mark.anyio
async def test_real_dependency_rejects_arbitrary_forged_uuid(monkeypatch):
    """Confirm that an attacker crafting 'test_token_<victim_uuid>' is rejected."""
    victim_token = "test_token_deadbeef-0000-0000-0000-000000000000"
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=victim_token)

    mock_supabase = MagicMock()
    mock_supabase.auth.get_user.side_effect = Exception("User not found or invalid token")
    monkeypatch.setattr(security_module, "get_supabase_client", lambda: mock_supabase)

    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(creds)

    assert exc_info.value.status_code == 401
    assert exc_info.value.headers.get("WWW-Authenticate") == "Bearer"


# ==============================================================================
# 4. Verification That Invalid or Expired JWTs Are Rejected
# ==============================================================================


@pytest.mark.real_auth
@pytest.mark.anyio
async def test_real_dependency_rejects_expired_session(monkeypatch):
    """Confirm that an expired Supabase session (user_response.user is None) returns 401."""
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials="expired.jwt.token")

    mock_supabase = MagicMock()
    mock_response = MagicMock()
    mock_response.user = None  # Supabase indicates session expired
    mock_supabase.auth.get_user.return_value = mock_response
    monkeypatch.setattr(security_module, "get_supabase_client", lambda: mock_supabase)

    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(creds)

    assert exc_info.value.status_code == 401
    assert "Invalid or expired session" in exc_info.value.detail


@pytest.mark.real_auth
@pytest.mark.anyio
async def test_real_dependency_rejects_empty_credentials():
    """Confirm that empty credentials raise 401 before calling Supabase."""
    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(None)

    assert exc_info.value.status_code == 401
    assert "Authentication required" in exc_info.value.detail


# ==============================================================================
# 5. Verification That Valid Authenticated Requests Work with Real Dependency
# ==============================================================================


@pytest.mark.real_auth
@pytest.mark.anyio
async def test_real_dependency_accepts_valid_supabase_user(monkeypatch):
    """Confirm that a valid JWT correctly verified by Supabase yields the expected user dict."""
    valid_token = "valid.supabase.access.token"
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=valid_token)

    mock_user = MagicMock()
    mock_user.id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    mock_user.email = "legit_user@example.com"
    mock_user.user_metadata = {"full_name": "Legit User"}

    mock_response = MagicMock()
    mock_response.user = mock_user

    mock_supabase = MagicMock()
    mock_supabase.auth.get_user.return_value = mock_response
    monkeypatch.setattr(security_module, "get_supabase_client", lambda: mock_supabase)

    user_dict = await get_current_user(creds)

    assert user_dict["id"] == "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    assert user_dict["email"] == "legit_user@example.com"
    assert user_dict["token"] == valid_token
    assert user_dict["metadata"]["full_name"] == "Legit User"


# ==============================================================================
# 6. Verification of User Impersonation Prevention
# ==============================================================================


def test_user_cannot_impersonate_by_injecting_user_id():
    """
    Verify that an attacker cannot hijack ownership of a record by injecting
    an arbitrary user_id into the JSON request body.
    The backend derives user_id strictly from the verified session.
    """
    attacker_auth = {"Authorization": "Bearer test_token_11111111-1111-1111-1111-111111111111"}
    victim_user_id = "99999999-9999-9999-9999-999999999999"

    payload_with_spoofed_user_id = {
        "user_id": victim_user_id,  # Attempted spoof
        "lender_name": "Spoofed Lender",
        "principal": "50000",
        "rate": "2.0",
        "rate_period": "monthly",
        "duration_months": 6,
    }

    res = client.post(
        "/api/borrowed-records",
        json=payload_with_spoofed_user_id,
        headers=attacker_auth,
    )

    assert res.status_code == 201
    created_record = res.json()
    # The record must be owned by the authenticated caller (User 1), NOT the victim
    assert created_record["user_id"] == "11111111-1111-1111-1111-111111111111"
    assert created_record["user_id"] != victim_user_id
