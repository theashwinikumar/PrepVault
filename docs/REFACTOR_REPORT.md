# PrepVault cleanup audit

## Baseline and architecture

The local branch refactor/prepvault-production-cleanup began at 68db315 with 20 pre-existing UI, build and test changes. Baseline lint, legacy slug checks and nine backend tests passed. The project uses React/Vite, FastAPI, SQLAlchemy and Supabase PostgreSQL.

The public question bank already queried FastAPI. The old company directory silently substituted JSON after legacy endpoint failures. Prerendering could also read the archive and MongoDB answers. The new directory uses the shared API client, a feature hook, an aggregate service and a validated response. Counts include only published questions. Failure, retry and empty states are distinct. The public build generates five static shells instead of 288 archive-derived pages. Company links open database-filtered questions. Year-specific URLs disclose missing year metadata. Product and service classifications based on name lists were retired. The 40-question filter uses database counts.

## Data and integrity

A read-only PostgreSQL check found 51 questions, 3 published, 2 companies, 51 valid company associations and 2 batches. Every question has a batch ID. None has a source ID. No source rows or explicit demo-source matches were found. Establish provenance by reviewing the two original imports. No production data was changed.

Question fingerprints are unique when set. The composite foreign key ties a topic to its subject. Company links use a composite primary key. No public experience, submission or round tables were found by name. The current placement form ends in a local preview. Persisting student experiences would require a new workflow.

The proposed 20261212000000 migration adds origin and verification fields and indexes for company joins and ordered question queries. It awaits staging review. Existing rows default to unknown and unreviewed. The review script recognizes explicit demo tags, supports a local export and requires confirmation before disabling one candidate. The status-changing path was not executed against production.

## Cleanup

Removed the inherited company seed and archive fallback from admin JSON management. Preserved three source JSON files in archive/unverified. The offline slug compatibility test still reads two of them. Removed unsupported placement totals from About, metadata, the social image and the crawler listing. Historical drafts remain in browser storage for recovery. The admin entry now prioritizes database workflows.

Removed pages/Home.jsx and pages/Landing.jsx after route tracing, and hooks/useQuestionData.js after replacing its active callers. Removed generated Python bytecode from tracking. Removed express, cors, express-rate-limit, jsonwebtoken, nodemailer and google-auth-library from root dependencies and refreshed the lockfile offline. Retained upstream marks and assets. No Python dependencies were removed.

backend_old is absent. The legacy Node tools under scripts/backend refer to missing backend models, database setup or AI services. They remain outside the build for comparison. Avoid running these migration and answer-generation tools against live data. Chatbot and mock interview components remain outside the current route graph. Active FastAPI code supports text matching, spreadsheet validation, Groq-compatible autofill and Whisper transcription. Semantic search and AI CSV cleaning were not found in active routes.

## Release blockers and security

**Admin authorization is unresolved.** The legacy UI embeds a passcode and uses browser storage. Management, import and mutation handlers lack a demonstrated server-side admin role check. Require verified server identities and role checks before release. Treat the client passcode as exposed. Owner approval is required for authentication changes and credential rotation.

A limited tracked-file scan found no private .env, PEM or P12 filenames or matches for common provider token signatures. This does not cover all historical secrets or dependency advisories. SQLAlchemy binds filter inputs. Public list and detail routes check publication. Local CORS and Vercel same-origin routing were preserved. Voice requests enforce quotas and WAV bounds. XLSX parsing now limits expanded content to 64 MB alongside the upload limit and suppresses raw parser exceptions.

## Verification and next steps

The final production build, lint and ten backend tests passed. SQLite tests exercised empty data, CSV import, duplicate handling, draft publication, company filtering and disabling. Read-only FastAPI checks against Supabase returned HTTP 200 for health, directory, published questions, overview and voice limits. Isolated Playwright CLI tests covered outage, retry, empty results, populated directory, volume filtering, deep links and preview with controlled responses. The assistant suite passed with synthetic microphone input and mocked AI.

Unverified areas include physical microphones, end-to-end authenticated admin UI, live provider accuracy during cleanup, XLSX edge cases, migration deployment and post-commit restoration. Review original import evidence, canonical site URLs, dependency advisories and admin identity policy before release. No push or release was performed.

## Statistics

186 files in HEAD, 159 tracked or newly authored files including this report. 31 bytecode files untracked. 39 of 59 frontend JS/JSX modules reachable through literal relative imports from browser and SSR entries. Dynamic runtime references require separate review.

## HTTP inventory

- `GET /` and `GET /health` in main.py
- `GET /api/companies/` in company_routes.py
- `POST /api/imports/questions` in import_routes.py
- `GET /api/imports/` in import_routes.py
- `GET /api/imports/{batch_id}` in import_routes.py
- `GET /api/questions/` in question_routes.py
- `GET /api/questions/manage` in question_routes.py
- `GET /api/questions/{question_id}` in question_routes.py
- `POST /api/questions/` in question_routes.py
- `PATCH /api/questions/{question_id}` in question_routes.py
- `PATCH /api/questions/{question_id}/disable` in question_routes.py
- `PATCH /api/questions/{question_id}/publish` in question_routes.py
- `GET /api/questions/{question_id}/related` in question_routes.py
- `GET /api/statistics/subjects` in statistics_routes.py
- `GET /api/statistics/topics` in statistics_routes.py
- `GET /api/statistics/difficulty` in statistics_routes.py
- `GET /api/statistics/companies` in statistics_routes.py
- `GET /api/statistics/overview` in statistics_routes.py
- `GET /api/subjects/` in subject_routes.py
- `GET /api/subjects/{subject_id}` in subject_routes.py
- `GET /api/topics/` in topic_routes.py
- `GET /api/voice/limits` in voice_routes.py
- `POST /api/voice/transcribe` in voice_routes.py
- `POST /api/voice/refine` in voice_routes.py
- `POST /api/voice/autofill` in voice_routes.py

## Modules outside the entry graph

- frontend/src/App.jsx
- frontend/src/components/admin/AdminPanel.jsx
- frontend/src/components/ChatBot.jsx
- frontend/src/components/CompanyGrid.jsx
- frontend/src/components/MockInterview.jsx
- frontend/src/components/MustRead.jsx
- frontend/src/components/Navbar.jsx
- frontend/src/components/NotesSection.jsx
- frontend/src/components/OffCampus.jsx
- frontend/src/components/Paywall.jsx
- frontend/src/components/PlacementFeedbackForm.jsx
- frontend/src/components/questions/QuestionCard.jsx
- frontend/src/components/questions/QuestionList.jsx
- frontend/src/components/SearchBar.jsx
- frontend/src/components/Seo.jsx
- frontend/src/pages/Legal.jsx
- frontend/src/pages/legalContent.js
- frontend/src/pages/LegalLayout.jsx
- frontend/src/utils/markdown.jsx
- frontend/src/utils/session.js

## Relative frontend imports

Fixed five stale paths in QuestionCard.jsx, AdminPanel.jsx and CompanyGrid.jsx. A repeat scan resolved every literal relative import. These modules are outside the active browser and SSR entry graph.
