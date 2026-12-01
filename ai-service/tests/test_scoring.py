from app.json_extract import extract_json
from app.research.parse import RawContact, parse_research
from app.research.scoring import host_of, on_domain, score_contact

DOMAIN = "northwind.io"


def contact(**kw) -> RawContact:
    return RawContact(name="Jane Doe", title="Talent Acquisition Lead", **kw)


def test_no_source_is_capped_at_2():
    assert score_contact(contact(self_confidence=10), DOMAIN, True).confidence <= 2


def test_well_sourced_contact_scores_10():
    s = score_contact(
        contact(
            linkedin_url="https://www.linkedin.com/in/jane-doe",
            email="jane.doe@northwind.io",
            email_source="found",
            sources=["https://northwind.io/team", "https://de.linkedin.com/in/Jane-Doe/"],
            self_confidence=9,
        ),
        DOMAIN,
        True,
    )
    assert s.confidence == 10


def test_pattern_email_is_capped_at_6():
    s = score_contact(
        contact(
            email="jane.doe@northwind.io",
            email_source="pattern",
            sources=["https://northwind.io/team", "https://news.example.com/a"],
            self_confidence=9,
        ),
        DOMAIN,
        True,
    )
    assert s.confidence <= 6
    assert s.email_source == "pattern"


def test_wrong_domain_and_no_mail_server_are_penalised():
    s = score_contact(
        contact(email="jane@gmail.com", email_source="found", sources=["https://northwind.io/team"]),
        DOMAIN,
        False,
    )
    assert s.confidence <= 3
    assert any(r["delta"] == -2 for r in s.reasons)


def test_malformed_email_and_company_linkedin_are_dropped():
    s = score_contact(
        contact(email="not-an-email", linkedin_url="https://linkedin.com/company/northwind", sources=["https://a.com/x"]),
        DOMAIN,
        True,
    )
    assert s.email is None and s.linkedin_url is None


def test_helpers():
    assert host_of("https://www.Northwind.io/careers") == "northwind.io"
    assert host_of("northwind.io") == "northwind.io"
    assert host_of("") is None
    assert on_domain("jobs.northwind.io", DOMAIN)
    assert not on_domain("northwind.io.evil.com", DOMAIN)


def test_extract_json_variants():
    assert extract_json('```json\n{"a":1}\n```') == {"a": 1}
    assert extract_json('Here: {"a": {"b": "}"}} thanks') == {"a": {"b": "}"}}
    assert extract_json('{"a":[1,2,],}') == {"a": [1, 2]}
    assert extract_json("no json here") is None


def test_parse_research_drops_broken_contacts():
    raw = parse_research({"company": {"name": "N"}, "contacts": [{"name": "A", "sources": ["x"]}, {"title": "no name"}, 5]})
    assert raw is not None
    assert [c.name for c in raw.contacts] == ["A"]
