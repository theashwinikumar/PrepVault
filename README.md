# PrepVault — CMRIT Placement Hub

The React question bank opens at /. Students can search published questions, filter by company, topic or subject, and preview a placement experience by typing or dictating it. The preview is local. Voice and autofill send the selected content to backend AI services.

## Setup

Install the root lockfile with `npm ci`. Under `fastapi_backend`, create a Python virtual environment, install `python -m pip install -r requirements.txt`, and copy `.env.example` to a private `.env`. Supply a development PostgreSQL URL. The existing Supabase schema is required. Incremental migrations under `supabase/migrations` assume the core catalogue already exists. Configure server-only Groq settings and the rate secret using the [assistant guide](docs/placement-form-assistant.md).

Run `npm run dev` from the repository root. If port 8000 is free and fastapi_backend has its .venv and .env, Vite starts FastAPI on 127.0.0.1. For manual backend development, run `python -m uvicorn app.main:app --env-file .env --reload --port 8000` from fastapi_backend first. Set `PREPVAULT_SKIP_API=1` to skip automatic startup. Open http://localhost:5173. Leave VITE_API_BASE_URL empty for the same-origin proxy. FastAPI serves interactive API documentation at /docs.

## Structure

- frontend/src/routes, pages and components define navigation, views and shared UI. features/companies owns directory loading and retry. services/questionApi.js and services/adminApi.js implement HTTP clients.
- fastapi_backend/app contains routes, schemas, ORM models, database sessions and services for aggregation, import, speech and extraction.
- PostgreSQL stores companies, questions, subjects, topics, question sources and import batches. question_companies links questions and employers. Profiles refer to Supabase identities.
- archive/unverified preserves inherited records outside the application build. Browser-local legacy drafts can be recovered through the old admin workspace.

## Data workflow

Use /admin/import for CSV or XLSX. Required headers are subject_slug, topic_slug, question_text, difficulty and question_type. Optional columns include company_names, answer, explanation and status. Set status to draft for new material. Review errors and duplicate counts in the batch history. Check the source document, company and topic before publishing via /admin/questions. A publication flag alone cannot establish origin.

From fastapi_backend run `python review_demo_questions.py` for a read-only preview. Supply `--backup NEW_FILE.json` to export affected question fields to a new private file outside Git. After source review and explicit approval, `--disable UUID --backup NEW_FILE.json` requests a typed confirmation for one reversible status change. An exception rolls back the transaction. After commit, restore the prior status from the backup through authorized administration. Keep ambiguous cases for review.

## Tests and release

Run `npm run verify` and `npm run build` at the root. Run `python -m unittest discover -s tests` in fastapi_backend. See the assistant guide for browser tests. Resolve the [authorization blocker](docs/REFACTOR_REPORT.md) before release. Review schema migrations on staging. Configure Render with the fastapi_backend root and `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Check /health and /api/companies/ before releasing the Vercel build from dist. Keep /api rewrites pointed at Render and verify the question directory, filters and voice limits.
