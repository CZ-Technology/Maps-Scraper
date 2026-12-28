// Funções puras de "Completar perfis" e "Exportar para o CRM". Não usam a página nem
// chrome.*: rodam no content script, no painel e no node (test/profile-utils.test.js).
(function (root) {
  const NAO_TEM = 'não tem';
  const NAO_CARREGOU = 'não carregou';
  const MAX_REVIEWS = 15;
  const MAX_ITEMS = 10;
  const OWNER_PHOTOS_TOKEN = 'CgIgARICEAE=';

  const PROFILE_FIELDS = [
    'Descrição', 'Horários', 'Feriados', 'Fotos do dono', 'Foto mais nova', 'Avaliações lidas',
    'Respondidas', 'Respondidas em até 5 dias', 'Postagens', 'Última postagem', 'Produtos',
    'Produtos completos', 'Serviços', 'Serviços com descrição',
  ];
  const ANALYSIS_COLUMNS = [
    'Nome', 'Telefone', 'Link do perfil', 'Place ID', 'Nicho', 'Cidade', 'Categoria',
    'Categorias secundárias', 'Endereço', 'Site', 'Nota', 'Total de avaliações',
    ...PROFILE_FIELDS, 'Coletado em',
  ];
  const CRM_COLUMNS = ['nome', 'telefone', 'email', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'cep', 'tags'];

  // ---------- Células ----------
  // 0 e vazio significam coisas diferentes: só o 0 sobrevive, o resto continua como antes.
  const cellValue = (v) => (v === 0 ? 0 : v || '');

  function csvCell(v) {
    const t = String(cellValue(v));
    return /[",\n\r]|^ | $/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  }

  const toCsv = (columns, rows) =>
    [columns, ...rows.map((r) => columns.map((c) => r[c]))].map((line) => line.map(csvCell).join(',')).join('\n') + '\n';

  // ---------- Identidade da empresa ----------
  function companyIds(item) {
    const text = `${item['Place ID'] || ''} ${item['Google Maps URL'] || ''}`;
    const chij = (text.match(/ChIJ[\w-]{20,}/) || [''])[0];
    const hex = (text.match(/0x[0-9a-f]+(?::|%3A)0x[0-9a-f]+/i) || [''])[0].replace(/%3A/i, ':').toLowerCase();
    return { chij, hex, key: chij || hex || item['Google Maps URL'] || '' };
  }

  const samePlace = (ids, place) =>
    (!!ids.hex && ids.hex === String(place[10] || '').toLowerCase()) || (!!ids.chij && ids.chij === place[78]);

  // ---------- Telefone ----------
  const DDDS = new Set(
    ('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 ' +
      '61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99').split(' '),
  );

  // Só números, com 55 na frente; '' se não for um telefone brasileiro com DDD.
  function normalizePhone(raw) {
    const text = String(raw || '').trim();
    let d = text.replace(/\D/g, '');
    if (text.startsWith('+')) {
      if (!d.startsWith('55')) return '';
      d = d.slice(2);
    } else {
      d = d.replace(/^0+/, '');
      if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
    }
    if (!DDDS.has(d.slice(0, 2)) || !/^(9\d{8}|[2-9]\d{7})$/.test(d.slice(2))) return '';
    return `55${d}`;
  }

  // ---------- Endereço ----------
  const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
  const COMPLEMENT = /^(sala|salas|sl|loja|lojas|lj|apto?|apartamento|bloco|bl|quadra|qd|lote|lt|andar|casa|box|galp[aã]o|conj|conjunto|cj|sobreloja|t[eé]rreo|fundos|unidade|\d+[ºª°])(?![\p{L}])/iu;
  const STREET = /^(r|rua|av|avenida|al|alameda|estr|estrada|rod|rodovia|tv|travessa|p[cç]a?|pra[cç]a|largo|lgo|via|viela|beco|[A-Z]{2}-\d+)(?![\p{L}])/iu;

  function parseAddress(address) {
    const out = { rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', cep: '' };
    const full = String(address || '').replace(/\s+/g, ' ').trim();
    let rest = full.replace(/,\s*(brasil|brazil)$/i, '');
    const cep = rest.match(/(?:^|,\s*|\s)(\d{5})-?(\d{3})$/);
    if (cep) {
      out.cep = `${cep[1]}-${cep[2]}`;
      rest = rest.slice(0, cep.index).replace(/,\s*$/, '');
    }
    const city = rest.match(/(?:^|,\s*|\s-\s)([^,]+?)\s*(?:-|,)\s*([A-Z]{2})$/);
    if (!city || !UFS.includes(city[2])) return { ...out, rua: cep ? rest : full };
    const cityParts = city[1].split(/\s+-\s+/);
    out.cidade = cityParts.pop();
    out.uf = city[2];
    rest = [rest.slice(0, city.index), cityParts.join(' - ')].filter(Boolean).join(' - ');

    const num = rest.match(/^(.+?),\s*(?:n(?:[º°.]|[úu]mero)?:?\s*)?(\d+(?:\s?[A-Za-z])?|s\/?n[º°]?)(?:\s*(?:-|,)\s*(.+))?$/i);
    let tail;
    if (num) {
      out.rua = num[1];
      out.numero = num[2];
      tail = num[3] || '';
    } else if (STREET.test(rest)) {
      const [street, ...others] = rest.split(/\s+-\s+/);
      out.rua = street;
      tail = others.join(' - ');
    } else {
      return out;
    }
    const parts = tail.split(/\s+-\s+|,\s*/).filter(Boolean);
    if (parts.length && !COMPLEMENT.test(parts[parts.length - 1])) out.bairro = parts.pop();
    out.complemento = parts.join(' - ');
    return out;
  }

  // "Rio das Ostras · ponto 3 (-22.5, -41.9)" vira "Rio das Ostras"; só coordenadas vira ''.
  function searchCity(location) {
    const t = String(location || '').split(' · ')[0].trim();
    return t === 'ponto' || /^-?\d+(\.\d+)?\s*[,;]\s*-?\d+(\.\d+)?$/.test(t) ? '' : t;
  }

  const companyCity = (item) => parseAddress(item.Address).cidade || searchCity(item['Search Location']);

  // ---------- Tags ----------
  function buildTags(values) {
    const tags = values
      .map((v) => String(v || '').toLowerCase().replace(/[;|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim())
      .filter(Boolean);
    return [...new Set(tags)].join(';');
  }

  // ---------- Datas ----------
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const isoDate = (ms) => {
    const d = new Date(ms);
    return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  };
  // Dias de calendário entre duas datas, no fuso do navegador.
  const daysBetween = (fromMs, toMs) =>
    Math.round((Date.parse(isoDate(toMs)) - Date.parse(isoDate(fromMs))) / 86400000);

  // ---------- Avaliações ----------
  // reviews: [{ at: ms, replied: bool, replyAt: ms | null }]
  function countReplies(reviews) {
    const replied = reviews.filter((r) => r.replied);
    const semData = replied.some((r) => !r.at || !r.replyAt);
    return {
      'Avaliações lidas': reviews.length,
      Respondidas: replied.length,
      'Respondidas em até 5 dias': semData ? NAO_CARREGOU : replied.filter((r) => daysBetween(r.at, r.replyAt) <= 5).length,
    };
  }

  // Guarda só datas: nome, foto e texto de quem avaliou nunca saem daqui.
  function readReview(entry) {
    const r = entry && entry[0];
    const at = r && r[1] && r[1][2];
    if (!(at > 1e15)) throw new Error('formato de avaliação desconhecido');
    const reply = r[3] || [];
    const replyAt = reply[1] > 1e15 ? reply[1] / 1000 : null;
    return { at: at / 1000, replied: !!(replyAt || reply[3] || reply[14]), replyAt };
  }

  // ---------- Leitura do perfil (formato interno do Maps, não documentado) ----------
  // O Google encurta listas: o último item pode ser um objeto { "204": valor } com o número
  // do campo (posição + 1). Sem desfazer isso, um campo existente pareceria ausente.
  function expandFields(v) {
    if (!Array.isArray(v)) return v;
    const out = v.map(expandFields);
    const last = out[out.length - 1];
    if (last && typeof last === 'object' && !Array.isArray(last) && Object.keys(last).every((k) => /^\d+$/.test(k))) {
      out.pop();
      for (const [field, value] of Object.entries(last)) out[field - 1] = expandFields(value);
    }
    return out;
  }

  // Sem conta conectada o Maps abre em versão limitada, sem avaliações, fotos e serviços.
  // O bloco de fotos [171] vem em todo perfil completo, até no que não tem foto do dono.
  const isFullPlace = (p) => p[171] != null;

  function readHours(p) {
    if (p[203] == null) return { Horários: NAO_TEM, Feriados: NAO_TEM };
    const days = p[203][0];
    // Bloco sem dias: a empresa não informou horário (o Maps também não mostra nenhum).
    if (days === null) return { Horários: NAO_TEM, Feriados: NAO_TEM };
    if (!Array.isArray(days) || days.length !== 7) return { Horários: NAO_CARREGOU, Feriados: NAO_CARREGOU };
    const holidays = [];
    const lines = [...days].sort((a, b) => a[1] - b[1]).map((d) => {
      const hours = d[3].map((h) => h[0]).join(', ');
      const special = d[6];
      // special[2]: 1 = horário informado pela empresa; 2 = só o aviso "pode afetar o horário".
      if (special && special[2] === 1) holidays.push(`${ymd(...d[2])} ${special[1]}: ${hours}`);
      return `${d[0]}: ${hours}${special && special[2] === 1 ? ` (${special[1]})` : ''}`;
    });
    return { Horários: lines.join('; '), Feriados: holidays.sort().join('; ') || NAO_TEM };
  }

  function readPosts(p) {
    if (p[122] == null) return { Postagens: 0, 'Última postagem': NAO_TEM };
    const posts = p[122][1];
    // Bloco sem lista: o Google avisa que só há postagens antigas e não as mostra no Maps.
    if (!Array.isArray(posts) || !posts.length) return { Postagens: NAO_CARREGOU, 'Última postagem': NAO_CARREGOU };
    const dates = posts.map((x) => x && x[2] && x[2][0]);
    return {
      Postagens: Math.min(posts.length, MAX_ITEMS),
      'Última postagem': dates.every((s) => s > 1e9) ? isoDate(Math.max(...dates) * 1000) : NAO_CARREGOU,
    };
  }

  function readServices(p) {
    if (p[125] == null) return { Serviços: 0, 'Serviços com descrição': 0 };
    const services = p[125][0].flatMap((g) => (g[1] || []).flatMap((c) => (c[1] && c[1][0]) || []));
    if (!services.length) return { Serviços: NAO_CARREGOU, 'Serviços com descrição': NAO_CARREGOU };
    return { Serviços: services.length, 'Serviços com descrição': services.filter((s) => s[0][1]).length };
  }

  function readDescription(p) {
    if (p[154] == null) return { Descrição: NAO_TEM };
    const text = p[154][0] && p[154][0][0];
    return { Descrição: typeof text === 'string' && text.trim() ? text.trim() : NAO_CARREGOU };
  }

  // Um bloco com formato inesperado vira "não carregou", nunca "não tem".
  function readPlace(p) {
    const safe = (read, fields) => {
      try {
        return read(p);
      } catch (e) {
        return failed(fields);
      }
    };
    return {
      ...safe(readDescription, ['Descrição']),
      ...safe(readHours, ['Horários', 'Feriados']),
      ...safe(readPosts, ['Postagens', 'Última postagem']),
      ...safe(readServices, ['Serviços', 'Serviços com descrição']),
    };
  }

  const failed = (fields) => Object.fromEntries(fields.map((f) => [f, NAO_CARREGOU]));

  // O Maps não lista postagens antigas: tentar de novo não muda o resultado.
  const hasOnlyOldPosts = (p) => !!p[122] && p[122][1] == null;

  const hasOwnerPhotos = (p) =>
    ((p[171] && p[171][0]) || []).some((t) => t && (t[0] === OWNER_PHOTOS_TOKEN || t[2] === 'Do proprietário'));

  // photos: itens da aba "Do proprietário"; complete: a lista chegou ao fim.
  function readOwnerPhotos(items, complete) {
    const photos = items.filter((x) => x && x[26] == null); // [26] só existe em vídeo
    const dates = photos.map((x) => x[21] && x[21][6] && x[21][6][8]);
    const ok = complete && dates.every((d) => Array.isArray(d) && d[0] > 2000);
    return {
      'Fotos do dono': complete || photos.length >= MAX_ITEMS ? Math.min(photos.length, MAX_ITEMS) : NAO_CARREGOU,
      // A lista não vem em ordem de data: só dá para saber a mais nova com ela inteira.
      'Foto mais nova': !ok ? NAO_CARREGOU : photos.length ? dates.map((d) => ymd(d[0], d[1], d[2])).sort().pop() : NAO_TEM,
    };
  }

  function readCatalog(html, placeName) {
    const m = html.match(/AF_initDataCallback\(\{key: 'ds:0', hash: '\d+', data:([\s\S]*?), sideChannel: \{\}\}\);/);
    const data = m && JSON.parse(m[1]);
    // O nome da empresa no catálogo é a prova de que ele carregou.
    if (!data || !data[0] || data[0][0] !== placeName || !Array.isArray(data[1])) throw new Error('catálogo não reconhecido');
    const products = (data[1][0] || []).flatMap((c) => c[3] || []);
    if (data[1].length && !products.length) throw new Error('catálogo não reconhecido');
    return {
      Produtos: products.length,
      'Produtos completos': products.filter((x) => x[2] && x[3] && x[3].length).length,
    };
  }

  // ---------- Exportação ----------
  // O Maps cola "·Link acessado" no nome de links já visitados.
  const cleanName = (name) => String(name || '').replace(/\s*·\s*(Link acessado|Visited link)$/i, '');

  function crmRows(items) {
    const rows = [];
    const seen = new Set();
    const skipped = { semTelefone: 0, telefoneInvalido: 0, telefoneFixo: 0, telefoneRepetido: 0 };
    items.forEach((item) => {
      const telefone = normalizePhone(item['Phone Number']);
      if (!telefone) return void skipped[item['Phone Number'] ? 'telefoneInvalido' : 'semTelefone']++;
      // Celular: 55 + DDD + 9 dígitos começando com 9. O CRM não aceita fixo.
      if (telefone.length !== 13) return void skipped.telefoneFixo++;
      if (seen.has(telefone)) return void skipped.telefoneRepetido++;
      seen.add(telefone);
      rows.push({
        nome: cleanName(item['Business Name']),
        telefone,
        email: '',
        ...parseAddress(item.Address),
        tags: buildTags([item['Search Term'], companyCity(item), item.Category]),
      });
    });
    return { rows, skipped };
  }

  const toNumber = (v) => {
    const n = parseFloat(String(v == null ? '' : v).replace(/[()]/g, '').replace(',', '.'));
    return isNaN(n) ? '' : n;
  };

  // profile: { fields, collectedAt } ou undefined se a empresa ainda não foi completada.
  function analysisRow(item, profile) {
    const ids = companyIds(item);
    return {
      Nome: cleanName(item['Business Name']),
      Telefone: normalizePhone(item['Phone Number']),
      'Link do perfil': item['Google Maps URL'],
      'Place ID': ids.chij || item['Place ID'] || ids.hex,
      Nicho: item['Search Term'],
      Cidade: companyCity(item),
      Categoria: item.Category,
      'Categorias secundárias': item['Secondary Categories'],
      Endereço: item.Address,
      Site: item.Website,
      Nota: toNumber(item.Rating),
      'Total de avaliações': toNumber(item['Review Count']),
      ...failed(PROFILE_FIELDS),
      ...(profile ? profile.fields : {}),
      'Coletado em': profile ? profile.collectedAt : '',
    };
  }

  const api = {
    NAO_TEM, NAO_CARREGOU, MAX_REVIEWS, OWNER_PHOTOS_TOKEN, PROFILE_FIELDS, ANALYSIS_COLUMNS, CRM_COLUMNS,
    cellValue, csvCell, toCsv, companyIds, samePlace, normalizePhone, parseAddress, searchCity, buildTags,
    isoDate, daysBetween, countReplies, readReview, expandFields, isFullPlace, readPlace, hasOnlyOldPosts, hasOwnerPhotos,
    readOwnerPhotos, readCatalog, failed, crmRows, cleanName, analysisRow,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ProfileUtils = api;
})(typeof self !== 'undefined' ? self : this);
