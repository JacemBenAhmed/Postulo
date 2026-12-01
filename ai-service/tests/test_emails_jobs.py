import json
import os

os.environ.setdefault("AI_SERVICE_TOKEN", "test-token")

from fastapi.testclient import TestClient  # noqa: E402

from app.emails import find_cliches, tidy  # noqa: E402
from app.main import app  # noqa: E402
from app.providers import PROVIDERS  # noqa: E402
from app.providers.base import GenerateResult  # noqa: E402
from app.text import latex_to_text  # noqa: E402

client = TestClient(app)
H = {"X-Internal-Token": os.environ["AI_SERVICE_TOKEN"]}

CV = r"""\documentclass{article}
\begin{document}
{\LARGE\bfseries Jane Doe} \\ \href{mailto:j@x.io}{j@x.io} % hidden comment
\section*{Experience}
\textbf{Developer} \hfill 2023 -- Present
\begin{itemize}
  \item Cut API latency by 35\% with caching.
\end{itemize}
\end{document}"""

EMAIL_REQ = {
    "keys": {"gemini": "k"},
    "kind": "application",
    "language": "en",
    "company": "Northwind",
    "role": "Backend Developer",
    "cvLatex": CV,
    "candidate": {"name": "Jane Doe"},
}


def test_latex_to_text_keeps_content_drops_markup():
    t = latex_to_text(CV)
    assert "Jane Doe" in t and "Cut API latency by 35% with caching." in t
    assert "\\" not in t and "hidden comment" not in t and "Experience" in t


def test_find_cliches_and_tidy():
    assert "passionate" in find_cliches("I am passionate about APIs", "en")
    assert "je me permets" in find_cliches("Je me permets de vous écrire", "fr")
    assert find_cliches("Hello — great!", "en") == ["— (em dash)", "! (exclamation mark)"]
    assert tidy("A — B\n\n\n\nC") == "A, B\n\nC"


def test_email_is_rewritten_once_when_cliches_slip_in(monkeypatch):
    calls = []

    async def gen(key, opts):
        calls.append(opts.prompt)
        if len(calls) == 1:
            body = "Hello,\n\nI am passionate about backend work — and excited to apply!\n\nBest regards,\nJane Doe"
        else:
            body = "Hello,\n\nI cut API latency by 35% with caching at my current job.\n\nBest regards,\nJane Doe"
        return GenerateResult(text=json.dumps({"subject": "Backend Developer application – Jane Doe", "body": body}), model="g")

    monkeypatch.setattr(PROVIDERS["gemini"], "generate", gen)
    r = client.post("/v1/email/generate", json=EMAIL_REQ, headers=H)
    assert r.status_code == 200, r.text
    res = r.json()["result"]
    assert len(calls) == 2
    assert "passionate" in calls[1] and "Rewrite it without" in calls[1]
    assert "35%" in res["body"] and "passionate" not in res["body"]
    assert res["provider"] == "gemini"


def test_email_prompt_carries_example_and_cv_text(monkeypatch):
    seen = {}

    async def gen(key, opts):
        seen["prompt"], seen["system"] = opts.prompt, opts.system
        return GenerateResult(text='{"subject":"Candidature – Développeur – Jane Doe","body":"Bonjour,\\n\\nTexte.\\n\\nBien cordialement,\\nJane Doe"}', model="g")

    monkeypatch.setattr(PROVIDERS["gemini"], "generate", gen)
    req = {**EMAIL_REQ, "language": "fr", "example": "Bonjour Paul,\n\nVoici mon CV pour le poste.\n\nBien à vous,\nJane"}
    r = client.post("/v1/email/generate", json=req, headers=H)
    assert r.status_code == 200, r.text
    assert "EXAMPLE email" in seen["prompt"] and "Bien à vous" in seen["prompt"]
    assert "Cut API latency" in seen["prompt"] and "\\textbf" not in seen["prompt"]
    assert "Write in French" in seen["system"]


def test_job_analyze_normalises_output(monkeypatch):
    async def gen(key, opts):
        return GenerateResult(
            text=json.dumps(
                {"company": " Northwind ", "role": "Backend Dev", "language": "de", "mustHave": ["Python", 3, ""], "keywords": ["FastAPI"]}
            ),
            model="groq-x",
        )

    monkeypatch.setattr(PROVIDERS["groq"], "generate", gen)
    r = client.post("/v1/job/analyze", json={"keys": {"groq": "k"}, "jobDescription": "We are hiring a backend developer " * 3}, headers=H)
    assert r.status_code == 200, r.text
    res = r.json()["result"]
    assert res["company"] == "Northwind" and res["language"] is None
    assert res["mustHave"] == ["Python"] and res["niceToHave"] == []
