# SmartScraper — Migração Firebase → Supabase + Security Fixes

**Date:** 2026-05-02  
**Status:** Approved

## Objetivo

Substituir Firebase Auth + Firestore por Supabase Auth + Postgres. Resolver todos os problemas de segurança identificados na auditoria. Remover dependência do EmailJS.

## Contexto

Auditoria identificou:
- Firebase API key hardcoded em arquivo versionado (`firebase-config.js`)
- `firebase-config.js` exposto como `web_accessible_resource` com `matches: ["<all_urls>"]` — qualquer site pode ler a chave
- EmailJS user ID hardcoded (`ZoO64fE3z_ZYFoOti`)
- Content script injetado em `<all_urls>` (desnecessário)
- `localStorage` compartilhado com página host no content script
- `ge()` injeta strings sem escape em `innerHTML`
- `confirm()` usado para sign-out

## Arquitetura

### Sem SDK, sem build system
Mantém padrão atual: chamadas REST diretas via `fetch`. Supabase expõe Auth REST (`/auth/v1/*`) e PostgREST (`/rest/v1/*`) compatíveis com esse padrão.

### Estrutura de arquivos

```
src/
  config/
    supabase-config.js          ← substitui firebase-config.js (NÃO web_accessible)
  auth/
    auth.js                     ← reescrito para Supabase Auth REST
    auth.html / auth.css        ← sem mudança estrutural
  background/
    background.js               ← atualiza referências, lógica igual
  services/
    lists-api.js                ← reescrito para PostgREST
    usage-api.js                ← novo: chama Edge Function de quota
  content/
    content.js                  ← fix: localStorage → chrome.storage.local
  window/
    window.js                   ← remove EmailJS, fix ge(), fix sign-out modal
supabase/
  functions/
    add-items/
      index.ts                  ← Edge Function de quota atômica
  migrations/
    001_initial_schema.sql      ← schema completo + RLS
    002_seed_config.sql         ← valores default de config
manifest.json                   ← atualiza WAR, restringe content_scripts
```

### Fluxo de autenticação

**Email/senha:**
```
Login  → POST /auth/v1/token?grant_type=password  → { access_token, refresh_token }
Signup → POST /auth/v1/signup                      → { access_token, refresh_token }
Refresh → POST /auth/v1/token?grant_type=refresh_token
Logout → POST /auth/v1/logout
```

**Google OAuth:**
```
1. GET /auth/v1/authorize?provider=google&redirect_to=<ext_url>&skip_http_redirect=true
   → retorna { url }
2. chrome.identity.launchWebAuthFlow({ url, interactive: true })
   → callback URL contém #access_token=...&refresh_token=...
3. Extrai tokens do hash, armazena em chrome.storage
```

**Storage de tokens:**
- `access_token` → `chrome.storage.session` (expira com browser)
- `refresh_token` → `chrome.storage.local` (persistente)
- Refresh automático 5 min antes do expiry (igual implementação atual)

### Schema do banco

```sql
-- Perfil (extensão de auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  last_login TIMESTAMPTZ,
  extraction_count INTEGER DEFAULT 0,
  total_businesses_extracted INTEGER DEFAULT 0
);

-- Listas
CREATE TABLE lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  item_count INTEGER DEFAULT 0
);

-- Itens (dedupe_key + list_id = PK)
CREATE TABLE list_items (
  dedupe_key TEXT NOT NULL,
  list_id UUID NOT NULL REFERENCES lists ON DELETE CASCADE,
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
  added_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (list_id, dedupe_key)
);

-- Quota diária
CREATE TABLE daily_usage (
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  items_added INTEGER DEFAULT 0,
  PRIMARY KEY (user_id, date)
);

-- Config global (read-only para client)
CREATE TABLE config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

### RLS Policies

Todas as tabelas com RLS habilitado.

| Tabela | Política |
|--------|----------|
| `profiles` | `id = auth.uid()` em SELECT/INSERT/UPDATE |
| `lists` | `user_id = auth.uid()` em SELECT/INSERT/UPDATE/DELETE |
| `list_items` | `user_id = auth.uid()` em SELECT/INSERT/UPDATE/DELETE |
| `daily_usage` | `user_id = auth.uid()` em SELECT/INSERT/UPDATE |
| `config` | SELECT para todos autenticados; sem INSERT/UPDATE/DELETE do client |

### Edge Function: `add-items`

**Por que existe:** impede bypass de quota diária via múltiplos requests simultâneos. Toda adição de items passa por aqui.

**Runtime:** Deno (TypeScript). Usa `@supabase/supabase-js` com `service_role` key internamente — client nunca vê a service key.

**Endpoint:** `POST /functions/v1/add-items`  
**Auth:** `Authorization: Bearer <access_token>`

**Input:**
```json
{
  "listId": "uuid",
  "items": [{ "Business Name": "...", "Address": "...", ... }]
}
```

**Lógica:**
1. Verifica JWT → extrai `user_id`
2. Lê `config` → `daily_item_limit`, `list_ttl_days`
3. Lê `daily_usage` para `user_id` + hoje
4. Calcula `remaining = limit - items_added`
5. Se `remaining <= 0` → retorna 429 `{ added: 0, limitExceeded: items.length, remaining: 0 }`
6. Fatia `items` para `items.slice(0, remaining)` — descarta excess
7. Upsert `list_items` em batch (500/vez) dentro de transaction
8. `INSERT INTO daily_usage ... ON CONFLICT DO UPDATE SET items_added = items_added + count`
9. `UPDATE lists SET item_count = item_count + count, updated_at = now()`
10. Retorna `{ added, duplicates, limitExceeded, remaining }`

**Output:**
```json
{
  "added": 42,
  "duplicates": 3,
  "limitExceeded": 0,
  "remaining": 958
}
```

### Operações diretas via PostgREST (sem Edge Function)

| Operação | Método | Endpoint |
|----------|--------|----------|
| Criar lista | POST | `/rest/v1/lists` |
| Listar listas | GET | `/rest/v1/lists?user_id=eq.{id}&order=updated_at.desc` |
| Renomear lista | PATCH | `/rest/v1/lists?id=eq.{listId}` |
| Deletar lista | DELETE | `/rest/v1/lists?id=eq.{listId}` (cascade deleta items) |
| Buscar items | GET | `/rest/v1/list_items?list_id=eq.{id}&limit=500&offset=N` |
| Quota do dia | GET | `/rest/v1/daily_usage?user_id=eq.{id}&date=eq.today` |
| Config | GET | `/rest/v1/config` |

### Configuração do manifest.json

**Remover:**
- `oauth2` block — `chrome.identity.getAuthToken` não é mais usado; Google OAuth agora via `launchWebAuthFlow`
- `key` field — manter se a extensão estiver publicada na Chrome Web Store (garante ID determinístico); remover em desenvolvimento local

**Manter em `permissions`:** `identity` — necessário para `chrome.identity.launchWebAuthFlow`

**`supabase-config.js` (não web_accessible):**
```js
window.supabaseConfig = {
  url: "https://SEU_PROJETO.supabase.co",
  anonKey: "eyJ..."  // anon key — segura por design, protegida por RLS
};
```

**Atualizar `web_accessible_resources`:**
```json
{
  "resources": ["src/window/window.html", "src/auth/auth.html", "src/lib/xlsx.full.min.js"],
  "matches": ["<all_urls>"]
}
```
`supabase-config.js`, `emailjs.min.js` removidos.

**Atualizar `content_scripts.matches`:**
```json
["https://maps.google.com/*", "https://www.google.com/maps/*"]
```

**Atualizar `host_permissions`:**
```json
["https://*.supabase.co/*"]
```

## Security Fixes (todos incluídos)

| # | Problema | Fix |
|---|----------|-----|
| 1 | Firebase API key hardcoded | Substituído por Supabase anon key (segura por design) |
| 2 | `firebase-config.js` em web_accessible_resources | Removido — `supabase-config.js` não é WAR |
| 3 | EmailJS key hardcoded | Removido junto com formulário de suporte |
| 4 | `web_accessible_resources` com `<all_urls>` excessivo | Reduzido ao mínimo necessário |
| 5 | Content script em `<all_urls>` | Restrito a URLs do Google Maps |
| 6 | `localStorage` no content script | Trocado por `chrome.storage.local` |
| 7 | `ge()` sem escape em innerHTML | Sanitizado com `xe()` |
| 8 | `confirm()` para sign-out | Trocado por modal existente |

## Migração de Dados Existentes

Script one-time `scripts/migrate-firestore-to-supabase.js`:
1. Lê todos os usuários + dados do Firestore via service account
2. Cria usuários no Supabase Auth via Admin API
3. Insere `profiles`, `lists`, `list_items`, `daily_usage`
4. Verifica contagens antes/depois

Fora do escopo desta implementação — executado manualmente pelo operador.

## Fora do Escopo

- Mudança visual na UI
- Novos features
- Sistema de suporte (EmailJS removido, sem substituto)
- Build system / bundler
