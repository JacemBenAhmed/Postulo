"""Lenient reading of the model's JSON: models drift, so every field has a safe fallback and
broken contacts are dropped instead of failing the whole run."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


def _str(v: Any) -> str | None:
    if isinstance(v, str) and v.strip():
        return v.strip()
    return None


def _str_list(v: Any) -> list[str]:
    if not isinstance(v, list):
        return []
    return [s.strip() for s in v if isinstance(s, str) and s.strip()]


@dataclass
class RawContact:
    name: str
    title: str = ""
    linkedin_url: str | None = None
    email: str | None = None
    email_source: str | None = None  # "found" | "pattern" | None
    sources: list[str] = field(default_factory=list)
    self_confidence: float | None = None


@dataclass
class RawCompany:
    name: str | None = None
    website: str | None = None
    linkedin_url: str | None = None
    industry: str | None = None
    size: str | None = None
    headquarters: str | None = None
    summary: str | None = None
    tech_stack: list[str] = field(default_factory=list)
    recent_news: list[dict] = field(default_factory=list)
    email_pattern: str | None = None


@dataclass
class RawResearch:
    company: RawCompany
    contacts: list[RawContact]


def _contact(c: Any) -> RawContact | None:
    if not isinstance(c, dict):
        return None
    name = _str(c.get("name"))
    if not name:
        return None
    conf = c.get("selfConfidence")
    try:
        conf_f = float(conf) if conf is not None else None
        if conf_f is not None and not 0 <= conf_f <= 10:
            conf_f = None
    except (TypeError, ValueError):
        conf_f = None
    src = c.get("emailSource")
    return RawContact(
        name=name,
        title=_str(c.get("title")) or "",
        linkedin_url=_str(c.get("linkedinUrl")),
        email=_str(c.get("email")),
        email_source=src if src in ("found", "pattern") else None,
        sources=_str_list(c.get("sources")),
        self_confidence=conf_f,
    )


def parse_research(data: Any) -> RawResearch | None:
    if not isinstance(data, dict):
        return None
    co = data.get("company") if isinstance(data.get("company"), dict) else {}
    news = []
    for n in co.get("recentNews") or []:
        if isinstance(n, dict) and _str(n.get("title")):
            news.append({"title": _str(n.get("title")), "url": _str(n.get("url")), "date": _str(n.get("date"))})
    company = RawCompany(
        name=_str(co.get("name")),
        website=_str(co.get("website")),
        linkedin_url=_str(co.get("linkedinUrl")),
        industry=_str(co.get("industry")),
        size=_str(co.get("size")),
        headquarters=_str(co.get("headquarters")),
        summary=_str(co.get("summary")),
        tech_stack=_str_list(co.get("techStack"))[:20],
        recent_news=news[:3],
        email_pattern=_str(co.get("emailPattern")),
    )
    contacts = [c for c in (_contact(x) for x in (data.get("contacts") or [])) if c]
    return RawResearch(company=company, contacts=contacts)
