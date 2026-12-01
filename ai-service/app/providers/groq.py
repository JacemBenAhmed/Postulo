from __future__ import annotations

import re

import httpx

from app import errors
from app.config import settings
from app.providers.base import GenerateOptions, GenerateResult, WebSource, read_json, request, retry_after_header

BASE = "https://api.groq.com/openai/v1"


def _to_error(res: httpx.Response, model: str) -> errors.AiError:
    body = read_json(res)
    err = body.get("error") or {}
    msg = err.get("message") or f"HTTP {res.status_code}"
    code = err.get("code") or ""
    if res.status_code in (401, 403) or code == "invalid_api_key":
        return errors.invalid_key("groq")
    if res.status_code == 429:
        retry = retry_after_header(res)
        # Groq says "... tokens per day (TPD) ..." / "requests per day (RPD)" for daily limits.
        if re.search(r"per day|\bTPD\b|\bRPD\b", msg, re.I):
            return errors.quota_exceeded("groq", retry)
        return errors.rate_limited("groq", retry)
    if res.status_code == 404 or code in ("model_not_found", "model_decommissioned"):
        return errors.model_unavailable("groq", model)
    return errors.provider_error("groq", msg[:160])


class GroqProvider:
    id = "groq"

    async def test_key(self, api_key: str) -> None:
        res = await request("groq", "GET", f"{BASE}/models", headers={"Authorization": f"Bearer {api_key}"}, timeout=15)
        if res.status_code >= 400:
            raise _to_error(res, settings.groq_model)

    async def generate(self, api_key: str, opts: GenerateOptions) -> GenerateResult:
        model = settings.groq_search_model if opts.web_search else settings.groq_model
        payload: dict = {
            "model": model,
            "temperature": opts.temperature,
            "max_completion_tokens": opts.max_output_tokens or 8192,
            "messages": [
                {"role": "system", "content": opts.system},
                {"role": "user", "content": opts.prompt},
            ],
        }
        if opts.json and not opts.web_search:
            payload["response_format"] = {"type": "json_object"}
        res = await request(
            "groq",
            "POST",
            f"{BASE}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json=payload,
            timeout=120 if opts.web_search else 90,
        )
        if res.status_code >= 400:
            raise _to_error(res, model)
        data = read_json(res)
        message = ((data.get("choices") or [{}])[0] or {}).get("message") or {}
        text = message.get("content") or ""
        if not text.strip():
            raise errors.bad_output("groq")
        sources: list[WebSource] = []
        for tool in message.get("executed_tools") or []:
            for r in ((tool.get("search_results") or {}).get("results")) or []:
                if r.get("url"):
                    sources.append(WebSource(title=r.get("title") or r["url"], url=r["url"]))
        return GenerateResult(text=text, model=data.get("model") or model, sources=sources)


groq = GroqProvider()
