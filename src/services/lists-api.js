function sbHeaders(accessToken, extra = {}) {
  const { anonKey } = window.supabaseConfig;
  return {
    'apikey': anonKey,
    'Authorization': `Bearer ${accessToken || anonKey}`,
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
