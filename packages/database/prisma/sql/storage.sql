-- =============================================================================
-- Supabase Storage: buckets + storage.objects policies. IDEMPOTENT: safe to re-run.
--   pnpm db:storage            (also runs as part of `pnpm db:deploy` and in Docker)
--
-- The `storage` schema is created by Supabase Storage (Cloud, or `supabase start`).
-- On a bare Postgres (plain Docker DB, CI) this script is a no-op with a NOTICE.
-- Convention: objects live under `<auth.uid()>/<file>`; one private bucket per use case.
-- =============================================================================

-- Private `avatars` bucket (2 MiB, images only). Each user owns `<uid>/...`.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE NOTICE 'storage schema not found: skipping bucket + storage policies';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public)
  VALUES ('avatars', 'avatars', false)
  ON CONFLICT (id) DO NOTHING;

  -- Size / MIME limits exist only on newer storage schemas.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'storage' AND table_name = 'buckets' AND column_name = 'allowed_mime_types'
  ) THEN
    EXECUTE $q$
      UPDATE storage.buckets
      SET file_size_limit = 2097152,
          allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']
      WHERE id = 'avatars'
    $q$;
  END IF;

  DROP POLICY IF EXISTS avatars_select_own ON storage.objects;
  DROP POLICY IF EXISTS avatars_insert_own ON storage.objects;
  DROP POLICY IF EXISTS avatars_update_own ON storage.objects;
  DROP POLICY IF EXISTS avatars_delete_own ON storage.objects;

  EXECUTE $p$
    CREATE POLICY avatars_select_own ON storage.objects
      FOR SELECT TO authenticated
      USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
  EXECUTE $p$
    CREATE POLICY avatars_insert_own ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
  EXECUTE $p$
    CREATE POLICY avatars_update_own ON storage.objects
      FOR UPDATE TO authenticated
      USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
      WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
  EXECUTE $p$
    CREATE POLICY avatars_delete_own ON storage.objects
      FOR DELETE TO authenticated
      USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
END
$$;
