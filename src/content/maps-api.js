// Lê os resultados de busca pela mesma requisição que o Maps usa (mesma origem, mesmos
// cookies), em vez de rolar a lista. Formato não documentado: tudo é defensivo e, se
// falhar, quem chama cai no método por scroll.

const PAGE_SIZE = 20;

function searchContext() {
  const m = location.href.match(/\/maps\/search\/([^/@?]+)\/?@(-?\d+\.\d+),(-?\d+\.\d+),([\d.]+)z/);
  return m
    ? { q: decodeURIComponent(m[1].replace(/\+/g, ' ')), lat: parseFloat(m[2]), lng: parseFloat(m[3]), zoom: parseFloat(m[4]) }
    : null;
}

function syntheticUrl(offset) {
  const c = searchContext();
  if (!c) return null;
  const dist = Math.round((156543.03 * Math.cos((c.lat * Math.PI) / 180)) / Math.pow(2, c.zoom) * 1024);
  const pb =
    `!4m12!1m3!1d${dist}!2d${c.lng}!3d${c.lat}!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!7i${PAGE_SIZE}!8i${offset}` +
    '!10b1!12m8!1m1!18b1!2m3!5m1!6e2!20e3!10b1!16b1!19m4!2m3!1i360!2i120!4i8!20m57!2m2!1i203!2i100!3m2!2i4!5b1' +
    '!6m6!1m2!1i86!2i86!1m2!1i408!2i240!7m42!1m3!1e1!2b0!3e3!1m3!1e2!2b1!3e2!1m3!1e2!2b0!3e3!1m3!1e8!2b0!3e3' +
    '!1m3!1e10!2b0!3e3!1m3!1e10!2b1!3e2!1m3!1e9!2b1!3e2!1m3!1e10!2b0!3e3!1m3!1e10!2b1!3e2!1m3!1e10!2b0!3e4!2b1!4b1!9b0';
  const lang = encodeURIComponent(document.documentElement.lang || 'pt-BR');
  return `${location.origin}/search?tbm=map&authuser=0&hl=${lang}&pb=${pb}&q=${encodeURIComponent(c.q)}&tch=1&ech=1`;
}

// Prefere a requisição que a própria página fez (mesmas flags => mesmos campos).
function pageUrl(offset) {
  const captured = document.documentElement.dataset.mapsSearchUrl;
  if (captured) {
    if (/!8i\d+/.test(captured)) return captured.replace(/!8i\d+/, `!8i${offset}`);
    if (/!7i\d+/.test(captured)) return captured.replace(/!7i\d+/, `!7i${PAGE_SIZE}!8i${offset}`);
  }
  return syntheticUrl(offset);
}

async function fetchPage(offset) {
  const url = pageUrl(offset);
  if (!url) return null;
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = (await res.text()).replace(/\/\*""\*\/\s*$/, '');
  // A resposta vem embrulhada em {"d": "..."} ou direta, conforme a requisição capturada.
  const body = text.startsWith('{') ? JSON.parse(text).d : text;
  const data = JSON.parse(body.replace(/^\)\]\}'\n/, ''));
  // Lista em [0][1][n][14] (primeira busca) ou em [64][n][1] (requisição da rolagem).
  const places = Array.isArray(data[64]) ? data[64].map((it) => it && it[1]) : ((data[0] && data[0][1]) || []).map((it) => it && it[14]);
  return places.filter((p) => p && p[11]);
}

// Busca páginas de 4 em 4, em paralelo, até a primeira página incompleta.
async function fetchAllPlaces(maxPages = 12) {
  const places = [];
  for (let start = 0; start < maxPages; start += 4) {
    const batch = await Promise.all(
      [0, 1, 2, 3].map((k) =>
        fetchPage((start + k) * PAGE_SIZE).catch((e) => {
          console.warn('[MapsAPI]', e.message);
          return null;
        }),
      ),
    );
    let finished = false;
    for (const page of batch) {
      if (!page) { finished = true; break; }
      places.push(...page);
      if (page.length < PAGE_SIZE) { finished = true; break; }
    }
    if (finished) break;
  }
  return places;
}

function placeFields(p) {
  const cats = (Array.isArray(p[13]) ? p[13] : []).filter((x) => typeof x === 'string');
  const count = p[4] && p[4][8];
  return {
    id: p[10],
    category: cats[0] || '',
    secondary: cats.slice(1).join(', '),
    address: Array.isArray(p[2]) ? p[2].filter(Boolean).join(', ') : '',
    website: (p[7] && typeof p[7][0] === 'string' && p[7][0]) || '',
    phone: (p[178] && p[178][0] && typeof p[178][0][0] === 'string' && p[178][0][0]) || '',
    rating: p[4] && typeof p[4][7] === 'number' ? String(p[4][7]) : '',
    reviews: typeof count === 'number' ? `(${count})` : '',
  };
}

// Completa uma empresa já lida da página com os dados da API.
function applyPlace(company, p) {
  const f = placeFields(p);
  if (f.category) company.Category = f.category;
  if (f.secondary) company['Secondary Categories'] = f.secondary;
  if (f.address) company.Address = f.address;
  if (f.website) company.Website = f.website;
  if (f.phone && !company['Phone Number']) company['Phone Number'] = f.phone;
  if (f.rating && !company.Rating) company.Rating = f.rating;
  if (f.reviews && !company['Review Count']) company['Review Count'] = f.reviews;
}

async function enrichFromSearch(companies) {
  try {
    const byId = new Map(companies.filter((c) => c['Place ID']).map((c) => [c['Place ID'], c]));
    if (!byId.size) return;
    const places = await fetchAllPlaces();
    places.forEach((p) => {
      const company = byId.get(p[10]);
      company && applyPlace(company, p);
    });
  } catch (e) {
    console.warn('[Enrich] failed:', e.message);
  }
}

// Modo rápido: monta a lista só com a API (sem rolar a página).
async function fastExtract() {
  try {
    for (let t = 0; t < 16 && !document.documentElement.dataset.mapsSearchUrl; t++) {
      await new Promise((r) => setTimeout(r, 500));
    }
    const places = await fetchAllPlaces();
    const date = new Date().toISOString().split('T')[0];
    return places.map((p, idx) => {
      const f = placeFields(p);
      const placeId = JSON.stringify(p).match(/ChIJ[\w-]{20,}/);
      const company = {
        Position: idx + 1,
        'Organic Rank': idx + 1,
        'Business Name': p[11],
        Category: f.category,
        'Secondary Categories': f.secondary,
        Website: f.website,
        Address: f.address,
        'Google Maps URL': placeId ? `https://www.google.com/maps/place/?q=place_id:${placeId[0]}` : '',
        'Phone Number': f.phone,
        Rating: f.rating,
        'Review Count': f.reviews,
        'Extraction Date': date,
        'Place ID': f.id,
      };
      return company;
    });
  } catch (e) {
    console.warn('[FastExtract] failed:', e.message);
    return [];
  }
}
