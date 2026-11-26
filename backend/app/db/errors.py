"""Database error types and safe exception handling for FinTrack."""

import sys
import logging
from fastapi import HTTPException, status

logger = logging.getLogger("fintrack.db")
if not logger.handlers:
    _handler = logging.StreamHandler(sys.stderr)
    _handler.setFormatter(logging.Formatter("[%(levelname)s] %(name)s: %(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)


class DatabaseError(Exception):
    """Base exception for all database-related failures."""
    pass


class DatabaseUnavailableError(DatabaseError):
    """Raised when Supabase or PostgreSQL is unreachable, timed out, or down."""
    pass


class DatabaseOperationError(DatabaseError):
    """Raised when a database query, insert, update, or delete fails unexpectedly."""
    pass


def handle_db_exception(operation: str, exc: Exception) -> HTTPException:
    """
    Safely log database errors and return a standardized, secure HTTPException.
    Never exposes internal database credentials, connection strings, SQL queries,
    table schemas, or raw stack traces to client responses.
    """
    err_str = str(exc)
    exc_type = type(exc).__name__

    # Log safe diagnostic summary to backend server logs
    logger.error(
        f"[Database Error] Operation: {operation} | Type: {exc_type} | Message: {err_str[:250]}"
    )

    schema_indicators = ("pgrst205", "schema cache", "does not exist", "42p01")
    if any(indicator in err_str.lower() for indicator in schema_indicators):
        logger.error(
            f"[Database Schema Warning] Operation '{operation}' failed: Target table is missing from Supabase schema cache. "
            "Please ensure all migrations in supabase/migrations/ have been executed in your Supabase SQL Editor."
        )

    rls_indicators = ("row-level security", "rls", "policy")
    if any(indicator in err_str.lower() for indicator in rls_indicators):
        logger.error(
            f"[Database RLS Warning] Operation '{operation}' failed: Row-level security (RLS) policy violation. "
            "Please ensure RLS INSERT and SELECT policies from supabase/migrations/ have been applied in your Supabase SQL Editor."
        )


    # Classify temporary reachability, timeout, and connection errors -> HTTP 503
    connection_indicators = (
        "connect",
        "connection",
        "timeout",
        "timed out",
        "name resolution",
        "dns",
        "unreachable",
        "network",
        "502",
        "503",
        "504",
        "econnrefused",
        "connection closed",
    )
    if any(indicator in err_str.lower() for indicator in connection_indicators):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Financial database is temporarily unavailable. Please try again in a few moments.",
        )

    # All other unexpected database mutation or execution failures -> HTTP 500
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="A database error occurred while processing the financial record. Please try again.",
    )
