-- Rollback of 20261201000100_tenant_security.
DROP TRIGGER IF EXISTS audit_logs_no_truncate ON public.audit_logs;
DROP TRIGGER IF EXISTS audit_logs_append_only ON public.audit_logs;

DROP POLICY IF EXISTS audit_insert ON public.audit_logs;
DROP POLICY IF EXISTS audit_select ON public.audit_logs;
DROP POLICY IF EXISTS issues_delete ON public.issues;
DROP POLICY IF EXISTS issues_update ON public.issues;
DROP POLICY IF EXISTS issues_insert ON public.issues;
DROP POLICY IF EXISTS issues_select ON public.issues;
DROP POLICY IF EXISTS repos_delete ON public.repos;
DROP POLICY IF EXISTS repos_update ON public.repos;
DROP POLICY IF EXISTS repos_insert ON public.repos;
DROP POLICY IF EXISTS repos_select ON public.repos;
DROP POLICY IF EXISTS projects_delete ON public.projects;
DROP POLICY IF EXISTS projects_update ON public.projects;
DROP POLICY IF EXISTS projects_insert ON public.projects;
DROP POLICY IF EXISTS projects_select ON public.projects;
DROP POLICY IF EXISTS members_delete ON public.organization_members;
DROP POLICY IF EXISTS members_update ON public.organization_members;
DROP POLICY IF EXISTS members_insert ON public.organization_members;
DROP POLICY IF EXISTS members_select ON public.organization_members;
DROP POLICY IF EXISTS organizations_delete ON public.organizations;
DROP POLICY IF EXISTS organizations_update ON public.organizations;
DROP POLICY IF EXISTS organizations_insert ON public.organizations;
DROP POLICY IF EXISTS organizations_select ON public.organizations;
DROP POLICY IF EXISTS users_update_self ON public.users;
DROP POLICY IF EXISTS users_select ON public.users;

ALTER TABLE public._prisma_migrations   DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs           DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues               DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.repos                DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects             DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations        DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_sessions        DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.users                DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.encryption_keys      DISABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.users, public.organizations, public.organization_members, public.projects,
  public.repos, public.issues, public.audit_logs FROM intelligence_app;
REVOKE USAGE ON SCHEMA public FROM intelligence_app;

DROP SCHEMA IF EXISTS app CASCADE;

REVOKE intelligence_app FROM CURRENT_USER;
DROP ROLE IF EXISTS intelligence_app;
