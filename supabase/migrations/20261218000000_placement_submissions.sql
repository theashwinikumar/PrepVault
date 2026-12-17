-- Pending review only. Access through the trusted server database role.
BEGIN;
CREATE TABLE public.placement_submissions (
    id varchar(36) PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    review_status text NOT NULL DEFAULT 'pending',
    payload text NOT NULL CHECK (jsonb_typeof(payload::jsonb) = 'object'),
    suggestions text CHECK (jsonb_typeof(suggestions::jsonb) = 'object')
);
ALTER TABLE public.placement_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.placement_submissions FROM PUBLIC, anon, authenticated;
COMMIT;
