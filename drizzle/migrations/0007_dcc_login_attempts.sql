CREATE TABLE public.dcc_login_attempts (key text PRIMARY KEY, attempts integer NOT NULL CHECK (attempts >= 0), window_start timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.dcc_login_attempts TO service_role;
REVOKE ALL ON public.dcc_login_attempts FROM anon, authenticated;
ALTER TABLE public.dcc_login_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX dcc_login_attempts_window_idx ON public.dcc_login_attempts(window_start);
CREATE FUNCTION public.dcc_take_login_attempt(_key text, _limit integer, _seconds integer) RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$ DECLARE allowed boolean; BEGIN
IF length(_key)>200 OR _limit < 1 OR _seconds < 1 THEN RETURN false; END IF;
DELETE FROM public.dcc_login_attempts WHERE window_start < now() - interval '1 day';
INSERT INTO public.dcc_login_attempts AS a (key, attempts) VALUES (_key,1) ON CONFLICT (key) DO UPDATE SET attempts = CASE WHEN a.window_start < now() - make_interval(secs => _seconds) THEN 1 ELSE LEAST(a.attempts+1,1000000) END, window_start = CASE WHEN a.window_start < now() - make_interval(secs => _seconds) THEN now() ELSE a.window_start END RETURNING attempts <= _limit INTO allowed;
RETURN allowed; END; $$;
REVOKE ALL ON FUNCTION public.dcc_take_login_attempt(text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dcc_take_login_attempt(text,integer,integer) TO service_role;