"""Private, read-only placement review for the admin workspace."""
from secrets import compare_digest

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import JSON, String, column, func, or_, select, table, type_coerce

from app.core.config import settings
from app.database.connection import get_db
from app.routes.feedback_routes import Contribution

router = APIRouter(prefix="/api/admin/experiences", tags=["Private experiences"])
bearer = HTTPBearer(auto_error=False)
submissions = table("placement_submissions", column("id"), column("created_at"),
                    column("review_status"), column("payload", String))


def check_access(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    secret = settings.EXPERIENCES_ADMIN_KEY
    key = secret.get_secret_value() if secret else ""
    if len(key) < 32 or not key.isascii() or not key.isprintable() or " " in key:
        raise HTTPException(503, "Experience access is not configured.")
    if not credentials or not compare_digest(credentials.credentials.encode(), key.encode()):
        raise HTTPException(401, "Incorrect experience access key.",
                            headers={"WWW-Authenticate": "Bearer", "Cache-Control": "no-store"})


class InboxQuery(BaseModel):
    search: str = Field(default="", max_length=120)
    page: int = Field(default=1, ge=1, le=10000000)


# Use a POST body to keep search terms (including student names) out of URL logs.
@router.post("/list", dependencies=[Depends(check_access)])
def list_experiences(query: InboxQuery, response: Response, db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Vary"] = "Authorization"
    size = 20
    c = submissions.c
    rows = select(submissions)
    term = query.search.strip()
    if term:
        # The migration stores JSON as text. SQLite tests use JSON_EXTRACT.
        data = (type_coerce(c.payload, JSON) if db.get_bind().dialect.name == "sqlite"
                else c.payload.cast(JSON))
        fields = ("companyName", "branch", "college", "studentName", "usn", "experience")
        rows = rows.where(or_(*(data[name].as_string().icontains(term, autoescape=True)
                                for name in fields)))
    total = db.scalar(select(func.count()).select_from(rows.subquery()))
    page = min(query.page, max(1, (total + size - 1) // size))
    result = db.execute(rows.order_by(c.created_at.desc(), c.id.desc())
                        .limit(size).offset((page - 1) * size))
    items = [{"id": row.id, "createdAt": row.created_at, "status": row.review_status,
              **Contribution.model_validate_json(row.payload).model_dump()} for row in result]
    return {"total": total, "page": page, "pageSize": size, "items": items}
