"""Postulo ai-service: every AI feature, behind a small HTTP API that only the backend calls.

Run:  .venv/Scripts/python -m uvicorn app.main:app --port 8000   (or `npm run dev` from the repo root)
Docs: http://127.0.0.1:8000/docs
"""

from __future__ import annotations

import hmac
import logging
from dataclasses import asdict

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import errors
from app.config import settings
from app.cv.convert import convert_cv
from app.cv.review import review_cv
from app.cv.service import edit_cv
from app.emails import generate_email
from app.errors import AiError
from app.interview import interview_prep, mock_interview
from app.letters import generate_letter
from app.jobs import analyze_job
from app.profile import extract_profile
from app.providers import PROVIDERS, KeyEvent, RunContext
from app.research.service import research_company
from app.schemas import (
    CvConvertRequest,
    CvEditRequest,
    CvReviewRequest,
    EmailRequest,
    InterviewRequest,
    JobAnalyzeRequest,
    LetterRequest,
    MockInterviewRequest,
    ProfileExtractRequest,
    ResearchRequest,
    TestKeyRequest,
)

VERSION = "0.4.0"
log = logging.getLogger("ai-service")

app = FastAPI(
    title="Postulo ai-service",
    version=VERSION,
    description="AI features for Postulo. Called by the backend only, with the current user's keys.",
)


# --------------------------------------------------------------------------- auth
def require_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    """Only the backend may call this service: it sends the shared token in X-Internal-Token."""
    expected = settings.internal_token()
    if not expected:
        raise HTTPException(503, "AI_SERVICE_TOKEN is not set (required in production).")
    if not x_internal_token or not hmac.compare_digest(x_internal_token, expected):
        raise HTTPException(401, "Missing or wrong X-Internal-Token.")


# --------------------------------------------------------------------------- errors
def _events(request: Request) -> list[dict]:
    return [asdict(e) for e in getattr(request.state, "key_events", [])]


@app.exception_handler(AiError)
async def ai_error_handler(request: Request, exc: AiError) -> JSONResponse:
    log.warning("AI call failed: %s (%s)", exc.code, exc.provider)
    return JSONResponse(
        status_code=errors.HTTP_STATUS.get(exc.code, 502),
        content={"error": exc.to_body(), "keyEvents": _events(request)},
    )


@app.exception_handler(HTTPException)
async def http_error_handler(_: Request, exc: HTTPException) -> JSONResponse:
    code = {401: "unauthorized", 404: "not_found", 503: "ai_service_down"}.get(exc.status_code, "internal")
    return JSONResponse(status_code=exc.status_code, content={"error": {"code": code, "message": str(exc.detail)}})


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", [])[1:])
    return JSONResponse(
        status_code=400,
        content={"error": {"code": "validation", "message": f"{field}: {first.get('msg', 'invalid')}"}},
    )


def run_context(request: Request, keys: dict[str, str]) -> RunContext:
    ctx = RunContext(keys=keys)
    request.state.key_events = ctx.events  # so the error handler can report them too
    return ctx


# --------------------------------------------------------------------------- routes
@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "service": "ai-service", "version": VERSION}


@app.post("/v1/keys/test", dependencies=[Depends(require_internal_token)])
async def test_key(body: TestKeyRequest) -> dict:
    """Cheap call proving the key works. Invalid → error 424; limited → a status to store."""
    try:
        await PROVIDERS[body.provider].test_key(body.key)
        return {"status": "valid", "message": None}
    except AiError as err:
        if err.code == "ai_invalid_key":
            raise
        if err.key_status:
            return {"status": err.key_status, "message": err.message}
        return {"status": "unchecked", "message": f"Saved, but not verified yet: {err.message}"}


@app.post("/v1/research", dependencies=[Depends(require_internal_token)])
async def research(body: ResearchRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await research_company(ctx, body.company, body.website or None, body.role or None, body.location or None)
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/cv/edit", dependencies=[Depends(require_internal_token)])
async def cv_edit(body: CvEditRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    history = [h.model_dump() for h in body.history]
    result = await edit_cv(ctx, body.latex, body.instruction, body.job_description, body.profile, history)
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/cv/convert", dependencies=[Depends(require_internal_token)])
async def cv_convert(body: CvConvertRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await convert_cv(ctx, body.model_dump(by_alias=True, exclude={"keys"}))
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/cv/review", dependencies=[Depends(require_internal_token)])
async def cv_review(body: CvReviewRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await review_cv(ctx, body.model_dump(by_alias=True, exclude={"keys"}))
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/interview/prep", dependencies=[Depends(require_internal_token)])
async def interview(body: InterviewRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await interview_prep(ctx, body.model_dump(by_alias=True, exclude={"keys"}))
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/job/analyze", dependencies=[Depends(require_internal_token)])
async def job_analyze(body: JobAnalyzeRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await analyze_job(ctx, body.job_description)
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/email/generate", dependencies=[Depends(require_internal_token)])
async def email_generate(body: EmailRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    data = body.model_dump(by_alias=True, exclude={"keys"})
    result = await generate_email(ctx, data)
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/profile/extract", dependencies=[Depends(require_internal_token)])
async def profile_extract(body: ProfileExtractRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await extract_profile(ctx, body.latex, body.text)
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/letter/generate", dependencies=[Depends(require_internal_token)])
async def letter_generate(body: LetterRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await generate_letter(ctx, body.model_dump(by_alias=True, exclude={"keys"}))
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


@app.post("/v1/interview/mock", dependencies=[Depends(require_internal_token)])
async def interview_mock(body: MockInterviewRequest, request: Request) -> dict:
    ctx = run_context(request, body.keys.as_dict())
    result = await mock_interview(ctx, body.model_dump(by_alias=True, exclude={"keys"}))
    return {"result": result, "keyEvents": [asdict(e) for e in ctx.events]}


__all__ = ["app", "KeyEvent"]
