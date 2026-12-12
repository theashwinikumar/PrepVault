from sqlalchemy import and_, func
from sqlalchemy.orm import Session

from app.models import Company, Question, QuestionCompany


def list_companies(db: Session):
    return (
        db.query(Company.id, Company.name, Company.slug, Company.created_at,
                 func.count(Question.id).label("question_count"))
        .outerjoin(QuestionCompany, QuestionCompany.company_id == Company.id)
        .outerjoin(Question, and_(Question.id == QuestionCompany.question_id,
                                  Question.status == "published"))
        .group_by(Company.id, Company.name, Company.slug, Company.created_at)
        .order_by(Company.name, Company.id)
        .all()
    )
