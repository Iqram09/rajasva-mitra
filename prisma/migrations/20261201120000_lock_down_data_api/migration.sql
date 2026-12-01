-- Supabase publishes the `public` schema through its Data API (PostgREST) to the
-- `anon` and `authenticated` roles, which anyone holding the project's publishable
-- key can use. Rajasva Mitra never uses that API: all access goes through the
-- server as the table owner, which bypasses row-level security.
--
-- 1. Enable RLS on every table with no policies, so the API roles see nothing.
-- 2. Revoke the API roles' privileges, now and for tables created later by this role.
--
-- On plain PostgreSQL (local Docker, CI) the API roles do not exist and step 2 is
-- skipped; enabling RLS there has no effect because the app connects as the owner.
-- New tables added by later migrations must also run ENABLE ROW LEVEL SECURITY.

DO $$
DECLARE
  t record;
  r text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
    END IF;
  END LOOP;
END $$;
