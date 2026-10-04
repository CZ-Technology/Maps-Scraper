// Roda no mundo da página (world: MAIN). Guarda a URL da requisição de busca que o
// próprio Maps faz (a que lista os resultados), para o content script reaproveitá-la
// na paginação. Não altera nem bloqueia nenhuma requisição.
(function () {
  const remember = (url) => {
    try {
      const href = new URL(String(url), location.href).href;
      if (/\/search\?[^#]*tbm=map/.test(href) && /!7i\d+/.test(href)) {
        document.documentElement.dataset.mapsSearchUrl = href;
      }
    } catch (e) {}
  };

  const originalFetch = window.fetch;
  window.fetch = function (input, ...rest) {
    remember(typeof input === 'string' ? input : input && input.url);
    return originalFetch.call(this, input, ...rest);
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    remember(url);
    return originalOpen.call(this, method, url, ...rest);
  };
})();
