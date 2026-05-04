# SmartScraper — Supabase Migration + Security Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Firebase Auth + Firestore with Supabase Auth + Postgres, fix all 8 security vulnerabilities, and remove EmailJS.

**Architecture:** Chrome extension MV3, no SDK, no build system — all Supabase calls are plain `fetch` against REST endpoints (`/auth/v1/*`, `/rest/v1/*`, `/functions/v1/*`). One Edge Function (Deno) handles quota enforcement atomically. RLS on all tables enforces per-user data isolation.

**Tech Stack:** Supabase (Auth + Postgres + Edge Functions), Deno (Edge Function runtime), PostgreSQL (schema/RLS/triggers), Chrome Extension MV3 APIs

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `supabase/migrations/001_initial_schema.sql` | CREATE | Tables, RLS, triggers, helper functions |
| `supabase/migrations/002_seed_config.sql` | CREATE | Default config values |
| `supabase/functions/add-items/index.ts` | CREATE | Atomic quota + batch item insert |
| `src/config/supabase-config.js` | CREATE | Supabase URL + anon key (NOT web_accessible) |
| `src/config/firebase-config.js` | DELETE | Replaced by supabase-config.js |
| `src/lib/emailjs.min.js` | DELETE | EmailJS removed |
| `manifest.json` | MODIFY | WAR cleanup, content_scripts scope, permissions |
| `src/auth/auth.js` | REWRITE | Supabase Auth REST (email/pass + Google OAuth) |
| `src/services/lists-api.js` | REWRITE | PostgREST CRUD for lists + items |
| `src/services/usage-api.js` | CREATE | Edge Function call + daily usage reads |
| `src/background/background.js` | MODIFY | Remove Firebase auth checks, update sign-out |
| `src/content/content.js` | MODIFY | Remove localStorage, remove scraperUseRawData flag |
| `src/window/window.js` | MODIFY | Remove EmailJS, fix ge(), fix sign-out |

---

## Prerequisites (manual — do before Task 1)

1. Create a Supabase project at https://supabase.com/dashboard
2. Note your **Project URL** (`https://XXXXX.supabase.co`) and **anon key** (Settings → API)
3. Install Supabase CLI: `npm install -g supabase` or https://supabase.com/docs/guides/cli
4. In Supabase Dashboard → Authentication → URL Configuration:
   - Add to **Redirect URLs**: `https://<EXTENSION_ID>.chromiumapp.org/`
   - Get extension ID: load unpacked extension in `chrome://extensions`, copy the ID
5. In Supabase Dashboard → Authentication → Providers → Google:
   - Enable Google provider
   - Add your Google OAuth Client ID and Secret (same one in current manifest `oauth2`)

---

## Task 1: Database Schema, RLS, and Helper Functions

**Files:**
- Create: `supabase/migrations/001_initial_schema.sql`
- Create: `supabase/migrations/002_seed_config.sql`

- [ ] **Step 1: Create migration directory**

```bash
mkdir -p supabase/migrations
```

- [ ] **Step 2: Write 001_initial_schema.sql**

Create `supabase/migrations/001_initial_schema.sql`:

```sql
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

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);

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

-- Trigger: auto-create profile on new auth user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, created_at, last_login)
  VALUES (NEW.id, COALESCE(NEW.email, ''), now(), now())
  ON CONFLICT (id) DO NOTHING;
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
```

- [ ] **Step 3: Write 002_seed_config.sql**

Create `supabase/migrations/002_seed_config.sql`:

```sql
INSERT INTO public.config (key, value) VALUES
  ('daily_item_limit', '1000'),
  ('list_ttl_days', '14')
ON CONFLICT (key) DO NOTHING;
```

- [ ] **Step 4: Apply migrations**

In Supabase Dashboard → SQL Editor, paste and run `001_initial_schema.sql` first, then `002_seed_config.sql`.

Alternatively with CLI (if project is linked):
```bash
supabase db push
```

- [ ] **Step 5: Verify schema**

Run in SQL Editor:

```sql
-- Should return 5 rows
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
-- Expected: config, daily_usage, list_items, lists, profiles

-- Verify RLS is enabled on all tables
SELECT tablename, rowsecurity FROM pg_tables
WHERE schemaname = 'public';
-- Expected: all rows have rowsecurity = true

-- Verify config seed
SELECT * FROM public.config;
-- Expected: daily_item_limit=1000, list_ttl_days=14

-- Verify increment_daily_usage function exists
SELECT proname FROM pg_proc WHERE proname = 'increment_daily_usage';
-- Expected: 1 row
```

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/001_initial_schema.sql supabase/migrations/002_seed_config.sql
git commit -m "feat: add Supabase schema, RLS, and helper functions"
```

---

## Task 2: Edge Function — add-items

**Files:**
- Create: `supabase/functions/add-items/index.ts`

- [ ] **Step 1: Create function directory**

```bash
mkdir -p supabase/functions/add-items
```

- [ ] **Step 2: Write index.ts**

Create `supabase/functions/add-items/index.ts`:

```typescript
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function generateDedupeKey(item: Record<string, string>): string {
  const str = [
    (item['Business Name'] || '').toLowerCase().trim().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' '),
    (item['Phone Number'] || '').replace(/\D/g, ''),
    (item['Address'] || '').toLowerCase().trim()
      .replace(/\b(street)\b/g, 'st').replace(/\b(avenue)\b/g, 'ave')
      .replace(/\b(road)\b/g, 'rd').replace(/\b(drive)\b/g, 'dr')
      .replace(/\b(boulevard)\b/g, 'blvd').replace(/\b(lane)\b/g, 'ln')
      .replace(/\b(court)\b/g, 'ct').replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' '),
  ].join('|')
  let hash = 5381
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) & 0xffffffff
  }
  return Math.abs(hash).toString(16)
}

function mapItemToRow(item: Record<string, string>, listId: string, userId: string, dedupeKey: string) {
  return {
    dedupe_key: dedupeKey,
    list_id: listId,
    user_id: userId,
    business_name: item['Business Name'] || '',
    address: item['Address'] || null,
    rating: item['Rating'] ? String(item['Rating']) : null,
    review_count: item['Review Count']
      ? parseInt(String(item['Review Count']).replace(/\D/g, ''), 10) || null
      : null,
    category: item['Category'] || null,
    phone_number: item['Phone Number'] || null,
    website: item['Website'] || null,
    google_maps_url: item['Google Maps URL'] || null,
    price_range: item['Price Range'] || null,
    extraction_date: item['Extraction Date'] || new Date().toISOString().split('T')[0],
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing authorization header' }, 401)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } }
  )

  // Verify JWT
  const { data: { user }, error: authError } = await supabase.auth.getUser(
    authHeader.replace('Bearer ', '')
  )
  if (authError || !user) return json({ error: 'Unauthorized' }, 401)

  let body: { listId: string; items: Record<string, string>[] }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const { listId, items } = body
  if (!listId || !Array.isArray(items) || items.length === 0) {
    return json({ error: 'listId and non-empty items array required' }, 400)
  }

  // Read config
  const { data: configRows } = await supabase.from('config').select('key, value')
  const config = Object.fromEntries((configRows || []).map((r: { key: string; value: string }) => [r.key, parseInt(r.value, 10)]))
  const dailyLimit = config['daily_item_limit'] || 1000

  // Check today's usage
  const today = new Date().toISOString().split('T')[0]
  const { data: usageRow } = await supabase
    .from('daily_usage')
    .select('items_added')
    .eq('user_id', user.id)
    .eq('date', today)
    .single()

  const currentUsage = usageRow?.items_added || 0
  const remaining = Math.max(0, dailyLimit - currentUsage)

  if (remaining <= 0) {
    return json({ added: 0, duplicates: 0, limitExceeded: items.length, remaining: 0 })
  }

  // Verify list belongs to this user
  const { data: list, error: listError } = await supabase
    .from('lists')
    .select('id, item_count')
    .eq('id', listId)
    .eq('user_id', user.id)
    .single()

  if (listError || !list) return json({ error: 'List not found' }, 404)

  // Load existing dedupe keys for this list
  const { data: existingRows } = await supabase
    .from('list_items')
    .select('dedupe_key')
    .eq('list_id', listId)

  const existingKeys = new Set<string>((existingRows || []).map((r: { dedupe_key: string }) => r.dedupe_key))

  // Classify items: new vs duplicate, respect remaining quota
  let duplicates = 0
  let limitExceeded = 0
  const newRows: ReturnType<typeof mapItemToRow>[] = []

  for (const item of items) {
    const key = generateDedupeKey(item)
    if (existingKeys.has(key)) {
      duplicates++
      continue
    }
    if (newRows.length >= remaining) {
      limitExceeded++
      continue
    }
    existingKeys.add(key)
    newRows.push(mapItemToRow(item, listId, user.id, key))
  }

  // Batch upsert
  let added = 0
  for (let i = 0; i < newRows.length; i += 500) {
    const batch = newRows.slice(i, i + 500)
    const { error: upsertError } = await supabase
      .from('list_items')
      .upsert(batch, { onConflict: 'list_id,dedupe_key' })
    if (!upsertError) added += batch.length
  }

  if (added > 0) {
    // Atomic daily usage increment
    await supabase.rpc('increment_daily_usage', {
      p_user_id: user.id,
      p_date: today,
      p_count: added,
    })

    // Update list metadata
    await supabase
      .from('lists')
      .update({ item_count: list.item_count + added, updated_at: new Date().toISOString() })
      .eq('id', listId)
  }

  return json({ added, duplicates, limitExceeded, remaining: Math.max(0, remaining - added) })
})
```

- [ ] **Step 3: Deploy Edge Function**

```bash
supabase functions deploy add-items
```

Expected output:
```
Deployed Function add-items on project <your-project-ref>
```

- [ ] **Step 4: Verify deployment**

In Supabase Dashboard → Edge Functions, confirm `add-items` shows status "Active".

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/add-items/index.ts
git commit -m "feat: add Edge Function for atomic quota-enforced item insertion"
```

---

## Task 3: manifest.json + supabase-config.js

**Files:**
- Modify: `manifest.json`
- Create: `src/config/supabase-config.js`
- Delete: `src/config/firebase-config.js`
- Delete: `src/lib/emailjs.min.js`

- [ ] **Step 1: Create supabase-config.js**

Create `src/config/supabase-config.js` — replace `YOUR_PROJECT_URL` and `YOUR_ANON_KEY` with your actual values from Supabase Dashboard → Settings → API:

```js
window.supabaseConfig = {
  url: "https://YOUR_PROJECT_URL.supabase.co",
  anonKey: "YOUR_ANON_KEY"
};
```

- [ ] **Step 2: Update manifest.json**

Read current manifest.json, then replace the entire content with:

```json
{
  "manifest_version": 3,
  "name": "SmartScraper",
  "version": "1.0.0",
  "description": "Extract business data dynamically",
  "icons": {
    "16": "icon16.png",
    "32": "icon32.png",
    "48": "icon48.png",
    "128": "icon128.png"
  },
  "permissions": [
    "activeTab",
    "tabs",
    "storage",
    "identity"
  ],
  "host_permissions": [
    "https://*.supabase.co/*"
  ],
  "action": {
    "default_icon": {
      "16": "icon16.png",
      "32": "icon32.png",
      "48": "icon48.png",
      "128": "icon128.png"
    }
  },
  "background": {
    "service_worker": "src/background/background.js"
  },
  "content_scripts": [
    {
      "matches": [
        "https://maps.google.com/*",
        "https://www.google.com/maps/*"
      ],
      "js": [
        "src/content/content.js"
      ],
      "run_at": "document_end"
    }
  ],
  "web_accessible_resources": [
    {
      "resources": [
        "src/window/window.html",
        "src/auth/auth.html",
        "src/lib/xlsx.full.min.js"
      ],
      "matches": [
        "<all_urls>"
      ]
    }
  ]
}
```

- [ ] **Step 3: Delete removed files**

```bash
git rm src/config/firebase-config.js
git rm src/lib/emailjs.min.js
```

- [ ] **Step 4: Verify manifest changes**

Load the extension unpacked in `chrome://extensions` — should load without errors. Check the extension ID matches what you used for the Supabase redirect URL.

- [ ] **Step 5: Commit**

```bash
git add manifest.json src/config/supabase-config.js
git commit -m "security: replace Firebase config with Supabase, restrict manifest permissions and content_scripts scope, remove EmailJS"
```

---

## Task 4: Rewrite src/auth/auth.js

**Files:**
- Rewrite: `src/auth/auth.js`

This replaces the entire file. The UI logic stays identical — only the backend API calls change from Firebase REST to Supabase Auth REST.

**Supabase Auth endpoints used:**
- Sign in: `POST /auth/v1/token?grant_type=password`
- Sign up: `POST /auth/v1/signup`
- Get user: `GET /auth/v1/user`
- Resend verification: `POST /auth/v1/resend`
- Password reset: `POST /auth/v1/recover`
- Sign out: `POST /auth/v1/logout`
- Token refresh: `POST /auth/v1/token?grant_type=refresh_token`
- Google OAuth: `chrome.identity.launchWebAuthFlow` → `GET /auth/v1/authorize?provider=google`

Profile creation is now handled by a DB trigger (Task 1) — no explicit createUserProfile call needed.

- [ ] **Step 1: Write new auth.js**

Overwrite `src/auth/auth.js` with:

```js
class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    if (Error.captureStackTrace) Error.captureStackTrace(this, AuthError);
  }
}

function supabaseHeaders(extra = {}) {
  const { anonKey } = window.supabaseConfig;
  return { 'Content-Type': 'application/json', 'apikey': anonKey, ...extra };
}

async function signInWithEmail(email, password) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    const code = data.error_code || data.error || 'UNKNOWN';
    const msg = data.msg || data.error_description || 'Sign in failed';
    throw new AuthError(code, msg);
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    email: data.user.email,
    userId: data.user.id,
    emailConfirmed: !!data.user.email_confirmed_at,
  };
}

async function signUpWithEmail(email, password) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    const code = data.error_code || data.error || 'UNKNOWN';
    const msg = data.msg || data.error_description || 'Sign up failed';
    throw new AuthError(code, msg);
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    email: data.user.email,
    userId: data.user.id,
    emailConfirmed: !!data.user.email_confirmed_at,
  };
}

async function signInWithGoogle() {
  const { url } = window.supabaseConfig;
  const redirectTo = chrome.identity.getRedirectURL();
  const authUrl = `${url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}&flow_type=implicit`;

  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (callbackUrl) => {
      if (chrome.runtime.lastError) {
        const msg = chrome.runtime.lastError.message || '';
        return reject(new AuthError(
          'GOOGLE_AUTH_ERROR',
          msg.includes('cancel') ? 'Sign in was canceled.' : msg
        ));
      }
      if (!callbackUrl) return reject(new AuthError('NO_CALLBACK', 'No callback URL received'));

      try {
        const hash = new URL(callbackUrl).hash.slice(1);
        const params = new URLSearchParams(hash);
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');
        const expiresIn = parseInt(params.get('expires_in') || '3600', 10);
        if (!accessToken) return reject(new AuthError('NO_TOKEN', 'No access token in callback'));

        const payload = JSON.parse(atob(accessToken.split('.')[1]));
        resolve({
          accessToken,
          refreshToken,
          expiresIn,
          email: payload.email,
          userId: payload.sub,
          emailConfirmed: true,
        });
      } catch (e) {
        reject(new AuthError('PARSE_ERROR', 'Failed to parse OAuth callback'));
      }
    });
  });
}

async function getUser(accessToken) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: supabaseHeaders({ 'Authorization': `Bearer ${accessToken}` }),
  });
  const data = await res.json();
  if (!res.ok) throw new AuthError('GET_USER_FAILED', data.msg || 'Failed to get user');
  return data;
}

async function isEmailVerified(accessToken) {
  const user = await getUser(accessToken);
  return !!user.email_confirmed_at;
}

async function resendVerificationEmail(email) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/resend`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ type: 'signup', email }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new AuthError('RESEND_FAILED', data.msg || 'Failed to resend verification email');
  }
}

async function sendPasswordReset(email) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/recover`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new AuthError('RESET_FAILED', data.msg || 'Failed to send password reset email');
  }
}

async function updateLastLogin(accessToken) {
  const user = await getUser(accessToken);
  const { url, anonKey } = window.supabaseConfig;
  await fetch(`${url}/rest/v1/profiles?id=eq.${user.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'apikey': anonKey,
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ last_login: new Date().toISOString() }),
  });
}

// ─── UI helpers ────────────────────────────────────────────────────────────────

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function setLoading(btn, loading) {
  if (loading) { btn.classList.add('loading'); btn.disabled = true; }
  else { btn.classList.remove('loading'); btn.disabled = false; }
}

function setFieldError(fieldId, message) {
  const el = document.getElementById(fieldId);
  if (el) {
    el.textContent = message;
    const inputId = fieldId.replace('Error', '');
    const input = document.getElementById(inputId);
    if (input) input.classList.add('error');
  }
}

function setFormError(errorId, message) {
  const el = document.getElementById(errorId);
  if (el) el.textContent = message;
}

function clearErrors() {
  document.querySelectorAll('.error-message, .field-error').forEach(el => { el.textContent = ''; });
  document.querySelectorAll('input.error').forEach(el => { el.classList.remove('error'); });
}

function clearResetMessages() {
  const err = document.getElementById('resetError');
  const ok = document.getElementById('resetSuccess');
  if (err) err.textContent = '';
  if (ok) ok.textContent = '';
}

// ─── Token storage ──────────────────────────────────────────────────────────────

function storeSession(tokens) {
  return new Promise(resolve => {
    chrome.storage.local.set({
      isAuthenticated: true,
      userEmail: tokens.email,
      userId: tokens.userId,
      refreshToken: tokens.refreshToken,
    }, () => {
      chrome.storage.session.set({
        accessToken: tokens.accessToken,
        tokenExpiry: Date.now() + (tokens.expiresIn || 3600) * 1000,
      }, resolve);
    });
  });
}

function storePendingVerification(tokens) {
  return new Promise(resolve => {
    chrome.storage.local.set({
      pendingVerification: true,
      pendingUserEmail: tokens.email,
      pendingUserId: tokens.userId,
    }, () => {
      chrome.storage.session.set({
        pendingAccessToken: tokens.accessToken,
        pendingRefreshToken: tokens.refreshToken,
      }, resolve);
    });
  });
}

// ─── UI transitions ─────────────────────────────────────────────────────────────

function showVerificationPending(email) {
  document.getElementById('signInForm')?.classList.remove('active');
  document.getElementById('signUpForm')?.classList.remove('active');
  const pending = document.getElementById('verificationPending');
  if (pending) pending.classList.add('active');
  const emailEl = document.getElementById('verificationEmail');
  if (emailEl) emailEl.textContent = email;
  clearVerificationMessages();
}

function clearVerificationMessages() {
  const err = document.getElementById('verificationError');
  const ok = document.getElementById('verificationSuccess');
  if (err) err.textContent = '';
  if (ok) ok.textContent = '';
}

function onAuthSuccess() {
  chrome.runtime.sendMessage({ type: 'AUTH_SUCCESS' });
}

// ─── DOMContentLoaded ────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', function () {
  if (!window.supabaseConfig || !window.supabaseConfig.url || window.supabaseConfig.url.includes('YOUR_PROJECT')) {
    setFormError('signInError', 'Supabase is not configured. Set your project URL and anon key in supabase-config.js.');
    console.error('Supabase config missing or unconfigured');
    return;
  }

  // Remember email
  const signInEmailEl = document.getElementById('signInEmail');
  const rememberEmailEl = document.getElementById('rememberEmail');
  const remembered = localStorage.getItem('smartscraper_remembered_email');
  if (remembered && signInEmailEl) { signInEmailEl.value = remembered; if (rememberEmailEl) rememberEmailEl.checked = true; }

  // Form references
  const signInForm = document.getElementById('signInForm');
  const signUpForm = document.getElementById('signUpForm');
  const resetForm = document.getElementById('passwordResetForm');

  // Nav links
  document.getElementById('showSignUp')?.addEventListener('click', e => {
    e.preventDefault(); signInForm?.classList.remove('active'); signUpForm?.classList.add('active'); clearErrors();
  });
  document.getElementById('showSignIn')?.addEventListener('click', e => {
    e.preventDefault(); signUpForm?.classList.remove('active'); signInForm?.classList.add('active'); clearErrors();
  });
  document.getElementById('showForgotPassword')?.addEventListener('click', e => {
    e.preventDefault(); signInForm?.classList.remove('active'); resetForm?.classList.add('active'); clearErrors(); clearResetMessages();
  });
  document.getElementById('backToSignInFromReset')?.addEventListener('click', e => {
    e.preventDefault(); resetForm?.classList.remove('active'); signInForm?.classList.add('active'); clearErrors(); clearResetMessages();
  });

  // Password toggles
  document.querySelectorAll('.password-toggle').forEach(btn => {
    btn.addEventListener('click', function () {
      const input = document.getElementById(this.getAttribute('data-target'));
      const icon = this.querySelector('.material-symbols-outlined');
      if (!input) return;
      if (input.type === 'password') {
        input.type = 'text'; icon.textContent = 'visibility_off'; this.setAttribute('aria-label', 'Hide password');
      } else {
        input.type = 'password'; icon.textContent = 'visibility'; this.setAttribute('aria-label', 'Show password');
      }
    });
  });

  // ─── Google sign in ───────────────────────────────────────────────────────────

  async function handleGoogleSignIn(btn, errorId) {
    clearErrors();
    setLoading(btn, true);
    try {
      const tokens = await signInWithGoogle();
      await updateLastLogin(tokens.accessToken);
      await storeSession(tokens);
      onAuthSuccess();
    } catch (err) {
      console.error('Google sign in error:', err);
      setLoading(btn, false);
      setFormError(errorId, err.message || 'Failed to sign in with Google. Please try again.');
    }
  }

  document.getElementById('googleSignInButton')?.addEventListener('click', function () {
    handleGoogleSignIn(this, 'signInError');
  });
  document.getElementById('googleSignUpButton')?.addEventListener('click', function () {
    handleGoogleSignIn(this, 'signUpError');
  });

  // ─── Email sign in ────────────────────────────────────────────────────────────

  const signInBtn = document.getElementById('signInButton');
  document.getElementById('signInFormElement')?.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors();
    const email = document.getElementById('signInEmail').value.trim();
    const password = document.getElementById('signInPassword').value;

    if (!isValidEmail(email)) return setFieldError('signInEmailError', 'Please enter a valid email address');
    if (!password) return setFieldError('signInPasswordError', 'Password is required');

    setLoading(signInBtn, true);
    try {
      const tokens = await signInWithEmail(email, password);
      if (!tokens.emailConfirmed) {
        await storePendingVerification(tokens);
        await resendVerificationEmail(tokens.email).catch(() => {});
        setLoading(signInBtn, false);
        return showVerificationPending(tokens.email);
      }
      await updateLastLogin(tokens.accessToken);
      if (rememberEmailEl?.checked) localStorage.setItem('smartscraper_remembered_email', email);
      else localStorage.removeItem('smartscraper_remembered_email');
      await storeSession(tokens);
      onAuthSuccess();
    } catch (err) {
      console.error('Sign in error:', err);
      setLoading(signInBtn, false);
      const messages = {
        'invalid_credentials': 'Invalid email or password. Please try again.',
        'email_not_confirmed': 'Please verify your email before signing in.',
        'user_not_found': 'No account found with this email address.',
        'too_many_requests': 'Too many attempts. Please try again later.',
      };
      setFormError('signInError', messages[err.code?.toLowerCase()] || err.message || 'Failed to sign in. Please try again.');
    }
  });

  // ─── Email sign up ────────────────────────────────────────────────────────────

  const signUpBtn = document.getElementById('signUpButton');
  document.getElementById('signUpFormElement')?.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors();
    const email = document.getElementById('signUpEmail').value.trim();
    const password = document.getElementById('signUpPassword').value;
    const confirm = document.getElementById('signUpPasswordConfirm').value;

    let hasError = false;
    if (!isValidEmail(email)) { setFieldError('signUpEmailError', 'Please enter a valid email address'); hasError = true; }
    if (password.length < 6) { setFieldError('signUpPasswordError', 'Password must be at least 6 characters'); hasError = true; }
    if (password !== confirm) { setFieldError('signUpPasswordConfirmError', 'Passwords do not match'); hasError = true; }
    if (hasError) return;

    setLoading(signUpBtn, true);
    try {
      const tokens = await signUpWithEmail(email, password);
      await storePendingVerification(tokens);
      setLoading(signUpBtn, false);
      showVerificationPending(tokens.email);
    } catch (err) {
      console.error('Sign up error:', err);
      setLoading(signUpBtn, false);
      const messages = {
        'user_already_exists': 'An account with this email already exists.',
        'weak_password': 'Password is too weak. Please use a stronger password.',
      };
      setFormError('signUpError', messages[err.code?.toLowerCase()] || err.message || 'Failed to create account. Please try again.');
    }
  });

  // ─── Password reset ───────────────────────────────────────────────────────────

  const resetBtn = document.getElementById('resetButton');
  document.getElementById('passwordResetFormElement')?.addEventListener('submit', async e => {
    e.preventDefault();
    clearResetMessages();
    const email = document.getElementById('resetEmail').value.trim();
    if (!email) return setFormError('resetError', 'Please enter your email address.');

    setLoading(resetBtn, true);
    try {
      await sendPasswordReset(email);
      document.getElementById('resetSuccess').textContent = 'Password reset email sent! Check your inbox.';
      document.getElementById('resetEmail').value = '';
    } catch (err) {
      console.error('Password reset error:', err);
      setFormError('resetError', err.message || 'Failed to send password reset email.');
    } finally {
      setLoading(resetBtn, false);
    }
  });

  // ─── Email verification pending ───────────────────────────────────────────────

  const checkVerBtn = document.getElementById('checkVerificationButton');
  checkVerBtn?.addEventListener('click', async () => {
    clearVerificationMessages();
    setLoading(checkVerBtn, true);
    try {
      const { pendingAccessToken, pendingRefreshToken } = await new Promise(r =>
        chrome.storage.session.get(['pendingAccessToken', 'pendingRefreshToken'], r)
      );
      const { pendingUserEmail, pendingUserId } = await new Promise(r =>
        chrome.storage.local.get(['pendingUserEmail', 'pendingUserId'], r)
      );
      if (!pendingAccessToken) throw new AuthError('NO_PENDING', 'No pending verification found');

      const verified = await isEmailVerified(pendingAccessToken);
      if (!verified) {
        setLoading(checkVerBtn, false);
        return void (document.getElementById('verificationError').textContent =
          'Email not verified yet. Please click the link in your email first.');
      }

      await chrome.storage.local.set({ isAuthenticated: true, userEmail: pendingUserEmail, userId: pendingUserId, refreshToken: pendingRefreshToken });
      await new Promise(r => chrome.storage.session.set({ accessToken: pendingAccessToken, tokenExpiry: Date.now() + 3600 * 1000 }, r));
      await chrome.storage.local.remove(['pendingVerification', 'pendingUserEmail', 'pendingUserId']);
      await new Promise(r => chrome.storage.session.remove(['pendingAccessToken', 'pendingRefreshToken'], r));
      onAuthSuccess();
    } catch (err) {
      console.error('Verification check error:', err);
      setLoading(checkVerBtn, false);
      document.getElementById('verificationError').textContent = 'Failed to check verification status. Please try again.';
    }
  });

  const resendBtn = document.getElementById('resendVerificationButton');
  resendBtn?.addEventListener('click', async () => {
    clearVerificationMessages();
    resendBtn.disabled = true;
    resendBtn.textContent = 'Sending...';
    try {
      const { pendingUserEmail } = await new Promise(r => chrome.storage.local.get(['pendingUserEmail'], r));
      if (!pendingUserEmail) throw new Error('No pending email found');
      await resendVerificationEmail(pendingUserEmail);
      document.getElementById('verificationSuccess').textContent = 'Verification email sent! Check your inbox.';
    } catch (err) {
      console.error('Resend verification error:', err);
      document.getElementById('verificationError').textContent = 'Failed to resend email. Please try again.';
    } finally {
      resendBtn.disabled = false;
      resendBtn.textContent = 'Resend verification email';
    }
  });

  document.getElementById('backToSignInButton')?.addEventListener('click', () => {
    chrome.storage.local.remove(['pendingVerification', 'pendingUserEmail', 'pendingUserId']);
    chrome.storage.session.remove(['pendingAccessToken', 'pendingRefreshToken']);
    document.getElementById('verificationPending')?.classList.remove('active');
    signInForm?.classList.add('active');
    clearErrors();
  });
});
```

- [ ] **Step 2: Update auth.html to load supabase-config.js instead of firebase-config.js**

In `src/auth/auth.html`, find the script tag that loads `firebase-config.js`:

```html
<script src="../config/firebase-config.js"></script>
```

Replace with:

```html
<script src="../config/supabase-config.js"></script>
```

- [ ] **Step 3: Smoke test — sign up flow**

Load the extension, click the icon. In the auth window:
1. Create a new account with a real email
2. Check that a verification email arrives
3. Click verify, return to extension, click "Check verification"
4. Should open the scraper window

- [ ] **Step 4: Smoke test — Google OAuth**

Click "Sign in with Google" — a Google popup should appear, authorize, and land on the scraper window.

- [ ] **Step 5: Commit**

```bash
git add src/auth/auth.js src/auth/auth.html
git commit -m "feat: rewrite auth to use Supabase Auth REST (email/password + Google OAuth)"
```

---

## Task 5: Rewrite src/services/lists-api.js

**Files:**
- Rewrite: `src/services/lists-api.js`

All Firestore calls replaced with PostgREST. The public API (`window.ListsAPI`) keeps the same shape so `window.js` needs minimal changes.

- [ ] **Step 1: Write new lists-api.js**

Overwrite `src/services/lists-api.js` with:

```js
function sbHeaders(accessToken, extra = {}) {
  const { anonKey } = window.supabaseConfig;
  return {
    'apikey': anonKey,
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function restGet(accessToken, path) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/rest/v1/${path}`, { headers: sbHeaders(accessToken) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || data.hint || 'Request failed');
  return data;
}

async function restPost(accessToken, path, body) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: 'POST',
    headers: sbHeaders(accessToken, { 'Prefer': 'return=representation' }),
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || data.hint || 'Request failed');
  return data;
}

async function restPatch(accessToken, path, body) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: 'PATCH',
    headers: sbHeaders(accessToken, { 'Prefer': 'return=representation' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.hint || 'Request failed');
  }
}

async function restDelete(accessToken, path) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: 'DELETE',
    headers: sbHeaders(accessToken),
  });
  if (!res.ok && res.status !== 404) {
    const data = await res.json();
    throw new Error(data.message || data.hint || 'Request failed');
  }
}

function normalizeList(row) {
  return {
    listId: row.id,
    name: row.name,
    itemCount: row.item_count,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    expiresAt: new Date(row.expires_at),
  };
}

function normalizeItem(row) {
  const item = { 'Business Name': row.business_name, 'Extraction Date': row.extraction_date || '' };
  if (row.address) item['Address'] = row.address;
  if (row.rating) item['Rating'] = row.rating;
  if (row.review_count != null) item['Review Count'] = row.review_count;
  if (row.category) item['Category'] = row.category;
  if (row.phone_number) item['Phone Number'] = row.phone_number;
  if (row.website) item['Website'] = row.website;
  if (row.google_maps_url) item['Google Maps URL'] = row.google_maps_url;
  if (row.price_range) item['Price Range'] = row.price_range;
  return item;
}

async function getConfigValue(accessToken, key, defaultValue) {
  try {
    const rows = await restGet(accessToken, `config?key=eq.${key}`);
    return rows[0] ? parseInt(rows[0].value, 10) : defaultValue;
  } catch {
    return defaultValue;
  }
}

async function createList(accessToken, userId, name) {
  const listTTLDays = await getConfigValue(accessToken, 'list_ttl_days', 14);
  const expiresAt = new Date(Date.now() + listTTLDays * 24 * 60 * 60 * 1000).toISOString();
  const rows = await restPost(accessToken, 'lists', { user_id: userId, name, expires_at: expiresAt });
  return normalizeList(rows[0]);
}

async function getUserLists(accessToken, userId) {
  const today = new Date().toISOString();
  const rows = await restGet(accessToken, `lists?user_id=eq.${userId}&expires_at=gt.${today}&order=updated_at.desc`);
  return rows.map(normalizeList);
}

async function getListWithKeys(accessToken, userId, listId) {
  const listRows = await restGet(accessToken, `lists?id=eq.${listId}&user_id=eq.${userId}`);
  if (!listRows.length) throw new Error('List not found');
  const itemRows = await restGet(accessToken, `list_items?list_id=eq.${listId}&select=dedupe_key`);
  return {
    list: normalizeList(listRows[0]),
    dedupeKeys: new Set(itemRows.map(r => r.dedupe_key)),
  };
}

async function getListItems(accessToken, userId, listId, limit = 100, pageToken = null) {
  let path = `list_items?list_id=eq.${listId}&user_id=eq.${userId}&limit=${limit}&order=added_at.desc`;
  if (pageToken) path += `&offset=${pageToken}`;
  const rows = await restGet(accessToken, path);
  return { items: rows.map(normalizeItem), nextPageToken: rows.length === limit ? (parseInt(pageToken || '0', 10) + limit).toString() : null };
}

async function getAllListItems(accessToken, userId, listId) {
  const all = [];
  let offset = 0;
  const pageSize = 500;
  while (true) {
    const path = `list_items?list_id=eq.${listId}&user_id=eq.${userId}&limit=${pageSize}&offset=${offset}&order=added_at.desc`;
    const rows = await restGet(accessToken, path);
    all.push(...rows.map(normalizeItem));
    if (rows.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

async function deleteList(accessToken, userId, listId) {
  await restDelete(accessToken, `list_items?list_id=eq.${listId}&user_id=eq.${userId}`);
  await restDelete(accessToken, `lists?id=eq.${listId}&user_id=eq.${userId}`);
}

async function renameList(accessToken, userId, listId, newName) {
  await restPatch(accessToken, `lists?id=eq.${listId}&user_id=eq.${userId}`, {
    name: newName,
    updated_at: new Date().toISOString(),
  });
}

function generateDedupeKey(item) {
  const str = [
    (item['Business Name'] || '').toLowerCase().trim().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' '),
    (item['Phone Number'] || '').replace(/\D/g, ''),
    (item['Address'] || '').toLowerCase().trim()
      .replace(/\b(street)\b/g, 'st').replace(/\b(avenue)\b/g, 'ave')
      .replace(/\b(road)\b/g, 'rd').replace(/\b(drive)\b/g, 'dr')
      .replace(/\b(boulevard)\b/g, 'blvd').replace(/\b(lane)\b/g, 'ln')
      .replace(/\b(court)\b/g, 'ct').replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' '),
  ].join('|');
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) & 0xffffffff;
  }
  return Math.abs(hash).toString(16);
}

window.ListsAPI = {
  createList,
  getUserLists,
  getListWithKeys,
  getAllListItems,
  getListItems,
  deleteList,
  renameList,
  generateDedupeKey,
};
```

- [ ] **Step 2: Commit**

```bash
git add src/services/lists-api.js
git commit -m "feat: rewrite lists API to use Supabase PostgREST"
```

---

## Task 6: Create src/services/usage-api.js

**Files:**
- Create: `src/services/usage-api.js`

Handles daily usage reads (PostgREST) and item insertion (Edge Function). Exposes the same shape as the original `addItemsToList` and `getDailyUsage` on `window.ListsAPI` so `window.js` call sites don't change.

- [ ] **Step 1: Write usage-api.js**

Create `src/services/usage-api.js`:

```js
async function getDailyUsage(accessToken, userId) {
  const { url, anonKey } = window.supabaseConfig;
  const today = new Date().toISOString().split('T')[0];
  const res = await fetch(
    `${url}/rest/v1/daily_usage?user_id=eq.${userId}&date=eq.${today}`,
    { headers: { 'apikey': anonKey, 'Authorization': `Bearer ${accessToken}` } }
  );
  const rows = await res.json();
  const limit = await getDailyItemLimit(accessToken);
  const itemsAdded = rows[0]?.items_added || 0;
  return { itemsAddedToday: itemsAdded, lastResetDate: today, remaining: Math.max(0, limit - itemsAdded) };
}

async function getDailyItemLimit(accessToken) {
  const { url, anonKey } = window.supabaseConfig;
  const res = await fetch(`${url}/rest/v1/config?key=eq.daily_item_limit`, {
    headers: { 'apikey': anonKey, 'Authorization': `Bearer ${accessToken}` },
  });
  const rows = await res.json();
  return rows[0] ? parseInt(rows[0].value, 10) : 1000;
}

async function checkDailyLimit(accessToken, userId, requestedCount) {
  const usage = await getDailyUsage(accessToken, userId);
  const limit = await getDailyItemLimit(accessToken);
  return { canAdd: usage.remaining >= requestedCount, remaining: usage.remaining, requested: requestedCount, limit };
}

async function addItemsToList(accessToken, userId, listId, items) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/functions/v1/add-items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ listId, items }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to add items');
  return data; // { added, duplicates, limitExceeded, remaining }
}

// Merge into window.ListsAPI (called after lists-api.js loads)
Object.assign(window.ListsAPI, {
  getDailyUsage,
  getDailyItemLimit,
  checkDailyLimit,
  addItemsToList,
});
```

- [ ] **Step 2: Update window.html to load usage-api.js**

In `src/window/window.html`, after the `<script src="../services/lists-api.js">` tag, add:

```html
<script src="../services/usage-api.js"></script>
```

- [ ] **Step 3: Update auth.html to NOT load usage-api.js** (it only needs auth + supabase-config, not lists/usage — no action needed if it wasn't there before)

- [ ] **Step 4: Commit**

```bash
git add src/services/usage-api.js src/window/window.html
git commit -m "feat: add usage-api.js with Edge Function integration for quota enforcement"
```

---

## Task 7: Update src/background/background.js

**Files:**
- Modify: `src/background/background.js`

Two changes: (1) token key renamed from `idToken` → `accessToken` to match new auth, (2) `SIGN_OUT` handler must also call Supabase logout endpoint.

- [ ] **Step 1: Read current background.js**

Open `src/background/background.js`. Identify all occurrences of:
- `idToken` → rename to `accessToken`
- `tokenExpiry` → keep as-is
- The `SIGN_OUT` handler

- [ ] **Step 2: Overwrite background.js**

```js
async function isAuthenticated() {
  return new Promise(resolve => {
    chrome.storage.local.get(['isAuthenticated'], result => {
      resolve(result.isAuthenticated === true);
    });
  });
}

async function handleAuthSuccess(sender) {
  let originalTabId = (await chrome.storage.local.get(['pendingOriginalTabId'])).pendingOriginalTabId;

  if (!originalTabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: false, url: ['https://*/*', 'http://*/*'] });
    if (tab) originalTabId = tab.id;
  }

  const newWindow = await chrome.windows.create({
    url: chrome.runtime.getURL('src/window/window.html'),
    type: 'normal', width: 1200, height: 800, focused: true,
  });

  if (originalTabId) {
    await chrome.storage.session.set({ [`window_${newWindow.id}_originalTab`]: originalTabId });
    await chrome.storage.local.remove('pendingOriginalTabId');
  }

  if (sender.tab?.windowId) {
    try { await chrome.windows.remove(sender.tab.windowId); } catch {}
  }

  return { success: true };
}

chrome.action.onClicked.addListener(async tab => {
  if (!await isAuthenticated()) {
    if (tab.id) await chrome.storage.local.set({ pendingOriginalTabId: tab.id });
    await chrome.windows.create({
      url: chrome.runtime.getURL('src/auth/auth.html'),
      type: 'normal', width: 1100, height: 700, focused: true,
    });
    return;
  }
  const newWindow = await chrome.windows.create({
    url: chrome.runtime.getURL('src/window/window.html'),
    type: 'normal', width: 1200, height: 800, focused: true,
  });
  chrome.storage.session.set({ [`window_${newWindow.id}_originalTab`]: tab.id });
});

chrome.windows.onRemoved.addListener(windowId => {
  chrome.storage.session.remove(`window_${windowId}_originalTab`);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'AUTH_STATE_CHANGED') {
    if (message.authenticated) {
      chrome.storage.local.set({ isAuthenticated: true, userEmail: message.email, userId: message.userId });
    } else {
      chrome.storage.local.remove(['isAuthenticated', 'userEmail', 'userId']);
    }
    return;
  }

  if (message.type === 'SIGN_OUT') {
    chrome.storage.local.remove(['isAuthenticated', 'userEmail', 'userId', 'refreshToken']);
    chrome.storage.session.remove(['accessToken', 'tokenExpiry'], () => { sendResponse({ success: true }); });
    return true;
  }

  if (message.type === 'CHECK_AUTH') {
    chrome.storage.local.get(['isAuthenticated', 'userEmail', 'userId'], result => {
      sendResponse({ authenticated: result.isAuthenticated === true, email: result.userEmail, userId: result.userId });
    });
    return true;
  }

  if (message.type === 'AUTH_SUCCESS') {
    handleAuthSuccess(sender).then(result => sendResponse(result)).catch(err => {
      console.error('Error in AUTH_SUCCESS handler:', err);
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }
});

chrome.runtime.onStartup.addListener(() => { console.log('Extension started'); });
chrome.runtime.onInstalled.addListener(e => {
  if (e.reason === 'install') console.log('Extension installed');
  else if (e.reason === 'update') console.log('Extension updated');
});
```

- [ ] **Step 3: Commit**

```bash
git add src/background/background.js
git commit -m "fix: update background.js token key (idToken → accessToken), clean up SIGN_OUT handler"
```

---

## Task 8: Fix src/content/content.js

**Files:**
- Modify: `src/content/content.js`

Remove the `scraperUseRawData` flag that reads from the host page's `localStorage`. The flag controlled whether to skip classification — its absence means the existing fallback logic already handles this (if classification returns 0 results, raw data is returned automatically).

- [ ] **Step 1: Find the scraperUseRawData read**

Open `src/content/content.js`. Search for `scraperUseRawData`. It appears in function `G()`:

```js
const e="true"===localStorage.getItem("scraperUseRawData"),
```

- [ ] **Step 2: Remove the flag and the branch that uses it**

In `G()`, find these lines:

```js
const e="true"===localStorage.getItem("scraperUseRawData"),t=S(C());
```

and later:

```js
if(e)return console.log("[Pattern Detection] Using raw data (testing flag enabled)"),n;
```

Replace the variable declaration line with:

```js
const t=S(C());
```

And delete the `if(e)return...` line entirely.

- [ ] **Step 3: Verify G() still compiles (no reference to `e` remains)**

Search `content.js` for remaining references to the variable `e` that was the flag — ensure none remain that referenced the removed localStorage read.

- [ ] **Step 4: Commit**

```bash
git add src/content/content.js
git commit -m "security: remove localStorage scraperUseRawData flag from content script (host-page-accessible)"
```

---

## Task 9: Fix src/window/window.js

**Files:**
- Modify: `src/window/window.js`
- Modify: `src/window/window.html`

Three fixes: (1) remove EmailJS init + support form handler, (2) escape `ge()` argument with `xe()`, (3) replace `confirm()` sign-out with direct sign-out. Also update token key references (`idToken` → `accessToken`) and Firebase securetoken endpoint → Supabase refresh endpoint.

**Note:** window.js is minified. Use exact search strings below — each is unique in the file.

- [ ] **Step 1: Fix ge() — add xe() escaping**

Find in `window.js`:

```js
function ge(e){n.innerHTML=`
      <div class="empty-state fade-in" role="alert">
        <span class="material-symbols-outlined empty-state-icon" aria-hidden="true" style="color: var(--color-error);">error</span>
        <h3>${e}</h3>
```

Replace `${e}` with `${xe(e)}`:

```js
function ge(e){n.innerHTML=`
      <div class="empty-state fade-in" role="alert">
        <span class="material-symbols-outlined empty-state-icon" aria-hidden="true" style="color: var(--color-error);">error</span>
        <h3>${xe(e)}</h3>
```

- [ ] **Step 2: Remove EmailJS init**

Find and delete:

```js
emailjs.init("ZoO64fE3z_ZYFoOti");
```

- [ ] **Step 3: Remove support form submit handler**

Find the block that starts with `O&&O.addEventListener("submit",async function(e){` (the support form submit) and ends with its closing `});`. Delete the entire block.

Also delete the EmailJS-related variable declarations near the top of DOMContentLoaded:
```js
const q=document.getElementById("supportButton"),...
```
and the `V()` function (support modal close) and all event listeners for `q`, `R`, `F`, `U`, `O`, `G` that relate to the support modal.

- [ ] **Step 4: Replace confirm() sign-out with direct sign-out**

Find:

```js
T&&T.addEventListener("click",async function(){j(),confirm("Are you sure you want to sign out?")&&chrome.storage.local.remove(["isAuthenticated","userEmail","userId"],()=>{window.location.href=chrome.runtime.getURL("src/auth/auth.html")})})
```

Replace with:

```js
T&&T.addEventListener("click",async function(){
  j();
  chrome.storage.local.remove(["isAuthenticated","userEmail","userId","refreshToken"]);
  chrome.storage.session.remove(["accessToken","tokenExpiry"],()=>{
    window.location.href=chrome.runtime.getURL("src/auth/auth.html");
  });
});
```

- [ ] **Step 5: Replace Firebase token refresh with Supabase**

Search for this exact string (the Firebase securetoken call):
```
securetoken.googleapis.com/v1/token
```

The surrounding function fetches a new token using `grant_type=refresh_token` against Firebase. Replace the entire inline async refresh function with:

```js
async function(refreshToken){
  const{url,anonKey}=window.supabaseConfig;
  const res=await fetch(`${url}/auth/v1/token?grant_type=refresh_token`,{
    method:"POST",
    headers:{"Content-Type":"application/json","apikey":anonKey},
    body:JSON.stringify({refresh_token:refreshToken})
  });
  if(!res.ok){const e=await res.json();throw new Error(e.msg||e.error_description||"Failed to refresh token")}
  const a=await res.json(),o=Date.now()+1e3*parseInt(a.expires_in||3600);
  await new Promise(e=>{chrome.storage.local.set({refreshToken:a.refresh_token},e)});
  await new Promise(e=>{chrome.storage.session.set({accessToken:a.access_token,tokenExpiry:o},e)});
  return a.access_token
}
```

Then find and replace all remaining `idToken` references in `S()`:

| Find | Replace |
|------|---------|
| `chrome.storage.session.get(["idToken","tokenExpiry"]` | `chrome.storage.session.get(["accessToken","tokenExpiry"]` |
| `e.idToken&&e.tokenExpiry` | `e.accessToken&&e.tokenExpiry` |
| `return e.idToken` | `return e.accessToken` |

- [ ] **Step 6: Update window.html script tags**

In `src/window/window.html`:

1. Delete:
```html
<script src="../lib/emailjs.min.js"></script>
```

2. Ensure script load order is (add missing lines):
```html
<script src="../config/supabase-config.js"></script>
<script src="../services/lists-api.js"></script>
<script src="../services/usage-api.js"></script>
<script src="../lib/xlsx.full.min.js"></script>
<script src="window.js"></script>
```

`supabase-config.js` MUST load before `lists-api.js`, `usage-api.js`, and `window.js`.

- [ ] **Step 7: Smoke test window.js**

Load extension, go to Google Maps, search for restaurants, click extension icon. Verify:
- Data extracts successfully
- Can create a list and add items
- Daily usage counter shows
- Sign out works (no confirm dialog, redirects to auth page)
- Error messages in results area are HTML-escaped (test by triggering an error)

- [ ] **Step 8: Commit**

```bash
git add src/window/window.js src/window/window.html
git commit -m "security: fix ge() XSS, remove EmailJS, replace confirm() sign-out, fix token key references"
```

---

## Task 10: Final Integration Smoke Test

- [ ] **Step 1: Reload extension**

In `chrome://extensions`, click the reload button on SmartScraper.

- [ ] **Step 2: Verify security fixes**

```
✓ chrome://extensions shows no errors
✓ manifest has no oauth2 block
✓ web_accessible_resources does NOT include supabase-config.js or firebase-config.js
✓ content_scripts.matches is restricted to google.com/maps URLs
```

- [ ] **Step 3: Verify auth flows**

```
✓ Email sign up → receives verification email
✓ Email verification check works
✓ Email sign in works
✓ Google OAuth sign in works
✓ Sign out clears session, redirects to auth page
✓ Password reset email sends
```

- [ ] **Step 4: Verify data flows on Google Maps**

```
✓ Navigate to maps.google.com, search "restaurants near me"
✓ Click extension icon → opens scraper window
✓ Click "Extract Business Data" → results appear
✓ Create a new list
✓ Add results to list
✓ Verify items appear under Saved Lists
✓ Export to CSV works
✓ Export to XLSX works
✓ Delete list works
✓ Daily usage counter updates
```

- [ ] **Step 5: Verify daily quota enforcement**

In Supabase SQL Editor, temporarily set daily limit low:
```sql
UPDATE public.config SET value = '2' WHERE key = 'daily_item_limit';
```
Try to add more than 2 items. Verify toast shows "Daily Limit" message.
Reset:
```sql
UPDATE public.config SET value = '1000' WHERE key = 'daily_item_limit';
```

- [ ] **Step 6: Verify content script scope**

```
✓ Open a non-Maps page (e.g. wikipedia.org)
✓ Check DevTools console — content script should NOT be injected
✓ Open google.com/maps — content script should be present
```

- [ ] **Step 7: Final commit**

```bash
git add -A
git commit -m "chore: SmartScraper v1.1.0 — Supabase migration + security hardening complete"
```
