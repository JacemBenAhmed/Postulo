"""The one error type every AI call raises. Messages are written for the end user."""

from __future__ import annotations

import math
from typing import Literal

Provider = Literal["groq", "gemini"]
KeyStatus = Literal["valid", "invalid", "rate_limited", "quota_exceeded", "unchecked"]

PROVIDER_NAMES: dict[str, str] = {"groq": "Groq", "gemini": "Google Gemini"}

# HTTP status per code. 401 is never used: the backend reserves it for "not logged in".
HTTP_STATUS = {
    "ai_no_key": 412,
    "ai_invalid_key": 424,
    "ai_rate_limited": 429,
    "ai_quota_exceeded": 429,
    "ai_model_unavailable": 503,
    "ai_provider_error": 502,
    "ai_bad_output": 502,
}


class AiError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        provider: Provider | None = None,
        retry_after: float | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.provider = provider
        self.retry_after = retry_after

    @property
    def is_key_problem(self) -> bool:
        return self.code in ("ai_invalid_key", "ai_rate_limited", "ai_quota_exceeded")

    @property
    def key_status(self) -> KeyStatus | None:
        return {
            "ai_invalid_key": "invalid",
            "ai_rate_limited": "rate_limited",
            "ai_quota_exceeded": "quota_exceeded",
        }.get(self.code)  # type: ignore[return-value]

    def to_body(self) -> dict:
        err: dict = {"code": self.code, "message": self.message}
        if self.provider:
            err["provider"] = self.provider
        if self.retry_after:
            err["retryAfterSeconds"] = math.ceil(self.retry_after)
        return err


def _name(p: str) -> str:
    return PROVIDER_NAMES.get(p, p)


def _wait(s: float | None) -> str:
    if s is None:
        return "in a minute"
    if s < 90:
        return f"in about {math.ceil(s)} seconds"
    return f"in about {math.ceil(s / 60)} minutes"


def no_key(providers: list[str]) -> AiError:
    if len(providers) > 1:
        names = " or ".join(_name(p) for p in providers)
        return AiError("ai_no_key", f"Add a {names} API key in Settings → API keys to use this feature.")
    p = providers[0]
    return AiError("ai_no_key", f"Add your {_name(p)} API key in Settings → API keys to use this feature.", p)  # type: ignore[arg-type]


def invalid_key(p: Provider) -> AiError:
    return AiError(
        "ai_invalid_key",
        f"{_name(p)} rejected your API key. It may be wrong, revoked or expired. Replace it in Settings → API keys.",
        p,
    )


def rate_limited(p: Provider, retry_after: float | None = None) -> AiError:
    return AiError("ai_rate_limited", f"{_name(p)} free-tier rate limit reached. Try again {_wait(retry_after)}.", p, retry_after)


def quota_exceeded(p: Provider, retry_after: float | None = None) -> AiError:
    return AiError(
        "ai_quota_exceeded",
        f"Your {_name(p)} daily quota is used up. It resets within 24 hours; meanwhile, add or switch to "
        "another provider's key in Settings → API keys.",
        p,
        retry_after,
    )


def model_unavailable(p: Provider, model: str) -> AiError:
    return AiError(
        "ai_model_unavailable",
        f'{_name(p)} model "{model}" is not available for your key. The model may have been retired; set another one in .env.',
        p,
    )


def provider_error(p: Provider, detail: str) -> AiError:
    return AiError("ai_provider_error", f"{_name(p)} had a problem: {detail}. Try again shortly.", p)


def bad_output(p: Provider) -> AiError:
    return AiError(
        "ai_bad_output",
        f"{_name(p)} returned an answer Postulo could not read. Try again; results vary between runs.",
        p,
    )
