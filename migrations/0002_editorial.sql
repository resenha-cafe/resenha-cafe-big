-- Migration 0002: lado editorial (a revista).
-- Edições semanais com uma pergunta de capa. Cada pergunta tem uma resenha em
-- 4 parágrafos (world, evidence, market, why), rascunhada pela multi-IA e
-- revisada pela equipe, apoiada em obras (works) da conta editorial.
-- O formato de 4 parágrafos e o dono "editorial" das obras são checados na API.

-- Papéis: só editor/admin cria e publica perguntas.
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
  CHECK (role IN ('user', 'editor', 'admin'));

CREATE TABLE topics (
  id         TEXT PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE CHECK (slug <> '' AND slug NOT GLOB '*[^a-z0-9-]*'),
  name       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE editions (
  id                TEXT PRIMARY KEY,
  number            INTEGER NOT NULL UNIQUE CHECK (number > 0),
  week              TEXT NOT NULL UNIQUE CHECK (week GLOB '[0-9][0-9][0-9][0-9]-W[0-5][0-9]'),
  status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  cover_question_id TEXT,
  published_at      INTEGER,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  -- edição publicada precisa de data e de capa
  CHECK (status = 'draft' OR (published_at IS NOT NULL AND cover_question_id IS NOT NULL)),
  -- a capa tem de ser uma pergunta desta mesma edição
  FOREIGN KEY (cover_question_id, id) REFERENCES questions (id, edition_id)
);

CREATE TABLE questions (
  id            TEXT PRIMARY KEY,
  edition_id    TEXT REFERENCES editions (id),          -- NULL: ainda sem edição
  position      INTEGER CHECK (position IS NULL OR position >= 1),  -- ordem na edição
  slug          TEXT NOT NULL UNIQUE CHECK (slug <> '' AND slug NOT GLOB '*[^a-z0-9-]*'),
  title         TEXT NOT NULL CHECK (length(trim(title)) > 0),      -- a pergunta
  dek           TEXT,                                               -- linha fina
  topic_id      TEXT REFERENCES topics (id),
  status        TEXT NOT NULL DEFAULT 'ai_draft'
                CHECK (status IN ('ai_draft', 'in_review', 'published', 'archived')),
  ai_draft_json TEXT CHECK (ai_draft_json IS NULL OR json_valid(ai_draft_json)),  -- original da multi-IA
  content_json  TEXT CHECK (content_json IS NULL OR json_valid(content_json)),    -- texto revisado (Tiptap)
  image_key     TEXT,          -- chave no R2
  image_alt     TEXT,
  image_credit  TEXT,
  reviewed_by   TEXT REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at   INTEGER,
  published_at  INTEGER,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  UNIQUE (id, edition_id),
  UNIQUE (edition_id, position),
  -- nada vai ao ar sem texto revisado, imagem com alt e crédito, e revisão
  CHECK (status NOT IN ('published', 'archived') OR (
    content_json IS NOT NULL AND image_key IS NOT NULL AND image_alt IS NOT NULL
    AND image_credit IS NOT NULL AND reviewed_at IS NOT NULL AND published_at IS NOT NULL))
);

-- O original da IA pode ser regerado enquanto é rascunho; depois disso, congela.
CREATE TRIGGER trg_questions_ai_draft_immutable
BEFORE UPDATE OF ai_draft_json ON questions
WHEN OLD.status <> 'ai_draft' AND OLD.ai_draft_json IS NOT NULL
     AND NEW.ai_draft_json IS NOT OLD.ai_draft_json
BEGIN
  SELECT RAISE(ABORT, 'AI_DRAFT_IMMUTABLE');
END;

-- Evidências da pergunta (até ~3; o limite fica na API).
CREATE TABLE question_sources (
  question_id TEXT NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  work_id     TEXT NOT NULL REFERENCES works (id),               -- obra em uso não pode ser apagada
  position    INTEGER NOT NULL CHECK (position >= 1),
  summary_id  TEXT REFERENCES summaries (id) ON DELETE SET NULL, -- resumo multi-IA que alimentou o rascunho
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (question_id, work_id),
  UNIQUE (question_id, position)
);

CREATE INDEX idx_question_sources_work ON question_sources (work_id);
CREATE INDEX idx_questions_status      ON questions (status, published_at);
CREATE INDEX idx_questions_topic       ON questions (topic_id);
CREATE INDEX idx_editions_published    ON editions (status, number);

-- Funil revista -> plataforma: de qual pergunta veio a obra da biblioteca do leitor.
ALTER TABLE works ADD COLUMN origin_question_id TEXT
  REFERENCES questions (id) ON DELETE SET NULL;
CREATE INDEX idx_works_origin_question ON works (origin_question_id)
  WHERE origin_question_id IS NOT NULL;
