INSERT INTO public.config (key, value) VALUES
  ('daily_item_limit', '1000'),
  ('list_ttl_days', '14')
ON CONFLICT (key) DO NOTHING;
