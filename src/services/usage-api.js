async function getDailyUsage(accessToken, userId) {
  return { itemsAddedToday: 0, lastResetDate: new Date().toISOString().split('T')[0], remaining: 999999 };
}

async function getDailyItemLimit(accessToken) {
  return 999999;
}

async function checkDailyLimit(accessToken, userId, requestedCount) {
  return { canAdd: true, remaining: 999999, requested: requestedCount, limit: 999999 };
}

async function addItemsToList(accessToken, userId, listId, items) {
  const { url, anonKey } = window.supabaseConfig;
  const headers = {
    'apikey': anonKey,
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  // Get existing dedupe keys for this list
  const existRes = await fetch(`${url}/rest/v1/list_items?list_id=eq.${listId}&select=dedupe_key`, { headers });
  const existingRows = await existRes.json();
  const existingKeys = new Set(existingRows.map(r => r.dedupe_key));

  // Get current item_count
  const listRes = await fetch(`${url}/rest/v1/lists?id=eq.${listId}`, { headers });
  const listRows = await listRes.json();
  const currentCount = listRows[0]?.item_count || 0;

  // Filter duplicates, map to DB rows
  let duplicates = 0;
  const newRows = [];
  for (const item of items) {
    const key = window.ListsAPI.generateDedupeKey(item);
    if (existingKeys.has(key)) { duplicates++; continue; }
    existingKeys.add(key);
    newRows.push({
      dedupe_key: key,
      list_id: listId,
      user_id: userId,
      business_name: item['Business Name'] || '',
      address: item['Address'] || null,
      rating: item['Rating'] ? String(item['Rating']) : null,
      review_count: item['Review Count'] ? parseInt(String(item['Review Count']).replace(/\D/g, ''), 10) || null : null,
      category: item['Category'] || null,
      phone_number: item['Phone Number'] || null,
      website: item['Website'] || null,
      google_maps_url: item['Google Maps URL'] || null,
      price_range: item['Price Range'] || null,
      extraction_date: item['Extraction Date'] || new Date().toISOString().split('T')[0],
    });
  }

  // Batch upsert
  let added = 0;
  for (let i = 0; i < newRows.length; i += 500) {
    const batch = newRows.slice(i, i + 500);
    const res = await fetch(`${url}/rest/v1/list_items`, {
      method: 'POST',
      headers: { ...headers, 'Prefer': 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(batch),
    });
    if (res.ok || res.status === 201) added += batch.length;
  }

  // Update list metadata
  if (added > 0) {
    await fetch(`${url}/rest/v1/lists?id=eq.${listId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ item_count: currentCount + added, updated_at: new Date().toISOString() }),
    });
  }

  return { added, duplicates, limitExceeded: 0, remaining: 999999 };
}

Object.assign(window.ListsAPI, {
  getDailyUsage,
  getDailyItemLimit,
  checkDailyLimit,
  addItemsToList,
});
