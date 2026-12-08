import json
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.routes.voice_routes import quota, router


class AutofillTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[quota] = lambda: None
        self.client = TestClient(app)

    def request(self, transcript, output):
        completion = {"choices": [{"message": {"content": json.dumps(output)}}]}
        with patch("app.services.form_autofill.provider", return_value=completion):
            return self.client.post("/api/voice/autofill", json={"transcript": transcript})

    def test_languages_and_absent_information(self):
        for narrative, quote in [
            ("Infosys asked about SQL joins.", "SQL joins"),
            ("इन्फोसिस में डेटाबेस के बारे में पूछा।", "डेटाबेस के बारे में"),
            ("Infosys mein arrays poocha, exact question yaad nahi.", "arrays poocha, exact question yaad nahi"),
        ]:
            with self.subTest(narrative=narrative):
                result = self.request(narrative, {"passages": [{"field":"technicalQuestions","quote":quote}], "online_sections":[]})
                self.assertEqual(result.status_code, 200, result.text)
                self.assertEqual(result.json()["fields"], {"technicalQuestions":quote})

    def test_rejects_invented_evidence_unrecognized_fields_and_wrong_shape(self):
        for output in [
            {"passages":[{"field":"companyName","quote":"Oracle"}],"online_sections":[]},
            {"passages":[{"field":"studentName","quote":"trees"}],"online_sections":[]},
            {"passages":"trees","online_sections":[]},
        ]:
            self.assertEqual(self.request("trees",output).status_code,502)

    def test_empty_input(self):
        self.assertEqual(self.client.post("/api/voice/autofill",json={"transcript":"  "}).status_code,422)
