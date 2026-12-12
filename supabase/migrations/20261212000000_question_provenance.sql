-- Additive migration. Existing rows keep an explicit unknown provenance.
ALTER TABLE public.questions
    ADD COLUMN provenance text NOT NULL DEFAULT 'unknown'
        CHECK (provenance IN ('unknown', 'student_submitted', 'official_source', 'imported_legacy', 'test_demo')),
    ADD COLUMN verification_status text NOT NULL DEFAULT 'unreviewed'
        CHECK (verification_status IN ('unreviewed', 'verified', 'rejected'));
CREATE INDEX IF NOT EXISTS question_companies_company_question_idx
    ON public.question_companies (company_id, question_id);
CREATE INDEX IF NOT EXISTS questions_status_created_id_idx
    ON public.questions (status, created_at DESC, id);
