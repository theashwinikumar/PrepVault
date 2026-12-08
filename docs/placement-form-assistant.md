# Placement form assistant

The current /share-experience form still previews FormData from the existing controls. Students can complete the form manually, or describe their experience, choose Fill empty fields, review the populated controls and then preview. Dictation uses the same editable narrative as typing. Autofill only uses supported passages from the narrative and explicitly mentioned online assessment sections. Details without a corresponding form field remain in the narrative. The assistant does not persist a narrative, upload attachments, or submit a Google Form.

## Recovery and files

Recovered the following from test_Ankit commit 8b07641:

- frontend/public/placement-recorder.js and frontend/src/components/PlacementDictation.jsx for recording, transcription, retry and undo.
- fastapi_backend/app/services/voice.py and app/routes/voice_routes.py for bounded WAV input, Groq-compatible processing and rate limits.
- supabase/migrations/20261130000000_voice_usage.sql and the voice unit and browser tests.

The historical placement_extraction.py produced editorial candidates. The new app/services/form_autofill.py adapts its source-quote validation and multilingual instructions to the current form. PlacementAutofill.jsx fills its existing controls. main.py registers the routes and requirements.txt includes httpx. The Vercel permission header allows microphone access on the same origin.

## Local setup

1. Install the repository's Python dependencies from fastapi_backend with `python -m pip install -r requirements.txt`. Use its existing PostgreSQL DATABASE_URL. If the voice_usage migration has not been applied, apply the checked-in migration to the development database. This small table contains quota counters only.
2. Configure the following in the backend environment or its private .env file:

   ```dotenv
   PLACEMENT_AI_BASE_URL=https://api.groq.com/openai/v1
   PLACEMENT_AI_MODEL=openai/gpt-oss-120b
   PLACEMENT_AI_KEY=
   PLACEMENT_RATE_SECRET=
   VOICE_BASE_URL=https://api.groq.com/openai/v1
   VOICE_MODEL=whisper-large-v3-turbo
   VOICE_API_KEY=
   VOICE_MAX_SECONDS=120
   VOICE_MAX_BYTES=4000000
   VOICE_REQUESTS_PER_HOUR=30
   ```

   Set a private random rate-limit secret. VOICE_API_KEY may use the same provider account as PLACEMENT_AI_KEY and falls back to that key. Each paid API call consumes one quota unit. Set keys only on the backend.
3. From fastapi_backend run `python -m uvicorn app.main:app --env-file .env --reload --port 8000`. From the repository root run `npm ci` and `npm run dev`. Open http://localhost:5173/share-experience. Leave VITE_API_BASE_URL empty to use the existing development proxy.

## API

- GET /api/voice/limits returns recording time and upload size limits.
- POST /api/voice/transcribe accepts audio/wav (16 kHz mono PCM16).
- POST /api/voice/refine accepts JSON with transcript and returns optional Smart Flow formatting.
- POST /api/voice/autofill accepts JSON with transcript (1–12000 characters). It returns fields keyed by existing form control names plus onlineSections. Unverified quotes, unsupported field names and invalid model responses fail validation. A request failure leaves the narrative and manually entered answers available.

## Test and release

Run `python -m unittest discover -s tests` in fastapi_backend. The tests need a syntactically valid DATABASE_URL for module initialization. With Vite running, install Playwright in a development environment, install its Chromium browser, set VOICE_BROWSER_URL to the local /share-experience URL, and run `python tests/assistant_browser.py`. The browser tests use synthetic microphone input and controlled service responses.

When ready to release, apply the quota migration if missing, configure the server-only variables in Render and release FastAPI first. Verify /api/voice/limits at Render. Release the Vercel frontend with the existing /api/:path* rewrite pointing to Render, microphone=(self), and /placement-recorder.js served as JavaScript. The working Render proxy fix predates this branch and was uncommitted in the checkout; include it when preparing a release. Keep VITE_API_BASE_URL empty for the same-origin production proxy. Verify /api/voice/limits, /api/questions/?limit=1, and a short test recording from the Vercel origin. Real-device microphone and multilingual accuracy require consented recordings.
