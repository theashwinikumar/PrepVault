"""Private placement contributions. No public list or automatic publication."""
import logging
import re
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.concurrency import run_in_threadpool

from app.database.connection import SessionLocal, get_db
from app.routes.voice_routes import body, quota
from app.services.form_autofill import FormValues, extract_form_fields

router = APIRouter(prefix="/api/feedback", tags=["Placement feedback"])
logger = logging.getLogger(__name__)
ShortText = Annotated[str, Field(max_length=200)]


class Contribution(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    college: ShortText = ""
    email: str = Field(default="", max_length=150)
    branch: ShortText = ""
    studentName: ShortText = ""
    usn: ShortText = ""
    companyName: ShortText = ""
    ctcOffered: ShortText = ""
    experience: str = Field(min_length=1, max_length=12000)

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        value = value.strip()
        if value and not re.fullmatch(r"[^\s@]+@[^\s@]+", value):
            raise ValueError("Invalid email")
        return value

    @field_validator("experience")
    @classmethod
    def meaningful(cls, value):
        if not any(char.isalnum() for char in value):
            raise ValueError("Empty recollection")
        return value


def for_extraction(entry):
    # Exclude structured student fields and redact known identifiers in free text.
    story = entry.experience
    for identifier in (entry.email, entry.usn, entry.studentName):
        if identifier.strip():
            story = re.sub(re.escape(identifier.strip()), "[private]", story, flags=re.I)
    return re.sub(r"\S+@\S+|\b\d[A-Za-z]{2}\d{2}[A-Za-z]{2}\d{3}\b|\b\d{10,}\b",
                  "[private]", story)


def enrich(request, submission_id, story):
    # The original is already committed. Unavailable AI or exhausted quota
    # leaves it in the same private review queue without any inferred fields.
    try:
        with SessionLocal() as db:
            quota(request, db)
        suggestions = FormValues.model_validate(extract_form_fields(story))
        with SessionLocal.begin() as db:
            db.execute(text("""
                UPDATE placement_submissions SET suggestions = :suggestions
                WHERE id = :id AND review_status = 'pending'
            """), {"id": submission_id, "suggestions": suggestions.model_dump_json()})
    except Exception:
        logger.warning("Placement extraction unavailable. Manual review needed.")


def save(db, submission_id, payload):
    try:
        with db.begin():
            created = db.scalar(text("""
                INSERT INTO placement_submissions (id, payload)
                VALUES (:id, :payload) ON CONFLICT (id) DO NOTHING RETURNING id
            """), {"id": submission_id, "payload": payload})
            if not created:
                original = db.scalar(text("SELECT payload FROM placement_submissions WHERE id=:id"),
                                     {"id": submission_id})
                if original != payload:
                    raise HTTPException(409, "Submission key already used.")
        return bool(created)
    except SQLAlchemyError:
        raise HTTPException(503, "Submission storage is unavailable.") from None


@router.post("", status_code=201)
async def submit(request: Request, tasks: BackgroundTasks,
                 idempotency_key: UUID = Header(), db=Depends(get_db)):
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise HTTPException(415, "Expected JSON.")
    try:
        entry = Contribution.model_validate_json(await body(request, 80000))
    except ValueError:
        raise HTTPException(422, "Check your email and experience.") from None
    submission_id = str(idempotency_key)
    created = await run_in_threadpool(save, db, submission_id, entry.model_dump_json())
    if created:
        tasks.add_task(enrich, request, submission_id, for_extraction(entry))
    return {"accepted": True}
