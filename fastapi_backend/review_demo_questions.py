"""Review explicitly labelled demo sources. Default operation is read-only."""
import argparse
import json
import os
from pathlib import Path
from uuid import UUID

from sqlalchemy import select, func, or_, literal_column, inspect
from app.database.connection import SessionLocal
from app.models.question import Question
from app.models.question_source import QuestionSource


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--disable", type=UUID, help="A single reviewed question ID")
    parser.add_argument("--backup", type=Path, help="New local JSON file, required for changes")
    args = parser.parse_args()
    if args.disable and not args.backup:
        parser.error("--disable requires --backup")
    with SessionLocal.begin() as db:
        criteria = func.lower(QuestionSource.source_name).in_(("test", "demo", "test fixture"))
        columns = {col["name"] for col in inspect(db.connection()).get_columns("questions")}
        if "provenance" in columns:
            provenance = literal_column("questions.provenance")
            criteria = or_(criteria, provenance == "test_demo") & provenance.in_(("unknown", "test_demo"))
        if "verification_status" in columns:
            criteria = criteria & (literal_column("questions.verification_status") != "verified")
        candidates = select(Question, QuestionSource.source_name).outerjoin(
            QuestionSource, Question.source_id == QuestionSource.id
        ).where(criteria)
        if args.disable:
            candidates = candidates.where(Question.id == args.disable).with_for_update(of=Question)
        rows = db.execute(candidates).all()
        records = []
        for question, source in rows:
            records.append({column.name: getattr(question, column.name) for column in Question.__table__.columns})
            print(question.id, source, question.status, repr(question.question_text[:90]))
        if args.backup:
            with args.backup.open("x", encoding="utf-8") as out:
                json.dump(records, out, default=str, ensure_ascii=False, indent=2)
                out.flush()
                os.fsync(out.fileno())
        if args.disable:
            if len(rows) != 1 or input("Type DISABLE followed by a space and the reviewed UUID: ") != f"DISABLE {args.disable}":
                raise SystemExit("No changes applied.")
            rows[0][0].status = "disabled"
        print(f"{len(rows)} labelled candidate(s).")


if __name__ == "__main__":
    main()
