import hashlib
import hmac
import os

from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import text
from app.database.connection import get_db
from app.services import voice
from app.services.form_autofill import FormValues, extract_form_fields

router = APIRouter(prefix="/api/voice", tags=["Placement dictation"])


def quota(request: Request, db=Depends(get_db)):
    secret = os.getenv("PLACEMENT_RATE_SECRET")
    if not secret:
        raise HTTPException(503,"Voice service is not configured.")
    peer = request.client.host if request.client else "unknown"
    bucket = hmac.new(secret.encode(),peer.encode(),hashlib.sha256).hexdigest()
    with db.begin():
        db.execute(text("DELETE FROM voice_usage WHERE window_start < now()-interval '1 day'"))
        count = db.scalar(text("""INSERT INTO voice_usage VALUES (:bucket, date_trunc('hour', now()), 1)
            ON CONFLICT(bucket) DO UPDATE SET requests=CASE WHEN voice_usage.window_start=excluded.window_start
            THEN voice_usage.requests+1 ELSE 1 END, window_start=excluded.window_start RETURNING requests"""),{"bucket":bucket})
    if count > int(os.getenv("VOICE_REQUESTS_PER_HOUR","30")):
        raise HTTPException(429,"Voice limit reached. Please type or try again later.")


async def body(request, limit):
    data = bytearray()
    async for chunk in request.stream():
        if len(data)+len(chunk)>limit:
            raise HTTPException(413,"Recording or transcript exceeds the size limit.")
        data.extend(chunk)
    return bytes(data)


@router.get("/limits")
def limits():
    size=min(10000000,max(3244,int(os.getenv("VOICE_MAX_BYTES","4000000"))))
    return {"max_bytes":size,"max_seconds":min(voice.duration_limit(),(size-44)/32000)}


@router.post("/transcribe",response_model=voice.Transcript,dependencies=[Depends(quota)])
async def transcribe(request: Request, db=Depends(get_db)):
    if request.headers.get("content-type","").split(";")[0] != "audio/wav":
        raise HTTPException(415,"Expected a WAV recording.")
    data=await body(request,limits()["max_bytes"])
    duration=voice.validate_audio(data)
    hints=await run_in_threadpool(voice.vocabulary,db)
    db.rollback()
    return await run_in_threadpool(voice.transcribe,data,duration,hints)


class RefineRequest(BaseModel):
    transcript: str = Field(min_length=1,max_length=12000)


@router.post("/refine",response_model=voice.Cleaned,dependencies=[Depends(quota)])
async def refine(request: Request):
    try:
        value=RefineRequest.model_validate_json(await body(request,64000))
    except ValidationError:
        raise HTTPException(422,"Enter a valid transcript.")
    return await run_in_threadpool(voice.refine,value.transcript)


@router.post("/autofill", response_model=FormValues, dependencies=[Depends(quota)])
async def autofill(request: Request):
    try:
        value = RefineRequest.model_validate_json(await body(request, 64000))
        if not value.transcript.strip():
            raise ValueError("Empty narrative")
    except ValueError:
        raise HTTPException(422, "Enter a placement experience first.")
    return await run_in_threadpool(extract_form_fields, value.transcript)
