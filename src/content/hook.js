// Roda no mundo da página (world: MAIN). Guarda a URL da requisição de busca que o
// próprio Maps faz (a que lista os resultados), para o content script reaproveitá-la
// na paginação. Não altera nem bloqueia nenhuma requisição.
// Também entrega ao profile.js, por eventos no document, os dados do perfil aberto e as
// listas de avaliações (qv9Egd) e fotos (hspqX) que a página carregar.
(function () {
  const remember = (url) => {
    try {
      const href = new URL(String(url), location.href).href;
      if (/\/search\?[^#]*tbm=map/.test(href) && /!7i\d+/.test(href)) {
        document.documentElement.dataset.mapsSearchUrl = href;
      }
    } catch (e) {}
  };

  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
  const isProfileRpc = (url) => /\/batchexecute\?.*rpcids=[^&]*(qv9Egd|hspqX)/.test(String(url));

  document.addEventListener('smartscraper:get-place', () => {
    // Há mais de um texto nesse formato; o do perfil é de longe o maior.
    let place = '';
    const find = (v) => {
      if (typeof v === 'string') {
        if (v.length > place.length && v.startsWith(")]}'") && v.includes('0x')) place = v;
      } else if (v && typeof v === 'object') Object.values(v).forEach(find);
    };
    find(window.APP_INITIALIZATION_STATE);
    emit('smartscraper:place', place);
  });

  const originalFetch = window.fetch;
  window.fetch = function (input, ...rest) {
    const url = typeof input === 'string' ? input : input && (input.url || input);
    remember(url);
    const response = originalFetch.call(this, input, ...rest);
    if (isProfileRpc(url)) {
      response.then((r) => r.clone().text()).then((text) => emit('smartscraper:rpc', text)).catch(() => {});
    }
    return response;
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    remember(url);
    if (isProfileRpc(url)) this.addEventListener('load', () => emit('smartscraper:rpc', this.responseText));
    return originalOpen.call(this, method, url, ...rest);
  };
})();
