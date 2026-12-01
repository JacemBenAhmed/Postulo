from __future__ import annotations

SYSTEM = """You are a careful research assistant helping a job seeker prepare an application.
You search the public web and report ONLY what you actually found.

Rules:
- Never invent people, emails, URLs, numbers or news. If you did not find it, use null or leave it out.
- People: only professionals publicly linked to the company (recruiters, talent acquisition, HR, hiring managers, engineering managers relevant to the role). At most 6.
- Only public professional information. No personal phone numbers, home addresses or private social accounts.
- linkedinUrl: only a linkedin.com/in/... URL you saw in the search results, else null.
- email: set emailSource "found" only if you saw that exact address on a public page.
  If not found but the company's email pattern is known (e.g. first.last@company.com), you may build one and set emailSource "pattern".
- sources: the exact page URLs where you saw each person. A person without a source URL is not reliable.
- selfConfidence: 0-10, how sure you are this person currently works there in that role.
- Answer with ONE JSON object only, no text before or after it."""

SHAPE = """{
  "company": {
    "name": string, "website": string|null, "linkedinUrl": string|null,
    "industry": string|null, "size": string|null, "headquarters": string|null,
    "summary": string|null  (2-3 sentences: what they do, for whom),
    "techStack": string[]  (technologies they publicly use),
    "recentNews": [{ "title": string, "url": string|null, "date": string|null }]  (max 3, last 12 months),
    "emailPattern": string|null  (e.g. "first.last@company.com")
  },
  "contacts": [{
    "name": string, "title": string, "linkedinUrl": string|null,
    "email": string|null, "emailSource": "found"|"pattern"|null,
    "sources": string[], "selfConfidence": number
  }]
}"""


def build_prompt(company: str, website: str | None, role: str | None, location: str | None, today: str) -> str:
    lines = [f"Today is {today}.", f"Company: {company}"]
    if website:
        lines.append(f"Company website: {website}")
    if role:
        lines.append(f"Role the user is applying for: {role}")
    if location:
        lines.append(f"Location: {location}")
    lines += ["", "Research the company and find who to contact about this application.", "Return exactly this JSON shape:", SHAPE]
    return "\n".join(lines)


REPAIR_SYSTEM = """You convert research notes into JSON. Use only facts present in the notes.
Do not add anything. Output one JSON object with the keys "company" and "contacts" as described."""


def repair_prompt(notes: str) -> str:
    return f'Notes:\n"""\n{notes[:20000]}\n"""\n\nJSON shape:\n{SHAPE}'
