"""What a recruiter thinks of the CV: a first impression, strengths, problems with fixes.

Judged against the target country's rules (sent by the backend) and, when given, a job description.
The deterministic checks (photo, personal data, length…) run in the backend; this review covers what
rules cannot: clarity, impact, relevance, red flags."""

from __future__ import annotations

from typing import Any

from app import errors
from app.errors import Provider
from app.json_extract import extract_json
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions
from app.text import latex_to_text

SYSTEM = """You are a senior recruiter who screens hundreds of CVs a week for employers in the target country.
You review one CV honestly and concretely, the way you actually screen: a 6-second first pass (title,
current role, employers, dates, headline skills), then a closer read.

Judge:
- Relevance to the job (when a job description is given): must-haves visible in the top third?
- Impact: results with numbers, scope, ownership; or vague duties ("responsible for…")?
- Clarity: clear title, reverse-chronological, consistent dates, no walls of text, 1 idea per bullet.
- Red flags a recruiter notices: unexplained gaps, job-hopping without reason, buzzwords, typos,
  inconsistent tenses, too long for the country, missing contact info.
- The country's conventions, from the rules given (authoritative).

Never invent facts about the candidate. Fixes must be concrete ("Move 'Kubernetes' into the summary",
"Add the team size to the Acme bullet"), not generic advice.

Answer with ONE JSON object:
{"score": integer 0-100 (how likely this CV gets a call back for this job/country),
 "firstImpression": string (2-3 sentences: what you notice in the first 6 seconds),
 "strengths": string[] (max 4),
 "issues": [{"severity": "high"|"medium"|"low", "problem": string, "fix": string}] (max 8, most important first),
 "missingKeywords": string[] (job keywords absent from the CV; [] without a job description, max 12)}
Write every text value in {language}."""


def _prompt(data: dict[str, Any]) -> str:
    parts = ["COUNTRY RULES (authoritative):\n" + data["countryRules"]]
    if data.get("jobDescription"):
        parts.append(f'Job description:\n"""\n{data["jobDescription"][:10000]}\n"""')
    parts.append(f'CV (plain text):\n"""\n{latex_to_text(data["latex"])}\n"""')
    return "\n\n".join(parts)


def _clean(data: Any) -> dict:
    if not isinstance(data, dict):
        return {}
    issues = []
    for it in data.get("issues") or []:
        if isinstance(it, dict) and it.get("problem"):
            sev = it.get("severity") if it.get("severity") in ("high", "medium", "low") else "medium"
            issues.append({"severity": sev, "problem": str(it["problem"]).strip(), "fix": str(it.get("fix") or "").strip()})
    try:
        score = max(0, min(100, int(data.get("score", 0))))
    except (TypeError, ValueError):
        score = 0
    return {
        "score": score,
        "firstImpression": str(data.get("firstImpression") or "").strip(),
        "strengths": [str(s).strip() for s in data.get("strengths") or [] if str(s).strip()][:4],
        "issues": issues[:8],
        "missingKeywords": [str(s).strip() for s in data.get("missingKeywords") or [] if str(s).strip()][:12],
    }


async def review_cv(ctx: RunContext, data: dict[str, Any]) -> dict:
    language = "French" if data.get("language") == "fr" else "English"
    order: list[Provider] = ["gemini", "groq"]
    result, provider = await generate_with_fallback(
        ctx,
        order,
        GenerateOptions(system=SYSTEM.replace("{language}", language), prompt=_prompt(data), json=True, temperature=0.2, max_output_tokens=4096),
    )
    cleaned = _clean(extract_json(result.text))
    if not cleaned.get("firstImpression"):
        raise errors.bad_output(provider)
    return {**cleaned, "provider": provider, "model": result.model}
