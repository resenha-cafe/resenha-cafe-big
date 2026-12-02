# Resenha & Café — Estado do projeto (handoff)

> Atualizado em **02/12/2026**. Escrito para retomar o trabalho em outro chat sem perder contexto.
> Tudo que está marcado com **(confirmar)** não foi verificado na conversa e precisa ser checado com `git status`, `git log` ou lendo o arquivo.

## Prompt sugerido para o novo chat

> Estou desenvolvendo a plataforma Resenha & Café. Anexei o HANDOFF.md com o estado atual. Continue a partir do item 1 da seção 9 (Pendências). Trabalho no GitHub Codespaces e prefiro receber comandos prontos para o terminal (scripts, heredocs). Eu cole os resultados de volta. Responda em português.

---

## 1. O produto

Plataforma de curadoria acadêmica para o mercado brasileiro (estudantes, recém-formados e clientes institucionais como universidades e áreas de P&D).

Fluxo que estamos construindo:

1. Busca de artigos científicos (Search Worker V4, vários providers).
2. Resenha **multi-IA** do artigo (hoje ainda **mock**).
3. O usuário salva o artigo na **biblioteca** e usa em um **projeto** (TCC e similares).
4. Editor de texto (Tiptap) com **citações** ligadas às obras do projeto.
5. **Referências nas normas ABNT** geradas a partir de CSL-JSON.
6. **Exportação** do documento com **sumário automático** (gerado a partir dos títulos `heading` do documento).

## 2. Stack e ambiente

| Item | Detalhe |
|---|---|
| Runtime | Cloudflare Workers, JavaScript ESM, `wrangler 4.123.0` (há atualização disponível, 4.170.0) |
| Banco | Cloudflare **D1** (`resenha-cafe-db`, binding `DB`) |
| Arquivos | **R2** para imagens (planejado, ainda sem rota) |
| Cache | KV opcional (`env.CACHE_KV`) |
| Testes | Vitest 5.0.0 (`vitest.config.js`), Playwright configurado |
| Referências | `@citation-js/core` e `@citation-js/plugin-csl` 0.9.0 (dependências de desenvolvimento) |
| Ambiente de dev | GitHub Codespaces, repo `resenha-cafe/resenha-cafe-big`, Node 24 |
| Variáveis | `OPENALEX_API_KEY`, `SEMANTIC_SCHOLAR_API_KEY`, `CORE_API_KEY`, `CROSSREF_EMAIL`, `APP_ENV`, `APP_VERSION` (em `.dev.vars` local) |
| Frontend | pasta `frontend/` (biblioteca salva hoje só em `localStorage`, chave `resenha:library`) |

Segredos: `cf_token.txt` está no `.gitignore` (verificado). Não commitar `.dev.vars` nem `.wrangler/`.

## 3. Estrutura do código (Worker)

```
src/
  index.js            entrada, delega para bootstrap
  bootstrap.js        composition root: Container, providers, use cases; monta o context
  routes.js           rotas como objetos + router com :params
  http/
    response.js       helpers ok/created/notFound/... (json exportado)
    request-validator.js   RequestValidator (métodos estáticos) + ValidationError
    http-error.js     HttpError + withErrors(handler)
    auth.js           authenticate(request, env)
  application/use-cases/
    search-articles, get-article, review-article (mock de IA),
    save-project.use-case.js, import-work.use-case.js
  domain/
    entities/         Article, Author, Journal, ... (imutáveis, deepFreeze)
    csl/author-name.js, csl/to-csl-json.js
    cite-key.js, citation-extractor.js
  infrastructure/
    providers/        OpenAlex, CrossRef, SemanticScholar, EuropePMC, SciELO, CORE; ai/mock-ai.provider.js
    repositories/     d1-project, d1-work, d1-project-work
  core/               container, orchestrator, planner, registry, resolver, ranker, cache
migrations/0001_init.sql
scripts/              smoke-works.sh, smoke-project-works.sh, abnt-check.mjs
tests/                csl.test.js, cite-key.test.js
csl/                  estilos ABNT (.csl) e locales-pt-BR.xml (ver seção 8)
```

**Convenções**

- Rota: `{ method, path, handler: withErrors(async (request, context, params) => ...) }`. Caminhos com `:id` são suportados pelo `matchPath` do router.
- Dependências: as rotas novas instanciam repositórios direto com `context.env.DB` (`projectRepo`, `workRepo`, `projectWorkRepo`). As rotas antigas usam `context.get("...")` do container. Ainda não foi migrado para o container.
- `withErrors` converte `HttpError` e `ValidationError` em respostas JSON `{ success:false, error, code, ...extra }`; outros erros sobem para o `catch` do bootstrap.
- Ids: `crypto.randomUUID()` gerado no Worker. Datas: inteiros em ms (epoch UTC).

## 4. Banco de dados (schema v2, `migrations/0001_init.sql`)

14 tabelas do schema (+ `d1_migrations` do wrangler, que explica o "15" que apareceu na contagem), 12 índices, 5 triggers. Testado no D1 local.

**Tabelas:** `users`, `sessions`, `projects`, `project_versions`, `assets`, `r2_cleanup`, `works`, `project_works`, `excerpts`, `citations`, `reviews` (esboço), `summaries`, `summary_layers`, `summary_claims`.

**Decisões**

- `works.csl_json` é a **única fonte** dos metadados. `type`, `title`, `first_author`, `year`, `doi` são **colunas geradas** (virtual) a partir dele. DOI é único por usuário (`uq_works_owner_doi`, sem diferenciar maiúsculas).
- `projects.content_json` (Tiptap) é a **fonte da verdade**. A tabela `citations` é um **índice reconstruído a cada salvamento**.
- Concorrência otimista: `projects.version` + `projects.save_id`. Cada passo do lote confere `save_id`, então um salvamento rejeitado vira no-op.
- Exclusão: apagar usuário ou projeto apaga tudo (cascata, LGPD). Apagar obra **citada** ou **resenhada** é bloqueado pelo banco. Conteúdo derivado (resumos, camadas, afirmações) cai em cascata. Apagar `assets` enfileira a chave em `r2_cleanup` (trigger); um Cron do Worker deve esvaziar a fila (**não implementado**).
- Regras ABNT garantidas pelo banco: citação direta exige página (NBR 10520); `apud` exige a obra original (`in_references = 0` para ela); o trecho (`excerpt`) citado tem de ser da mesma obra citada.
- `citations` aponta para `project_works` por chave composta: só dá para citar obra que está no projeto.
- D1 já impõe chaves estrangeiras (sem `PRAGMA foreign_keys`).
- `0002_init.sql` era uma migration **vazia**. Removida no commit `a00aa37`. Mudanças futuras de schema: migration nova e numerada, nunca editar a `0001` depois de aplicada no remoto.

## 5. API implementada (testada localmente com `wrangler dev`)

**Autenticação:** `Authorization: Bearer <token>`. O Worker calcula SHA-256 (hex) do token e procura em `sessions.token_hash` (com `expires_at` no futuro). **Não existe rota de login ainda**; para teste local há um usuário e uma sessão inseridos à mão: usuário `user0001` (`dev@x.com`), token `dev-token`.

### Projetos

| Método e caminho | Corpo | Resposta |
|---|---|---|
| `GET /api/projects` | | `{ projects: [...] }` (sem conteúdo) |
| `POST /api/projects` | `{ title, docType? }` | `201 { project }` (versão 1, doc vazio) |
| `GET /api/projects/:id` | | `{ project }` com `content`, `settings`, `version` |
| `PUT /api/projects/:id` | `{ version, content, title?, settings?, snapshot?, label? }` | `{ version, updatedAt, citationCount }` |

Erros do `PUT`: `409 VERSION_CONFLICT` (traz `currentVersion`), `404 PROJECT_NOT_FOUND`, `400` (validação, inclui "citação direta exige página"), `422 CITATION_REFERENCE_INVALID` (obra fora do projeto ou trecho inexistente), `422 CITATION_EXCERPT_MISMATCH`, `413 CONTENT_TOO_LARGE` (limite 1,5 MB de conteúdo; a linha do D1 aceita 2 MB).

Padrão de salvamento: uma única `db.batch` com no máximo 4 statements: `UPDATE` otimista, snapshot opcional (só com `snapshot:true` ou `label`), `DELETE` do índice de citações e um `INSERT ... SELECT ... FROM json_each(?)` para todas as citações. O batch é atômico.

**Contrato do nó de citação no Tiptap:**

```json
{ "type": "citation", "attrs": {
  "nodeId": "...", "workId": "...", "kind": "indirect|direct_short|direct_long|apud",
  "locator": "15", "locatorLabel": "page", "apudWorkId": null, "excerptId": null } }
```

`nodeId` precisa ser único no documento (usar a extensão `UniqueID` do Tiptap, porque copiar e colar duplica atributos).

### Obras (biblioteca do usuário)

| Método e caminho | Corpo | Observações |
|---|---|---|
| `GET /api/works` | | lista com `firstAuthor`, `year`, `doi`, `verified` |
| `POST /api/works` | `{ doi }` **ou** `{ csl }` | por DOI: busca o artigo no Worker, converte com `toCslJson` e grava `accessed`; `201 created:true`, ou `200 created:false` se já existe. Por `csl`: obra manual (livro, norma etc.) |
| `GET /api/works/:id` | | |
| `PUT /api/works/:id` | `{ csl?, verified? }` | **substitui o `csl` inteiro** (não faz merge); usado para completar volume, número e páginas |
| `DELETE /api/works/:id` | | `409 WORK_IN_USE` se citada ou resenhada |

### Obras do projeto

| Método e caminho | Corpo | Observações |
|---|---|---|
| `GET /api/projects/:id/works` | | |
| `POST /api/projects/:id/works` | `{ workId, inReferences? }` | gera `cite_key` (`lecun2015`, `lecun2015a`, `...z`, `aa`); checa que projeto e obra são do mesmo usuário; `inReferences:false` para obra citada só via apud |
| `DELETE /api/projects/:id/works/:workId` | | `409 WORK_CITED_IN_TEXT` enquanto houver citação |

### Rotas antigas (Search Worker)

`GET /search`, `/article?doi=`, `/review?doi=` (resenha **mock** com `gpt-4o` e `claude-3-opus` simulados, nota aleatória, cache de 30 dias), `/health`, `/metrics`, `/cache`, `/env-check`.

## 6. Domínio CSL

- `toCslJson(article)` converte `Article` em CSL-JSON: tipo (`journal-article`/`article` para `article-journal`, `preprint` para `article`, `book-chapter` para `chapter`, `dissertation` para `thesis` etc.), título, autores, `issued.date-parts` (ano, mês, dia quando existem), `container-title`, ISSN, editora, DOI, URL, idioma.
- **Limitações conhecidas:**
  - `Author` só tem `name` (string). `parseAuthorName` separa em `family`/`given` por heurística: último nome é o sobrenome; sufixos de parentesco (Filho, Júnior, Neto...) ficam junto do sobrenome; aceita "Sobrenome, Prenome". Erra em nomes compostos (ex.: Castelo Branco) e instituições com várias palavras. Por isso as obras importadas entram com `verified = false` para o usuário revisar.
  - `Article` **não tem** volume, número nem páginas (a ABNT exige em artigo). O mapeador lê `article.metadata.volume/issue/pages` se algum provider preencher; senão o usuário completa via `PUT /api/works/:id`.
  - `accessed` (data de acesso, exigida pela ABNT para fontes online) é gravado na importação por DOI, no fuso de Brasília. Obras manuais ainda não recebem.
- `cite-key.js`: sobrenome sem acento e minúsculo (até 20 caracteres) + ano (`sd` sem data); colisão vira sufixo `a`, `b`, ..., `aa`.

## 7. Testes

- Vitest: `tests/csl.test.js` (6 testes) e `tests/cite-key.test.js` (3 testes), todos passando.
- Smoke tests ponta a ponta (rodar com `wrangler dev` ativo): `bash scripts/smoke-works.sh` e `bash scripts/smoke-project-works.sh`. Todos os passos deram o resultado esperado: importação e deduplicação por DOI, obra manual, validação, `cite_key` com colisão, citação aceita só depois de a obra entrar no projeto, citação direta sem página recusada, remoção de obra citada bloqueada e liberada depois de remover a citação.
- Validação ABNT: `node scripts/abnt-check.mjs` (ver seção 8).
- Observação: `scripts/smoke-project-works.sh` tem ids fixos (projeto e obras) do ambiente local atual.

## 8. Validação das referências ABNT (concluída em 02/12/2026)

**Estilo adotado: UFRGS "autoria completa"** (`csl/abnt-ufrgs.csl`). É o único dos três que segue a NBR 6023:2018 em quase tudo (pontuação, revista com `[s. l.]`, tese, site, capítulo). A `base` usa o formato antigo (URL entre `< >`, sem ponto final) e o PUC-PR perde o título do livro no capítulo. Os outros dois arquivos ficam no repositório só para comparação.

**Alterações no estilo** (registradas em comentário na linha 2, exigência da licença CC BY-SA 3.0):

- editora ausente: `[s. n.]` (o original usava o termo "sem data" por engano);
- data incerta (`"circa": true` em `issued`): `[2015?]` na referência e `(Ramos, [2015?])` no texto, no lugar de `[c. 2015]`.

**Citações no texto:** seguem a NBR 10520:2023, que usa sobrenome só com inicial maiúscula dentro dos parênteses: `(Severino, 2016, p. 15)`, `(LeCun; Bengio; Hinton, 2015)`, `(Silva et al., 2021)` a partir de 4 autores. O `(SEVERINO, 2016)` em caixa alta é a regra antiga (2002).

**Data de acesso:** `ImportWorkUseCase` grava `csl.accessed` com a data no fuso `America/Sao_Paulo` (em UTC, depois das 21h já seria o dia seguinte) e não sobrescreve um valor existente. Obras manuais (`POST /api/works` com `{ csl }`) ainda não recebem `accessed`.

**Obra sem data:** a NBR 6023:2018 não aceita `[s. d.]`; a data deve ser estimada. O estilo ainda mostra `[s. d.]` como reserva, mas a interface deve pedir uma data aproximada (gravada com `circa: true`) antes de aceitar a obra.

**Limitação aceita:** artigos de revista saem com `[s. l.]` porque os providers não trazem o local de publicação. O usuário pode preencher `publisher-place` se quiser.

**citation-js 0.9:** o registro de estilos se chama `styles`, não `templates` (a maioria dos exemplos na internet usa a API antiga). Padrão que funcionou:

```js
import { Cite, plugins } from "@citation-js/core";
import "@citation-js/plugin-csl";
const cfg = plugins.config.get("@csl");
cfg.styles.add("ufrgs", xmlDoEstilo);
cfg.locales.add("pt-BR", xmlDoLocale);   // pt-BR não vem embutido
new Cite(obras).format("citation",
  { template: "ufrgs", style: "ufrgs", lang: "pt-BR", format: "text", entry: "id-da-obra" });
```

(Passamos `template` e `style` juntos; não foi verificado qual dos dois a 0.9 usa.)

**Script:** `node scripts/abnt-check.mjs` (`FORMAT=html` mostra negrito/itálico; `PROJECT_ID=<id> node scripts/abnt-check.mjs` inclui as obras reais do projeto). Fixtures: artigo, livro, 4 autores, capítulo, tese, entidade, site, obra sem dados e livro com data estimada.

**Pendente:** onde o citeproc roda em produção. Node funciona; dentro do Worker não foi testado. Próximo passo: endpoint temporário com `wrangler dev`. Se funcionar, a exportação .docx pode gerar as referências no servidor; senão, roda no navegador, onde o editor já vive.

## 9. Pendências e roadmap

1. Decidir onde o citeproc roda: testar o citation-js dentro do Worker com `wrangler dev` (ver seção 8).
2. **Nó de citação do Tiptap** no frontend (contrato na seção 5) e tela para completar/verificar os metadados da obra.
3. **Exportação em .docx** com sumário automático (a partir dos `heading`) e lista de referências no final.
4. **Login / criação de sessões** (hoje só existe a sessão de teste).
5. Rotas de `excerpts` (trechos com página; upload/colar) e vínculo opcional de `excerpt_id` nas citações.
6. Upload de imagens para o R2 + Cron Trigger para esvaziar `r2_cleanup` e podar snapshots antigos (D1 gratuito tem limite de armazenamento).
7. Adaptar a tabela `reviews` ao backend de resenhas existente (hoje é só um esboço) e ligar o resumo multi-IA (`summaries`, `summary_layers`, `summary_claims`) a provedores reais no lugar do `MockAIProvider`.
8. Sincronizar a biblioteca do frontend (`localStorage`) com `works` (ex.: botão "usar no TCC" chamando `POST /api/works` com o DOI).
9. Decidir **compartilhamento com orientador**: não foi modelado e afeta as checagens de dono nas rotas.
10. Antes de `--remote`: colocar o `database_id` real no `wrangler.toml` (o log local mostrou um texto placeholder no lugar do id), aplicar migrations no remoto e criar o fluxo de sessão.
11. Mover os repositórios e use cases novos para o container (`context.get`), como as rotas antigas.
12. Gravar `accessed` também em obras manuais com URL (`POST /api/works` com `{ csl }`).
13. Na tela de obra, pedir data aproximada quando faltar `issued` (gravar com `circa: true`), porque a NBR 6023:2018 não aceita `[s. d.]`.

## 10. Problemas conhecidos no código existente

- `/review` captura todo erro, inclusive `ValidationError` (DOI inválido), e devolve 500 com a mensagem interna; deveria ser 400.
- `/article`: a mensagem de 404 tem `DOI ""` fixo (faltou interpolar o DOI).
- `/env-check` e `/cache` estão abertos; proteger ou remover em produção.
- `bootstrap.js` (bloco `catch`): devolve 500 sem cabeçalhos CORS e expõe `error.message`. Foi sugerido usar `json()` do `response.js`, mapear `ValidationError` para 400 e ocultar a mensagem em produção **(confirmar se foi aplicado)**.
- `Access-Control-Allow-Methods` foi ampliado para incluir `PUT` e `DELETE` em `response.js` **(confirmar)**.

## 11. Como retomar o ambiente

```bash
git status && git log --oneline -5          # ver o que está commitado (branch feat/api-projects-works)

npx wrangler d1 migrations apply resenha-cafe-db --local   # só se o banco local sumiu

# usuário e sessão de teste (token: dev-token)
HASH=$(printf 'dev-token' | sha256sum | cut -d' ' -f1)
npx wrangler d1 execute resenha-cafe-db --local --command "
INSERT INTO users(id,email,created_at) VALUES('user0001','dev@x.com',strftime('%s','now')*1000);
INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at)
VALUES('sess0001','user0001','$HASH',strftime('%s','now')*1000+86400000,strftime('%s','now')*1000);"

npx wrangler dev                            # Worker em http://localhost:8787
npx vitest run                              # testes unitários
bash scripts/smoke-works.sh                 # com o dev server rodando
node scripts/abnt-check.mjs                 # referências e citações ABNT
```

Projeto de teste usado nos smoke tests: `e116bd22-df59-4ccc-ac7f-6515c5ad0ee9`. O banco local fica em `.wrangler/state/v3/d1` (ignorado pelo git).

Git: branch `feat/api-projects-works` (remoto `origin`), tudo enviado até `5db2740`. Commits: `d183c5a` schema, projetos, obras e CSL; `a00aa37` remove a migration 0002; `41e5741` rotas de works; `e69e9c7` project_works; `5d0ba9c` estilos CSL, `abnt-check` e data de acesso; `5db2740` ajustes no estilo UFRGS.

## 12. Dicas de colaboração (para o próximo chat)

- Trabalho no Codespaces, copiando comandos do chat para o terminal. Funciona bem receber **scripts prontos** (heredoc) em vez de instruções de edição manual.
- Nunca usar marcadores como `<ID>` ou `<DB>` dentro de comandos: o bash interpreta como redirecionamento. Usar valores reais.
- Cada etapa é testada com `curl` ou script e o resultado é colado de volta no chat.
- Rodar tudo com `npx wrangler ...` (o `wrangler` não está instalado globalmente).