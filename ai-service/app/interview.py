"""Interview preparation for one application: likely questions, STAR stories from the CV, questions to ask.

Stories are built only from the CV: the candidate must be able to tell them truthfully."""

from __future__ import annotations

from typing import Any

from app import errors
from app.errors import Provider
from app.json_extract import extract_json
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions
from app.text import latex_to_text

CATEGORIES = ("motivation", "technical", "behavioral", "situational", "company")

SYSTEM = """You prepare a candidate for a job interview, like an experienced hiring manager coaching them.

- Questions: the 10 questions this interviewer is most likely to ask for THIS job, mixing motivation,
  technical (from the job's must-haves), behavioral, situational and company questions. For each: why
  they ask it (what they are really checking) and a hint on how THIS candidate should answer, pointing
  to a concrete fact from their CV.
- Stories: 3 to 5 STAR stories (situation, task, action, result) built ONLY from facts in the CV.
  Never invent numbers or events; if a result has no number in the CV, describe it without one.
- Questions to ask the interviewer: 5 smart, specific questions (team, success in 6 months, challenges…).
- Weak spots: what the interviewer will probe (missing must-haves, gaps, short tenures), each with how
  to address it honestly.

Answer with ONE JSON object:
{"questions": [{"category": "motivation"|"technical"|"behavioral"|"situational"|"company", "question": string, "why": string, "hint": string}],
 "stories": [{"title": string, "situation": string, "task": string, "action": string, "result": string}],
 "questionsToAsk": string[], "weakSpots": string[]}
Write every text value in {language}."""


def _prompt(data: dict[str, Any]) -> str:
    parts = [f"Company: {data['company']}", f"Role: {data['role']}"]
    if data.get("jobDescription"):
        parts.append(f'Job description:\n"""\n{data["jobDescription"][:10000]}\n"""')
    if data.get("cvLatex"):
        parts.append(f'Candidate CV (plain text):\n"""\n{latex_to_text(data["cvLatex"])}\n"""')
    else:
        parts.append("No CV available: keep hints general and invent nothing.")
    if data.get("notes"):
        parts.append(f"Candidate's notes on this application: {data['notes'][:2000]}")
    return "\n\n".join(parts)


def _strs(v: Any, n: int) -> list[str]:
    return [str(x).strip() for x in v if str(x).strip()][:n] if isinstance(v, list) else []


async def interview_prep(ctx: RunContext, data: dict[str, Any]) -> dict:
    language = "French" if data.get("language") == "fr" else "English"
    order: list[Provider] = ["gemini", "groq"]
    result, provider = await generate_with_fallback(
        ctx,
        order,
        GenerateOptions(system=SYSTEM.replace("{language}", language), prompt=_prompt(data), json=True, temperature=0.4, max_output_tokens=8192),
    )
    raw = extract_json(result.text)
    if not isinstance(raw, dict):
        raise errors.bad_output(provider)
    questions = [
        {
            "category": q.get("category") if q.get("category") in CATEGORIES else "behavioral",
            "question": str(q.get("question") or "").strip(),
            "why": str(q.get("why") or "").strip(),
            "hint": str(q.get("hint") or "").strip(),
        }
        for q in raw.get("questions") or []
        if isinstance(q, dict) and q.get("question")
    ][:12]
    stories = [
        {k: str(s.get(k) or "").strip() for k in ("title", "situation", "task", "action", "result")}
        for s in raw.get("stories") or []
        if isinstance(s, dict) and s.get("title")
    ][:5]
    if not questions:
        raise errors.bad_output(provider)
    return {
        "questions": questions,
        "stories": stories,
        "questionsToAsk": _strs(raw.get("questionsToAsk"), 6),
        "weakSpots": _strs(raw.get("weakSpots"), 6),
        "provider": provider,
        "model": result.model,
    }
