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
  return data;
}

Object.assign(window.ListsAPI, {
  getDailyUsage,
  getDailyItemLimit,
  checkDailyLimit,
  addItemsToList,
});
