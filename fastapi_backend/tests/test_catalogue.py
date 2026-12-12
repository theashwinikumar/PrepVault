"""Regression checks with a disposable database. No hosted writes."""
import unittest
from datetime import datetime, timezone
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.database.base import Base
from app.database.connection import get_db
from app.main import app


class CatalogueTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        @event.listens_for(engine, "connect")
        def configure(conn, _record):
            conn.create_function("now", 0, lambda: datetime.now(timezone.utc).isoformat())
            conn.execute("PRAGMA foreign_keys=ON")
        Base.metadata.create_all(engine, tables=[table for table in Base.metadata.tables.values() if table.name != "profiles"])
        sessions = sessionmaker(engine)
        def test_db():
            with sessions() as db:
                yield db
        app.dependency_overrides[get_db] = test_db
        self.addCleanup(app.dependency_overrides.pop, get_db)
        self.addCleanup(engine.dispose)
        self.client = TestClient(app)

    def test_import_publish_and_directory(self):
        for path in ["companies", "questions"]:
            self.assertEqual(self.client.get(f"/api/{path}/").json(), [])
        csv = "subject_slug,topic_slug,question_text,difficulty,question_type,status,company_names\ncs,trees,Describe a tree traversal.,easy,theory,draft,Fixture Employer\n"
        upload = {"file": ("fixture.csv", csv, "text/csv")}
        response = self.client.post("/api/imports/questions", files=upload)
        self.assertTrue(response.is_success, response.text)
        company, = self.client.get("/api/companies/").json()
        self.assertEqual(company["question_count"], 0)
        admin = self.client.get("/api/questions/manage")
        self.assertTrue(admin.is_success, admin.text)
        item, = admin.json()
        url = f"/api/questions/{item['id']}"
        self.assertTrue(self.client.patch(url + "/publish").is_success)
        published = self.client.get("/api/questions/", params={"company_id": company["id"]}).json()
        self.assertEqual([q["id"] for q in published], [item["id"]])
        self.assertEqual(self.client.get("/api/companies/").json()[0]["question_count"], 1)
        self.assertTrue(self.client.post("/api/imports/questions", files=upload).is_success)
        self.assertEqual(len(self.client.get("/api/questions/manage").json()), 1)
        self.assertTrue(self.client.patch(url + "/disable").is_success)
        self.assertEqual(self.client.get("/api/questions/").json(), [])


