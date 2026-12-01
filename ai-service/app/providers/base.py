from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Protocol

import httpx

from app import errors
from app.errors import Provider


@dataclass
class GenerateOptions:
    system: str
    prompt: str
    web_search: bool = False  # Gemini: Google Search grounding · Groq: compound model
    json: bool = False  # whole answer must be a JSON object (only without web_search)
    temperature: float = 0.3
    max_output_tokens: int | None = None


@dataclass
class WebSource:
    title: str
    url: str


@dataclass
class GenerateResult:
    text: str
    model: str
    sources: list[WebSource] = field(default_factory=list)


class AiProvider(Protocol):
    id: Provider

    async def test_key(self, api_key: str) -> None: ...

    async def generate(self, api_key: str, opts: GenerateOptions) -> GenerateResult: ...


async def request(provider: Provider, method: str, url: str, *, timeout: float = 60, **kwargs) -> httpx.Response:
    """HTTP call; network failures become AiError('ai_provider_error')."""
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            return await client.request(method, url, **kwargs)
    except httpx.TimeoutException as exc:
        raise errors.provider_error(provider, "the request timed out") from exc
    except httpx.HTTPError as exc:
        raise errors.provider_error(provider, "could not be reached (check your connection)") from exc


def read_json(res: httpx.Response) -> dict:
    try:
        data = res.json()
        return data if isinstance(data, dict) else {"data": data}
    except (ValueError, json.JSONDecodeError):
        return {"raw": res.text[:500]}


def retry_after_header(res: httpx.Response) -> float | None:
    v = res.headers.get("retry-after")
    if not v:
        return None
    try:
        return float(v)
    except ValueError:
        try:
            return max(0.0, (parsedate_to_datetime(v) - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError):
            return None


def parse_duration(v: object) -> float | None:
    """'41s' / '1.5s' → 41.0 / 1.5"""
    if not isinstance(v, str):
        return None
    m = re.fullmatch(r"(\d+(?:\.\d+)?)s", v.strip())
    return float(m.group(1)) if m else None
