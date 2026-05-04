import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

  if (!items.every(i => i && typeof i === 'object')) {
    return json({ error: 'All items must be non-null objects' }, 400)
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
    return json({ added: 0, duplicates: 0, limitExceeded: items.length, failed: 0, remaining: 0 }, 429)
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
  let failed = 0
  for (let i = 0; i < newRows.length; i += 500) {
    const batch = newRows.slice(i, i + 500)
    const { error: upsertError } = await supabase
      .from('list_items')
      .upsert(batch, { onConflict: 'list_id,dedupe_key' })
    if (upsertError) {
      console.error('Batch upsert failed:', upsertError.message)
      failed += batch.length
    } else {
      added += batch.length
    }
  }

  if (added > 0) {
    const { error: rpcError } = await supabase.rpc('increment_daily_usage', {
      p_user_id: user.id,
      p_date: today,
      p_count: added,
    })
    if (rpcError) {
      console.error('increment_daily_usage failed:', rpcError.message)
      return json({ error: 'Failed to record usage — items were inserted. Retry is safe.' }, 500)
    }

    const { error: listUpdateError } = await supabase
      .from('lists')
      .update({ item_count: list.item_count + added, updated_at: new Date().toISOString() })
      .eq('id', listId)
    if (listUpdateError) console.error('list metadata update failed:', listUpdateError.message)
  }

  return json({ added, duplicates, limitExceeded, failed, remaining: Math.max(0, remaining - added) })
})
