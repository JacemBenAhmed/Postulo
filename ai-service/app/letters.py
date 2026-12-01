"""Cover letters: the same honest, specific style as the emails, in the CV's language.

The backend lays the text out in LaTeX with the CV's template; this module only writes the words."""

from __future__ import annotations

from typing import Any

from app import errors
from app.emails import CLICHES
from app.errors import Provider
from app.json_extract import extract_json
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions

SYSTEM = """You write a cover letter for a real candidate, like a sharp career coach would: specific, warm,
plain language, 250 to 350 words in 3 or 4 paragraphs.

- Paragraph 1: the role, and the single strongest link between what this job needs and something the
  candidate actually did (from the CV or profile).
- Paragraphs 2–3: two or three proof points matching the job's must-haves, each tied to a concrete fact
  (project, result, number) from the CV or profile. Say what they would bring to THIS company.
- Last paragraph: availability and a simple next step.
- Honesty: use only facts from the CV and profile. Never invent experience, numbers, tools or degrees.
  If a must-have is missing, do not claim it; you may mention eagerness to learn it only if it fits.
- Follow the country conventions given (formality, salutation, closing formula).
- Avoid filler and clichés such as: {cliches}.
- Plain text only: no markdown, no LaTeX, no placeholders in brackets.

Answer with ONE JSON object:
{"subject": string (short: the role, and the reference if any),
 "salutation": string (e.g. "Dear Ms Martin," / "Madame," — use the recipient's name when given),
 "paragraphs": string[] (3 or 4), "closing": string (the closing formula, e.g. "Kind regards,")}
Write everything in {language}."""


def _prompt(data: dict[str, Any]) -> str:
    parts = [f"Company: {data['company']}", f"Role: {data['role']}", f"Candidate: {data['candidateName']}"]
    if data.get("recipientName"):
        parts.append(f"Recipient: {data['recipientName']}")
    parts.append("Country conventions:\n" + data["countryRules"][:4000])
    if data.get("jobDescription"):
        parts.append(f'Job description:\n"""\n{data["jobDescription"][:10000]}\n"""')
    if data.get("cvText"):
        parts.append(f'CV (plain text):\n"""\n{data["cvText"]}\n"""')
    if data.get("profile"):
        parts.append(f'Master profile (more verified facts about the candidate):\n"""\n{data["profile"][:10000]}\n"""')
    if data.get("instructions"):
        parts.append(f"Candidate's instructions: {data['instructions']}")
    return "\n\n".join(parts)


async def generate_letter(ctx: RunContext, data: dict[str, Any]) -> dict:
    lang = data["languageName"]
    # Formal salutations are normal in a letter (unlike an email).
    allowed = {"madame, monsieur", "dear sir or madam"}
    cliches = ", ".join(c for c in (CLICHES["fr"] if lang == "French" else CLICHES["en"]) if c not in allowed)
    order: list[Provider] = ["gemini", "groq"]
    result, provider = await generate_with_fallback(
        ctx,
        order,
        GenerateOptions(
            system=SYSTEM.replace("{language}", lang).replace("{cliches}", cliches),
            prompt=_prompt(data),
            json=True,
            temperature=0.5,
            max_output_tokens=4096,
        ),
    )
    raw = extract_json(result.text)
    if not isinstance(raw, dict):
        raise errors.bad_output(provider)
    paragraphs = [str(p).strip() for p in raw.get("paragraphs") or [] if str(p).strip()][:5]
    if len(paragraphs) < 2:
        raise errors.bad_output(provider)
    return {
        "subject": str(raw.get("subject") or data["role"]).strip()[:200],
        "salutation": str(raw.get("salutation") or "").strip()[:120] or ("Madame, Monsieur," if lang == "French" else "Dear Hiring Manager,"),
        "paragraphs": paragraphs,
        "closing": str(raw.get("closing") or "").strip()[:200] or ("Cordialement," if lang == "French" else "Kind regards,"),
        "provider": provider,
        "model": result.model,
    }
