"""Supabase client manager for PostgreSQL and Auth."""

from typing import Optional
from supabase import create_client, Client
from app.core.config import settings

_supabase_client: Optional[Client] = None


def get_supabase_client() -> Client:
    """Retrieve or initialize the global Supabase client."""
    global _supabase_client
    if _supabase_client is None:
        if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
            raise ValueError(
                "Supabase configuration is missing. "
                "Please configure SUPABASE_URL and SUPABASE_ANON_KEY in your environment or backend/.env file."
            )
        _supabase_client = create_client(
            supabase_url=settings.SUPABASE_URL,
            supabase_key=settings.SUPABASE_ANON_KEY,
        )
    return _supabase_client


def get_authenticated_supabase_client(access_token: str) -> Client:
    """
    Create a Supabase client scoped to the authenticated user's access token.
    This ensures all PostgREST database queries execute with the user's JWT,
    automatically enforcing PostgreSQL Row Level Security (RLS) policies.
    """
    if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
        raise ValueError(
            "Supabase configuration is missing. "
            "Please configure SUPABASE_URL and SUPABASE_ANON_KEY in your environment or backend/.env file."
        )
    client = create_client(
        supabase_url=settings.SUPABASE_URL,
        supabase_key=settings.SUPABASE_ANON_KEY,
    )
    client.postgrest.auth(access_token)
    return client
