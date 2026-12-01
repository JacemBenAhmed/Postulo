"""Request bodies. JSON uses camelCase (like the rest of Postulo); Python uses snake_case."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, str_strip_whitespace=True)


class UserKeys(CamelModel):
    """The current user's decrypted keys, sent by the backend for this request only."""

    groq: str | None = None
    gemini: str | None = None

    def as_dict(self) -> dict[str, str]:
        return {k: v for k, v in (("groq", self.groq), ("gemini", self.gemini)) if v}


class TestKeyRequest(CamelModel):
    provider: Literal["groq", "gemini"]
    key: str = Field(min_length=10, max_length=400)


class ResearchRequest(CamelModel):
    keys: UserKeys
    company: str = Field(min_length=1, max_length=120)
    website: str | None = Field(default=None, max_length=200)
    role: str | None = Field(default=None, max_length=160)
    location: str | None = Field(default=None, max_length=120)


class EditTurn(CamelModel):
    instruction: str = Field(default="", max_length=2_000)
    changes: list[str] = Field(default_factory=list, max_length=10)


class CvEditRequest(CamelModel):
    keys: UserKeys
    latex: str = Field(min_length=20, max_length=60_000)
    instruction: str | None = Field(default=None, max_length=2_000)
    job_description: str | None = Field(default=None, max_length=20_000)
    profile: str | None = Field(default=None, max_length=20_000)
    history: list[EditTurn] = Field(default_factory=list, max_length=10)


class JobAnalyzeRequest(CamelModel):
    keys: UserKeys
    job_description: str = Field(min_length=40, max_length=30_000)


class Candidate(CamelModel):
    name: str = Field(min_length=1, max_length=120)
    email: str | None = None
    phone: str | None = None
    headline: str | None = None
    linkedin: str | None = None
    signature: str | None = Field(default=None, max_length=600)


class EmailRequest(CamelModel):
    keys: UserKeys
    kind: Literal[
        "application", "follow_up", "thank_you", "networking", "referral", "spontaneous", "accept_offer", "decline_offer", "withdraw"
    ] = "application"
    language: Literal["fr", "en"]
    company: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=160)
    job_description: str | None = Field(default=None, max_length=30_000)
    recipient_name: str | None = Field(default=None, max_length=120)
    cv_latex: str | None = Field(default=None, max_length=200_000)
    candidate: Candidate
    example: str | None = Field(default=None, max_length=6000)
    instructions: str | None = Field(default=None, max_length=1000)
    applied_at: str | None = None


class CvConvertRequest(CamelModel):
    keys: UserKeys
    latex: str = Field(min_length=20, max_length=60_000)
    template_body: str = Field(min_length=20, max_length=30_000)
    country_rules: str = Field(min_length=20, max_length=10_000)
    section_titles: dict[str, str]
    language_name: str = Field(min_length=2, max_length=40)
    translate: bool = False
    photo: bool = False
    instruction: str | None = Field(default=None, max_length=1000)
    # The CV is plain text read from a PDF / Word file, not LaTeX.
    source_is_text: bool = False


class CvReviewRequest(CamelModel):
    keys: UserKeys
    latex: str = Field(min_length=20, max_length=60_000)
    country_rules: str = Field(min_length=20, max_length=10_000)
    job_description: str | None = Field(default=None, max_length=20_000)
    language: Literal["fr", "en"] = "en"


class InterviewRequest(CamelModel):
    keys: UserKeys
    company: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=160)
    job_description: str | None = Field(default=None, max_length=30_000)
    cv_latex: str | None = Field(default=None, max_length=200_000)
    notes: str | None = Field(default=None, max_length=10_000)
    language: Literal["fr", "en"] = "en"


class ProfileExtractRequest(CamelModel):
    keys: UserKeys
    latex: str | None = Field(default=None, max_length=200_000)
    text: str | None = Field(default=None, max_length=60_000)


class LetterRequest(CamelModel):
    keys: UserKeys
    company: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=160)
    job_description: str | None = Field(default=None, max_length=30_000)
    cv_text: str | None = Field(default=None, max_length=20_000)
    profile: str | None = Field(default=None, max_length=20_000)
    candidate_name: str = Field(min_length=1, max_length=120)
    recipient_name: str | None = Field(default=None, max_length=120)
    language_name: str = Field(min_length=2, max_length=40)
    country_rules: str = Field(min_length=10, max_length=10_000)
    instructions: str | None = Field(default=None, max_length=1000)


class MockTurnInput(CamelModel):
    question: str = Field(max_length=1000)
    answer: str = Field(default="", max_length=6000)


class MockInterviewRequest(CamelModel):
    keys: UserKeys
    company: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=160)
    job_description: str | None = Field(default=None, max_length=30_000)
    cv_latex: str | None = Field(default=None, max_length=200_000)
    profile: str | None = Field(default=None, max_length=20_000)
    history: list[MockTurnInput] = Field(default_factory=list, max_length=12)
    finish: bool = False
    language: Literal["fr", "en"] = "en"
