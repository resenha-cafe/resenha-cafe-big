# Resenha & Café — Estado do projeto (handoff)

> Atualizado em **03/12/2026 (noite)**. Escrito para retomar o trabalho em outro chat sem perder contexto.
> Tudo que está marcado com **(confirmar)** não foi verificado na conversa e precisa ser checado com `git status`, `git log` ou lendo o arquivo.

## Prompt sugerido para o novo chat

> Estou desenvolvendo a plataforma Resenha & Café. Anexei o HANDOFF.md com o estado atual. Continue a partir da seção 10 ("Em andamento"). Trabalho no GitHub Codespaces e prefiro receber comandos prontos para o terminal (scripts, heredocs). Eu colo os resultados de volta. Responda em português.

---

## 1. O produto (manifesto, versão final de 02/12/2026)

**A Resenha & Café é uma revista digital para pessoas curiosas que querem entender o mundo através de evidências.** Não é plataforma de IA, buscador acadêmico, coach de carreira, agregador de notícias nem biblioteca de PDFs.

- A **unidade editorial é a pergunta** (ex.: "O home office reduz produtividade?"). As pessoas entram pela pergunta; as evidências respondem.
- Hierarquia de cada resenha: **O Mundo → As Evidências → O Mercado → Por que isso importa**, em **texto corrido de 4 parágrafos** (sem tópicos).
- Resenha da revista: **rascunhada pela multi-IA e revisada pela equipe**, gerada **uma vez por semana**. Cada uma se apoia em **até ~3 artigos**.
- Inspiração visual: The Atlantic, The New Republic, The Cut. **A busca existe, mas não é a protagonista.**
- **A IA é o motor, não a identidade.** O usuário deve sentir "estou lendo algo inteligente".
- **TCC Guiado é a ferramenta; a revista é a experiência.** O podcast é a conversa pública da marca e terá uma plataforma própria (link no cabeçalho; decisão de colocá-lo no banco ainda em aberto).
- Funil: podcast → revista → plataforma. Na resenha, o botão **"usar no meu TCC"** leva o artigo para a biblioteca do leitor e de lá para o TCC Guiado. **Esse clique é o momento de criar conta** (login vira a porta do funil).

Fluxo técnico da ferramenta (já em construção desde antes):

1. Busca de artigos científicos (Search Worker V4, vários providers).
2. Leitura multi-IA de um artigo (hoje ainda **mock**).
3. O usuário salva o artigo na **biblioteca** e usa em um **projeto** (TCC e similares).
4. Editor (Tiptap) com **citações** ligadas às obras do projeto.
5. **Referências ABNT** geradas a partir de CSL-JSON.
6. **Exportação** com **sumário automático** (a partir dos `heading`).

## 2. Stack e ambiente

| Item | Detalhe |
|---|---|
| Runtime | Cloudflare Workers, JavaScript ESM, `wrangler 4.123.0` (há atualização, 4.170.0) |
| Banco | Cloudflare **D1** (`resenha-cafe-db`, binding `DB`) |
| Arquivos | **R2** para imagens (planejado; ainda sem rota). Imagens da revista usam `image_key`; a URL sai de `MEDIA_BASE_URL` quando existir |
| Cache | KV opcional (`env.CACHE_KV`) |
| Testes | Vitest 5.0.0, Playwright configurado. Frontend: 20 arquivos / 75 testes passando |
| Referências | `@citation-js/core` e `@citation-js/plugin-csl` 0.9.0 (dev) |
| Ambiente | GitHub Codespaces, repo `resenha-cafe/resenha-cafe-big`, Node 24 |
| Variáveis | `OPENALEX_API_KEY`, `SEMANTIC_SCHOLAR_API_KEY`, `CORE_API_KEY`, `CROSSREF_EMAIL`, `APP_ENV`, `APP_VERSION` (em `.dev.vars`). Futuro: `MEDIA_BASE_URL` |
| Frontend | HTML + JS puro (ES modules) em `frontend/`, sem `package.json` próprio. A raiz do site é a pasta `frontend/` (caminhos começam com `/styles`, `/src`, `/assets`) |
| Fontes (web) | Google Fonts: **Archivo** condensada (substituta da Titling Gothic FB), **EB Garamond** (substituta da Adobe Garamond Pro), Inter e IBM Plex Mono |

Segredos: `cf_token.txt` está no `.gitignore`. Não commitar `.dev.vars` nem `.wrangler/`.

## 3. Estrutura do código

### Worker (`src/`)

```
index.js, bootstrap.js        entrada e composition root
routes.js                     rotas (objetos) + router com :params; no fim faz routes.push(...editorialRoutes)
editorial-routes.js           rotas públicas da revista (sem login)
http/                         response.js (ok/created/json...), request-validator.js, http-error.js (withErrors), auth.js
application/use-cases/        search-articles, get-article, review-article (mock), save-project, import-work
domain/                       entities/, csl/author-name.js, csl/to-csl-json.js, cite-key.js, citation-extractor.js
infrastructure/providers/     OpenAlex, CrossRef, SemanticScholar, EuropePMC, SciELO, CORE; ai/mock-ai.provider.js
infrastructure/repositories/  d1-project, d1-work, d1-project-work, d1-editorial (leitura pública da revista)
core/                         container, orchestrator, planner, registry, resolver, ranker, cache
migrations/                   0001_init.sql, 0002_editorial.sql
scripts/                      smoke-works.sh, smoke-project-works.sh, smoke-editorial.sh, seed-editorial.mjs, abnt-check.mjs
tests/                        csl.test.js, cite-key.test.js
csl/                          abnt-ufrgs.csl (adotado, modificado), abnt-base.csl, abnt-pucpr.csl, locales-pt-BR.xml
```

### Frontend (`frontend/`)

```
index.html                         redireciona para pages/revista.html
pages/revista.html                 HOME da revista (ver seção 9)
pages/artigo.html                  página de um artigo da busca (estilo antigo; ver seção 10)
pages/podcast.html, quem-somos.html
assets/resenha-cafe-logo.svg       logo (xícara) limpa; também é o favicon
src/core/config.js                 API_BASE_URL automática (ver seção 13) + API_ENDPOINTS
src/services/editorial.service.js  latestEdition(), question(slug)  (fetch direto)
src/services/api.client.js         cliente antigo (método request) usado pela busca
src/components/revista/edition-view.js   destaque + coluna lateral + fileira + resenha principal
src/utils/iso-week.js              "2026-W49" -> "30 de nov. a 6 de dez. de 2026"
src/pages/revista.page.js          monta a home (sem o Header antigo), menu, busca
src/pages/about.page.js            vazio (sobra)
styles/pages/revista-edicao.css    todo o visual novo (prefixo rc-, body.rc-revista)
```

**Convenções do Worker**

- Rota: `{ method, path, handler: withErrors(async (request, context, params) => ...) }`.
- Rotas novas instanciam repositórios com `context.env.DB`; as antigas usam `context.get("...")`. Ainda não migrado para o container.
- `withErrors` converte `HttpError`/`ValidationError` em `{ success:false, error, code, ...extra }`.
- `Response.ok(data, headers)` soma os cabeçalhos aos de CORS (verificado).
- Ids: `crypto.randomUUID()`. Datas: inteiros em ms (epoch UTC).

**Convenções do frontend**

- Componentes são classes `{ root, ... }` com `mount()` e `destroy()`.
- Componentes novos montam o DOM com `createElement`/`textContent` (nada da API vira HTML).
- Classes CSS novas usam o prefixo `rc-` para não colidir com o CSS antigo.

## 4. Banco de dados

### `0001_init.sql` (schema v2)

14 tabelas: `users`, `sessions`, `projects`, `project_versions`, `assets`, `r2_cleanup`, `works`, `project_works`, `excerpts`, `citations`, `reviews` (esboço), `summaries`, `summary_layers`, `summary_claims`.

- `works.csl_json` é a única fonte dos metadados; `type`, `title`, `first_author`, `year`, `doi` são colunas geradas. DOI único por usuário.
- `projects.content_json` (Tiptap) é a fonte da verdade; `citations` é um índice reconstruído a cada salvamento.
- Concorrência otimista: `projects.version` + `save_id`.
- Exclusão em cascata para usuário/projeto (LGPD); obra citada ou resenhada não pode ser apagada; `assets` apagados vão para `r2_cleanup` (Cron **não implementado**).
- Regras ABNT no banco: citação direta exige página; `apud` exige obra original; trecho citado tem de ser da mesma obra.

### `0002_editorial.sql` (a revista) — aplicada no local, commit `64529b2`

- `users.role`: `user` | `editor` | `admin`. O `user0001` de teste é `editor`.
- `topics`: tema/editoria (`slug` só `[a-z0-9-]`). **Um tema por pergunta.**
- `editions`: edição semanal (`number`, `week` no formato `2026-W49`, `status` draft/published, `cover_question_id`). Publicada exige data e capa; **a capa tem de ser uma pergunta da mesma edição** (FK composta).
- `questions`: a pergunta. `slug`, `title`, `dek` (linha fina), `topic_id`, `position` na edição, `status` (`ai_draft` → `in_review` → `published` / `archived`), `ai_draft_json` (original da IA), `content_json` (texto revisado, Tiptap com 4 parágrafos marcados por `attrs.section` = `world` | `evidence` | `market` | `why`), `image_key`, `image_alt`, `image_credit`, `reviewed_by`, `reviewed_at`, `published_at`.
  - Publicar exige texto revisado, imagem com alt e **crédito**, e `reviewed_at`.
  - Trigger: o `ai_draft_json` pode ser regerado enquanto é `ai_draft`; depois **congela** (`AI_DRAFT_IMMUTABLE`). Serve para medir quanto a equipe corrige a IA.
- `question_sources`: evidências (`question_id`, `work_id`, `position`, `summary_id` opcional). Limite de ~3 fica na **API**, não no banco. Obra usada como evidência não pode ser apagada.
- `works.origin_question_id`: de qual pergunta veio a obra salva pelo leitor (dado do funil).
- Na API (ainda não implementado): formato de 4 parágrafos; obras das evidências pertencem a uma **conta editorial**.

Mudanças futuras: migration nova e numerada, nunca editar uma já aplicada no remoto.

## 5. API

**Autenticação:** `Authorization: Bearer <token>` → SHA-256 → `sessions.token_hash`. Sem rota de login ainda. Teste: usuário `user0001` (`dev@x.com`), token `dev-token`, sessão `sess0001`. **`authenticate` ainda não devolve o `role`** (necessário para rotas de editor).

### Projetos, obras e obras do projeto (com login)

- `GET/POST /api/projects`, `GET/PUT /api/projects/:id` (PUT com `version`; erros 409 `VERSION_CONFLICT`, 422 de citação, 413 acima de 1,5 MB).
- `GET/POST /api/works` (`{ doi }` ou `{ csl }`), `GET/PUT/DELETE /api/works/:id` (PUT substitui o csl inteiro; DELETE dá 409 `WORK_IN_USE`).
- `GET/POST /api/projects/:id/works`, `DELETE /api/projects/:id/works/:workId` (gera `cite_key`; 409 `WORK_CITED_IN_TEXT`).
- Contrato do nó de citação no Tiptap:

```json
{ "type": "citation", "attrs": {
  "nodeId": "...", "workId": "...", "kind": "indirect|direct_short|direct_long|apud",
  "locator": "15", "locatorLabel": "page", "apudWorkId": null, "excerptId": null } }
```

### Revista (públicas, sem login) — commit `223527f`

Respondem com `Cache-Control: public, max-age=300` + CORS (verificado). Nunca expõem `ai_draft_json` nem `reviewed_by`.

| Rota | Resposta |
|---|---|
| `GET /api/editions/latest` | `{ edition: {number, week, publishedAt}, cover: card, stories: [card...] }`. 404 `EDITION_NOT_FOUND` |
| `GET /api/questions/:slug` | `{ question: { ...card, edition, content (Tiptap), sources: [{ position, workId, title, firstAuthor, year, doi, csl }] } }`. 400 `INVALID_SLUG`, 404 `QUESTION_NOT_FOUND` |

`card` = `{ slug, title, dek, topic: {slug, name} | null, image: {key, url|null, alt, credit} | null, publishedAt }`.

### Rotas antigas (Search Worker)

`GET /search`, `/article?doi=`, `/review?doi=` (resenha **mock**), `/health`, `/metrics`, `/cache`, `/env-check`.

## 6. Domínio CSL

- `toCslJson(article)` converte `Article` em CSL-JSON (tipo, título, autores, `issued`, `container-title`, ISSN, editora, DOI, URL, idioma).
- `parseAuthorName` separa sobrenome/prenome por heurística (erra em nomes compostos e instituições) → obras importadas entram com `verified = false`.
- `Article` não tem volume/número/páginas; o usuário completa via `PUT /api/works/:id`.
- `accessed` é gravado na importação por DOI, no fuso `America/Sao_Paulo`. Obras manuais ainda não recebem.
- `cite-key.js`: sobrenome sem acento + ano (`sd` sem data); colisões viram `a`, `b`, ..., `aa`.

## 7. Testes

- Vitest (Worker): `tests/csl.test.js` (6) e `tests/cite-key.test.js` (3).
- Vitest (frontend): `cd frontend && npx vitest run` → 20 arquivos, 75 testes passando.
- Smoke tests (com `wrangler dev` ativo): `scripts/smoke-works.sh`, `scripts/smoke-project-works.sh`. Eles dependem do estado do banco (resultados como `created:false` e `severino2016b` vêm de rodadas anteriores, não de erro).
- `bash scripts/smoke-editorial.sh`: testa todas as regras da 0002 direto no D1 (cria e limpa os próprios dados `smk-*`). Passou inteiro.
- `node scripts/seed-editorial.mjs`: cria a **edição de teste nº 1 (2026-W49)** com capa + 6 perguntas (ids `seed-*`, idempotente). Os textos são marcadores `[Texto de teste]`.
- `node scripts/abnt-check.mjs`: referências e citações ABNT.

## 8. Referências ABNT (concluída em 02/12/2026)

- **Estilo adotado: UFRGS "autoria completa"** (`csl/abnt-ufrgs.csl`), com duas alterações registradas na linha 2 do arquivo (licença CC BY-SA 3.0): editora ausente vira `[s. n.]`; data incerta (`"circa": true`) vira `[2015?]` na referência e `(Ramos, [2015?])` no texto.
- Citações seguem a **NBR 10520:2023**: `(Severino, 2016, p. 15)`, `(LeCun; Bengio; Hinton, 2015)`, `(Silva et al., 2021)` a partir de 4 autores.
- A NBR 6023:2018 não aceita `[s. d.]`: a interface deve pedir data aproximada (gravar com `circa: true`).
- Revistas saem com `[s. l.]` (providers não trazem o local). Aceito.
- **citation-js 0.9:** o registro de estilos é `styles`, não `templates`:

```js
import { Cite, plugins } from "@citation-js/core";
import "@citation-js/plugin-csl";
const cfg = plugins.config.get("@csl");
cfg.styles.add("ufrgs", xmlDoEstilo);
cfg.locales.add("pt-BR", xmlDoLocale);   // pt-BR não vem embutido
new Cite(obras).format("citation",
  { template: "ufrgs", style: "ufrgs", lang: "pt-BR", format: "text", entry: "id-da-obra" });
```

- **Pendente:** onde o citeproc roda em produção (Node funciona; Worker não testado; navegador é o provável).

## 9. Revista no frontend (03/12/2026)

`pages/revista.html` é a home. Ordem atual:

1. **Cabeçalho compacto** (fixo no topo, fundo branco): ☰ menu | marca **"Resenha [xícara] Café"** em Garamond itálico | Podcast · Quem somos · **TCC Guiado**. O menu ☰ abre as seções.
2. **Destaque** (`#pergunta`): capa à esquerda (imagem, "A grande pergunta da semana", título grande centralizado, linha fina) + **coluna lateral com 3 perguntas** (`#outras`, miniatura 80px e tema em letra mono), estilo The Atlantic.
3. **Fileira com mais 3 perguntas** (`#mais-perguntas`). Divisão definida por `LATERAL_MAX = 3` em `edition-view.js`.
4. **01 / Como funciona** (`#como-funciona`): 3 passos (pergunta do mundo → o que a ciência diz → do repertório à prática). Texto é rascunho; o usuário quer melhorar depois. Menciona que a resenha é rascunhada com IA e revisada pela equipe.
5. **02 / A resenha principal** (`#review-root`): primeiro parágrafo (`world`) da resenha de capa + "Continuar lendo".
6. **03 / Ferramentas**: card do TCC Guiado.
7. **04 / Busca** (`#busca`): formulário antigo (será trocado, ver seção 10).
8. **Colofão**: marca, missão, lema e link "Conheça o nosso manifesto" (`quem-somos.html`).

Decisões de visual:

- **Tipografia aprovada:** títulos em **Titling Gothic FB** (por ora Archivo com `font-stretch: 80%`, peso 700) e texto em **Adobe Garamond Pro** (por ora EB Garamond). Rótulos em IBM Plex Mono; interface em Inter.
  - Adobe Garamond Pro: está no Adobe Fonts (criar Web Project e colar o `<link>` no `<head>`; o CSS já pede `adobe-garamond-pro` primeiro).
  - Titling Gothic FB: saiu do Adobe Fonts em 2020; licenciar webfont da Monotype/MyFonts (1 ou 2 estilos bastam). Há um `@font-face` comentado no fim de `revista-edicao.css` esperando os `.woff2` em `/assets/fonts`.
- Paleta da logo: café `#6B4423`, creme `#F5E6D3`, caramelo `#D4A574`, madeira `#8B6F47`; fundo **branco**.
- Sem imagens no R2 ainda: blocos em gradiente de café com o nome do tema.
- **"Explore por tema" foi removido**: o usuário não quer perder controle sobre o que vira resenha. Pode voltar como **arquivo de resenhas publicadas por tema**.
- Os links dos cards apontam para `/pages/pergunta.html?slug=...`, que **ainda não existe**.

## 10. Em andamento

### 10.1 Busca numa página própria

O usuário não quer os resultados abaixo do formulário da home (sobrecarrega). Plano:

- Criar `pages/busca.html?q=...` com o mesmo cabeçalho e estilo; filtros recolhidos em "Filtros".
- O formulário da home só navega para essa página.
- Extrair o cabeçalho para um **componente único** (`components/revista/site-header.js`) usado por revista, busca e artigo.

### 10.2 Página do artigo (`pages/artigo.html`) no estilo da home

Hoje ela usa o visual antigo (barra marrom, fundo amarelo, lista "Idioma / Periódico / ..."). Precisa de: mesmo cabeçalho e tipografia, título em Titling/Archivo, ficha limpa com os dados, referência ABNT pronta e o bloco multi-IA.

**Próximo passo concreto:** o usuário ia rodar este comando e colar a saída, para reescrever sem quebrar a busca:

```bash
for f in frontend/pages/artigo.html \
         frontend/src/pages/article.bootstrap.js \
         frontend/src/pages/article.page.js \
         frontend/src/components/search/search-form.js \
         frontend/src/domain/search-query.js \
         frontend/src/utils/url.js; do
  echo; echo "===== $f ====="; cat "$f"
done
echo; echo "===== link do card para o artigo ====="
grep -n 'href\|artigo\|location' frontend/src/components/search/article-card.js | head -10
```

### 10.3 Decisão pendente: o que o leitor vê no artigo

Opções do usuário: (a) 2 a 3 linhas da resenha + "Gerar Resenha Multi-IA" de 1.300 a 1.500 caracteres para assinantes; ou (b) uma **pílula** de pré-resumo + leitura completa.

Recomendação dada no chat (o usuário ainda não decidiu):

- **(b) pílula + completa.** Mostrar "2-3 linhas da resenha" exige gerar a resenha inteira para todo visitante (custo alto, inclusive para quem não assina).
- **Pílula:** 2-3 frases (o que o estudo pergunta, o que encontrou, limite principal), um modelo só, **gerada uma vez por DOI e cacheada** para todos.
- **Completa:** 1.300 a 1.500 caracteres da multi-IA, **sob clique e só para assinantes**, também cacheada por DOI.
- **Não chamar de "resenha":** "resenha" é o produto curado e revisado da revista. Sugestão de nome: **"Leitura Multi-IA"**, com aviso "gerada automaticamente, não revisada pela equipe".
- Assinatura depende de **login** (ainda não existe).

## 11. Pendências e roadmap

1. **Seção 10** (busca própria, artigo no estilo novo, decisão pílula/Leitura Multi-IA).
2. **`pages/pergunta.html`**: a resenha completa (4 parágrafos em texto corrido), as evidências com referência ABNT e o botão **"usar no meu TCC"**.
3. Rota "usar no meu TCC": copia a obra editorial para a biblioteca do leitor com `origin_question_id`.
4. **Login / sessões** (porta do funil; hoje só existe a sessão de teste). Incluir `role` no `authenticate`.
5. Rotas de editor: criar/editar/revisar/publicar edições e perguntas; validar os 4 parágrafos e o limite de evidências; conta editorial dona das obras.
6. Pipeline semanal da multi-IA (rascunho → `ai_draft_json`) ligado a provedores reais no lugar do `MockAIProvider`. Medir a taxa de correção (rascunho × revisado) antes de aliviar a revisão; usar `summary_claims` para conferir afirmações.
7. Decidir onde o citeproc roda (Worker × navegador).
8. Nó de citação do Tiptap e tela de completar/verificar metadados da obra.
9. Exportação .docx com sumário e referências.
10. Excerpts; imagens no R2 (`MEDIA_BASE_URL`) + Cron para `r2_cleanup`.
11. Melhorar o texto do "Como funciona"; página Quem somos com o manifesto no estilo novo.
12. Podcast: decidir se entra no banco (seria só uma tabela de episódios ligada à pergunta).
13. Temas como arquivo de resenhas publicadas.
14. Compartilhamento com orientador (não modelado).
15. Antes de `--remote`: `database_id` real no `wrangler.toml`, aplicar migrations no remoto.
16. Mover repositórios/use cases novos para o container.
17. `accessed` em obras manuais com URL; pedir data aproximada quando faltar `issued`.

## 12. Problemas conhecidos

- O router não responde `HEAD` (dá 404); prévias de link em redes sociais podem usar `HEAD`.
- `/review` devolve 500 para `ValidationError` (deveria ser 400).
- `/article`: mensagem de 404 com `DOI ""` fixo.
- `/env-check` e `/cache` abertos; proteger em produção.
- `bootstrap.js` (`catch`): 500 sem CORS e expondo `error.message` **(confirmar se foi corrigido)**.
- Smoke tests antigos dependem do estado do banco; o teste de obra manual cria um Severino duplicado a cada rodada (sem DOI não há deduplicação).
- `about.page.js` vazio (sobra).

## 13. Como retomar o ambiente

```bash
git status && git log --oneline -8          # branch feat/api-projects-works

npx wrangler d1 migrations apply resenha-cafe-db --local   # só se o banco local sumiu

# usuário e sessão de teste (token: dev-token), válida por 1 ano
HASH=$(printf 'dev-token' | sha256sum | cut -d' ' -f1)
npx wrangler d1 execute resenha-cafe-db --local --command "
INSERT INTO users(id,email,created_at,role) VALUES('user0001','dev@x.com',strftime('%s','now')*1000,'editor');
INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at)
VALUES('sess0001','user0001','$HASH',strftime('%s','now')*1000+365*86400000,strftime('%s','now')*1000);"

# se a sessão expirar (erro "Sessão inválida ou expirada"):
npx wrangler d1 execute resenha-cafe-db --local --command "
UPDATE sessions SET expires_at = strftime('%s','now')*1000 + 365*86400000 WHERE id = 'sess0001';"

node scripts/seed-editorial.mjs             # edição de teste da revista

# terminal 2: API
npx wrangler dev                            # http://localhost:8787

# terminal 3: frontend (a pasta frontend/ é a raiz do site)
gh codespace ports visibility 8787:public -c "$CODESPACE_NAME"   # o navegador precisa alcançar a API
python3 -m http.server 5500 -d frontend     # abrir a porta 5500 e acessar /pages/revista.html
```

**Qual API o frontend usa** (`frontend/src/core/config.js`): em `localhost` usa `http://localhost:8787`; no Codespaces troca a porta da URL por `8787`; em outros lugares usa produção (`resenha-cafe-search.wy30032000.workers.dev`, que **não tem** as rotas da revista ainda). Forçar com `?api=<url>` na URL da página; `?api=prod` volta ao padrão. Nos testes do Vitest usa sempre produção.

**Git:** branch `feat/api-projects-works`. Últimos commits: `d0d319f` HANDOFF da validação ABNT; `64529b2` migration 0002 editorial; `223527f` rotas públicas da revista + seed; `dc01a54` homepage editorial com logo.

**(confirmar)** As mudanças feitas depois do `dc01a54` (layout estilo Atlantic com coluna lateral, seed com 6 perguntas, tipografia Archivo/EB Garamond, "Como funciona", link do Podcast, remoção dos temas, fundo branco) **ainda não tinham sido commitadas** quando este handoff foi escrito:

```bash
git add frontend/pages/revista.html frontend/src/components/revista/edition-view.js \
  frontend/src/pages/revista.page.js frontend/styles/pages/revista-edicao.css scripts/seed-editorial.mjs
git commit -m "Revista: layout com coluna lateral, 6 perguntas, tipografia, Como funciona e Podcast"
git push
```

## 14. Dicas de colaboração (para o próximo chat)

- Trabalho no Codespaces, copiando comandos do chat para o terminal. Funciona bem receber **scripts prontos** (heredoc) em vez de instruções de edição manual. Para editar arquivos existentes, scripts `node` que trocam trechos exatos e **avisam quando o trecho não é encontrado** funcionaram bem.
- Nunca usar marcadores como `<ID>` ou `<DB>` dentro de comandos: o bash interpreta como redirecionamento. Usar valores reais.
- Cada etapa é testada com `curl` ou script e o resultado é colado de volta no chat. Para a interface, mando prints.
- Rodar tudo com `npx wrangler ...` (o `wrangler` não está instalado globalmente).
- Arquivos baixados do chat: arrastar para a **raiz** do projeto no explorador do Codespaces (da última vez o HANDOFF caiu dentro de `scripts/`).