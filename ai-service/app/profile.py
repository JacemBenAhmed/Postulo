"""CV → master-profile entries (experiences, projects, education, skills, certifications, languages).

The entries are shown to the user for review before anything is saved. Everything must come from
the CV: the model copies facts, it never adds any."""

from __future__ import annotations

from typing import Any

from app import errors
from app.errors import Provider
from app.json_extract import extract_json
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions
from app.text import latex_to_text

KINDS = ("experience", "project", "education", "skill", "certification", "language")

SYSTEM = """You turn a CV into a structured list of entries for the candidate's master profile.
Copy facts only: never add, guess or improve anything (no new numbers, tools or achievements).

Answer with ONE JSON object: {"items": [ ... ]}, each item:
{"kind": "experience"|"project"|"education"|"skill"|"certification"|"language",
 "title": string (job title, project name, degree, skill name, certificate or language),
 "organization": string|null (employer, school, issuer),
 "location": string|null, "startDate": string|null, "endDate": string|null (as written, "Present" allowed),
 "description": string|null (one sentence, only if the CV has one),
 "bullets": string[] (the CV's bullet points for this entry, copied in plain text),
 "skills": string[] (tools and technologies the CV links to this entry),
 "level": string|null (languages: the level as written, e.g. "C1", "native"; otherwise null)}
One "skill" item per distinct skill listed in the CV's skills section (short names, max 40).
Plain text only: no LaTeX commands, no markdown. Keep the CV's language."""

ORDER: list[Provider] = ["gemini", "groq"]


def _str(v: Any, n: int) -> str | None:
    return v.strip()[:n] if isinstance(v, str) and v.strip() else None


def _list(v: Any, n: int, length: int) -> list[str]:
    if not isinstance(v, list):
        return []
    out: list[str] = []
    for x in v:
        if isinstance(x, str) and x.strip() and x.strip()[:length] not in out:
            out.append(x.strip()[:length])
    return out[:n]


def clean_items(raw: Any) -> list[dict]:
    items = raw.get("items") if isinstance(raw, dict) else raw
    if not isinstance(items, list):
        return []
    out: list[dict] = []
    for i in items:
        if not isinstance(i, dict) or i.get("kind") not in KINDS or not _str(i.get("title"), 200):
            continue
        out.append(
            {
                "kind": i["kind"],
                "title": _str(i.get("title"), 200),
                "organization": _str(i.get("organization"), 200),
                "location": _str(i.get("location"), 120),
                "startDate": _str(i.get("startDate"), 20),
                "endDate": _str(i.get("endDate"), 20),
                "description": _str(i.get("description"), 4000),
                "bullets": _list(i.get("bullets"), 30, 500),
                "skills": _list(i.get("skills"), 50, 60),
                "tags": [],
                "level": _str(i.get("level"), 40),
            }
        )
    return out[:150]


async def extract_profile(ctx: RunContext, latex: str | None, text: str | None) -> dict:
    cv = latex_to_text(latex, limit=30_000) if latex else (text or "")[:30_000]
    if len(cv.strip()) < 40:
        raise errors.AiError("ai_bad_output", "The CV is empty: nothing to import.")
    result, provider = await generate_with_fallback(
        ctx,
        ORDER,
        GenerateOptions(system=SYSTEM, prompt=f'CV:\n"""\n{cv}\n"""', json=True, temperature=0, max_output_tokens=12288),
    )
    items = clean_items(extract_json(result.text))
    if not items:
        raise errors.bad_output(provider)
    return {"items": items, "provider": provider, "model": result.model}
