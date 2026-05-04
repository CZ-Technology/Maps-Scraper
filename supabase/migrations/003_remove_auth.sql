-- Drop FK constraints to auth.users (allow any UUID as user_id)
ALTER TABLE public.lists DROP CONSTRAINT IF EXISTS lists_user_id_fkey;
ALTER TABLE public.list_items DROP CONSTRAINT IF EXISTS list_items_user_id_fkey;
ALTER TABLE public.daily_usage DROP CONSTRAINT IF EXISTS daily_usage_user_id_fkey;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- Disable RLS on all tables
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.lists DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.list_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_usage DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.config DISABLE ROW LEVEL SECURITY;

-- Grant anon role access (used by Supabase anon key)
GRANT ALL ON public.lists TO anon;
GRANT ALL ON public.list_items TO anon;
GRANT ALL ON public.daily_usage TO anon;
GRANT ALL ON public.profiles TO anon;
GRANT SELECT ON public.config TO anon;
