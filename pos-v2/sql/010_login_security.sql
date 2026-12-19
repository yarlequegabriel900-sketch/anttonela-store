CREATE TABLE pos_v2.login_attempts (
    origin_hash text PRIMARY KEY,
    attempts integer NOT NULL DEFAULT 0
        CHECK (attempts >= 0),
    window_start timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pos_v2.login_attempts
ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION pos_v2.allow_login_attempt(
    p_origin_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pos_v2
AS $$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_attempts integer;
BEGIN
    IF p_origin_hash IS NULL
       OR p_origin_hash !~ '^[a-f0-9]{64}$'
    THEN
        RETURN false;
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended('pos_v2_login_global',0)
    );

    INSERT INTO pos_v2.login_attempts AS a
        (origin_hash,attempts,window_start)
    VALUES ('GLOBAL',1,v_now)
    ON CONFLICT (origin_hash) DO UPDATE
    SET attempts = CASE
        WHEN a.window_start <= v_now - interval '15 minutes'
        THEN 1
        ELSE LEAST(a.attempts + 1,61)
    END,
    window_start = CASE
        WHEN a.window_start <= v_now - interval '15 minutes'
        THEN v_now
        ELSE a.window_start
    END
    RETURNING attempts INTO v_attempts;

    IF v_attempts > 60 THEN
        RETURN false;
    END IF;

    INSERT INTO pos_v2.login_attempts AS a
        (origin_hash,attempts,window_start)
    VALUES (p_origin_hash,1,v_now)
    ON CONFLICT (origin_hash) DO UPDATE
    SET attempts = CASE
        WHEN a.window_start <= v_now - interval '15 minutes'
        THEN 1
        ELSE LEAST(a.attempts + 1,11)
    END,
    window_start = CASE
        WHEN a.window_start <= v_now - interval '15 minutes'
        THEN v_now
        ELSE a.window_start
    END
    RETURNING attempts INTO v_attempts;

    DELETE FROM pos_v2.login_attempts
    WHERE window_start < v_now - interval '24 hours';

    RETURN v_attempts <= 10;
END;
$$;

REVOKE ALL ON pos_v2.login_attempts FROM PUBLIC;
REVOKE ALL ON FUNCTION
    pos_v2.allow_login_attempt(text) FROM PUBLIC;
