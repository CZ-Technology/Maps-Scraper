# Maps Scraper (SmartScraper)

Extensão Chrome (Manifest V3) que extrai empresas do Google Maps. Tudo roda no navegador: sem backend, sem banco de dados.

## Instalação
1. `chrome://extensions` → ativar **Modo do desenvolvedor**.
2. **Carregar sem compactação** → selecionar esta pasta.
3. Abrir uma busca no Google Maps e clicar no ícone da extensão.

## Recursos
- Colunas: Position, Organic Rank, Business Name, Sponsored, Category, Secondary Categories, Rating, Review Count, Phone Number, Website, Address, Google Maps URL, Place ID, Latitude, Longitude, Search Term, Search Location, Appearances.
- **Busca em grade:** vários termos × vários locais, com raio de ação (km) e espaçamento entre pontos; resultados unificados sem duplicados.
- **Enriquecer dados:** abre a página de cada empresa para obter categorias secundárias, site, telefone e coordenadas (mais lento; depende de formato interno do Google, pode falhar).
- **Persistência local:** última extração e listas salvas ficam em `chrome.storage.local`.
- Exportação: CSV, JSON, XLSX.

## Estrutura
- `src/content/content.js` – extração na página do Maps (minificado)
- `src/window/` – interface, grade, exportação
- `src/services/local-lists.js` – listas salvas locais
- `src/background/background.js` – abre a janela da extensão
