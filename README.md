# Maps Scraper (SmartScraper)

Extensão Chrome (Manifest V3) que extrai empresas do Google Maps. Tudo roda no navegador: sem backend, sem banco de dados.

## Instalação
1. `chrome://extensions` → ativar **Modo do desenvolvedor**.
2. **Carregar sem compactação** → selecionar esta pasta (ao atualizar, clicar em recarregar; a versão exibida vem do `manifest.json`).
3. Abrir uma busca no Google Maps e clicar no ícone: o painel abre **fixo à direita (Side Panel)**, dividindo a tela com o Maps. Em navegadores sem Side Panel, abre em janela.

## Versionamento
Semver no `manifest.json` (`version`): incrementar **a cada mudança entregue** (patch = correção, minor = recurso novo). Atual: **1.3.0**.

## Recursos
- Colunas: Position, Organic Rank, Rating, Review Count, Google Maps URL, Business Name, Category, Secondary Categories, Website, Address, Phone Number, Search Term, Search Location, Extraction Date (Sponsored, no modo por scroll, vai no fim).
- **Busca em grade:** vários termos × vários locais, com raio (km), espaçamento, zoom e pausa aleatória entre buscas; resultados unificados sem duplicados. Se o Google mostrar CAPTCHA, resolva na aba do Maps e a busca retoma sozinha.
- **Enriquecer dados:** consulta o endpoint interno de busca do Maps (mesmo que a página usa) para trazer categorias secundárias, endereço completo, site e telefone. Depende de formato não documentado do Google; se mudar, as colunas ficam vazias.
- **Modo rápido (experimental):** na busca em grade, lê os resultados direto da requisição de busca do Maps (a própria URL da página, capturada por `hook.js`, com paginação de 20 em 20) em vez de rolar a lista. Não marca patrocinados. Se uma busca não retornar nada, cai automaticamente no método por scroll.
- **Cronômetro:** tempo decorrido ao vivo e, ao final, tempo total com média por busca e divisão (navegação, scroll, extração, pausas, captcha).
- **Salvamento automático:** toda extração termina salva no **Histórico** (neste navegador, `chrome.storage.local`), junto com o log de tempo (total, média por busca e divisão por etapa). No histórico dá para ver, exportar (CSV/JSON/XLSX) e excluir.
- **Configuração assistida da grade:** escolha o porte da cidade (ou digite a população) e raio/espaçamento/zoom são preenchidos; a tela estima nº de buscas e tempo e avisa quando a configuração é arriscada (buracos entre pontos, buscas demais, zoom inadequado). Tabela de referência na própria tela. Não há mais pausa manual entre buscas: ela só é ativada (5 s) depois que um CAPTCHA aparece.
- **Persistência local:** última extração e listas salvas ficam em `chrome.storage.local` (nada sai do navegador).
- Exportação: CSV, JSON, XLSX.

## Estrutura
- `src/content/content.js` – extração na página do Maps (minificado)
- `src/window/` – interface, grade, exportação
- `src/services/local-lists.js` – listas salvas locais
- `src/background/background.js` – abre a janela da extensão
