"""Move a CV into another template and adapt it to a target country.

The backend sends the user's LaTeX, an example body of the target template (to show its macros),
the target country's rules (written by Postulo, not guessed by the model) and the section titles in
the target language. The model returns ONLY the document body: the backend puts the template's own,
tested preamble in front of it, so the result always uses the template's macros and compiles."""

from __future__ import annotations

import re

from app import errors
from app.errors import Provider
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions

SYSTEM = r"""You are an expert international recruiter and LaTeX editor. You move a candidate's CV into a
new LaTeX template and adapt it to the conventions of a target country. You follow the country rules
you are given exactly: they are authoritative and override your own habits.

Honesty (absolute):
- Never invent jobs, employers, dates, degrees, numbers, skills, tools, personal data or achievements.
- Keep ALL the real content of the CV: every job, bullet, degree, project, skill, language, certification,
  link. Only remove an item when the country rules say it must not appear ("avoid") or is "discouraged";
  list every removal in CHANGES.
- When the rules say an item is "required" or "expected" and the CV does not have it, add a clearly
  marked placeholder in square brackets, e.g. "[Date of birth]", and list it in CHANGES. Never fill in a value.

Template (strict):
- Output ONLY the document body: no \documentclass, no preamble, no \usepackage, no \begin{document}
  or \end{document}.
- Use only the template's macros, exactly as in the example body: \cvheader{name}{title}{contact}{extra},
  \cvsection{Title}, \cventry{role}{dates}{organisation}{place}, \begin{cvitems} \item ... \end{cvitems},
  \cvitem{label}{text}, \cvtext{paragraph}, \cvproject{name}{description}{tech}, \cvsep, and plain text
  commands (\textbf, \textit, \href, \mbox, \\, \par, \vspace, \small, \footnotesize, \color{muted}).
  Do NOT use any macro, environment or package from the old CV (no \resumeItem, \faIcon, tabular layouts…).
- If the example body uses \begin{paracol}{2} … \switchcolumn … \end{paracol} (sidebar layout), keep that
  structure: contact, skills, languages, interests in the first column; the rest in the second.
- Section titles: exactly the titles given for the target language. Section order: the country's order.
- Dates in the country's date format, using "--" between start and end.
- Escape LaTeX special characters in text: \& \% \$ \# \_ .
- Keep links (\href) and wrap each contact item in \mbox{...}, separated by \cvsep.

Answer in exactly this format and nothing else:
CHANGES:
- <one short line per change, at most 10 lines: removals, placeholders, reordering, translation>
```latex
<the document body>
```"""


def _prompt(data: dict) -> str:
    titles = "\n".join(f"- {k}: {v}" for k, v in data["sectionTitles"].items())
    translate = (
        f"Translate ALL the content into {data['languageName']} (keep names of companies, schools, products and technologies)."
        if data.get("translate")
        else f"Do not translate the content; only the section titles and fixed labels go into {data['languageName']}. "
        "Exception: if the CV content is already in that language, keep it."
    )
    photo = (
        "yes (the template places it itself; do not add \\includegraphics)" if data.get("photo") else "no (do not add one)"
    )
    parts = [
        "COUNTRY RULES (authoritative):\n" + data["countryRules"],
        f"Target CV language: {data['languageName']}. {translate}",
        f"Section titles to use:\n{titles}",
        f"Photo in this template: {photo}.",
    ]
    if data.get("instruction"):
        parts.append(f"Extra instruction from the candidate (follow it unless it breaks the rules above): {data['instruction']}")
    parts.append(f"EXAMPLE BODY of the target template (placeholder content, shows the macros):\n```latex\n{data['templateBody']}\n```")
    if data.get("sourceIsText"):
        parts.append(
            "CANDIDATE'S CURRENT CV, as plain text read from their PDF or Word file (the real content to move; "
            "the text may be out of order or have broken lines from the file's columns: rebuild the structure, "
            "keep every fact):\n\"\"\"\n" + data["latex"] + "\n\"\"\"")
    else:
        parts.append(f"CANDIDATE'S CURRENT CV (the real content to move):\n```latex\n{data['latex']}\n```")
    return "\n\n".join(parts)


def parse_body(text: str) -> tuple[str, list[str]] | None:
    fence = re.search(r"```(?:latex|tex)?\s*\n([\s\S]*?)```", text, re.I)
    body = (fence.group(1) if fence else text).strip()
    # Be lenient if the model sent a whole document anyway.
    if "\\begin{document}" in body:
        body = body.split("\\begin{document}", 1)[1]
    body = body.split("\\end{document}", 1)[0].strip()
    if "\\cvsection" not in body and "\\cventry" not in body:
        return None
    head = text[: fence.start()] if fence else ""
    changes = [
        re.sub(r"^[-*•]\s*", "", line).strip() for line in head.splitlines() if re.match(r"^\s*[-*•]\s+\S", line)
    ][:10]
    return body, changes


async def convert_cv(ctx: RunContext, data: dict) -> dict:
    # Long inputs and a careful job: Gemini first.
    order: list[Provider] = ["gemini", "groq"]
    result, provider = await generate_with_fallback(
        ctx,
        order,
        GenerateOptions(system=SYSTEM, prompt=_prompt(data), temperature=0.15, max_output_tokens=16384),
    )
    parsed = parse_body(result.text)
    if parsed is None:
        raise errors.bad_output(provider)
    body, changes = parsed
    return {"body": body, "changes": changes or ["Moved to the new template"], "provider": provider, "model": result.model}
