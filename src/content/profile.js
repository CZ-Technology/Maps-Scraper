// Lê o perfil de uma empresa já aberto na aba do Maps. Só coleta: quem navega, espera entre
// perfis, trata CAPTCHA e salva é o painel (window.js). Os dados vêm do hook.js por eventos.
(function () {
  const U = ProfileUtils;
  const REVIEW_FIELDS = ['Avaliações lidas', 'Respondidas', 'Respondidas em até 5 dias'];
  const PHOTO_FIELDS = ['Fotos do dono', 'Foto mais nova'];
  const PRODUCT_FIELDS = ['Produtos', 'Produtos completos'];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function until(check, timeout, step = 300) {
    for (const end = Date.now() + timeout; Date.now() < end; await sleep(step)) {
      const value = check();
      if (value) return value;
    }
    return null;
  }

  const rpcs = [];
  document.addEventListener('smartscraper:rpc', (ev) => {
    for (const line of String(ev.detail).split('\n')) {
      if (!line.startsWith('[[')) continue;
      try {
        for (const entry of JSON.parse(line)) {
          if (entry[0] === 'wrb.fr' && entry[2]) rpcs.push({ id: entry[1], data: U.expandFields(JSON.parse(entry[2])) });
        }
      } catch (e) {}
    }
  });
  const rpcData = (id, from = 0) => rpcs.slice(from).filter((r) => r.id === id).map((r) => r.data);

  function readOpenPlace() {
    let text = '';
    const onPlace = (ev) => (text = ev.detail);
    document.addEventListener('smartscraper:place', onPlace, { once: true });
    document.dispatchEvent(new CustomEvent('smartscraper:get-place'));
    document.removeEventListener('smartscraper:place', onPlace);
    try {
      const place = U.expandFields(JSON.parse(text.replace(/^\)\]\}'\n/, ''))[6]);
      return place && place[11] ? place : null;
    } catch (e) {
      return null;
    }
  }

  const panel = () => [...document.querySelectorAll('[role="main"]')].pop();
  const tab = (re) => [...document.querySelectorAll('[role="tab"]')].find((t) => re.test(t.innerText.trim()));
  const button = (re) => [...document.querySelectorAll('button')].find((b) => re.test(b.getAttribute('aria-label') || ''));

  const REVIEWS_TAB = /^Avaliações/;
  const OWNER_PHOTOS = /^Do proprietário$/;
  const isOpen = (re) => {
    const t = tab(re);
    return !!t && t.getAttribute('aria-selected') === 'true';
  };

  // O Maps ignora cliques dados enquanto a página ainda monta: repete até surtir efeito.
  function clickUntil(find, done, timeout) {
    let last = 0;
    return until(() => {
      const result = done();
      if (result) return result;
      const el = find();
      if (el && Date.now() - last > 2000) {
        last = Date.now();
        el.click();
      }
      return null;
    }, timeout);
  }
  const openTab = (re) => clickUntil(() => tab(re), () => isOpen(re), 8000);

  function scrollPanel() {
    const main = panel();
    const box = main && [main, ...main.querySelectorAll('div')].find(
      (d) => d.scrollHeight > d.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(d).overflowY),
    );
    if (box) box.scrollTo(0, box.scrollHeight);
  }

  async function collectReviews(place) {
    const total = (place[4] && place[4][8]) || 0;
    if (!total && place[4] && place[4][7]) throw new Error('total de avaliações ausente');
    if (!total) return U.countReplies([]);
    await until(() => tab(REVIEWS_TAB), 10000);
    for (let attempt = 0; attempt < 3; attempt++) {
      await openTab(REVIEWS_TAB);
      // A primeira lista vem em "Mais relevantes": espera ela chegar para não misturar.
      await until(() => rpcData('qv9Egd').length, 4000);
      if (!isOpen(REVIEWS_TAB)) continue;
      const newest = await clickUntil(
        () => button(/^Classificar avaliações/),
        () => [...document.querySelectorAll('[role="menuitemradio"]')].find((x) => /^Mais recentes/.test(x.innerText.trim())),
        8000,
      );
      if (!newest) continue;
      const from = rpcs.length;
      newest.click();
      const pages = () => rpcData('qv9Egd', from);
      const read = () => pages().flatMap((d) => d[2] || []);
      const finished = () => read().length >= U.MAX_REVIEWS || (pages().length > 0 && !pages().pop()[1]);
      if (!(await until(() => pages().length, 8000))) continue;
      await until(() => finished() || void scrollPanel(), 20000, 1000);
      // O Google ordena pela última edição, não pela publicação. Fora de ordem = não é essa lista.
      const edited = read().map((r) => r[0][1][3]);
      if (finished() && edited.every((t, n) => !n || t <= edited[n - 1])) {
        return U.countReplies(read().slice(0, U.MAX_REVIEWS).map(U.readReview));
      }
    }
    // Poucas avaliações: o perfil já traz todas e o Maps pode nem mostrar a ordenação.
    const initial = ((place[175] && place[175][9] && place[175][9][0] && place[175][9][0][0]) || []).map(U.readReview);
    if (initial.length < total) throw new Error('avaliações não carregaram');
    return U.countReplies(initial.sort((a, b) => b.at - a.at).slice(0, U.MAX_REVIEWS));
  }

  async function collectPhotos(place) {
    if (!U.hasOwnerPhotos(place)) return U.readOwnerPhotos([], true);
    await openTab(/^Visão geral/);
    const pages = () => rpcData('hspqX').filter((d) => d[13] && d[13][0] === U.OWNER_PHOTOS_TOKEN);
    const finished = () => pages().some((d) => d[10] === true);
    await clickUntil(() => button(OWNER_PHOTOS), () => pages().length, 12000);
    // shortcut: 60 s de rolagem (centenas de fotos); acima disso a data da mais nova sai "não carregou".
    await until(() => finished() || void scrollPanel(), 60000, 800);
    if (!pages().length) throw new Error('fotos não carregaram');
    return U.readOwnerPhotos(pages().flatMap((d) => d[0] || []), finished());
  }

  async function collectProducts(place) {
    const cid = BigInt(place[10].split(':')[1]);
    const res = await fetch(`${location.origin}/local/place/products/catalog?hl=pt-BR&gl=br&ludocid=${cid}`, { credentials: 'include' });
    if (/\/sorry\//.test(res.url)) throw Object.assign(new Error('CAPTCHA'), { captcha: res.url });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return U.readCatalog(await res.text(), place[11]);
  }

  async function collect(ids) {
    let other = null;
    const place = await until(() => {
      const p = readOpenPlace();
      if (p && !U.samePlace(ids, p)) other = p[11];
      return p && U.samePlace(ids, p) ? p : null;
    }, 20000, 500);
    if (!place) return { ok: false, reason: other ? 'o perfil aberto é de outra empresa' : 'o perfil não carregou' };

    if (!U.isFullPlace(place)) return { ok: false, reason: 'o Maps abriu em versão limitada; confira se a sua conta está conectada' };

    const fields = U.readPlace(place);
    // Trocar de aba antes de a "Visão geral" terminar faz o botão de fotos sumir na volta.
    if (U.hasOwnerPhotos(place)) await until(() => button(OWNER_PHOTOS), 10000);
    const steps = [
      [collectProducts, PRODUCT_FIELDS],
      [collectReviews, REVIEW_FIELDS],
      [collectPhotos, PHOTO_FIELDS],
    ];
    for (const [step, names] of steps) {
      try {
        Object.assign(fields, await step(place));
      } catch (e) {
        if (e.captcha) return { ok: false, captcha: e.captcha };
        console.warn('[Profile]', names[0], e.message);
        Object.assign(fields, U.failed(names));
      }
    }
    const missing = U.PROFILE_FIELDS.filter((f) => fields[f] === U.NAO_CARREGOU);
    const retry = missing.filter((f) => !(U.hasOnlyOldPosts(place) && /ostage/.test(f)));
    return { ok: true, fields, missing, retry };
  }

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message.action !== 'collectProfile') return;
    collect(message.ids).then(reply, (e) => reply({ ok: false, reason: e.message }));
    return true;
  });
})();
