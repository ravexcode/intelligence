-- =============================================================================
-- Row Level Security for Supabase (local Docker and Cloud).
--
-- Model:
--   * The NestJS API connects with a privileged role (table owner) and enforces
--     authorization in services. RLS is the second line of defence for every
--     client that talks to Postgres through Supabase APIs (PostgREST, Realtime,
--     Storage) with the `anon` / `authenticated` roles.
--   * Every table in `public` MUST have RLS enabled. No policy = no access.
--
-- Compatibility shims: Supabase already provides the roles and `auth.uid()`.
-- Plain Postgres (Prisma shadow DB, CI) does not, so they are created only
-- when missing. They never override the real Supabase objects.
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS auth;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth' AND p.proname = 'uid'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE
      AS $body$
        SELECT nullif(
          coalesce(
            current_setting('request.jwt.claim.sub', true),
            (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
          ),
          ''
        )::uuid
      $body$
    $fn$;
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- RLS: enable on every public table (including Prisma's bookkeeping table).
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;

-- Anonymous clients get nothing; authenticated clients only what policies allow.
REVOKE ALL ON public.profiles, public.projects, public._prisma_migrations FROM anon;
REVOKE ALL ON public._prisma_migrations FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;

-- profiles: a user sees and edits only their own row.
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- projects: owner-only CRUD.
CREATE POLICY projects_select_own ON public.projects
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY projects_insert_own ON public.projects
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY projects_update_own ON public.projects
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY projects_delete_own ON public.projects
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

-- Storage buckets + policies: prisma/sql/storage.sql (idempotent, applied after migrations
-- by `pnpm db:deploy`, because the storage schema is created by Supabase Storage itself).
