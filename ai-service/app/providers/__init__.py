"""Provider registry and the fallback runner every feature uses."""

from __future__ import annotations

from dataclasses import dataclass, field

from app import errors
from app.errors import AiError, KeyStatus, Provider
from app.providers.base import AiProvider, GenerateOptions, GenerateResult
from app.providers.gemini import gemini
from app.providers.groq import groq

PROVIDERS: dict[str, AiProvider] = {"groq": groq, "gemini": gemini}


@dataclass
class KeyEvent:
    """What a call learned about a key; the backend stores it as the key's status."""

    provider: Provider
    status: KeyStatus
    message: str | None = None


@dataclass
class RunContext:
    keys: dict[str, str]  # provider -> decrypted key, for this request only
    events: list[KeyEvent] = field(default_factory=list)


async def generate_with_fallback(
    ctx: RunContext, order: list[Provider], opts: GenerateOptions
) -> tuple[GenerateResult, Provider]:
    """Runs on the first provider (in `order`) the user has a key for. If that key is invalid
    or limited, falls back to the next. Raises the most useful error when all fail."""
    available = [p for p in order if ctx.keys.get(p)]
    if not available:
        raise errors.no_key(list(order))

    first_error: AiError | None = None
    for pid in available:
        try:
            result = await PROVIDERS[pid].generate(ctx.keys[pid], opts)
            ctx.events.append(KeyEvent(pid, "valid"))
            return result, pid
        except AiError as err:
            if err.is_key_problem and err.key_status:
                ctx.events.append(KeyEvent(pid, err.key_status, err.message))
            first_error = first_error or err
            # Only fall back for problems another provider can solve.
            if not (err.is_key_problem or err.code in ("ai_model_unavailable", "ai_provider_error")):
                raise
    assert first_error is not None
    raise first_error
