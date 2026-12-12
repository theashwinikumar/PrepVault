from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.services.company_directory import list_companies
from app.schemas.company import CompanyDirectoryEntry

router = APIRouter(
    prefix="/api/companies",
    tags=["Companies"]
)


@router.get("/", response_model=list[CompanyDirectoryEntry])
def get_companies(db: Session = Depends(get_db)):
    return list_companies(db)