"""CV convert / recruiter review / interview prep, with the providers mocked."""

import json
import os

from fastapi.testclient import TestClient

os.environ["AI_SERVICE_TOKEN"] = "test-token"

from app.cv.convert import parse_body  # noqa: E402
from app.main import app  # noqa: E402
from app.providers import PROVIDERS  # noqa: E402
from app.providers.base import GenerateResult  # noqa: E402

client = TestClient(app)
H = {"X-Internal-Token": "test-token"}
CV = "\\documentclass{article}\n\\begin{document}\n\\section*{Experience}\nACME, engineer\n\\end{document}\n"
BODY = "\\cvheader{A}{B}{C}{}\n\\cvsection{Experience}\n\\cventry{Engineer}{2021 -- 2023}{ACME}{Paris}"


def test_parse_body_accepts_body_or_full_document():
    assert parse_body(f"CHANGES:\n- Moved\n```latex\n{BODY}\n```") == (BODY, ["Moved"])
    full = f"```latex\n\\documentclass{{article}}\n\\begin{{document}}\n{BODY}\n\\end{{document}}\n```"
    assert parse_body(full)[0] == BODY
    assert parse_body("```latex\n\\section{x}\n```") is None


def test_convert_sends_rules_and_returns_body(monkeypatch):
    seen = {}

    async def gemini(key, opts):
        seen["prompt"] = opts.prompt
        return GenerateResult(text=f"CHANGES:\n- Removed the photo (not allowed in the US)\n```latex\n{BODY}\n```", model="g")

    monkeypatch.setattr(PROVIDERS["gemini"], "generate", gemini)
    r = client.post(
        "/v1/cv/convert",
        json={
            "keys": {"gemini": "m"},
            "latex": CV,
            "templateBody": BODY,
            "countryRules": "Target country: United States. Photo: avoid.",
            "sectionTitles": {"experience": "Experience"},
            "languageName": "English",
            "translate": False,
            "photo": False,
        },
        headers=H,
    )
    assert r.status_code == 200, r.text
    res = r.json()["result"]
    assert res["body"] == BODY
    assert res["changes"] == ["Removed the photo (not allowed in the US)"]
    assert "Photo: avoid." in seen["prompt"] and "ACME, engineer" in seen["prompt"]


def test_review_is_cleaned(monkeypatch):
    async def gemini(key, opts):
        out = {"score": 140, "firstImpression": "Clear.", "strengths": ["a"], "issues": [{"severity": "huge", "problem": "p", "fix": "f"}], "missingKeywords": ["Go"]}
        return GenerateResult(text=json.dumps(out), model="g")

    monkeypatch.setattr(PROVIDERS["gemini"], "generate", gemini)
    r = client.post("/v1/cv/review", json={"keys": {"gemini": "m"}, "latex": CV, "countryRules": "Target country: France."}, headers=H)
    res = r.json()["result"]
    assert res["score"] == 100
    assert res["issues"] == [{"severity": "medium", "problem": "p", "fix": "f"}]


def test_interview_prep(monkeypatch):
    async def gemini(key, opts):
        assert "French" in opts.system
        out = {
            "questions": [{"category": "weird", "question": "Pourquoi nous ?", "why": "w", "hint": "h"}],
            "stories": [{"title": "T", "situation": "s", "task": "t", "action": "a", "result": "r"}],
            "questionsToAsk": ["q"],
            "weakSpots": [],
        }
        return GenerateResult(text=json.dumps(out), model="g")

    monkeypatch.setattr(PROVIDERS["gemini"], "generate", gemini)
    r = client.post("/v1/interview/prep", json={"keys": {"gemini": "m"}, "company": "Acme", "role": "Dev", "language": "fr"}, headers=H)
    res = r.json()["result"]
    assert res["questions"][0]["category"] == "behavioral"
    assert res["stories"][0]["title"] == "T"
