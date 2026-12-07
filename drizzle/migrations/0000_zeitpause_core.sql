CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  handle text NOT NULL UNIQUE,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

CREATE OR REPLACE FUNCTION public.protect_profile_handle()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.handle := OLD.handle;
  NEW.id := OLD.id;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_protect_handle BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_handle();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h text;
BEGIN
  h := lower(regexp_replace(coalesce(NEW.raw_user_meta_data->>'handle', ''), '[^a-zA-Z0-9_]', '', 'g'));
  IF h = '' THEN h := 'user_' || substr(replace(NEW.id::text, '-', ''), 1, 8); END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE handle = h) THEN
    h := h || '_' || substr(replace(NEW.id::text, '-', ''), 1, 4);
  END IF;
  INSERT INTO public.profiles (id, display_name, handle)
  VALUES (NEW.id, coalesce(NEW.raw_user_meta_data->>'display_name', h), h);
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.capsules (
  id text PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_type text NOT NULL CHECK (media_type IN ('voice','picture','video')),
  visibility text NOT NULL CHECK (visibility IN ('public','private','scheduled')),
  access_code_hash text,
  reveal_at timestamptz,
  recipient_handle text,
  caption text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size bigint NOT NULL,
  sha256 text NOT NULL,
  object_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending_upload' CHECK (status IN ('pending_upload','pending_nsfw','sealed','blocked')),
  safety_status text CHECK (safety_status IN ('safe','nsfw','illegal')),
  safety_reason text,
  upload_started_at timestamptz NOT NULL DEFAULT now(),
  upload_completed_at timestamptz,
  deleted_at timestamptz
);
CREATE INDEX capsules_owner_idx ON public.capsules (owner_id, upload_started_at DESC);
CREATE INDEX capsules_feed_idx ON public.capsules (status, upload_started_at DESC);
CREATE INDEX capsules_recipient_idx ON public.capsules (recipient_handle);
GRANT SELECT ON public.capsules TO authenticated;
GRANT ALL ON public.capsules TO service_role;
ALTER TABLE public.capsules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own capsules" ON public.capsules FOR SELECT TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE OR REPLACE FUNCTION public.protect_capsule_seal()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.upload_started_at IS DISTINCT FROM OLD.upload_started_at
     OR NEW.sha256 IS DISTINCT FROM OLD.sha256
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.caption IS DISTINCT FROM OLD.caption THEN
    RAISE EXCEPTION 'Sealed capsule fields are immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER capsules_protect_seal BEFORE UPDATE ON public.capsules
FOR EACH ROW EXECUTE FUNCTION public.protect_capsule_seal();

CREATE TABLE public.blocked_senders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_handle text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, blocked_handle)
);
GRANT SELECT, INSERT, DELETE ON public.blocked_senders TO authenticated;
GRANT ALL ON public.blocked_senders TO service_role;
ALTER TABLE public.blocked_senders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own blocks select" ON public.blocked_senders FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own blocks insert" ON public.blocked_senders FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own blocks delete" ON public.blocked_senders FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.capsule_declines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  capsule_id text NOT NULL REFERENCES public.capsules(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, capsule_id)
);
CREATE INDEX capsule_declines_capsule_idx ON public.capsule_declines (capsule_id);
GRANT SELECT, INSERT, DELETE ON public.capsule_declines TO authenticated;
GRANT ALL ON public.capsule_declines TO service_role;
ALTER TABLE public.capsule_declines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own declines select" ON public.capsule_declines FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own declines insert" ON public.capsule_declines FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own declines delete" ON public.capsule_declines FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);