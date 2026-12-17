import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.routes import feedback_routes as feedback


class FeedbackTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        self.addCleanup(engine.dispose)
        self.sessions = sessionmaker(engine)
        with self.sessions.begin() as db:
            db.execute(text("""CREATE TABLE placement_submissions
                (id TEXT PRIMARY KEY, payload TEXT, suggestions TEXT, review_status TEXT DEFAULT 'pending')"""))

        def session():
            with self.sessions() as db:
                yield db

        api = FastAPI()
        api.include_router(feedback.router)
        api.dependency_overrides[feedback.get_db] = session
        self.client = TestClient(api)
        self.headers = {"Idempotency-Key": str(uuid4())}
        self.enterContext(patch.object(feedback, "SessionLocal", self.sessions))
        self.enterContext(patch.object(feedback, "quota"))
        self.extract = self.enterContext(patch.object(feedback, "extract_form_fields",
            return_value={"fields": {"technicalQuestions": "SQL joins"}, "onlineSections": []}))

    def post(self, **values):
        return self.client.post("/api/feedback", json=values, headers=self.headers)

    def test_private_retry(self):
        values = dict(experience="SQL joins\nMy name is Test Student", studentName="Test Student",
                      email="example@example.org", usn="ABC123", ctcOffered="Not disclosed")
        for _ in range(2):
            self.assertEqual(self.post(**values).json(), {"accepted": True})
        self.assertEqual(self.post(experience="changed").status_code, 409)
        self.extract.assert_called_once_with("SQL joins\nMy name is [private]")
        with self.sessions() as db:
            rows = db.execute(text("SELECT payload, suggestions FROM placement_submissions")).all()
            self.assertEqual(len(rows), 1)
            self.assertIn("Test Student", rows[0].payload)
            self.assertIn("SQL joins", rows[0].suggestions)

    def test_manual_review(self):
        self.extract.side_effect = RuntimeError()
        self.assertEqual(self.post(experience="शायद SQL joins").status_code, 201)
        with self.sessions() as db:
            row = db.execute(text("SELECT * FROM placement_submissions")).one()
            self.assertIsNone(row.suggestions)
            self.assertEqual(row.review_status, "pending")

    def test_validation(self):
        self.assertEqual(self.post(experience=" ... ").status_code, 422)
        self.assertEqual(self.post(experience="DBMS", email="bad").status_code, 422)
        self.assertEqual(self.post(experience="DBMS").status_code, 201)

    def test_storage_failure(self):
        with self.sessions.begin() as db:
            db.execute(text("DROP TABLE placement_submissions"))
        self.assertEqual(self.post(experience="SQL joins").status_code, 503)
        self.extract.assert_not_called()
