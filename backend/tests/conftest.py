"""Pytest configuration and test authentication fixtures.

This module provides FastAPI dependency overrides exclusively for the test environment.
The production authentication implementation in app.core.security does not contain
any test token bypasses.
"""

from typing import Dict, Any
import pytest
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from app.main import app
from app.core.security import get_current_user, security_scheme

# Standard test user identifiers used across test suites
USER_1_ID = "11111111-1111-1111-1111-111111111111"
USER_2_ID = "22222222-2222-2222-2222-222222222222"
USER_1_TOKEN = f"test_token_{USER_1_ID}"
USER_2_TOKEN = f"test_token_{USER_2_ID}"


def pytest_configure(config):
    """Register custom markers."""
    config.addinivalue_line(
        "markers", "real_auth: mark test to run against real production get_current_user dependency without mocks"
    )


async def override_get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security_scheme),
) -> Dict[str, Any]:
    """
    Test-only mock authentication dependency.
    Validates the Bearer token scheme and resolves user context for test suites.
    Production authentication remains strictly guarded by Supabase JWT verification.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()

    if token == USER_1_TOKEN:
        return {
            "id": USER_1_ID,
            "email": f"user_{USER_1_ID[:8]}@example.com",
            "metadata": {},
            "token": token,
        }
    elif token == USER_2_TOKEN:
        return {
            "id": USER_2_ID,
            "email": f"user_{USER_2_ID[:8]}@example.com",
            "metadata": {},
            "token": token,
        }
    elif token.startswith("test_token_"):
        user_id = token.replace("test_token_", "")
        return {
            "id": user_id,
            "email": f"user_{user_id[:8]}@example.com",
            "metadata": {},
            "token": token,
        }

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid test token.",
        headers={"WWW-Authenticate": "Bearer"},
    )


@pytest.fixture(autouse=True)
def mock_auth_for_tests(request):
    """
    Automatically configure get_current_user dependency override for automated tests.
    Ensures that mock authentication exists strictly within the test environment.
    Cleans up dependency overrides after every individual test execution.

    Tests marked with @pytest.mark.real_auth skip this override to test the production dependency.
    """
    if "real_auth" in request.keywords:
        app.dependency_overrides.pop(get_current_user, None)
        yield
        app.dependency_overrides.pop(get_current_user, None)
        return

    app.dependency_overrides[get_current_user] = override_get_current_user
    yield
    app.dependency_overrides.pop(get_current_user, None)
