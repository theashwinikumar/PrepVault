import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.routes import experience_admin as admin, feedback_routes as feedback


class ExperienceAccessTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        self.addCleanup(engine.dispose)
        sessions = sessionmaker(engine)
        with sessions.begin() as db:
            db.execute(text("""CREATE TABLE placement_submissions
                (id TEXT PRIMARY KEY, payload TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                 review_status TEXT DEFAULT 'pending')"""))

        def session():
            with sessions() as db:
                yield db

        api = FastAPI()
        api.include_router(admin.router)
        api.include_router(feedback.router)
        api.dependency_overrides[admin.get_db] = session
        self.client = TestClient(api)
        self.enterContext(patch.object(feedback, "enrich"))
        key = uuid4().hex
        self.enterContext(patch.object(admin.settings, "EXPERIENCES_ADMIN_KEY", SecretStr(key)))
        self.headers = {"Authorization": "Bearer " + key}
        self.url = "/api/admin/experiences/list"

    def test_denied(self):
        for key in ("", "Bearer invalid", "Basic invalid"):
            result = self.client.post(self.url, headers={"Authorization": key}, json={})
            self.assertEqual(result.status_code, 401)
            self.assertNotIn("items", result.json())
        for key in (None, SecretStr("short")):
            with patch.object(admin.settings, "EXPERIENCES_ADMIN_KEY", key):
                self.assertEqual(self.client.post(self.url, json={}).status_code, 503)

    def test_inbox(self):
        def fetch(**params):
            result = self.client.post(self.url, headers=self.headers, json=params)
            self.assertEqual(result.status_code, 200)
            self.assertIn("no-store", result.headers["cache-control"])
            return result.json()

        self.assertEqual(fetch()["total"], 0)
        for i in range(21):
            result = self.client.post("/api/feedback", headers={"Idempotency-Key": str(uuid4())},
                json={"experience": "SQL joins\nExact question yaad nahi", "companyName": f"Firm {i}",
                      "studentName": "Sample", "ctcOffered": "6 LPA"})
            self.assertEqual(result.status_code, 201)
        first, last = fetch(), fetch(page=2)
        self.assertEqual(first["total"], 21)
        self.assertEqual(len({row["id"] for row in first["items"] + last["items"]}), 21)
        self.assertEqual(fetch(search="%")["total"], 0)
        self.assertEqual(fetch(search="firm 20")["items"][0]["ctcOffered"], "6 LPA")
        self.assertEqual(fetch(search="JOINS")["total"], 21)
