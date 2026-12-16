# Resenha & Café — Estado do projeto (handoff)

> Atualizado em **15/12/2026 (noite)**. Escrito para retomar o trabalho em outro chat sem perder contexto.
> Tudo que está marcado com **(confirmar)** não foi verificado na conversa e precisa ser checado com `git status`, `git log` ou lendo o arquivo.

## Prompt sugerido para o novo chat

> Estou desenvolvendo a plataforma Resenha & Café. Anexei o HANDOFF.md com o estado atual. Continue a partir da seção 10.6 (direção visual e pendências do passo 1), começando pelo que está marcado como **(confirmar)**.4, começando pelo que está marcado como **(confirmar)**. Trabalho no GitHub Codespaces e prefiro receber comandos prontos para o terminal (scripts, heredocs). Eu colo os resultados de volta. Responda em português. Antes de escrever em qualquer arquivo que já exista, confira com `git status` e `ls`.

---

## 1. O produto (manifesto, versão final de 02/12/2026)

**A Resenha & Café é uma revista digital para pessoas curiosas que querem entender o mundo através de evidências.** Não é plataforma de IA, buscador acadêmico, coach de carreira, agregador de notícias nem biblioteca de PDFs.

- A **unidade editorial é a pergunta** (ex.: "O home office reduz produtividade?"). As pessoas entram pela pergunta; as evidências respondem.
- Hierarquia de cada resenha: **O Mundo → As Evidências → O Mercado → Por que isso importa**, em **texto corrido de 4 parágrafos** (sem tópicos).
- Resenha da revista: **rascunhada pela multi-IA e revisada pela equipe**, gerada **uma vez por semana**, apoiada em **até ~3 artigos**. **"Resenha" é o nome reservado ao conteúdo curado da revista.**
- Inspiração visual: The Atlantic, The New Republic, The Cut. **A busca existe, mas não é a protagonista.**
- **A IA é o motor, não a identidade.** **TCC Guiado é a ferramenta; a revista é a experiência.** O podcast é a conversa pública da marca e terá uma plataforma própria (link no cabeçalho; ainda não decidido se entra no banco).
- Funil: podcast → revista → plataforma. Na resenha, o botão **"usar no meu TCC"** leva o artigo para a biblioteca do leitor e de lá para o TCC Guiado. **Esse clique é o momento de criar conta.**

### Leitura Multi-IA (decidido em 10/12/2026)

Para os artigos da busca (conteúdo **automático, não revisado**, nunca chamado de "resenha"):

- **Pílula gratuita** na página do artigo: 4 rótulos curtos (*o que o estudo perguntou, o que encontrou, o principal limite, para quem serve*). Gerada uma vez por DOI e guardada em cache.
- **Leitura completa** sob clique, em 3 blocos: **o que encontrou**, **como usar no seu trabalho**, **citação pronta**. Destinada a assinantes (login e assinatura ainda não existem; hoje está aberta).
- Sempre declarar a **base** ("Baseada no resumo do artigo") e o aviso "Gerada automaticamente, não revisada pela equipe". **Sem resumo disponível, não se gera leitura** (`NO_ABSTRACT`). **Origem do resumo (decidido em 10/12/2026):** vem do provider; o OpenAlex entrega índice invertido, que é reconstruído em texto (`src/utils/openalex-abstract.js`). No lookup por DOI, se o registro escolhido não tiver resumo, completa-se com o de outro provider (o mais longo). Se nenhum tiver, é `NO_ABSTRACT` (correto, não é bug; ex.: `10.1038/nature14539`, sem resumo no OpenAlex nem no Crossref). Nunca inventar nem deduzir resumo a partir do título.
- Hipótese de negócio do usuário: o que leva a pagar é o **combo TCC Guiado (ou qualquer documento com formatação ABNT) + referências geradas + a leitura**, não o resumo em si. Ainda **não validada**; sugerido medir interesse (botão com lista de espera) e conversar com 5 a 10 estudantes antes de gastar com IA real.
- **Segunda rodada (não feita):** ficha de leitura (fichamento) exportável, anexa ao projeto e à obra, **não** inserida no texto do trabalho (se o orientador pedir, entra como apêndice); comparação entre modelos (onde concordam e discordam; concordância é sinal, não prova); leitura ligada à pergunta de pesquisa do projeto.

Fluxo técnico da ferramenta:

1. Busca de artigos (Search Worker V4, vários providers) → página de resultados própria.
2. Pílula e Leitura Multi-IA do artigo (hoje **mock de demonstração**).
3. O usuário salva o artigo na **biblioteca** e usa em um **projeto** (TCC).
4. Editor (Tiptap) com **citações** ligadas às obras do projeto.
5. **Referências ABNT** geradas a partir de CSL-JSON.
6. **Exportação** com **sumário automático** (a partir dos `heading`).

## 2. Stack e ambiente

| Item | Detalhe |
|---|---|
| Runtime | Cloudflare Workers, JavaScript ESM, `wrangler 4.123.0` (há atualização, 4.170.0) |
| Banco | Cloudflare **D1** (`resenha-cafe-db`, binding `DB`) |
| Arquivos | **R2** para imagens (planejado, sem rota). Imagens da revista usam `image_key`; a URL sai de `MEDIA_BASE_URL` quando existir |
| Cache | `core/cache.js` usa `env.CACHE_KV` quando existe. **Antes de IA real: criar o KV e confirmar o que o cache faz sem ele** (sem persistência entre requisições, a geração se repete e custa) |
| Testes | Vitest 5.0.0 (Worker na raiz, frontend em `frontend/`), Playwright configurado |
| Referências | `@citation-js/core` e `@citation-js/plugin-csl` 0.9.0 (dev) |
| Ambiente | GitHub Codespaces, repo `resenha-cafe/resenha-cafe-big`, Node 24 |
| Variáveis | `OPENALEX_API_KEY`, `SEMANTIC_SCHOLAR_API_KEY`, `CORE_API_KEY`, `CROSSREF_EMAIL`, `APP_ENV`, `APP_VERSION` (em `.dev.vars`). Futuro: `MEDIA_BASE_URL` |
| Frontend | HTML + JS puro (ES modules) em `frontend/`, sem `package.json` próprio. A raiz do site é a pasta `frontend/` (caminhos começam com `/styles`, `/src`, `/assets`) |
| Fontes (web) | Google Fonts: **Archivo** condensada (substituta da Titling Gothic FB), **EB Garamond** (substituta da Adobe Garamond Pro), Inter, IBM Plex Mono |

Segredos: `cf_token.txt` está no `.gitignore`. Não commitar `.dev.vars` nem `.wrangler/`.

## 3. Estrutura do código

### Worker (`src/`)

```
index.js, bootstrap.js        entrada e composition root (container.bind: cache, getArticle, reviewArticle, articleReading)
routes.js                     rotas (objetos) + router com :params; no fim: routes.push(...editorialRoutes) e (...readingRoutes)
editorial-routes.js           rotas públicas da revista
reading-routes.js             rotas da Leitura Multi-IA (pílula e completa)
http/                         response.js, request-validator.js (validateDoi...), http-error.js (HttpError, withErrors), auth.js
application/use-cases/        search-articles, get-article, review-article (mock antigo), save-project, import-work,
                              article-reading.use-case.js (pílula e leitura, com cache por DOI)
domain/                       entities/, csl/author-name.js, csl/to-csl-json.js (export nomeado toCslJson),
                              cite-key.js, citation-extractor.js, citation-text.js (citação autor-data sem IA)
infrastructure/providers/     OpenAlex, CrossRef, SemanticScholar, EuropePMC, SciELO, CORE; ai/mock-ai.provider.js (id "mock")
infrastructure/repositories/  d1-project, d1-work, d1-project-work, d1-editorial
core/                         container, orchestrator, planner, registry, resolver, ranker, cache,
                              abstract-fallback.js (completeAbstract: completa o resumo do registro escolhido)
utils/                        openalex-abstract.js (reconstructAbstract: índice invertido -> texto), abstract-label.js (stripAbstractLabel), clean-html, ...
migrations/                   0001_init.sql, 0002_editorial.sql
scripts/                      smoke-works.sh, smoke-project-works.sh, smoke-editorial.sh, seed-editorial.mjs, abnt-check.mjs
tests/                        csl, cite-key, citation-text, article-reading, openalex-abstract, abstract-fallback
csl/                          abnt-ufrgs.csl (adotado, modificado), abnt-base.csl, abnt-pucpr.csl, locales-pt-BR.xml
```

### Frontend (`frontend/`)

```
index.html                              redireciona para pages/revista.html
pages/revista.html                      home da revista (ver seção 9)
pages/busca.html                        página de resultados (commit c866be7)
pages/artigo.html                       página de um artigo (estilo da revista desde `7e5926e`; CSS em `styles/pages/artigo-revista.css`)
pages/podcast.html, quem-somos.html
assets/resenha-cafe-logo.svg            logo (xícara); também é o favicon
src/core/config.js                      API_BASE_URL automática (seção 13) + API_ENDPOINTS
src/services/editorial.service.js       latestEdition(), question(slug)
src/services/reading.service.js         pill(doi), full(doi)
src/services/api.client.js              cliente antigo (busca)
src/components/revista/edition-view.js  destaque + coluna lateral + fileira + resenha principal
src/components/revista/site-header.js   cabeçalho compacto único (c866be7)
src/components/article/reading-block.js pílula + leitura completa (novo; substitui multi-ai-review.js na página)
src/components/article/multi-ai-review.js   bloco antigo "Resenha Multi-IA" (sem uso após a troca; tem testes próprios)
src/utils/iso-week.js                   "2026-W49" -> "30 de nov. a 6 de dez. de 2026"
src/pages/revista.page.js, busca.page.js, article.page.js
styles/pages/revista-edicao.css         visual da revista (prefixo rc-, body.rc-revista)
styles/components/reading-block.css     visual da Leitura (variáveis --rc-* com valor de reserva)
```

**Convenções do Worker:** rota `{ method, path, handler: withErrors(async (request, context, params) => ...) }`; rotas novas instanciam repositórios com `context.env.DB` ou pegam casos de uso com `context.get("nome")`; `HttpError(status, code, message)`; `Response.ok(data, headers)` soma os cabeçalhos aos de CORS; ids com `crypto.randomUUID()`; datas em ms.

**Convenções do frontend:** componentes são classes `{ root, ... }` com `mount()` e `destroy()`; DOM novo com `createElement`/`textContent` (nada da API vira HTML); classes novas com prefixo `rc-`.

## 4. Banco de dados

### `0001_init.sql` (schema v2)

14 tabelas: `users`, `sessions`, `projects`, `project_versions`, `assets`, `r2_cleanup`, `works`, `project_works`, `excerpts`, `citations`, `reviews` (esboço), `summaries`, `summary_layers`, `summary_claims`.

- `works.csl_json` é a única fonte dos metadados; `type`, `title`, `first_author`, `year`, `doi` são colunas geradas. DOI único por usuário.
- `projects.content_json` (Tiptap) é a fonte da verdade; `citations` é um índice reconstruído a cada salvamento. Concorrência otimista (`version` + `save_id`).
- Exclusão em cascata para usuário/projeto (LGPD); obra citada ou resenhada não pode ser apagada; `assets` apagados vão para `r2_cleanup` (Cron **não implementado**).
- Regras ABNT no banco: citação direta exige página; `apud` exige obra original; trecho citado tem de ser da mesma obra.

### `0002_editorial.sql` (a revista), aplicada no local

- `users.role`: `user` | `editor` | `admin` (`user0001` de teste é `editor`).
- `topics` (um tema por pergunta); `editions` (`number`, `week` `2026-W49`, `status`, `cover_question_id`; publicada exige data e capa; **a capa é pergunta da mesma edição**).
- `questions`: `slug`, `title`, `dek`, `topic_id`, `position`, `status` (`ai_draft` → `in_review` → `published`/`archived`), `ai_draft_json` (original da IA; **congela** fora de `ai_draft`, `AI_DRAFT_IMMUTABLE`), `content_json` (Tiptap, 4 parágrafos com `attrs.section` = `world|evidence|market|why`), imagem com `alt` e **crédito** obrigatórios para publicar, `reviewed_by/at`, `published_at`.
- `question_sources` (evidências, até ~3 pela API; obra usada como evidência não pode ser apagada); `works.origin_question_id` (de qual pergunta veio a obra salva pelo leitor).
- Na API (ainda não): formato de 4 parágrafos; obras das evidências pertencem a uma **conta editorial**.

Mudanças futuras: migration nova e numerada, nunca editar uma já aplicada no remoto.

## 5. API

**Autenticação:** `Authorization: Bearer <token>` → SHA-256 → `sessions.token_hash`. Sem rota de login ainda. Teste: `user0001`, token `dev-token`, sessão `sess0001`. **`authenticate` não devolve o `role` ainda.**

### Projetos, obras, obras do projeto (com login)

`GET/POST /api/projects`, `GET/PUT /api/projects/:id` (PUT com `version`); `GET/POST /api/works` (`{doi}` ou `{csl}`), `GET/PUT/DELETE /api/works/:id`; `GET/POST /api/projects/:id/works`, `DELETE /api/projects/:id/works/:workId`. Erros: 409 `VERSION_CONFLICT`, `WORK_IN_USE`, `WORK_CITED_IN_TEXT`; 422 de citação; 413 acima de 1,5 MB. Contrato do nó de citação no Tiptap:

```json
{ "type": "citation", "attrs": {
  "nodeId": "...", "workId": "...", "kind": "indirect|direct_short|direct_long|apud",
  "locator": "15", "locatorLabel": "page", "apudWorkId": null, "excerptId": null } }
```

### Revista (públicas)

`GET /api/editions/latest` → `{ edition, cover, stories }` (404 `EDITION_NOT_FOUND`); `GET /api/questions/:slug` → `{ question: { ...card, edition, content, sources[] } }` (400 `INVALID_SLUG`, 404 `QUESTION_NOT_FOUND`). `Cache-Control: public, max-age=300`. Nunca expõem `ai_draft_json`.

### Leitura Multi-IA (novas, abertas por enquanto)

| Rota | Resposta |
|---|---|
| `GET /api/reading/pill?doi=` | `{ pill: { doi, title, basis:"abstract", asked, found, limit, audience, models:[], demo, generatedAt, fromCache } }` |
| `POST /api/reading/full` `{ doi }` | `{ reading: { doi, title, basis, found, useInYourWork, citation: { indirect, reference:null }, models, demo, generatedAt, fromCache } }` |

Erros: 400 `INVALID_DOI`, 404 `ARTICLE_NOT_FOUND`, 422 `NO_ABSTRACT`. Cache por DOI (30 dias); a chave inclui `PROMPT_VERSION` e o `id` do provedor, para trocar o mock por IA real não reaproveitar conteúdo de demonstração. `citation.indirect` vem de `citation-text.js` (NBR 10520:2023), sem IA; `citation.reference` é `null` até decidir onde o citeproc roda. Quando houver assinatura, `full` deve responder 401/402 (o frontend já trata).

### Rotas antigas

`GET /search`, `/article?doi=`, `/review?doi=` (mock antigo, inventa pontos fortes e nota aleatória; fora do fluxo novo), `/health`, `/metrics`, `/cache`, `/env-check`.

## 6. Domínio CSL

`toCslJson(article)` → CSL-JSON. `parseAuthorName` por heurística (erra nomes compostos/instituições; obras importadas entram com `verified = false`). `Article` não tem volume/número/páginas (o usuário completa via `PUT /api/works/:id`). `accessed` é gravado na importação por DOI no fuso `America/Sao_Paulo`. `cite-key`: sobrenome sem acento + ano, colisão vira `a`, `b`, ..., `aa`. `citation-text.js`: `inTextCitation(csl)` → `(A; B; C, 2015)`, `(A et al., 2021)`, `(Ramos, [2015?])`; `null` sem autor ou ano.

## 7. Testes

- Worker (raiz): `npx vitest run`. `csl` (6), `cite-key` (3), `citation-text` (6), `article-reading` (7: cache, provedor na chave, `NO_ABSTRACT`, `ARTICLE_NOT_FOUND`, `INVALID_DOI`), `openalex-abstract` (5: reconstrução, posições inválidas, símbolos como `<`, mapper), `abstract-fallback` (4). `abstract-label` (7: rótulo RESUMO/ABSTRACT). **Total do Worker em 14/12: 9 arquivos, 70 testes passando.**
- Frontend: `cd frontend && npx vitest run` → 20 arquivos, 75 testes passando no `c866be7`.
- Smoke (com `wrangler dev`): `scripts/smoke-works.sh`, `smoke-project-works.sh` (dependem do estado do banco), `smoke-editorial.sh` (regras da 0002, limpa os próprios dados).
- `node scripts/seed-editorial.mjs`: **edição de teste nº 1 (2026-W49)** com capa + 6 perguntas (ids `seed-*`, textos `[Texto de teste]`).
- `node scripts/abnt-check.mjs`: referências e citações ABNT.

## 8. Referências ABNT (concluída em 02/12/2026)

- **Estilo: UFRGS "autoria completa"** (`csl/abnt-ufrgs.csl`), com 2 alterações registradas na linha 2 (CC BY-SA 3.0): editora ausente `[s. n.]`; data incerta (`circa`) `[2015?]`.
- Citações no texto seguem a **NBR 10520:2023** (`(Severino, 2016, p. 15)`). A NBR 6023:2018 não aceita `[s. d.]`: a interface deve pedir data aproximada (gravar com `circa: true`).
- **citation-js 0.9:** o registro é `styles`, não `templates`:

```js
import { Cite, plugins } from "@citation-js/core";
import "@citation-js/plugin-csl";
const cfg = plugins.config.get("@csl");
cfg.styles.add("ufrgs", xmlDoEstilo);
cfg.locales.add("pt-BR", xmlDoLocale);   // pt-BR não vem embutido
new Cite(obras).format("citation",
  { template: "ufrgs", style: "ufrgs", lang: "pt-BR", format: "text", entry: "id-da-obra" });
```

- **Pendente:** onde o citeproc roda (Worker não testado; navegador é o provável). Isso destrava `citation.reference` na Leitura e a exportação .docx.

## 9. Revista no frontend

Home (`pages/revista.html`), ordem: cabeçalho compacto (☰ | marca "Resenha [xícara] Café" | Podcast · Quem somos · TCC Guiado) → **destaque** (capa + coluna lateral com 3 perguntas, `LATERAL_MAX = 3`) → **fileira com mais 3** → **01 Como funciona** (3 passos; texto é rascunho) → **02 A resenha principal** → **03 Ferramentas** (TCC Guiado) → **04 Busca** (agora leva para `busca.html`) → colofão com link para o manifesto. Sem faixa de edição; fundo **branco**. **(confirmar)** o que o commit `c866be7` mudou exatamente em `revista.html`.

- **Tipografia aprovada:** títulos em **Titling Gothic FB** (por ora Archivo, `font-stretch: 80%`, peso 700), texto em **Adobe Garamond Pro** (por ora EB Garamond), rótulos em IBM Plex Mono. Adobe Garamond Pro: criar Web Project no Adobe Fonts e colar o `<link>`. Titling Gothic FB saiu do Adobe Fonts em 2020: licenciar o webfont na Monotype/MyFonts (1 ou 2 estilos bastam); há um `@font-face` comentado no fim de `revista-edicao.css`.
- Paleta da logo: café `#6B4423`, creme `#F5E6D3`, caramelo `#D4A574`, madeira `#8B6F47`.
- Sem imagens no R2 ainda: blocos em gradiente de café com o nome do tema.
- **"Explore por tema" foi removido** (perda de controle sobre o que vira resenha). Pode voltar como arquivo de resenhas publicadas por tema.
- Os cards apontam para `/pages/pergunta.html?slug=...`, que **ainda não existe**.

## 10. Em andamento

### 10.1 Leitura Multi-IA v1: commitada (`31f93b6`)

Entregue e testado: `citation-text.js`, `article-reading.use-case.js`, rotas `/api/reading/pill` e `/api/reading/full`, `reading.service.js`, `reading-block.js`, `reading-block.css`, `mock-ai.provider.js` (demonstração) e a ligação em `bootstrap.js`, `routes.js`, `article.page.js` e `artigo.html`. **(confirmar)** com `git show --stat 31f93b6` que todos os arquivos de ligação entraram no commit.

### 10.2 Resumo dos artigos: corrigido em 14/12/2026 (commitado, `c2500a1`)

**Problema:** a Leitura dependia do resumo e quase sempre dava `NO_ABSTRACT`. Medição: OpenAlex com **0 resumos em 17** resultados; Crossref com 3 de 3.

**Causas (duas):**
1. `ArticleMapper.#extractAbstract` só lia `abstract` e `abstractText`; o OpenAlex entrega `abstract_inverted_index` (palavra -> posições), então o resumo era sempre `null`.
2. No `executeDoiLookup`, o caminho normal escolhia **um** registro (`mappedResults.find(r => r.authors.length > 0) || mappedResults[0]`, na prática o OpenAlex) e descartava os demais. O `resolver.mergeArticles` só rodava no fallback (quando nada era mapeado), então o resumo do Crossref se perdia.

**Correção:**
- `src/utils/openalex-abstract.js` reconstrói o texto; `article.mapper.js` usa isso como último recurso em `#extractAbstract`. O texto reconstruído **não** passa por `cleanHtml` (trechos como "p < 0,05" seriam apagados como tags).
- `src/core/abstract-fallback.js` (`completeAbstract`) é chamado no `executeDoiLookup` depois de escolher o registro: se ele não tem resumo, copia o mais longo dos outros registros mapeados.

**Validado:** busca com 20 de 20 resultados com resumo (antes 0 de 17 no OpenAlex); DOI de controle da PLOS com resumo; `10.1038/nature14539` segue sem resumo porque **nenhum provider o tem** (comportamento correto).

**Limites conhecidos:** nos cards da busca não há complemento entre providers (cada resultado vem de um só); artigos sem resumo em nenhum provider continuam com `NO_ABSTRACT`.

### 10.3 Restyle da página do artigo: concluído (`7e5926e`)

`artigo.html` usa `body.rc-revista`, `SiteHeader` (mesmo `#header-root`), fundo branco, fontes da revista e o link "← Voltar à busca". CSS novo em `frontend/styles/pages/artigo-revista.css`. Os 6 testes de `article.page.test.js` só exigem os ids (`#header-root`, `#footer-root`, as 4 seções do artigo, loading/error/empty); não mexer nesses ids. O script de depuração que apagava a página foi removido de vez. Stash antigo descartado.

Correções feitas em 14/12/2026 depois do teste visual no navegador (commitadas logo após `7e5926e`):
- Lookup por DOI com providers em paralelo (`Promise.all`; antes eram sequenciais e os tempos somavam), mantendo a ordem dos resultados.
- `src/utils/abstract-label.js` (`stripAbstractLabel`) tira "RESUMO"/"ABSTRACT" do começo do resumo; usado no mapper para todos os providers.
- Loading, erro e vazio movidos para o topo da página; metadados (Idioma, Periódico, ...) em duas colunas.

**Falta confirmar no navegador** (recarregando sem cache) e medir o tempo: `time curl -s "http://localhost:8787/article?doi=10.1590/s0034-759020200603" > /dev/null` (se passar de ~5 s, o gargalo é um provider lento: pôr limite de tempo por provider).

### 10.4 Pendências visuais e da busca (concluída em 15/12/2026; falta só o commit final)

**1. "Acesso aberto / Revisado por pares: Não" como fato (feito).** `frontend/src/components/article/article-metadata.js`: as duas linhas só aparecem quando o valor é `=== true` ("Sim"); `false`/ausente some. Limitação: artigo realmente fechado também deixa de mostrar "Não". A correção completa é o mapper devolver `null` para "desconhecido" (`src/application/mappers/article.mapper.js`, ~linhas 118, 121, 195, 196, 218, 219, 316; SciELO e Europe PMC já usam `true`) e a entidade `Article` aceitar `null`.

**2. Espaço do título da busca (feito).** Regra `.revista-busca { padding-top: clamp(32px, 6vw, 64px); }` no fim de `frontend/styles/pages/revista-edicao.css`.

**3. Filtro de idioma (feito, commit `7b8d5b1` e anteriores).** Backend e frontend já passavam o `language` corretamente; o problema era o **rótulo de idioma dos provedores, que erra** (artigos em pt/es marcados `en`, comum na SciELO e no OpenAlex). Correção: `src/utils/detect-language.js` (`detectLanguage`, `matchesLanguage`: palavras funcionais + letras e finais típicos como ã, õ, ñ, -ção, -ción; título primeiro, depois até 600 caracteres do resumo, por fim o rótulo do provedor; para `en` sem evidência, o artigo é barrado) ligada em `src/application/use-cases/search-articles.use-case.js` (com `language`: pede o dobro do `limit` ao provedor, filtra e corta no `limit`; chave de cache com `langCheck: 1`). Resultado: `fisioterapia` com `pt` devolve 20/20; com `en` devolve 4 (antes 20 misturados). Suíte do Worker: 9 arquivos, 70 testes. Limite conhecido: títulos curtos sem resumo ficam inconclusivos; para `pt/es/fr/de/it` o rótulo do provedor ainda vale nesse caso. Ideia futura: biblioteca de detecção de idioma.

**4. Imagens nos cards da home (feito com imagens de TESTE).**
- Sete imagens de teste em `frontend/assets/media/seed/` (`home-office`, `duvida`, `porto`, `comparacao`, `equipe`, `ia`, `instituicoes`, `.jpg`, até 1600 px), **fora do git** (`.git/info/exclude`). O seed já grava `seed/<nome>.jpg` em `image_key` e o crédito "Imagem de teste". Origem e licença das imagens de teste **não foram verificadas** (a de `instituicoes` parece gerada por IA); **não publicar**.
- `.dev.vars` (na raiz, já ignorado pelo git) contém `MEDIA_BASE_URL=/assets/media`; o repositório monta `image.url = ${MEDIA_BASE_URL}/${image_key}`. **O `wrangler dev` só lê o `.dev.vars` ao subir**: depois de mudar o arquivo, reiniciar (sem a variável, `url` vem `null` e a home mostra o gradiente de fallback com o nome do tema).
- CSS de recorte/hover/entrada ao rolar (`.rc-figura--capa/--card`, `object-position: 50% 35%`, zoom 1.04 no hover só com mouse, `@keyframes rc-entra` com `animation-timeline: view()`, tudo em `prefers-reduced-motion: no-preference`): **(confirmar)** se está aplicado com `grep -c rc-entra frontend/styles/pages/revista-edicao.css`. Se a seção 02 da home sumir com ele, remover só o bloco `@supports (animation-timeline: view())`.
- `scripts/met-candidatos.mjs` (folha de contato do Met) existe, mas a API do Met é instável (Imperva; `/search` v1 depreciado, substituto `/v1.1/search`); decisão: escolher as imagens definitivas pelo site do Met (filtro Open Access), baixar manualmente e usar o objectID/URL para montar legenda e crédito.
- **Falta:** trocar as imagens de teste por obras em domínio público com crédito verificado, `scripts/seed-images.json` com `image`, `alt` e `credit` por pergunta e patch no `scripts/seed-editorial.mjs` (o insert tem `${q(x.image)}, ${q(x.alt)}, 'Imagem de teste',`). A publicação exige alt e crédito.

### 10.5 Depois

Conferir visualmente `busca.html` (print) e `revista.html`; `pergunta.html` com botão "usar no meu TCC" (seção 11).

### 10.6 Direção visual e passo 1 (15/12/2026)

**Referências** (PDF `Inspirações_pro_site.pdf`, não está no repo): The Cut (quadros pretos, palavra gigante separando temas), The New Republic (lupa discreta, citação em destaque), The Strategist (campo de busca no topo), Vulture e Grub Street (títulos pesados), Curbed (grifo no hover), NYT "Latest Shows" e Amarello (podcast), Highsnobiety (cabeçalho fixo). **Regra:** pegar as mecânicas, não a paleta nem os desenhos: paleta do café com um único realce (grifo caramelo), linhas finas, cantos retos (exceção: o campo de busca arredondado), fugir da estética de IA. Não copiar logos, fontes licenciadas nem ilustrações.

**Decisões:**
- Menu: Revista · Ferramenta · Podcast · Quem somos. **Podcast vira uma seção da home** (ainda não existe; o link do cabeçalho ainda aponta para `podcast.html`, trocar por âncora quando a seção existir).
- **Uma só porta de busca:** o campo da faixa abaixo da marca (`rc-faixa-busca`, parâmetro `q`, envia para `/pages/busca.html`). Sem lupa duplicada no cabeçalho (removida). A faixa não aparece na própria página de busca.

**Feito:**
- `dd05aca` Passo 1: grifo caramelo no hover/toque/foco dos títulos, botão "↑" voltar ao topo, formulário e cartões da busca com cantos retos e botão café, cabeçalho sem quebra de linha (`white-space: nowrap`; "Podcast" e "Quem somos" somem abaixo de 900 px; ficam no menu ☰).
- **Sem commit ainda (confirmar com `git status`):** faixa de busca no topo e remoção da lupa (`site-header.js`, `revista-edicao.css`, `tests/unit/components/site-header.test.js`) e `scripts/serve-frontend.py` (servidor do site sem cache). Frontend: 21 arquivos, 81 testes passando.

**Pendente, nesta ordem:**
1. **Remover a seção "04 / Busca" da home** (duplica a busca do topo; ainda tem o formulário antigo com botão azul). Ver antes `frontend/pages/revista.html`, `frontend/src/pages/revista.page.js` e os testes da home (podem esperar `#search-form-root`). Decidir se o item "Buscar" do menu ☰ fica (sugestão: fica).
2. Trocar a frase da faixa ("Curiosidade primeiro, evidências depois." repete o subtítulo da seção 01) por algo funcional, ex.: "Busque nos estudos".
3. **`pergunta.html` não existe:** os cards e o "Continuar lendo" da home dão 404. Fazer a versão mínima (imagem, título, 4 parágrafos, evidências; `GET /api/questions/:slug`) antes de mostrar o site a alguém.
4. **Passo 2 (home):** palavra gigante por tema separando as seções, quadros pretos de texto para as 3 perguntas laterais, foto do Met no destaque (ver 10.4, imagens definitivas).
5. **Passo 3 (podcast na home):** citação em destaque, último episódio com foto grande, carrossel de episódios. Decidir onde ficam os dados (JSON simples ou banco). Começar com imagem e botão play, não vídeo em loop; embeds de YouTube/Spotify trazem cookies de terceiros (LGPD).
6. Logo: só depois, testando variações do wordmark.
7. Menores: emoji 📄 do estado vazio (`components/ui/empty-state.js`), `styles/components/article-card.css` (título em caixa-alta), `.search-form` ainda usa variáveis antigas fora do escopo `body.rc-revista`.

**Ambiente (aprendido hoje):** são 3 terminais, cada um ocupado por um processo: `npx wrangler dev` (API, 8787), `python3 scripts/serve-frontend.py` (site sem cache, 5500) e um livre. "Não foi possível carregar a edição / Load failed" quer dizer API parada (`curl http://localhost:8787/health` deve dar 200). Se a 5500 estiver ocupada: `fuser 5500/tcp` e `kill -9 <PID>`. O Safari do iPad guarda CSS/JS: testar em aba privada. Abrir a 8787 no navegador não prova nada (a API não tem rota `/`).

## 11. Pendências e roadmap

1. Seção 10: pendências visuais e da busca (10.4), em especial as fotos do Met nos cards.
2. **Medir interesse antes da IA real:** botão "Gerar leitura completa" registrando cliques/lista de espera; conversar com 5 a 10 estudantes sobre o que pagariam.
3. **IA real** no lugar do `MockAIProvider` (pílula e leitura): declarar a base (resumo × texto completo quando houver acesso aberto), criar o `CACHE_KV`, medir custo por DOI. Pipeline semanal da revista (rascunho → `ai_draft_json`), medir a taxa de correção (rascunho × revisado) antes de aliviar a revisão; `summary_claims` para conferir afirmações.
4. **`pages/pergunta.html`**: resenha em 4 parágrafos corridos, evidências com referência ABNT e botão **"usar no meu TCC"** (copia a obra editorial para a biblioteca com `origin_question_id`).
5. **Login / sessões / assinatura** (porta do funil; incluir `role` no `authenticate`); gate de `POST /api/reading/full` (401/402).
6. Decidir onde o citeproc roda → preencher `citation.reference` e a exportação .docx com sumário.
7. Ficha de leitura exportável; comparação entre modelos; leitura ligada à pergunta de pesquisa do projeto (campo no projeto).
8. Rotas de editor: criar/revisar/publicar edições e perguntas (4 parágrafos, limite de evidências, conta editorial).
9. Nó de citação do Tiptap e tela de completar/verificar metadados da obra.
10. Excerpts; imagens no R2 (`MEDIA_BASE_URL`) + Cron para `r2_cleanup`.
11. Melhorar o "Como funciona"; página Quem somos com o manifesto no estilo novo; temas como arquivo de resenhas; podcast no banco (ou não).
12. Remover `multi-ai-review.js` e seus 4 testes quando a Leitura estiver estável; remover `/review` e `reviewArticle` do mock antigo.
13. Compartilhamento com orientador (não modelado).
14. Antes de `--remote`: `database_id` real no `wrangler.toml`, aplicar migrations no remoto.
15. Mover repositórios e use cases novos para o container; `accessed` em obras manuais; pedir data aproximada quando faltar `issued`.

## 12. Problemas conhecidos

- O router não responde `HEAD` (404); prévias de link podem usar `HEAD`.
- `/review` devolve 500 para `ValidationError` (deveria ser 400); `/article` tem a mensagem de 404 com `DOI ""` fixo; `/env-check` e `/cache` abertos; `bootstrap.js` (`catch`) devolve 500 sem CORS e expõe `error.message` **(confirmar se corrigido)**.
- Duas gerações simultâneas do mesmo DOI não são deduplicadas (ambas chamam a IA antes do cache).
- Smoke tests antigos dependem do estado do banco; o de obra manual cria um Severino duplicado a cada rodada.
- `about.page.js` vazio (sobra).
- **Cache:** sem `CACHE_KV` o cache é só de memória do Worker; as gravações de artigo usam o TTL padrão de `search` (1800 s = 30 min), não o de `article` (7 dias). Sem risco de resumo antigo preso. Ao criar o KV (antes da IA real), passar `ttl` explícito.
- **Merge só no fallback:** o `executeDoiLookup` ainda escolhe um registro e só completa o `abstract`; os outros campos (ex.: `journal`, `citations`) não são combinados entre providers. O `manualMerge` do resolver existe e poderia ser usado.
- **Cards da busca sem complemento de resumo:** se o provider do resultado não tiver resumo, o card fica sem ele; a Leitura então depende do lookup por DOI.
- Resumos de alguns editores (ex.: Nature) não existem em nenhum provider aberto; considerar fonte de texto completo em acesso aberto no futuro (item 3 do roadmap).

## 13. Como retomar o ambiente

```bash
git status && git log --oneline -8          # branch feat/api-projects-works
git stash list                              # "chat 10/12: busca e artigo reescritos (descartavel)": pode dar git stash drop

npx wrangler d1 migrations apply resenha-cafe-db --local   # só se o banco local sumiu

# usuário e sessão de teste (token: dev-token), válida por 1 ano
HASH=$(printf 'dev-token' | sha256sum | cut -d' ' -f1)
npx wrangler d1 execute resenha-cafe-db --local --command "
INSERT INTO users(id,email,created_at,role) VALUES('user0001','dev@x.com',strftime('%s','now')*1000,'editor');
INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at)
VALUES('sess0001','user0001','$HASH',strftime('%s','now')*1000+365*86400000,strftime('%s','now')*1000);"

# se a sessão expirar ("Sessão inválida ou expirada"):
npx wrangler d1 execute resenha-cafe-db --local --command "
UPDATE sessions SET expires_at = strftime('%s','now')*1000 + 365*86400000 WHERE id = 'sess0001';"

node scripts/seed-editorial.mjs             # edição de teste da revista

# terminal 2: API
npx wrangler dev                            # http://localhost:8787 (reiniciar após mudar o bootstrap)

# terminal 3: frontend (a pasta frontend/ é a raiz do site)
gh codespace ports visibility 8787:public -c "$CODESPACE_NAME"
python3 -m http.server 5500 -d frontend     # abrir a porta 5500 em /pages/revista.html
```

**Qual API o frontend usa** (`frontend/src/core/config.js`): em `localhost` usa `http://localhost:8787`; no Codespaces troca a porta da URL por `8787`; em outros lugares usa produção (`resenha-cafe-search.wy30032000.workers.dev`, que **não tem** as rotas novas ainda). Forçar com `?api=<url>`; `?api=prod` volta ao padrão. Nos testes do Vitest usa sempre produção.

**Git:** branch `feat/api-projects-works`. Commits: `c866be7` busca em página própria e SiteHeader; `dc01a54` homepage editorial com logo; `223527f` rotas públicas da revista + seed; `64529b2` migration 0002; `d0d319f` HANDOFF da validação ABNT. Depois: `31f93b6` Leitura Multi-IA v1; `a254280` HANDOFF; `c2500a1` correção do resumo; `1da43d9` e `4541ebd` HANDOFF; `7e5926e` restyle do artigo; depois dele, o commit de providers em paralelo, rótulo RESUMO e metadados em colunas. Em dúvida, `git log --oneline -8`.

## 14. Dicas de colaboração (para o próximo chat)

- Trabalho no Codespaces, copiando comandos do chat para o terminal. Funciona bem receber **scripts prontos** (heredoc). Para editar arquivos existentes, scripts `node` que trocam trechos exatos e **avisam quando o trecho não é encontrado** funcionaram bem.
- **Antes de escrever em arquivo existente, conferir `git status`/`ls`.** Em 10/12 um chat sobrescreveu 4 arquivos que já estavam commitados (`busca.html`, `busca.page.js`, `busca.bootstrap.js`, `site-header.js`); foi recuperado com `git stash`.
- Nunca usar marcadores como `<ID>` ou `<DB>` dentro de comandos: o bash interpreta como redirecionamento. Usar valores reais.
- Cada etapa é testada com `curl` ou script e o resultado é colado de volta no chat; para a interface, mando prints.
- Rodar tudo com `npx wrangler ...` (não está instalado globalmente).
- Ao colar comandos longos no terminal, usar o botão de copiar do bloco de código; comandos digitados ou copiados de print vieram com erros de letra.
- Ao procurar código com `grep`, usar `-i` e variações de caixa: o método dos providers é `getByDOI` (não `getByDoi`), e uma busca sem `-i` deu falso negativo em 10/12.
- Arquivos baixados do chat: arrastar para a **raiz** do projeto no explorador do Codespaces e conferir com `ls HANDOFF.md` (já caiu dentro de `scripts/` uma vez).
- `wrangler dev` e `.dev.vars`: a variável só vale após reiniciar o servidor; reiniciar também pode devolver a porta 8787 a "privada" no Codespaces (`gh codespace ports visibility 8787:public -c "$CODESPACE_NAME"`).
- Testar sempre em aba privada do Safari ou com `python3 scripts/serve-frontend.py` (sem cache); mandar print da tela quando o problema for visual.
- O limite de uso do chat pode acabar sem aviso: pedir o HANDOFF atualizado a cada marco (funcionalidade pronta ou commit importante).