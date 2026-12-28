// Listas salvas 100% locais (chrome.storage.local). Sem banco, sem rede.
// Mantém a mesma interface que window.js já usa (window.ListsAPI).
window.supabaseConfig = { anonKey: "local", userId: "local" };

const LISTS_KEY = 'localLists';
const itemsKey = (listId) => `localListItems_${listId}`;

async function readLists() {
  const data = await chrome.storage.local.get(LISTS_KEY);
  return data[LISTS_KEY] || [];
}

function writeLists(lists) {
  return chrome.storage.local.set({ [LISTS_KEY]: lists });
}

function normalizeList(row) {
  return {
    listId: row.id,
    name: row.name,
    itemCount: row.itemCount,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
    runInfo: row.runInfo || '',
  };
}

// Listas antigas não têm Place ID: o link também conta, para não duplicar a empresa.
function itemKeys(item) {
  const keys = [item['Place ID'], item['Google Maps URL']].filter(Boolean);
  return keys.length ? keys : [generateDedupeKey(item)];
}

function generateDedupeKey(item) {
  return [
    (item['Business Name'] || '').toLowerCase().trim().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' '),
    (item['Phone Number'] || '').replace(/\D/g, ''),
    (item['Address'] || '').toLowerCase().trim().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' '),
  ].join('|');
}

async function createList(_token, _userId, name, extra = {}) {
  const now = new Date().toISOString();
  const row = { id: crypto.randomUUID(), name, itemCount: 0, createdAt: now, updatedAt: now, runInfo: extra.runInfo || '' };
  const lists = await readLists();
  lists.unshift(row);
  await writeLists(lists);
  return normalizeList(row);
}

async function getUserLists() {
  const lists = await readLists();
  return lists.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(normalizeList);
}

async function getAllListItems(_token, _userId, listId) {
  const data = await chrome.storage.local.get(itemsKey(listId));
  return data[itemsKey(listId)] || [];
}

async function deleteList(_token, _userId, listId) {
  await writeLists((await readLists()).filter((l) => l.id !== listId));
  await chrome.storage.local.remove(itemsKey(listId));
}

async function renameList(_token, _userId, listId, newName) {
  const lists = await readLists();
  const list = lists.find((l) => l.id === listId);
  if (list) {
    list.name = newName;
    list.updatedAt = new Date().toISOString();
    await writeLists(lists);
  }
}

async function addItemsToList(_token, _userId, listId, items) {
  const existing = await getAllListItems(null, null, listId);
  const keys = new Set(existing.flatMap(itemKeys));
  const fresh = [];
  let duplicates = 0;
  for (const item of items) {
    const own = itemKeys(item);
    if (own.some((key) => keys.has(key))) { duplicates++; continue; }
    own.forEach((key) => keys.add(key));
    fresh.push(item);
  }
  const all = fresh.concat(existing);
  await chrome.storage.local.set({ [itemsKey(listId)]: all });
  const lists = await readLists();
  const list = lists.find((l) => l.id === listId);
  if (list) {
    list.itemCount = all.length;
    list.updatedAt = new Date().toISOString();
    await writeLists(lists);
  }
  return { added: fresh.length, duplicates, limitExceeded: 0, remaining: Infinity };
}

async function getDailyUsage() {
  return { itemsAddedToday: 0, remaining: Infinity };
}

async function getDailyItemLimit() {
  return Infinity;
}

window.ListsAPI = {
  createList,
  getUserLists,
  getAllListItems,
  deleteList,
  renameList,
  addItemsToList,
  generateDedupeKey,
  getDailyUsage,
  getDailyItemLimit,
};
