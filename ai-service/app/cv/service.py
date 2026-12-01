"""AI edits of a LaTeX CV: free-form instructions ("make it one page") or tailoring to a job.

The model returns a short list of changes and the full edited document. Postulo shows it as a
diff the user accepts or rejects, so nothing changes without the user seeing it."""

from __future__ import annotations

import re

from app import errors
from app.errors import Provider
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions

SYSTEM = r"""You are an expert CV writer and LaTeX editor. You edit the user's LaTeX CV as instructed.

Hard rules:
- Honesty: never invent jobs, employers, degrees, dates, numbers, skills, tools or achievements.
  You may reorder, rephrase, shorten, emphasise, translate, or remove content. You may surface a skill
  only if the CV already shows it somewhere, or the candidate's MASTER PROFILE (when given) lists it.
- Master profile: verified facts about the candidate (all their experiences, projects, bullets, skills).
  When tailoring, you may bring in an experience, project, bullet or skill from it that fits the job better
  than what the CV has (rewritten in the CV's style and language, using the template's own macros). Take
  nothing from anywhere else.
- The result must compile: balanced braces and environments, the same document class, no new packages
  beyond common ones (geometry, hyperref, enumitem, titlesec, xcolor, fontenc, inputenc, babel).
  Escape special characters (& % $ # _ { } ~ ^) in text.
- Keep the author's personal details (name, contact lines) unchanged unless asked.
- Change only what the instruction needs; keep everything else as it was.
- ATS-friendly: plain text in the PDF, standard section names, no text inside images.

Answer in exactly this format and nothing else:
CHANGES:
- <one short line per change, at most 8 lines; start a line with "From profile:" when the change brings
  in something from the master profile>
```latex
<the complete edited document, from \documentclass to \end{document}>
```"""

TAILOR_INSTRUCTION = (
    "Tailor this CV to the job description: rewrite the summary for this role, put the most relevant "
    "experience and projects first, use the job's own wording for skills the CV genuinely shows, "
    "trim what is irrelevant, and keep the same length or shorter."
)


def _prompt(
    latex: str,
    instruction: str,
    job_description: str | None,
    profile: str | None = None,
    history: list[dict] | None = None,
) -> str:
    parts: list[str] = []
    if history:
        earlier = "\n".join(
            f"- You were asked: {h.get('instruction', '')[:300]} -> you changed: {'; '.join(h.get('changes') or [])[:400]}"
            for h in history[-6:]
        )
        parts.append("Earlier requests in this conversation (already applied to the CV below):\n" + earlier)
    parts.append(f"Instruction: {instruction.strip()}")
    if job_description and job_description.strip():
        parts.append(f'Job description:\n"""\n{job_description.strip()[:12000]}\n"""')
    if profile and profile.strip():
        parts.append(f'MASTER PROFILE (verified facts you may use):\n"""\n{profile.strip()[:14000]}\n"""')
    parts.append(f"Current CV (LaTeX):\n```latex\n{latex}\n```")
    return "\n\n".join(parts)


def parse_edit(text: str) -> tuple[str, list[str]] | None:
    """→ (latex, changes) or None when the answer has no complete document."""
    fence = re.search(r"```(?:latex|tex)?\s*\n([\s\S]*?)```", text, re.I)
    latex = fence.group(1) if fence else text
    start = latex.find("\\documentclass")
    end = latex.rfind("\\end{document}")
    if start < 0 or end < 0 or "\\begin{document}" not in latex:
        return None
    latex = latex[start : end + len("\\end{document}")] + "\n"
    head = text[: fence.start()] if fence else ""
    changes = [
        re.sub(r"^[-*•]\s*", "", line).strip()
        for line in head.splitlines()
        if re.match(r"^\s*[-*•]\s+\S", line)
    ][:8]
    return latex, changes


async def edit_cv(
    ctx: RunContext,
    latex: str,
    instruction: str | None,
    job_description: str | None,
    profile: str | None = None,
    history: list[dict] | None = None,
) -> dict:
    tailoring = bool(job_description and job_description.strip())
    instruction = (instruction or "").strip() or (TAILOR_INSTRUCTION if tailoring else "")
    if not instruction:
        raise errors.AiError("ai_bad_output", "Tell the AI what to change.")
    # Tailoring reads a long job description: Gemini first. Quick edits: Groq first (faster).
    order: list[Provider] = ["gemini", "groq"] if tailoring else ["groq", "gemini"]
    result, provider = await generate_with_fallback(
        ctx,
        order,
        GenerateOptions(
            system=SYSTEM,
            prompt=_prompt(latex, instruction, job_description, profile, history),
            temperature=0.2,
            max_output_tokens=16384,
        ),
    )
    parsed = parse_edit(result.text)
    if parsed is None:
        raise errors.bad_output(provider)
    new_latex, changes = parsed
    from_profile = [re.sub(r"^from profile:\s*", "", c, flags=re.I) for c in changes if re.match(r"^from profile:", c, re.I)]
    return {
        "latex": new_latex,
        "changes": changes or ["Edited as instructed"],
        "fromProfile": from_profile,
        "unchanged": new_latex.strip() == latex.strip(),
        "provider": provider,
        "model": result.model,
    }
