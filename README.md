# Maps Scraper (SmartScraper)

Extensão Chrome (Manifest V3) que extrai empresas do Google Maps. Tudo roda no navegador: sem backend, sem banco de dados.

## Instalação
1. `chrome://extensions` → ativar **Modo do desenvolvedor**.
2. **Carregar sem compactação** → selecionar esta pasta (ao atualizar, clicar em recarregar; a versão exibida vem do `manifest.json`).
3. Abrir uma busca no Google Maps e clicar no ícone: o painel abre **fixo à direita (Side Panel)**, dividindo a tela com o Maps. Em navegadores sem Side Panel, abre em janela.

## Versionamento
Semver no `manifest.json` (`version`): incrementar **a cada mudança entregue** (patch = correção, minor = recurso novo). Atual: **1.4.5**.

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
- **Completar perfis:** abre o perfil de cada empresa escolhida e lê os dados que a busca não traz (ver abaixo).
- **Exportar para o CRM:** gera de uma vez `crm-contatos-AAAA-MM-DD.csv` e `analise-gmn-AAAA-MM-DD.xlsx`, ligados pelo telefone.

## Completar perfis
O botão aparece nos resultados e em cada lista do histórico. Precisa da sua conta Google conectada: sem ela o Maps abre em versão limitada e o perfil é marcado como falha.

- Lê um perfil por vez, na mesma aba do Maps, com pausa aleatória de 3 a 6 segundos. A aba precisa ficar visível.
- Salva depois de cada perfil. Se o painel ou o Chrome fechar, o painel oferece **Continuar** ao reabrir, sem repetir os prontos.
- CAPTCHA: a coleta pausa e avisa. Resolva na aba do Maps e ela retoma sozinha.
- Para sozinha depois de 5 perfis seguidos com falha, ou sem carregar o mesmo campo.
- Não salva nome, foto nem texto de quem avaliou, e não guarda imagens.

`não tem` ou `0` significa que o perfil carregou e a empresa não tem aquilo. `não carregou` significa que não foi possível ler.

| Campo | Como é lido |
|---|---|
| Descrição, Horários | Dados do próprio perfil. O horário é o da semana atual: em recesso, sai "Fechado". |
| Feriados | Horário especial informado pela empresa, só para os 7 dias que o Google mostra. O aviso "o feriado pode afetar" não conta. |
| Fotos do dono | As 10 mais novas da aba "Do proprietário", sem vídeos. A data é a que o Google mostra. |
| Avaliações | As 15 primeiras da ordem "Mais recentes" do Google, que conta a última edição. "Em até 5 dias" conta dias de calendário entre a avaliação e a resposta. Sem data exata, sai `não carregou`. |
| Postagens | Até 10. Se o Google só indica que há postagens antigas, sem listar, sai `não carregou`. |
| Produtos | Catálogo público da empresa no Google. Completo = com foto e descrição. |
| Serviços | Quantidade e quantos têm descrição. |

Os dados vêm de formatos internos do Google, não documentados. Se o Google mudar a página, os campos passam a sair `não carregou`.

## Exportar para o CRM
- **Contatos (CSV):** só empresas com celular válido (fixo fica de fora), sem repetir número. A tela mostra quantas ficaram de fora e por quê. O endereço é separado em partes; a parte que não dá para identificar com segurança fica vazia.
- **Análise (XLSX):** uma linha por empresa, inclusive as ainda não completadas, que saem com `não carregou`.
- O telefone é igual nos dois arquivos: só números, com `55` na frente.
- O Chrome pode pedir uma vez para permitir vários downloads.

## Testes
`node test/profile-utils.test.js` (não precisa instalar nada).

## Estrutura
- `src/content/content.js` – extração na página do Maps (minificado)
- `src/content/profile.js` – leitura do perfil aberto (completar perfis)
- `src/services/profile-utils.js` – funções puras: telefone, endereço, tags, datas e leitura dos dados do perfil
- `src/window/` – interface, grade, exportação
- `src/services/local-lists.js` – listas salvas locais
- `src/background/background.js` – abre a janela da extensão
