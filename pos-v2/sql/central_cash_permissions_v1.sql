-- Apply after central_cash_v1.sql. Already applied manually to production.
BEGIN;
ALTER FUNCTION pos_v2.central_cash_action_v1(date,text,text,jsonb) SECURITY DEFINER;
ALTER FUNCTION pos_v2.central_cash_action_v1(date,text,text,jsonb) SET search_path TO pg_catalog, pg_temp;
ALTER FUNCTION pos_v2.central_cash_report_v1(date) SET search_path TO pg_catalog, pg_temp;
REVOKE ALL ON FUNCTION pos_v2.central_cash_action_v1(date,text,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION pos_v2.central_cash_action_v1(date,text,text,jsonb) TO pos_v2_app;
COMMIT;
