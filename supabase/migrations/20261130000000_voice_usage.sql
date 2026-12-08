CREATE TABLE public.voice_usage(bucket text PRIMARY KEY, window_start timestamptz NOT NULL, requests integer NOT NULL);
ALTER TABLE public.voice_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.voice_usage FROM PUBLIC, anon, authenticated;
