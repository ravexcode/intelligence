-- Rollback of 20261201000000_init: drops every table and enum it created.
DROP TABLE IF EXISTS public.audit_logs;
DROP TABLE IF EXISTS public.issues;
DROP TABLE IF EXISTS public.repos;
DROP TABLE IF EXISTS public.projects;
DROP TABLE IF EXISTS public.organization_members;
DROP TABLE IF EXISTS public.organizations;
DROP TABLE IF EXISTS public.auth_sessions;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.encryption_keys;

DROP TYPE IF EXISTS public.key_status;
DROP TYPE IF EXISTS public.origin;
DROP TYPE IF EXISTS public.issue_status;
DROP TYPE IF EXISTS public.repo_provider;
DROP TYPE IF EXISTS public.org_plan;
DROP TYPE IF EXISTS public.org_role;
DROP TYPE IF EXISTS public.auth_provider;
