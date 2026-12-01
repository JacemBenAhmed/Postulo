"""Settings, read from environment variables and ai-service/.env (this service is self-contained)."""

from __future__ import annotations

import logging
import os
from pathlib import Path

SERVICE_DIR = Path(__file__).resolve().parents[1]  # the ai-service folder

# Same default as the backend, so both work out of the box in development.
DEV_TOKEN = "postulo-dev-token"


def _load_dotenv() -> None:
    env = SERVICE_DIR / ".env"
    if not env.exists():
        return
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()


def _get(name: str, default: str) -> str:
    return (os.environ.get(name) or "").strip() or default


class Settings:
    port = int(_get("AI_SERVICE_PORT", "8000"))
    production = _get("ENV", "development") == "production"

    @property
    def groq_model(self) -> str:
        return _get("GROQ_MODEL", "llama-3.3-70b-versatile")

    @property
    def groq_search_model(self) -> str:
        return _get("GROQ_SEARCH_MODEL", "groq/compound-mini")

    @property
    def gemini_model(self) -> str:
        return _get("GEMINI_MODEL", "gemini-2.5-flash")

    def internal_token(self) -> str | None:
        """Shared secret with the backend: AI_SERVICE_TOKEN (same value in backend/.env).
        Development falls back to a default; production requires it."""
        token = (os.environ.get("AI_SERVICE_TOKEN") or "").strip()
        if token:
            return token
        if self.production:
            return None
        return DEV_TOKEN


settings = Settings()

if not (os.environ.get("AI_SERVICE_TOKEN") or "").strip() and not settings.production:
    logging.getLogger("uvicorn.error").warning("AI_SERVICE_TOKEN not set: using the development default.")
