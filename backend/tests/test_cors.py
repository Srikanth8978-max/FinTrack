"""Comprehensive tests for CORS configuration and security."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from fastapi.middleware.cors import CORSMiddleware
from app.main import app
from app.core.config import Settings, settings

client = TestClient(app)


# ------------------------------------------------------------------------------
# 1. Standard CORS Requests with Allowed Origins
# ------------------------------------------------------------------------------
@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
)
def test_cors_allowed_origins_return_proper_headers(origin: str):
    """Confirm that configured development origins receive valid CORS headers."""
    response = client.get("/health", headers={"Origin": origin})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == origin
    assert response.headers.get("access-control-allow-credentials") == "true"


# ------------------------------------------------------------------------------
# 2. CORS Requests with Disallowed / Untrusted Origins
# ------------------------------------------------------------------------------
@pytest.mark.parametrize(
    "untrusted_origin",
    [
        "http://malicious-attacker.com",
        "https://evil.org",
        "http://localhost:3000",
        "http://localhost:8080",
        "https://phishing-site.xyz",
    ],
)
def test_cors_disallowed_origins_are_rejected(untrusted_origin: str):
    """Confirm that unauthorized origins do NOT receive access-control-allow-origin headers."""
    response = client.get("/health", headers={"Origin": untrusted_origin})
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


# ------------------------------------------------------------------------------
# 3. CORS Preflight (OPTIONS) Requests
# ------------------------------------------------------------------------------
def test_cors_preflight_allowed_origin():
    """Verify that OPTIONS preflight requests from an allowed origin succeed with full headers."""
    response = client.options(
        "/api/borrowed-records",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert response.headers.get("access-control-allow-credentials") == "true"
    allow_methods = response.headers.get("access-control-allow-methods", "")
    assert "POST" in allow_methods
    assert "OPTIONS" in allow_methods
    allow_headers = response.headers.get("access-control-allow-headers", "")
    assert "authorization" in allow_headers.lower() or "*" in allow_headers


def test_cors_preflight_disallowed_origin():
    """Verify that OPTIONS preflight from a disallowed origin does not grant access."""
    response = client.options(
        "/api/borrowed-records",
        headers={
            "Origin": "http://unauthorized-domain.com",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    # Disallowed preflight must not reflect access-control-allow-origin
    assert "access-control-allow-origin" not in response.headers


# ------------------------------------------------------------------------------
# 4. Security Verification: No Wildcard "*" with Credentials
# ------------------------------------------------------------------------------
def test_cors_never_reflects_wildcard_with_credentials():
    """Confirm that wildcard '*' is not used as access-control-allow-origin when credentials are true."""
    for origin in settings.cors_origins:
        response = client.get("/health", headers={"Origin": origin})
        assert response.headers.get("access-control-allow-origin") != "*"


# ------------------------------------------------------------------------------
# 5. Settings.cors_origins Parsing and Sanitization Logic
# ------------------------------------------------------------------------------
def test_settings_cors_origins_sanitization():
    """Verify that cors_origins strips whitespace, removes trailing slashes, and filters out '*'."""
    custom_settings = Settings(
        ALLOWED_ORIGINS=" http://localhost:5173/ , https://myfintrack.app/ , * , https://myfintrack.app "
    )
    parsed = custom_settings.cors_origins
    # Strips trailing slash
    assert "http://localhost:5173" in parsed
    assert "https://myfintrack.app" in parsed
    # Wildcard is stripped
    assert "*" not in parsed
    # Deduplicated
    assert parsed.count("https://myfintrack.app") == 1
    assert len(parsed) == 2


def test_custom_origins_app_integration():
    """Verify that a fresh FastAPI app configured with custom origins enforces them properly."""
    custom_settings = Settings(ALLOWED_ORIGINS="https://production.fintrack.com")
    custom_app = FastAPI()
    custom_app.add_middleware(
        CORSMiddleware,
        allow_origins=custom_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @custom_app.get("/test")
    def sample():
        return {"ok": True}

    c = TestClient(custom_app)
    # Allowed
    r_allowed = c.get("/test", headers={"Origin": "https://production.fintrack.com"})
    assert r_allowed.headers.get("access-control-allow-origin") == "https://production.fintrack.com"

    # Rejected
    r_rejected = c.get("/test", headers={"Origin": "http://localhost:5173"})
    assert "access-control-allow-origin" not in r_rejected.headers
