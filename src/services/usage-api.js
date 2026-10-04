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
    'Authorization': `Bearer ${accessToken || anonKey}`,
    'Content-Type': 'application/json',
  };

  // Get existing dedupe keys for this list
  let existingKeys = new Set();
  try {
    const existRes = await fetch(`${url}/rest/v1/list_items?list_id=eq.${listId}&select=dedupe_key`, { headers });
    if (existRes.ok) {
      const existingRows = await existRes.json();
      existingKeys = new Set(existingRows.map(r => r.dedupe_key));
      console.log(`Fetched ${existingKeys.size} existing dedupe keys for list ${listId}`);
    } else {
      const err = await existRes.json().catch(() => ({}));
      console.warn('Failed to fetch existing keys (might be a new list):', err);
    }
  } catch (err) {
    console.error('Exception fetching existing keys:', err);
  }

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
  console.log('Attempting to add items to list:', { listId, userId, itemsCount: items.length, newRowsCount: newRows.length });
  
  if (newRows.length === 0) {
    console.log('No new items to add (all duplicates or empty input).');
  }

  for (let i = 0; i < newRows.length; i += 500) {
    const batch = newRows.slice(i, i + 500);
    console.log(`Sending batch ${i/500 + 1}:`, batch);
    try {
      const res = await fetch(`${url}/rest/v1/list_items`, {
        method: 'POST',
        headers: { ...headers, 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(batch),
      });
      
      if (res.ok || res.status === 201) {
        added += batch.length;
        console.log(`Batch ${i/500 + 1} added successfully.`);
      } else {
        const errorData = await res.json().catch(() => ({}));
        console.error(`Failed to add batch ${i/500 + 1}:`, {
          status: res.status,
          statusText: res.statusText,
          error: errorData
        });
      }
    } catch (err) {
      console.error(`Exception during batch ${i/500 + 1} insertion:`, err);
    }
  }

  // Update list metadata
  if (added > 0) {
    console.log(`Updating list metadata for ${listId} with added count: ${added}. New total: ${currentCount + added}`);
    try {
      const res = await fetch(`${url}/rest/v1/lists?id=eq.${listId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ 
          item_count: currentCount + added, 
          updated_at: new Date().toISOString() 
        }),
      });
      if (res.ok) {
        console.log('List metadata updated successfully');
      } else {
        const errorData = await res.json().catch(() => ({}));
        console.error('Failed to update list metadata:', {
          status: res.status,
          error: errorData
        });
      }
    } catch (err) {
      console.error('Exception during list metadata update:', err);
    }
  }

  return { added, duplicates, limitExceeded: 0, remaining: 999999 };
}

Object.assign(window.ListsAPI, {
  getDailyUsage,
  getDailyItemLimit,
  checkDailyLimit,
  addItemsToList,
});
