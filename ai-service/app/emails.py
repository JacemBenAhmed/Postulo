"""Application emails that sound like a person wrote them.

How: a strict brief (specific facts from the CV that match the job, short, no filler), the user's
own example email as a style model, then an automatic check for the phrases that make an email
sound machine-written. If any slipped through, the model rewrites once with the list of offenders.
"""

from __future__ import annotations

import re
from typing import Any

from app import errors
from app.errors import Provider
from app.json_extract import extract_json
from app.providers import RunContext, generate_with_fallback
from app.providers.base import GenerateOptions
from app.text import latex_to_text

# Phrases that make an email read as generic or AI-written. Checked case-insensitively.
CLICHES = {
    "en": [
        "i hope this email finds you well", "i hope this message finds you", "i am writing to express",
        "i'm writing to express", "express my interest", "i am excited", "i'm excited", "thrilled",
        "passionate", "passion for", "leverage", "synergy", "dynamic team", "fast-paced", "i am confident that",
        "perfect fit", "ideal candidate", "at your earliest convenience", "delve", "tapestry", "unique opportunity",
        "dear sir or madam", "to whom it may concern", "aligns perfectly", "align perfectly", "moreover",
        "furthermore", "in today's", "i would like to take this opportunity", "esteemed", "hit the ground running",
    ],
    "fr": [
        "je me permets", "vif intérêt", "grand intérêt", "passionné", "passionnée", "dynamique et motivé",
        "motivé et dynamique", "motivée et dynamique", "n'hésitez pas", "pour tout complément d'information",
        "c'est avec enthousiasme", "c'est avec un grand", "madame, monsieur", "véritable atout",
        "en parfaite adéquation", "relever de nouveaux défis", "je suis convaincu", "je suis convaincue",
        "de plus,", "par ailleurs,", "en outre", "force de proposition", "rigoureux et autonome",
    ],
}

LENGTH = {
    "application": "90 to 150 words",
    "follow_up": "45 to 80 words",
    "thank_you": "60 to 110 words",
    "networking": "60 to 110 words",
    "referral": "70 to 120 words",
    "spontaneous": "100 to 160 words",
    "accept_offer": "50 to 100 words",
    "decline_offer": "50 to 90 words",
    "withdraw": "40 to 80 words",
}

KIND_BRIEF = {
    "application": (
        "A first application email, sent with the CV attached. Open with the role and one concrete link between "
        "what the job needs and something the candidate actually did (a result, a project, a number from the CV). "
        "Then one or two proof points from the CV that match the job's must-haves. Close with a simple next step "
        "(a short call, or that the CV is attached). No list, no bold."
    ),
    "follow_up": (
        "A polite follow-up on an application sent earlier, with no answer yet. Mention the role and when it was sent "
        "(if known), add ONE short new element (a relevant result or availability), and ask a simple question about "
        "next steps. Not pushy."
    ),
    "thank_you": (
        "A thank-you email after an interview. Thank them for their time, refer to one specific topic of the "
        "conversation (use the instructions if they give it; otherwise stay general without inventing), restate in "
        "one sentence why the candidate fits, and say they look forward to the next step."
    ),
    "networking": (
        "A short cold message to someone who works at the company (a recruiter, an engineer, a manager), "
        "usually sent on LinkedIn or by email. Not an application: ask for 15 minutes of their time or one "
        "piece of advice about the team/role. One line on who the candidate is, one concrete reason for "
        "contacting THIS person, one easy question. No CV attached, no pressure."
    ),
    "referral": (
        "Asking a contact who works at the company to refer the candidate for the role. Remind how they "
        "know each other (from the instructions, else stay neutral), name the role, give the 1-2 strongest "
        "matching facts so the contact can forward the message as-is, and make saying no easy."
    ),
    "spontaneous": (
        "An unsolicited application (no job ad): why THIS company (something concrete about it, from the "
        "instructions or job description if given; otherwise stay general without inventing), what the "
        "candidate brings with 1-2 proof points from the CV, and the kind of role they are open to. "
        "Ask for a short call. CV attached."
    ),
    "accept_offer": (
        "Accepting a job offer. Thank them, confirm acceptance of the role, restate the key terms only if "
        "the instructions give them (start date, salary), ask what the next steps are (contract, onboarding)."
    ),
    "decline_offer": (
        "Declining a job offer politely and briefly. Thank them for the offer and their time, decline "
        "clearly without a long justification (one short honest reason if the instructions give one), "
        "and keep the door open for the future."
    ),
    "withdraw": (
        "Withdrawing from a recruitment process. Thank them, say clearly that the candidate withdraws "
        "their application, one short reason only if the instructions give one, and keep good terms."
    ),
}

STYLE = {
    "fr": (
        "Write in French. Use 'vous'. Greeting: 'Bonjour {first name or Madame/Monsieur + last name},' when a "
        "recipient is known, otherwise 'Bonjour,'. Sign-off: 'Bien cordialement,' or 'Cordialement,'. French "
        "typography: a space before ':' and '?' is fine. Subject: short, e.g. 'Candidature – <poste> – <Prénom Nom>'."
    ),
    "en": (
        "Write in English. Greeting: 'Hi {first name},' when known, otherwise 'Hello,'. Sign-off: 'Best regards,' "
        "or 'Kind regards,'. Subject: short and specific, e.g. '<Role> application – <Full name>'."
    ),
}

SYSTEM = """You write job-search emails for a real person, in their voice. Sound like a competent human
who respects the reader's time: plain words, specific facts, varied sentence length, no filler.

Hard rules:
- Use only facts from the candidate's CV and profile. Never invent experience, numbers, names or events.
- Pick the 1-2 CV facts that best match THIS job; do not summarise the whole CV.
- No clichés or empty adjectives (motivated, passionate, dynamic, rigorous…). Show, don't claim.
- No em dashes (—), no exclamation marks, no emojis, no bullet lists, no markdown.
- Short paragraphs (1-3 sentences). Body length: {length}.
- If an EXAMPLE email from the candidate is given: copy its tone, formality, greeting, sign-off, paragraph
  rhythm and typical length. Do not copy its facts or company names.
- End the body with the sign-off line, then the signature exactly as given.
{style}

Answer with ONE JSON object: {{"subject": string, "body": string}} (body uses \\n for new lines)."""


def _signature(c: dict[str, Any]) -> str:
    if c.get("signature"):
        return str(c["signature"]).strip()
    lines = [c.get("name"), c.get("headline"), c.get("phone"), c.get("linkedin")]
    return "\n".join(str(x).strip() for x in lines if x)


def find_cliches(text: str, language: str) -> list[str]:
    low = text.lower().replace("’", "'")
    found = [p for p in CLICHES.get(language, []) if p in low]
    if "—" in text:
        found.append("— (em dash)")
    if "!" in text:
        found.append("! (exclamation mark)")
    return found


def tidy(text: str) -> str:
    """Last deterministic pass: no em dashes, no trailing spaces, at most one blank line in a row."""
    text = text.replace(" — ", ", ").replace("—", "-").replace("\r\n", "\n")
    text = re.sub(r"[ \t]+\n", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def _prompt(data: dict[str, Any]) -> str:
    c = data["candidate"]
    parts = [
        f"Email type: {data['kind']}",
        f"Company: {data['company']}",
        f"Role: {data['role']}",
    ]
    if data.get("recipientName"):
        parts.append(f"Recipient: {data['recipientName']}")
    if data.get("appliedAt"):
        parts.append(f"Application sent on: {data['appliedAt']}")
    if data.get("instructions"):
        parts.append(f"Candidate's instructions (follow them): {data['instructions']}")
    parts.append(f"Candidate: {c.get('name')}" + (f", {c['headline']}" if c.get("headline") else ""))
    parts.append(f"Signature to use exactly:\n{_signature(c)}")
    if data.get("jobDescription"):
        parts.append(f'Job description:\n"""\n{data["jobDescription"][:8000]}\n"""')
    if data.get("cvLatex"):
        parts.append(f'Candidate CV (plain text):\n"""\n{latex_to_text(data["cvLatex"])}\n"""')
    else:
        parts.append("No CV available: stay general about experience and invent nothing.")
    if data.get("example"):
        parts.append(f'EXAMPLE email written by the candidate (style model only):\n"""\n{data["example"][:4000]}\n"""')
    return "\n\n".join(parts)


def _parse(text: str, provider: Provider) -> tuple[str, str]:
    data = extract_json(text)
    if not isinstance(data, dict) or not isinstance(data.get("body"), str) or not data["body"].strip():
        raise errors.bad_output(provider)
    subject = str(data.get("subject") or "").strip().strip('"')
    return subject, data["body"]


async def generate_email(ctx: RunContext, data: dict[str, Any]) -> dict:
    language = data["language"]
    system = SYSTEM.format(length=LENGTH[data["kind"]], style=STYLE[language]) + "\n\nWhat to write: " + KIND_BRIEF[data["kind"]]
    # Writing quality first: Gemini, then Groq.
    order: list[Provider] = ["gemini", "groq"]
    opts = GenerateOptions(system=system, prompt=_prompt(data), json=True, temperature=0.6, max_output_tokens=4096)
    result, provider = await generate_with_fallback(ctx, order, opts)
    subject, body = _parse(result.text, provider)

    offenders = find_cliches(subject + "\n" + body, language)
    if offenders:
        # One rewrite with the exact phrases to remove; same provider, so the voice stays consistent.
        retry = GenerateOptions(
            system=system,
            prompt=_prompt(data)
            + "\n\nYour previous draft:\n"
            + body
            + "\n\nRewrite it without these phrases or characters, keeping the facts: "
            + "; ".join(offenders),
            json=True,
            temperature=0.5,
            max_output_tokens=4096,
        )
        try:
            r2, p2 = await generate_with_fallback(ctx, [provider], retry)
            subject, body = _parse(r2.text, p2)
        except errors.AiError:
            pass  # keep the first draft; tidy() still removes the dashes

    return {"subject": tidy(subject)[:200], "body": tidy(body), "provider": provider, "model": result.model}
