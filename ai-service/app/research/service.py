"""Company & recruiter research: web search → lenient parse → own checks → 0-10 score."""

from __future__ import annotations

import re
from datetime import date

from app import errors
from app.errors import Provider
from app.json_extract import extract_json
from app.providers import PROVIDERS, RunContext, generate_with_fallback
from app.providers.base import GenerateOptions
from app.research import prompt
from app.research.parse import RawResearch, parse_research
from app.research.scoring import domain_accepts_mail, host_of, score_contact

# Gemini first (Google Search grounding), Groq compound (built-in web search) as fallback.
ORDER: list[Provider] = ["gemini", "groq"]


async def research_company(
    ctx: RunContext, company: str, website: str | None, role: str | None, location: str | None
) -> dict:
    today = date.today().isoformat()
    result, provider = await generate_with_fallback(
        ctx,
        ORDER,
        GenerateOptions(
            system=prompt.SYSTEM,
            prompt=prompt.build_prompt(company, website, role, location, today),
            web_search=True,
            temperature=0.2,
        ),
    )

    raw: RawResearch | None = parse_research(extract_json(result.text))
    if raw is None:
        # One cheap repair pass on the same provider, without web search: reformat only.
        repaired = await PROVIDERS[provider].generate(
            ctx.keys[provider],
            GenerateOptions(system=prompt.REPAIR_SYSTEM, prompt=prompt.repair_prompt(result.text), json=True, temperature=0),
        )
        raw = parse_research(extract_json(repaired.text))
        if raw is None:
            raise errors.bad_output(provider)

    site = website or raw.company.website
    domain = host_of(site)
    accepts_mail = await domain_accepts_mail(domain)

    seen: set[str] = set()
    contacts = []
    for c in raw.contacts:
        key = c.name.lower()
        if key in seen:
            continue
        seen.add(key)
        s = score_contact(c, domain, accepts_mail)
        contacts.append(
            {
                "name": c.name,
                "title": c.title,
                "linkedinUrl": s.linkedin_url,
                "email": s.email,
                "emailSource": s.email_source,
                "confidence": s.confidence,
                "reasons": s.reasons,
                "sources": s.sources,
            }
        )
        if len(contacts) == 8:
            break
    contacts.sort(key=lambda x: x["confidence"], reverse=True)

    # All sources: provider-reported + cited by contacts, deduplicated by URL.
    sources: dict[str, dict] = {s.url: {"title": s.title, "url": s.url} for s in result.sources}
    for c in contacts:
        for url in c["sources"]:
            sources.setdefault(url, {"title": host_of(url) or url, "url": url})

    li = raw.company.linkedin_url
    return {
        "company": {
            "name": raw.company.name or company,
            "website": site,
            "domain": domain,
            "linkedinUrl": li if li and re.search(r"linkedin\.com/company/", li, re.I) else None,
            "industry": raw.company.industry,
            "size": raw.company.size,
            "headquarters": raw.company.headquarters,
            "summary": raw.company.summary,
            "techStack": raw.company.tech_stack,
            "recentNews": raw.company.recent_news,
            "emailPattern": raw.company.email_pattern,
            "domainAcceptsMail": accepts_mail,
        },
        "contacts": contacts,
        "sources": list(sources.values())[:30],
        "provider": provider,
        "model": result.model,
    }
