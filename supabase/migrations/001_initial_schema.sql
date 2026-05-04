-- Profiles (extends auth.users — auto-created via trigger)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login TIMESTAMPTZ,
  extraction_count INTEGER NOT NULL DEFAULT 0,
  total_businesses_extracted INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own last_login"
  ON public.profiles FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Restrict UPDATE to only last_login column
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (last_login) ON public.profiles TO authenticated;

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Lists
CREATE TABLE IF NOT EXISTS public.lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  item_count INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.lists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can CRUD own lists"
  ON public.lists FOR ALL USING (auth.uid() = user_id);

-- List items
CREATE TABLE IF NOT EXISTS public.list_items (
  dedupe_key TEXT NOT NULL,
  list_id UUID NOT NULL REFERENCES public.lists ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  address TEXT,
  rating TEXT,
  review_count INTEGER,
  category TEXT,
  phone_number TEXT,
  website TEXT,
  google_maps_url TEXT,
  price_range TEXT,
  extraction_date TEXT,
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (list_id, dedupe_key)
);

ALTER TABLE public.list_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can CRUD own list items"
  ON public.list_items FOR ALL USING (auth.uid() = user_id);

-- Daily usage
CREATE TABLE IF NOT EXISTS public.daily_usage (
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  items_added INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);

ALTER TABLE public.daily_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own usage"
  ON public.daily_usage FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own usage"
  ON public.daily_usage FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Config (read-only from client — no RLS for select allows all authenticated reads)
CREATE TABLE IF NOT EXISTS public.config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

ALTER TABLE public.config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read config"
  ON public.config FOR SELECT TO authenticated USING (true);

CREATE INDEX ON public.lists(user_id);
CREATE INDEX ON public.list_items(user_id);
CREATE INDEX ON public.list_items(list_id, added_at DESC);

-- Trigger: auto-create profile on new auth user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, created_at, last_login)
  VALUES (NEW.id, COALESCE(NEW.email, ''), now(), now())
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for uid=%: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function: atomic daily usage increment (used by Edge Function)
CREATE OR REPLACE FUNCTION public.increment_daily_usage(
  p_user_id UUID,
  p_date DATE,
  p_count INTEGER
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.daily_usage (user_id, date, items_added)
  VALUES (p_user_id, p_date, p_count)
  ON CONFLICT (user_id, date)
  DO UPDATE SET items_added = public.daily_usage.items_added + p_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_daily_usage(uuid, date, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_daily_usage(uuid, date, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.increment_daily_usage(uuid, date, integer) FROM authenticated;
-- Only service_role (Edge Function) retains execute permission

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;
-- Only the trigger framework calls this function
