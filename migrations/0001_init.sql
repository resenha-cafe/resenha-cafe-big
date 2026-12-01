-- schema.sql v2: Cloudflare D1 (SQLite)
-- Convencoes: ids TEXT (ULID/UUID gerado no Worker); datas INTEGER (ms epoch UTC).
-- D1 ja impoe chaves estrangeiras, entao nao ha PRAGMA foreign_keys aqui.
-- Salvar como migrations/0001_init.sql; testar com: wrangler d1 migrations apply <DB> --local
--
-- REGRAS DE EXCLUSAO
--  * Excluir usuario ou projeto apaga tudo que pertence a eles (cascata).
--  * O que o usuario escreveu (resenhas, citacoes) NAO some por cascata a partir
--    de uma obra: remover obra citada ou resenhada e bloqueado pelo banco.
--  * Conteudo derivado e regeneravel (resumos, camadas, afirmacoes) cai em cascata.
--  * Remover do banco uma imagem nao apaga o arquivo no R2: o trigger de assets
--    enfileira a chave em r2_cleanup e um Cron Trigger do Worker esvazia a fila.

-- ============================================================
-- 1. USUARIOS E SESSOES
-- ============================================================
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT,
  password_hash TEXT,                       -- NULL se login social / link por e-mail
  created_at    INTEGER NOT NULL
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,         -- guardar so o hash do token
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- ============================================================
-- 2. PROJETOS E VERSOES
-- ============================================================
CREATE TABLE projects (
  id            TEXT PRIMARY KEY,
  owner_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  doc_type      TEXT NOT NULL DEFAULT 'tcc',
  content_json  TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(content_json)),  -- Tiptap: fonte da verdade
  settings_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(settings_json)), -- margens, fonte, estilo CSL, capa
  version       INTEGER NOT NULL DEFAULT 1, -- concorrencia otimista
  save_id       TEXT,                       -- id da ultima gravacao (gerado no Worker a cada salvamento)
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  deleted_at    INTEGER                     -- exclusao logica
);
CREATE INDEX idx_projects_owner ON projects(owner_id, updated_at DESC) WHERE deleted_at IS NULL;

-- Snapshots. Politica sugerida: guardar os ultimos N automaticos e todos os rotulados,
-- podando o resto num Cron Trigger (o D1 gratuito tem limite de armazenamento).
CREATE TABLE project_versions (
  id           TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version      INTEGER NOT NULL,
  content_json TEXT NOT NULL CHECK (json_valid(content_json)),
  label        TEXT,                        -- preenchido quando o usuario nomeia a versao
  created_at   INTEGER NOT NULL,
  UNIQUE (project_id, version)
);

-- Imagens ficam no R2; aqui so o ponteiro
CREATE TABLE assets (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  r2_key      TEXT NOT NULL UNIQUE,
  mime        TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL CHECK (size_bytes >= 0),
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_assets_project ON assets(project_id);

CREATE TABLE r2_cleanup (
  r2_key     TEXT PRIMARY KEY,
  queued_at  INTEGER NOT NULL
);

CREATE TRIGGER assets_queue_r2_delete AFTER DELETE ON assets
BEGIN
  INSERT OR IGNORE INTO r2_cleanup (r2_key, queued_at)
  VALUES (OLD.r2_key, CAST(strftime('%s','now') AS INTEGER) * 1000);
END;

-- ============================================================
-- 3. BIBLIOTECA DE OBRAS
-- ============================================================
-- csl_json e a UNICA fonte dos metadados (formato CSL-JSON, o que o citeproc consome).
-- As colunas abaixo sao GERADAS a partir dele, para busca e ordenacao: nunca saem de sincronia.
-- ("references" e palavra reservada em SQL, por isso a tabela se chama works.)
CREATE TABLE works (
  id            TEXT PRIMARY KEY,
  owner_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csl_json      TEXT NOT NULL CHECK (
                  json_valid(csl_json)
                  AND json_extract(csl_json, '$.type')  IS NOT NULL
                  AND json_extract(csl_json, '$.title') IS NOT NULL),
  type          TEXT GENERATED ALWAYS AS (json_extract(csl_json, '$.type')) VIRTUAL,
  title         TEXT GENERATED ALWAYS AS (json_extract(csl_json, '$.title')) VIRTUAL,
  first_author  TEXT GENERATED ALWAYS AS (
                  coalesce(json_extract(csl_json, '$.author[0].family'),
                           json_extract(csl_json, '$.author[0].literal'))) VIRTUAL,
  year          INTEGER GENERATED ALWAYS AS (json_extract(csl_json, '$.issued."date-parts"[0][0]')) VIRTUAL,
  doi           TEXT GENERATED ALWAYS AS (lower(json_extract(csl_json, '$.DOI'))) VIRTUAL,
  verified      INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),  -- 1 = usuario confirmou os metadados
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX idx_works_owner ON works(owner_id, first_author, year);
CREATE UNIQUE INDEX uq_works_owner_doi ON works(owner_id, doi) WHERE doi IS NOT NULL;

-- Obras usadas em cada projeto.
-- in_references = 0 para a obra "citada por outra" no apud: aparece no texto, mas nao na lista de referencias.
CREATE TABLE project_works (
  project_id     TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  work_id        TEXT NOT NULL REFERENCES works(id)    ON DELETE CASCADE,
  cite_key       TEXT NOT NULL,             -- ex.: silva2020
  in_references  INTEGER NOT NULL DEFAULT 1 CHECK (in_references IN (0, 1)),
  added_at       INTEGER NOT NULL,
  PRIMARY KEY (project_id, work_id),
  UNIQUE (project_id, cite_key)
);

-- Trechos da obra-fonte, com pagina: obra e pagina vem daqui, nunca do modelo.
CREATE TABLE excerpts (
  id          TEXT PRIMARY KEY,
  work_id     TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  page_start  INTEGER,
  page_end    INTEGER,
  text        TEXT NOT NULL,
  origin      TEXT NOT NULL DEFAULT 'upload' CHECK (origin IN ('upload', 'manual', 'paste')),
  created_at  INTEGER NOT NULL,
  CHECK (page_end IS NULL OR page_start IS NULL OR page_end >= page_start)
);
CREATE INDEX idx_excerpts_work ON excerpts(work_id, page_start);

-- ============================================================
-- 4. CITACOES NO TEXTO
-- ============================================================
-- O documento (content_json) e a fonte da verdade. Esta tabela e um indice
-- reconstruido a cada salvamento a partir dos nos de citacao do editor.
-- O banco garante: a obra citada pertence ao projeto; apud exige a obra original;
-- citacao direta exige localizador (pagina), como manda a NBR 10520.
CREATE TABLE citations (
  id            TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  work_id       TEXT NOT NULL,
  node_id       TEXT NOT NULL,              -- id do no de citacao no Tiptap
  kind          TEXT NOT NULL DEFAULT 'indirect'
                CHECK (kind IN ('indirect', 'direct_short', 'direct_long', 'apud')),
  locator       TEXT,                       -- ex.: "15" ou "15-17"
  locator_label TEXT NOT NULL DEFAULT 'page'
                CHECK (locator_label IN ('page', 'chapter', 'section', 'volume', 'figure', 'table')),
  apud_work_id  TEXT,                       -- obra original, citada pela fonte consultada
  excerpt_id    TEXT REFERENCES excerpts(id) ON DELETE SET NULL,
  UNIQUE (project_id, node_id),
  FOREIGN KEY (project_id, work_id)      REFERENCES project_works (project_id, work_id),
  FOREIGN KEY (project_id, apud_work_id) REFERENCES project_works (project_id, work_id),
  CHECK ((kind = 'apud') = (apud_work_id IS NOT NULL)),
  CHECK (kind NOT IN ('direct_short', 'direct_long') OR locator IS NOT NULL)
);
CREATE INDEX idx_citations_project ON citations(project_id);
CREATE INDEX idx_citations_work ON citations(project_id, work_id);

-- O trecho citado tem de ser da mesma obra citada
CREATE TRIGGER citations_excerpt_same_work_ins BEFORE INSERT ON citations
WHEN NEW.excerpt_id IS NOT NULL
 AND (SELECT work_id FROM excerpts WHERE id = NEW.excerpt_id) IS NOT NEW.work_id
BEGIN
  SELECT RAISE(ABORT, 'excerpt_id nao pertence a obra da citacao');
END;

CREATE TRIGGER citations_excerpt_same_work_upd BEFORE UPDATE OF excerpt_id, work_id ON citations
WHEN NEW.excerpt_id IS NOT NULL
 AND (SELECT work_id FROM excerpts WHERE id = NEW.excerpt_id) IS NOT NEW.work_id
BEGIN
  SELECT RAISE(ABORT, 'excerpt_id nao pertence a obra da citacao');
END;

-- ============================================================
-- 5. RESENHAS (ADAPTAR ao backend que ja existe)
-- ============================================================
-- Esboco para mostrar as relacoes. Se a tabela ja existe, basta acrescentar
-- work_id e project_id nela. Excluir uma obra resenhada e bloqueado (sem cascata).
CREATE TABLE reviews (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id     TEXT NOT NULL REFERENCES works(id),
  project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
  body_json   TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(body_json)),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_reviews_owner ON reviews(owner_id, updated_at DESC);
CREATE INDEX idx_reviews_work ON reviews(work_id);

-- ============================================================
-- 6. RESUMO MULTI-IA (camadas e verificacao contra a fonte)
-- ============================================================
-- Conteudo derivado: se a obra, a resenha ou o projeto some, o resumo some junto.
CREATE TABLE summaries (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  work_id     TEXT REFERENCES works(id)             ON DELETE CASCADE,
  review_id   TEXT REFERENCES reviews(id)           ON DELETE CASCADE,
  project_id  TEXT REFERENCES projects(id)          ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'running', 'done', 'failed')),
  final_text  TEXT,
  created_at  INTEGER NOT NULL,
  CHECK (work_id IS NOT NULL OR review_id IS NOT NULL OR project_id IS NOT NULL)
);
CREATE INDEX idx_summaries_owner ON summaries(owner_id, created_at DESC);

-- Uma linha por camada: geradora, verificadora, revisora...
CREATE TABLE summary_layers (
  id             TEXT PRIMARY KEY,
  summary_id     TEXT NOT NULL REFERENCES summaries(id) ON DELETE CASCADE,
  layer_index    INTEGER NOT NULL,
  role           TEXT NOT NULL CHECK (role IN ('generator', 'verifier', 'reviewer')),
  model          TEXT NOT NULL,
  prompt_version TEXT,                      -- permite reproduzir e comparar execucoes
  status         TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'failed', 'skipped')),
  error_message  TEXT,
  output_text    TEXT,
  created_at     INTEGER NOT NULL,
  UNIQUE (summary_id, layer_index)
);

-- Cada afirmacao do resumo aponta para o trecho que a sustenta
CREATE TABLE summary_claims (
  id                    TEXT PRIMARY KEY,
  summary_id            TEXT NOT NULL REFERENCES summaries(id) ON DELETE CASCADE,
  claim_text            TEXT NOT NULL,
  excerpt_id            TEXT REFERENCES excerpts(id) ON DELETE SET NULL,
  verdict               TEXT NOT NULL DEFAULT 'unchecked'
                        CHECK (verdict IN ('unchecked', 'supported', 'unsupported', 'partial')),
  verified_by_layer_id  TEXT REFERENCES summary_layers(id) ON DELETE SET NULL,
  verifier_note         TEXT
);
CREATE INDEX idx_claims_summary ON summary_claims(summary_id);

-- Quando o resumo e de uma obra, o trecho tem de ser dessa obra
CREATE TRIGGER claims_excerpt_same_work_ins BEFORE INSERT ON summary_claims
WHEN NEW.excerpt_id IS NOT NULL
 AND (SELECT work_id FROM summaries WHERE id = NEW.summary_id) IS NOT NULL
 AND (SELECT work_id FROM excerpts WHERE id = NEW.excerpt_id)
     IS NOT (SELECT work_id FROM summaries WHERE id = NEW.summary_id)
BEGIN
  SELECT RAISE(ABORT, 'excerpt_id nao pertence a obra do resumo');
END;

CREATE TRIGGER claims_excerpt_same_work_upd BEFORE UPDATE OF excerpt_id, summary_id ON summary_claims
WHEN NEW.excerpt_id IS NOT NULL
 AND (SELECT work_id FROM summaries WHERE id = NEW.summary_id) IS NOT NULL
 AND (SELECT work_id FROM excerpts WHERE id = NEW.excerpt_id)
     IS NOT (SELECT work_id FROM summaries WHERE id = NEW.summary_id)
BEGIN
  SELECT RAISE(ABORT, 'excerpt_id nao pertence a obra do resumo');
END;

-- ============================================================
-- PADRAO DE SALVAMENTO NO WORKER (uma unica db.batch, que o D1 executa como transacao)
-- :sid e gerado pelo Worker em cada salvamento. Se outro dispositivo salvou antes,
-- o UPDATE nao encontra a linha e TODOS os passos seguintes viram no-op, porque cada um
-- confere save_id = :sid. O Worker olha meta.changes do primeiro statement: 0 => 409.
--
--   1) UPDATE projects
--         SET content_json = :c, version = version + 1, save_id = :sid, updated_at = :now
--       WHERE id = :p AND owner_id = :u AND version = :v;
--
--   2) (opcional, snapshot)
--      INSERT INTO project_versions (id, project_id, version, content_json, created_at)
--      SELECT :vid, id, version, content_json, :now FROM projects WHERE id = :p AND save_id = :sid;
--
--   3) DELETE FROM citations
--       WHERE project_id = :p
--         AND EXISTS (SELECT 1 FROM projects WHERE id = :p AND save_id = :sid);
--
--   4) para cada no de citacao do documento:
--      INSERT INTO citations (id, project_id, work_id, node_id, kind, locator, apud_work_id, excerpt_id)
--      SELECT :id, :p, :w, :node, :kind, :loc, :apud, :ex
--       WHERE EXISTS (SELECT 1 FROM projects WHERE id = :p AND save_id = :sid);
--
-- Se o usuario tentar tirar do projeto uma obra ainda citada, o banco recusa
-- (erro de chave estrangeira): o Worker traduz para "obra citada no texto".
-- ============================================================