from __future__ import annotations

import re

import httpx

from app import errors
from app.config import settings
from app.providers.base import (
    GenerateOptions,
    GenerateResult,
    WebSource,
    parse_duration,
    read_json,
    request,
    retry_after_header,
)

BASE = "https://generativelanguage.googleapis.com/v1beta"


def _to_error(res: httpx.Response, model: str) -> errors.AiError:
    body = read_json(res)
    err = body.get("error") or {}
    msg = err.get("message") or f"HTTP {res.status_code}"
    details = err.get("details") or []
    reason = next((d.get("reason") for d in details if d.get("reason")), "")

    if (
        reason == "API_KEY_INVALID"
        or re.search(r"api key not valid|api key expired", msg, re.I)
        or res.status_code == 401
        or (res.status_code == 403 and err.get("status") == "PERMISSION_DENIED")
    ):
        return errors.invalid_key("gemini")
    if res.status_code == 429 or err.get("status") == "RESOURCE_EXHAUSTED":
        retry = parse_duration(next((d.get("retryDelay") for d in details if d.get("retryDelay")), None))
        retry = retry if retry is not None else retry_after_header(res)
        quota_ids = [v.get("quotaId", "") for d in details for v in (d.get("violations") or [])]
        if any("PerDay" in q for q in quota_ids):
            return errors.quota_exceeded("gemini", retry)
        return errors.rate_limited("gemini", retry)
    if res.status_code == 404:
        return errors.model_unavailable("gemini", model)
    return errors.provider_error("gemini", msg[:160])


class GeminiProvider:
    id = "gemini"

    async def test_key(self, api_key: str) -> None:
        res = await request("gemini", "GET", f"{BASE}/models?pageSize=1", headers={"x-goog-api-key": api_key}, timeout=15)
        if res.status_code >= 400:
            raise _to_error(res, settings.gemini_model)

    async def generate(self, api_key: str, opts: GenerateOptions) -> GenerateResult:
        model = settings.gemini_model
        config: dict = {"temperature": opts.temperature, "maxOutputTokens": opts.max_output_tokens or 8192}
        # Google Search grounding cannot be combined with JSON mode, so JSON is asked for in the prompt.
        if opts.json and not opts.web_search:
            config["responseMimeType"] = "application/json"
        payload: dict = {
            "systemInstruction": {"parts": [{"text": opts.system}]},
            "contents": [{"role": "user", "parts": [{"text": opts.prompt}]}],
            "generationConfig": config,
        }
        if opts.web_search:
            payload["tools"] = [{"google_search": {}}]
        res = await request(
            "gemini",
            "POST",
            f"{BASE}/models/{model}:generateContent",
            headers={"x-goog-api-key": api_key},
            json=payload,
            timeout=120 if opts.web_search else 90,
        )
        if res.status_code >= 400:
            raise _to_error(res, model)
        data = read_json(res)
        block = (data.get("promptFeedback") or {}).get("blockReason")
        if block:
            raise errors.provider_error("gemini", f"the request was blocked ({block})")
        cand = (data.get("candidates") or [{}])[0] or {}
        text = "".join(p.get("text", "") for p in ((cand.get("content") or {}).get("parts") or []))
        if not text.strip():
            raise errors.bad_output("gemini")
        chunks = (cand.get("groundingMetadata") or {}).get("groundingChunks") or []
        sources = [
            WebSource(title=(c.get("web") or {}).get("title") or c["web"]["uri"], url=c["web"]["uri"])
            for c in chunks
            if (c.get("web") or {}).get("uri")
        ]
        return GenerateResult(text=text, model=data.get("modelVersion") or model, sources=sources)


gemini = GeminiProvider()
