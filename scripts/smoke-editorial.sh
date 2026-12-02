#!/usr/bin/env bash
# Testa as regras da migration 0002 direto no D1 local.
DB=resenha-cafe-db
NOW="strftime('%s','now')*1000"
run() { npx wrangler d1 execute "$DB" --local --command "$1" > /tmp/smoke-ed.txt 2>&1; }
motivo() { grep -oE "(CHECK|FOREIGN KEY|UNIQUE) constraint failed[^\"]*|AI_DRAFT_IMMUTABLE" /tmp/smoke-ed.txt | head -1; }
ok()   { if run "$2"; then echo "OK      $1"; else echo "FALHOU  $1"; tail -n 4 /tmp/smoke-ed.txt; fi; }
nega() { if run "$2"; then echo "FALHOU  $1 (deveria recusar)"; else echo "OK      $1 -> recusado: $(motivo)"; fi; }

# limpeza de execuções anteriores
run "UPDATE editions SET cover_question_id = NULL, status = 'draft', published_at = NULL WHERE id LIKE 'smk-%';
     DELETE FROM questions WHERE id LIKE 'smk-%'; DELETE FROM editions WHERE id LIKE 'smk-%';
     DELETE FROM topics WHERE id LIKE 'smk-%';"

ok "preparar tema, 2 edições e 1 pergunta" "
UPDATE users SET role = 'editor' WHERE id = 'user0001';
INSERT INTO topics (id, slug, name, created_at) VALUES ('smk-top', 'smk-trabalho', 'Trabalho', $NOW);
INSERT INTO editions (id, number, week, created_at, updated_at) VALUES
  ('smk-ed1', 901, '2099-W01', $NOW, $NOW), ('smk-ed2', 902, '2099-W02', $NOW, $NOW);
INSERT INTO questions (id, edition_id, position, slug, title, topic_id, ai_draft_json, created_at, updated_at)
VALUES ('smk-q1', 'smk-ed1', 1, 'smk-home-office', 'O home office reduz produtividade?', 'smk-top',
        '{\"type\":\"doc\",\"content\":[]}', $NOW, $NOW);"

ok   "ligar uma obra como evidência" "INSERT INTO question_sources (question_id, work_id, position, created_at)
      SELECT 'smk-q1', id, 1, $NOW FROM works LIMIT 1;"
nega "papel inválido" "UPDATE users SET role = 'superuser' WHERE id = 'user0001';"
nega "slug com maiúscula" "UPDATE questions SET slug = 'Home-Office' WHERE id = 'smk-q1';"
nega "capa de outra edição" "UPDATE editions SET cover_question_id = 'smk-q1' WHERE id = 'smk-ed2';"
ok   "capa da própria edição" "UPDATE editions SET cover_question_id = 'smk-q1' WHERE id = 'smk-ed1';"
nega "publicar edição sem data" "UPDATE editions SET status = 'published' WHERE id = 'smk-ed1';"
nega "publicar pergunta sem imagem e revisão" "UPDATE questions SET status = 'published',
      content_json = '{\"type\":\"doc\"}', published_at = $NOW WHERE id = 'smk-q1';"
ok   "regerar rascunho da IA enquanto é rascunho" "UPDATE questions SET ai_draft_json = '{\"v\":2}' WHERE id = 'smk-q1';"
ok   "mandar para revisão" "UPDATE questions SET status = 'in_review' WHERE id = 'smk-q1';"
nega "editar o original da IA em revisão" "UPDATE questions SET ai_draft_json = '{\"v\":3}' WHERE id = 'smk-q1';"
ok   "publicar pergunta completa" "UPDATE questions SET status = 'published', content_json = '{\"type\":\"doc\"}',
      image_key = 'editorial/smk.jpg', image_alt = 'Pessoa trabalhando em casa', image_credit = 'Foto: equipe',
      reviewed_by = 'user0001', reviewed_at = $NOW, published_at = $NOW WHERE id = 'smk-q1';"
ok   "publicar edição" "UPDATE editions SET status = 'published', published_at = $NOW WHERE id = 'smk-ed1';"
nega "apagar obra usada como evidência" "DELETE FROM works WHERE id = (SELECT work_id FROM question_sources WHERE question_id = 'smk-q1');"
nega "apagar a pergunta que é capa" "DELETE FROM questions WHERE id = 'smk-q1';"

# limpeza final
run "UPDATE editions SET cover_question_id = NULL, status = 'draft', published_at = NULL WHERE id LIKE 'smk-%';
     DELETE FROM questions WHERE id LIKE 'smk-%'; DELETE FROM editions WHERE id LIKE 'smk-%';
     DELETE FROM topics WHERE id LIKE 'smk-%';" && echo "limpeza: ok"
