"""API tests with the providers mocked: no network, no real keys."""

import os

import pytest
from fastapi.testclient import TestClient

os.environ["AI_SERVICE_TOKEN"] = "test-token"

from app import errors  # noqa: E402
from app.cv.service import parse_edit  # noqa: E402
from app.main import app  # noqa: E402
from app.providers import PROVIDERS  # noqa: E402
from app.providers.base import GenerateResult  # noqa: E402

client = TestClient(app)
H = {"X-Internal-Token": "test-token"}
CV = "\\documentclass{article}\n\\begin{document}\nHello \\textbf{World}\n\\end{document}\n"


def test_health_is_public():
    assert client.get("/health").json()["status"] == "ok"


def test_token_required():
    assert client.post("/v1/keys/test", json={"provider": "groq", "key": "gsk_xxxxxxxxxxxx"}).status_code == 401
    r = client.post("/v1/keys/test", json={"provider": "groq", "key": "gsk_xxxxxxxxxxxx"}, headers={"X-Internal-Token": "nope"})
    assert r.status_code == 401


def test_invalid_key_is_424(monkeypatch):
    async def bad(key):
        raise errors.invalid_key("groq")

    monkeypatch.setattr(PROVIDERS["groq"], "test_key", bad)
    r = client.post("/v1/keys/test", json={"provider": "groq", "key": "gsk_xxxxxxxxxxxx"}, headers=H)
    assert r.status_code == 424
    assert r.json()["error"]["code"] == "ai_invalid_key"


def test_rate_limited_key_returns_status(monkeypatch):
    async def limited(key):
        raise errors.rate_limited("groq", 30)

    monkeypatch.setattr(PROVIDERS["groq"], "test_key", limited)
    r = client.post("/v1/keys/test", json={"provider": "groq", "key": "gsk_xxxxxxxxxxxx"}, headers=H)
    assert r.json()["status"] == "rate_limited"
    assert "30 seconds" in r.json()["message"]


def test_no_keys_is_412():
    r = client.post("/v1/research", json={"keys": {}, "company": "Northwind"}, headers=H)
    assert r.status_code == 412
    assert r.json()["error"]["code"] == "ai_no_key"


def test_cv_edit_falls_back_and_reports_key_events(monkeypatch):
    async def groq_limited(key, opts):
        raise errors.quota_exceeded("groq")

    async def gemini_ok(key, opts):
        return GenerateResult(text=f"CHANGES:\n- Bolded the greeting\n```latex\n{CV}```", model="gemini-test")

    monkeypatch.setattr(PROVIDERS["groq"], "generate", groq_limited)
    monkeypatch.setattr(PROVIDERS["gemini"], "generate", gemini_ok)
    r = client.post(
        "/v1/cv/edit",
        json={"keys": {"groq": "g", "gemini": "m"}, "latex": CV, "instruction": "bold it"},
        headers=H,
    )
    body = r.json()
    assert r.status_code == 200
    assert body["result"]["provider"] == "gemini"
    assert body["result"]["changes"] == ["Bolded the greeting"]
    assert {"provider": "groq", "status": "quota_exceeded"}.items() <= body["keyEvents"][0].items()
    assert body["keyEvents"][1]["status"] == "valid"


def test_error_response_also_carries_key_events(monkeypatch):
    async def invalid(key, opts):
        raise errors.invalid_key("groq")

    monkeypatch.setattr(PROVIDERS["groq"], "generate", invalid)
    r = client.post("/v1/cv/edit", json={"keys": {"groq": "g"}, "latex": CV, "instruction": "x"}, headers=H)
    assert r.status_code == 424
    assert r.json()["keyEvents"][0]["status"] == "invalid"


@pytest.mark.parametrize(
    "text,ok",
    [
        (f"CHANGES:\n- a\n```latex\n{CV}```", True),
        (f"```tex\n{CV}```", True),
        ("CHANGES:\n- a\n```latex\n\\section{x}\n```", False),
    ],
)
def test_parse_edit(text, ok):
    assert (parse_edit(text) is not None) == ok
