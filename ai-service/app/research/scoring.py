"""0-10 confidence per contact, built from checks Postulo can verify itself, not only the
model's opinion. Every point comes with a reason the user can read."""

from __future__ import annotations

import asyncio
import re
from dataclasses import dataclass, field
from urllib.parse import urlparse

import dns.asyncresolver
import dns.exception
import dns.resolver

from app.research.parse import RawContact


def host_of(url: str | None) -> str | None:
    if not url:
        return None
    try:
        u = urlparse(url if re.match(r"^https?://", url, re.I) else f"https://{url}")
        host = (u.hostname or "").lower()
        return re.sub(r"^www\.", "", host) or None
    except ValueError:
        return None


def on_domain(host: str | None, domain: str | None) -> bool:
    """True when `host` is `domain` or one of its subdomains."""
    return bool(host and domain and (host == domain or host.endswith("." + domain)))


_LINKEDIN_PROFILE = re.compile(r"^https?://([a-z]{2,3}\.)?linkedin\.com/in/[^/?#\s]+", re.I)
_EMAIL = re.compile(r"^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$", re.I)
_HTTP_URL = re.compile(r"^https?://\S+\.\S+", re.I)


def is_linkedin_profile(url: str | None) -> bool:
    return bool(url and _LINKEDIN_PROFILE.match(url))


def linkedin_slug(url: str) -> str | None:
    m = re.search(r"linkedin\.com/in/([^/?#\s]+)", url, re.I)
    return m.group(1).lower() if m else None


def is_email(v: str | None) -> bool:
    return bool(v and _EMAIL.match(v))


def email_domain(v: str) -> str | None:
    return v.split("@")[1].lower() if "@" in v else None


async def domain_accepts_mail(domain: str | None) -> bool | None:
    """Does the domain accept email (MX records)? None = could not tell (offline, DNS error)."""
    if not domain:
        return None
    try:
        answer = await asyncio.wait_for(dns.asyncresolver.resolve(domain, "MX"), timeout=4)
        return len(answer) > 0
    except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
        return False
    except (dns.exception.DNSException, asyncio.TimeoutError, OSError):
        return None


@dataclass
class ScoredContact:
    linkedin_url: str | None
    email: str | None
    email_source: str | None
    sources: list[str]
    confidence: int
    reasons: list[dict] = field(default_factory=list)  # {"delta": int, "text": str}


def score_contact(c: RawContact, company_domain: str | None, accepts_mail: bool | None) -> ScoredContact:
    reasons: list[dict] = []
    caps: list[int] = []

    def add(delta: int, text: str) -> None:
        reasons.append({"delta": delta, "text": text})

    sources = list(dict.fromkeys(s for s in c.sources if _HTTP_URL.match(s)))

    # 1. Evidence this person exists at this company
    if not sources:
        add(0, "No source page backs this person — treat as unverified")
        caps.append(2)
    else:
        add(3, f"Found on {len(sources)} public page{'s' if len(sources) > 1 else ''}")
        domains = {h for h in (host_of(s) for s in sources) if h}
        if len(domains) >= 2:
            add(1, f"Confirmed by {len(domains)} different sites")
        if any(on_domain(host_of(s), company_domain) for s in sources):
            add(2, "Listed on the company's own website")

    # 2. LinkedIn profile
    linkedin = c.linkedin_url if is_linkedin_profile(c.linkedin_url) else None
    if c.linkedin_url and not linkedin:
        add(0, "LinkedIn link was not a profile URL and was removed")
    if linkedin:
        slug = linkedin_slug(linkedin)
        if any(linkedin_slug(s) == slug for s in sources):
            add(2, "LinkedIn profile seen in the search results")
        else:
            add(-1, "LinkedIn link not among the sources — open it to verify")

    # 3. Email
    email = c.email.lower() if c.email else None
    email_source = c.email_source
    if email and not is_email(email):
        add(0, "Email was malformed and was removed")
        email, email_source = None, None
    if email:
        same_domain = on_domain(email_domain(email), company_domain)
        if email_source == "found" and same_domain:
            add(2, "Email seen on a public page, on the company's domain")
        elif email_source == "found":
            add(0, "Email seen on a public page")
        else:
            email_source = "pattern"
            add(0, "Email guessed from the company's format — verify before sending")
            caps.append(6)
        if company_domain and not same_domain:
            add(-2, "Email domain differs from the company's domain")
        if accepts_mail is False:
            add(-3, "The email domain has no mail server (no MX record)")
            caps.append(3)
        elif accepts_mail is True and same_domain:
            add(0, "Company domain accepts email (MX record found)")

    # 4. The model's own confidence nudges, never decides
    if c.self_confidence is not None:
        sc = round(c.self_confidence)
        if sc >= 8:
            add(1, f"AI rated the match {sc}/10")
        elif sc <= 3:
            add(-1, f"AI rated the match only {sc}/10")

    raw = sum(r["delta"] for r in reasons)
    cap = min(caps) if caps else 10
    confidence = max(0, min(cap, 10, round(raw)))
    return ScoredContact(
        linkedin_url=linkedin,
        email=email,
        email_source=email_source if email else None,
        sources=sources,
        confidence=confidence,
        reasons=reasons,
    )
