-- =============================================================================
-- Tenant isolation (RLS by organization) + append-only audit log.
-- Works on any PostgreSQL 15+ (local Docker, Supabase, Neon): no provider-specific objects.
--
-- How the API uses it (packages/database/AGENTS.md, apps/backend/src/common/database):
--   BEGIN;
--   SET LOCAL ROLE intelligence_app;                         -- not the table owner -> RLS applies
--   SELECT set_config('app.user_id', '<uuid>', true);        -- who is asking
--   ... queries ...                                          -- a query without org filter still
--   COMMIT;                                                  -- only sees the caller's organizations
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Application role. NOLOGIN: the API logs in with DATABASE_URL's user and
-- switches to this role per transaction. No BYPASSRLS, owns nothing.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intelligence_app') THEN
    CREATE ROLE intelligence_app NOLOGIN NOINHERIT;
  END IF;
END
$$;
GRANT intelligence_app TO CURRENT_USER;

CREATE SCHEMA app;
REVOKE ALL ON SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO intelligence_app;
GRANT USAGE ON SCHEMA public TO intelligence_app;

-- ---------------------------------------------------------------------------
-- Request context helpers
-- ---------------------------------------------------------------------------
CREATE FUNCTION app.current_user_id() RETURNS uuid
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

-- SECURITY DEFINER: reads memberships without recursing into their own RLS.
CREATE FUNCTION app.member_role(org uuid) RETURNS public.org_role
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT m.role FROM public.organization_members m
  WHERE m.organization_id = org AND m.user_id = app.current_user_id()
$$;

CREATE FUNCTION app.has_role(org uuid, VARIADIC roles public.org_role[]) RETURNS boolean
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
AS $$ SELECT coalesce(app.member_role(org) = ANY (roles), false) $$;

CREATE FUNCTION app.shares_org(other uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members mine
    JOIN public.organization_members theirs ON theirs.organization_id = mine.organization_id
    WHERE mine.user_id = app.current_user_id() AND theirs.user_id = other
  )
$$;

-- Narrow lookups across tenants (return a boolean / an id, never rows).
CREATE FUNCTION app.slug_taken(candidate text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ SELECT EXISTS (SELECT 1 FROM public.organizations WHERE slug = candidate) $$;

-- Only callable by an organization owner's flow (checked in the API); returns an id or NULL.
CREATE FUNCTION app.user_id_by_username(candidate text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT u.id FROM public.users u
  WHERE lower(u.username) = lower(candidate) AND app.current_user_id() IS NOT NULL
  ORDER BY u.created_at LIMIT 1
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO intelligence_app;

-- ---------------------------------------------------------------------------
-- RLS on EVERY table in public (no policy = no access).
-- ---------------------------------------------------------------------------
ALTER TABLE public.encryption_keys      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_sessions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repos                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._prisma_migrations   ENABLE ROW LEVEL SECURITY;

-- Only the API may touch the database. If the provider exposes HTTP roles
-- (Supabase: anon/authenticated), they get nothing.
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON SCHEMA app FROM %I', r);
    END IF;
  END LOOP;
END
$$;

-- Grants for the app role. encryption_keys and auth_sessions: none (system only).
GRANT SELECT, UPDATE ON public.users TO intelligence_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations, public.organization_members,
  public.projects, public.repos, public.issues TO intelligence_app;
GRANT SELECT, INSERT ON public.audit_logs TO intelligence_app;

-- users: yourself, and people you share an organization with (assignees, reviewers).
CREATE POLICY users_select ON public.users FOR SELECT TO intelligence_app
  USING (id = app.current_user_id() OR app.shares_org(id));
CREATE POLICY users_update_self ON public.users FOR UPDATE TO intelligence_app
  USING (id = app.current_user_id()) WITH CHECK (id = app.current_user_id());

-- organizations
CREATE POLICY organizations_select ON public.organizations FOR SELECT TO intelligence_app
  USING (owner_id = app.current_user_id() OR app.member_role(id) IS NOT NULL);
CREATE POLICY organizations_insert ON public.organizations FOR INSERT TO intelligence_app
  WITH CHECK (owner_id = app.current_user_id());
CREATE POLICY organizations_update ON public.organizations FOR UPDATE TO intelligence_app
  USING (app.has_role(id, 'owner')) WITH CHECK (app.has_role(id, 'owner'));
CREATE POLICY organizations_delete ON public.organizations FOR DELETE TO intelligence_app
  USING (app.has_role(id, 'owner'));

-- organization_members
CREATE POLICY members_select ON public.organization_members FOR SELECT TO intelligence_app
  USING (user_id = app.current_user_id() OR app.member_role(organization_id) IS NOT NULL);
CREATE POLICY members_insert ON public.organization_members FOR INSERT TO intelligence_app
  WITH CHECK (
    app.has_role(organization_id, 'owner')
    OR ( -- bootstrap: the creator of an organization becomes its owner
      user_id = app.current_user_id() AND role = 'owner'
      AND EXISTS (SELECT 1 FROM public.organizations o
                  WHERE o.id = organization_id AND o.owner_id = app.current_user_id())
    )
  );
CREATE POLICY members_update ON public.organization_members FOR UPDATE TO intelligence_app
  USING (app.has_role(organization_id, 'owner')) WITH CHECK (app.has_role(organization_id, 'owner'));
CREATE POLICY members_delete ON public.organization_members FOR DELETE TO intelligence_app
  USING (app.has_role(organization_id, 'owner') OR user_id = app.current_user_id());

-- projects
CREATE POLICY projects_select ON public.projects FOR SELECT TO intelligence_app
  USING (app.member_role(organization_id) IS NOT NULL);
CREATE POLICY projects_insert ON public.projects FOR INSERT TO intelligence_app
  WITH CHECK (app.has_role(organization_id, 'owner', 'developer'));
CREATE POLICY projects_update ON public.projects FOR UPDATE TO intelligence_app
  USING (app.has_role(organization_id, 'owner', 'developer'))
  WITH CHECK (app.has_role(organization_id, 'owner', 'developer'));
CREATE POLICY projects_delete ON public.projects FOR DELETE TO intelligence_app
  USING (app.has_role(organization_id, 'owner'));

-- repos: the project must belong to the same organization.
CREATE POLICY repos_select ON public.repos FOR SELECT TO intelligence_app
  USING (app.member_role(organization_id) IS NOT NULL);
CREATE POLICY repos_insert ON public.repos FOR INSERT TO intelligence_app
  WITH CHECK (
    app.has_role(organization_id, 'owner', 'developer')
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.organization_id = repos.organization_id)
  );
CREATE POLICY repos_update ON public.repos FOR UPDATE TO intelligence_app
  USING (app.has_role(organization_id, 'owner', 'developer'))
  WITH CHECK (
    app.has_role(organization_id, 'owner', 'developer')
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.organization_id = repos.organization_id)
  );
CREATE POLICY repos_delete ON public.repos FOR DELETE TO intelligence_app
  USING (app.has_role(organization_id, 'owner'));

-- issues: project and repo must belong to the same organization (and the repo to the project).
CREATE POLICY issues_select ON public.issues FOR SELECT TO intelligence_app
  USING (app.member_role(organization_id) IS NOT NULL);
CREATE POLICY issues_insert ON public.issues FOR INSERT TO intelligence_app
  WITH CHECK (
    app.has_role(organization_id, 'owner', 'developer')
    AND created_by_id = app.current_user_id()
    AND EXISTS (SELECT 1 FROM public.repos r
                WHERE r.id = repo_id AND r.project_id = issues.project_id
                  AND r.organization_id = issues.organization_id)
  );
CREATE POLICY issues_update ON public.issues FOR UPDATE TO intelligence_app
  USING (app.has_role(organization_id, 'owner', 'developer', 'reviewer'))
  WITH CHECK (
    app.has_role(organization_id, 'owner', 'developer', 'reviewer')
    AND EXISTS (SELECT 1 FROM public.repos r
                WHERE r.id = repo_id AND r.project_id = issues.project_id
                  AND r.organization_id = issues.organization_id)
  );
CREATE POLICY issues_delete ON public.issues FOR DELETE TO intelligence_app
  USING (app.has_role(organization_id, 'owner'));

-- audit_logs: owners and reviewers read their organization's trail; members append to it.
CREATE POLICY audit_select ON public.audit_logs FOR SELECT TO intelligence_app
  USING (app.has_role(organization_id, 'owner', 'reviewer'));
CREATE POLICY audit_insert ON public.audit_logs FOR INSERT TO intelligence_app
  WITH CHECK (
    actor_id = app.current_user_id()
    AND (organization_id IS NULL OR app.member_role(organization_id) IS NOT NULL)
  );

-- ---------------------------------------------------------------------------
-- audit_logs is append-only for EVERY role, including the owner.
-- ---------------------------------------------------------------------------
CREATE FUNCTION app.forbid_audit_mutation() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only (% blocked)', TG_OP USING ERRCODE = 'insufficient_privilege';
END
$$;
REVOKE ALL ON FUNCTION app.forbid_audit_mutation() FROM PUBLIC;

CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION app.forbid_audit_mutation();
CREATE TRIGGER audit_logs_no_truncate
  BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION app.forbid_audit_mutation();
