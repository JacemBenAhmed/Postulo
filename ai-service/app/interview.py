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


# --------------------------------------------------------------------------- mock interview
MOCK_SYSTEM = """You are the hiring manager for this job, running a realistic interview, one question at a time.

Each turn you receive the conversation so far. Then:
1. If there is a last answer, give honest, specific feedback on it as an interview coach:
   - score 1–5 (3 = acceptable, 5 = excellent and concrete);
   - which STAR parts it covered (situation, task, action, result);
   - strengths (max 2) and improvements (max 3), each one short and concrete;
   - "betterAnswer": a stronger version of THEIR answer in 3–5 sentences, using only facts from their answer,
     CV and profile. Never invent numbers or events; if a result is missing, show where one would go in [brackets].
2. Ask the next question (unless the interview is over): vary the type (motivation, technical from the job's
   must-haves, behavioral, situational, about the company). Follow up on a vague answer when it matters.
   One question only, as you would say it out loud.
3. When asked to finish (or after 8 questions), set "nextQuestion" to null and write "summary": 3–5 sentences
   on how they did overall, their best moment, and the 2 things to practise.

Answer with ONE JSON object:
{"feedback": null | {"score": 1-5, "star": {"situation": bool, "task": bool, "action": bool, "result": bool},
  "strengths": string[], "improve": string[], "betterAnswer": string},
 "nextQuestion": string|null, "summary": string|null}
Write every text value in {language}."""

MAX_QUESTIONS = 8


def _mock_prompt(data: dict[str, Any]) -> str:
    parts = [f"Company: {data['company']}", f"Role: {data['role']}"]
    if data.get("jobDescription"):
        parts.append(f'Job description:\n"""\n{data["jobDescription"][:8000]}\n"""')
    if data.get("cvLatex"):
        parts.append(f'Candidate CV (plain text):\n"""\n{latex_to_text(data["cvLatex"], limit=8000)}\n"""')
    if data.get("profile"):
        parts.append(f'Candidate master profile:\n"""\n{data["profile"][:6000]}\n"""')
    history = data.get("history") or []
    if history:
        lines = []
        for i, turn in enumerate(history, 1):
            lines.append(f"Q{i}: {turn['question']}\nA{i}: {turn['answer'] or '(no answer)'}")
        parts.append("Interview so far:\n" + "\n\n".join(lines))
        parts.append("Give feedback on the LAST answer (A%d)." % len(history))
    else:
        parts.append("The interview starts now: no feedback yet; open with a natural first question.")
    if data.get("finish") or len(history) >= MAX_QUESTIONS:
        parts.append("The interview ends after this answer: nextQuestion = null, write the summary.")
    return "\n\n".join(parts)


def _clean_feedback(v: Any) -> dict | None:
    if not isinstance(v, dict):
        return None
    try:
        score = max(1, min(5, int(v.get("score") or 3)))
    except (TypeError, ValueError):
        score = 3
    star = v.get("star") if isinstance(v.get("star"), dict) else {}
    return {
        "score": score,
        "star": {k: bool(star.get(k)) for k in ("situation", "task", "action", "result")},
        "strengths": _strs(v.get("strengths"), 2),
        "improve": _strs(v.get("improve"), 3),
        "betterAnswer": str(v.get("betterAnswer") or "").strip(),
    }


async def mock_interview(ctx: RunContext, data: dict[str, Any]) -> dict:
    language = "French" if data.get("language") == "fr" else "English"
    history = data.get("history") or []
    ending = bool(data.get("finish")) or len(history) >= MAX_QUESTIONS
    # Conversational and short: Groq first (fast).
    order: list[Provider] = ["groq", "gemini"]
    result, provider = await generate_with_fallback(
        ctx,
        order,
        GenerateOptions(system=MOCK_SYSTEM.replace("{language}", language), prompt=_mock_prompt(data), json=True, temperature=0.5, max_output_tokens=2048),
    )
    raw = extract_json(result.text)
    if not isinstance(raw, dict):
        raise errors.bad_output(provider)
    next_q = None if ending else (str(raw.get("nextQuestion") or "").strip() or None)
    summary = str(raw.get("summary") or "").strip() or None
    if not next_q and not summary:
        raise errors.bad_output(provider)
    return {
        "feedback": _clean_feedback(raw.get("feedback")) if history else None,
        "nextQuestion": next_q,
        "summary": summary if ending or not next_q else None,
        "provider": provider,
        "model": result.model,
    }
