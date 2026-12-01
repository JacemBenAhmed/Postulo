"""Master-profile import, profile-aware tailoring, cover letters and the mock interview (providers mocked)."""

import json
import os

from fastapi.testclient import TestClient

os.environ["AI_SERVICE_TOKEN"] = "test-token"

from app.main import app  # noqa: E402
from app.profile import clean_items  # noqa: E402
from app.providers import PROVIDERS  # noqa: E402
from app.providers.base import GenerateResult  # noqa: E402

client = TestClient(app)
H = {"X-Internal-Token": "test-token"}
KEYS = {"groq": "g", "gemini": "m"}
CV = "\\documentclass{article}\n\\begin{document}\n\\section{Experience}\nBackend developer at Acme, 2021--2024\n\\end{document}\n"


def answer(monkeypatch, payload, seen=None):
    async def gen(key, opts):
        if seen is not None:
            seen.append(opts)
        return GenerateResult(text=payload if isinstance(payload, str) else json.dumps(payload), model="test")

    for p in ("groq", "gemini"):
        monkeypatch.setattr(PROVIDERS[p], "generate", gen)


def test_clean_items_keeps_valid_entries_only():
    items = clean_items(
        {
            "items": [
                {"kind": "experience", "title": "Backend developer", "organization": "Acme", "bullets": ["Built APIs", "Built APIs", ""]},
                {"kind": "hobby", "title": "Chess"},
                {"kind": "skill", "title": "  "},
                {"kind": "skill", "title": "Python"},
            ]
        }
    )
    assert [i["title"] for i in items] == ["Backend developer", "Python"]
    assert items[0]["bullets"] == ["Built APIs"]  # duplicates and blanks removed
    assert items[0]["tags"] == []


def test_profile_extract(monkeypatch):
    answer(monkeypatch, {"items": [{"kind": "experience", "title": "Backend developer", "organization": "Acme", "startDate": "2021", "endDate": "2024"}]})
    r = client.post("/v1/profile/extract", json={"keys": KEYS, "latex": CV}, headers=H)
    assert r.status_code == 200
    assert r.json()["result"]["items"][0]["organization"] == "Acme"


def test_profile_extract_rejects_empty_answer(monkeypatch):
    answer(monkeypatch, {"items": []})
    r = client.post("/v1/profile/extract", json={"keys": KEYS, "text": "x" * 100}, headers=H)
    assert r.status_code == 502
    assert r.json()["error"]["code"] == "ai_bad_output"


def test_cv_edit_sends_profile_and_history_and_reports_profile_changes(monkeypatch):
    seen = []
    answer(monkeypatch, f"CHANGES:\n- From profile: added the Kafka project\n- Reordered skills\n```latex\n{CV}```", seen)
    r = client.post(
        "/v1/cv/edit",
        json={
            "keys": KEYS,
            "latex": CV,
            "jobDescription": "We need Kafka and Python. " * 3,
            "profile": "## Projects\n- Event pipeline (Kafka)",
            "history": [{"instruction": "make it one page", "changes": ["Shortened the summary"]}],
        },
        headers=H,
    )
    assert r.status_code == 200
    assert r.json()["result"]["fromProfile"] == ["added the Kafka project"]
    prompt = seen[0].prompt
    assert "MASTER PROFILE" in prompt and "Event pipeline" in prompt
    assert "make it one page" in prompt


def test_cover_letter(monkeypatch):
    seen = []
    answer(monkeypatch, {"subject": "Backend developer", "salutation": "Dear Ms Martin,", "paragraphs": ["One.", "Two.", "Three."], "closing": "Kind regards,"}, seen)
    r = client.post(
        "/v1/letter/generate",
        json={
            "keys": KEYS,
            "company": "Northwind",
            "role": "Backend developer",
            "candidateName": "Jane Doe",
            "recipientName": "Ms Martin",
            "languageName": "English",
            "countryRules": "UK: no photo, no date of birth.",
            "cvText": "Backend developer at Acme",
        },
        headers=H,
    )
    assert r.status_code == 200
    assert r.json()["result"]["paragraphs"] == ["One.", "Two.", "Three."]
    assert "passionate" in seen[0].system  # clichés are listed to avoid
    assert "dear sir or madam" not in seen[0].system.lower()  # formal salutations are fine in a letter


def test_mock_interview_first_question_has_no_feedback(monkeypatch):
    answer(monkeypatch, {"feedback": {"score": 4}, "nextQuestion": "Tell me about yourself.", "summary": None})
    r = client.post("/v1/interview/mock", json={"keys": KEYS, "company": "Northwind", "role": "Dev"}, headers=H)
    body = r.json()["result"]
    assert body["feedback"] is None
    assert body["nextQuestion"] == "Tell me about yourself."


def test_mock_interview_feedback_is_cleaned(monkeypatch):
    answer(
        monkeypatch,
        {
            "feedback": {"score": 9, "star": {"situation": True, "result": "yes"}, "strengths": ["a", "b", "c"], "improve": ["x"], "betterAnswer": "Better."},
            "nextQuestion": "Why us?",
        },
    )
    r = client.post(
        "/v1/interview/mock",
        json={"keys": KEYS, "company": "Northwind", "role": "Dev", "history": [{"question": "Tell me about yourself.", "answer": "I build APIs."}]},
        headers=H,
    )
    fb = r.json()["result"]["feedback"]
    assert fb["score"] == 5
    assert fb["star"] == {"situation": True, "task": False, "action": False, "result": True}
    assert fb["strengths"] == ["a", "b"]


def test_mock_interview_finish_returns_summary_only(monkeypatch):
    answer(monkeypatch, {"feedback": {"score": 3}, "nextQuestion": "Another?", "summary": "Good overall."})
    r = client.post(
        "/v1/interview/mock",
        json={"keys": KEYS, "company": "N", "role": "Dev", "history": [{"question": "Q", "answer": "A"}], "finish": True},
        headers=H,
    )
    body = r.json()["result"]
    assert body["nextQuestion"] is None
    assert body["summary"] == "Good overall."
