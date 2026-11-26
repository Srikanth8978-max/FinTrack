"""Application configuration and environment settings."""

from pathlib import Path
from typing import List
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# Locate backend root directory to resolve .env reliably across invocation paths
_BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
_ENV_FILE = _BACKEND_DIR / ".env"


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    PORT: int = 8000
    DEBUG: bool = True

    # Supabase configuration (Loaded from environment variables or .env file)
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = Field(
        default="",
        validation_alias=AliasChoices("SUPABASE_ANON_KEY", "SUPABASE_KEY"),
    )

    # CORS Allowed Origins (Comma-separated string of origins; never use wildcard "*" with credentials)
    ALLOWED_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
    )

    @property
    def cors_origins(self) -> List[str]:
        """
        Parses and sanitizes the ALLOWED_ORIGINS string into a list of valid origin URLs.
        Strips trailing slashes to conform to CORS specifications (RFC 6454).
        Disallows wildcard '*' when credentials are required.
        """
        origins: List[str] = []
        for raw in self.ALLOWED_ORIGINS.split(","):
            cleaned = raw.strip().rstrip("/")
            if cleaned and cleaned != "*" and cleaned not in origins:
                origins.append(cleaned)
        return origins

    model_config = SettingsConfigDict(
        env_file=(".env", str(_ENV_FILE)),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
