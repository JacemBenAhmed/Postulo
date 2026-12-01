"""Job description → structured job: fills the "new application" form and feeds emails / tailoring."""

from __future__ import annotations

from typing import Any

from app import errors
from app.errors import Provider
from app.json_extract import extract_json
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions

SYSTEM = """You extract facts from a job posting. Use only what the posting says; null when absent.
Answer with one JSON object:
{
  "company": string|null, "role": string|null (the job title, short),
  "location": string|null (city, country), "remote": string|null ("on-site" | "hybrid" | "remote" + details),
  "seniority": string|null (e.g. "Junior", "Mid-level, 3+ years"), "contract": string|null (CDI, CDD, internship, freelance…),
  "salary": string|null, "language": "fr"|"en"|null (language the posting is written in),
  "mustHave": string[] (required skills/qualifications, short items, max 10),
  "niceToHave": string[] (optional skills, max 8),
  "keywords": string[] (technologies and terms an ATS will look for, max 15),
  "summary": string|null (one sentence: what the job is about, in the posting's language)
}"""

ORDER: list[Provider] = ["groq", "gemini"]


def _s(v: Any) -> str | None:
    return v.strip() if isinstance(v, str) and v.strip() else None


def _l(v: Any, n: int) -> list[str]:
    return [x.strip() for x in v if isinstance(x, str) and x.strip()][:n] if isinstance(v, list) else []


async def analyze_job(ctx: RunContext, job_description: str) -> dict:
    result, provider = await generate_with_fallback(
        ctx,
        ORDER,
        GenerateOptions(system=SYSTEM, prompt=job_description[:20_000], json=True, temperature=0),
    )
    data = extract_json(result.text)
    if not isinstance(data, dict):
        raise errors.bad_output(provider)
    lang = data.get("language")
    return {
        "company": _s(data.get("company")),
        "role": _s(data.get("role")),
        "location": _s(data.get("location")),
        "remote": _s(data.get("remote")),
        "seniority": _s(data.get("seniority")),
        "contract": _s(data.get("contract")),
        "salary": _s(data.get("salary")),
        "language": lang if lang in ("fr", "en") else None,
        "mustHave": _l(data.get("mustHave"), 10),
        "niceToHave": _l(data.get("niceToHave"), 8),
        "keywords": _l(data.get("keywords"), 15),
        "summary": _s(data.get("summary")),
    }
