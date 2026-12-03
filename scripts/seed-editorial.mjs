// Edição de TESTE para desenvolver o frontend da revista. Textos são marcadores, não conteúdo real.
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const q = (v) => (v == null ? "NULL" : `'${String(v).replaceAll("'", "''")}'`);
const NOW = "strftime('%s','now')*1000";

const doc = (title) =>
  JSON.stringify({
    type: "doc",
    content: [
      ["world", `[Texto de teste] O Mundo: o acontecimento que levou à pergunta "${title}".`],
      ["evidence", "[Texto de teste] As Evidências: o que a literatura sugere, o que sabemos e o que ainda não sabemos."],
      ["market", "[Texto de teste] O Mercado: como isso afeta organizações, setores e trabalho."],
      ["why", "[Texto de teste] Por que isso importa: contexto, sem promessas."],
    ].map(([section, text]) => ({
      type: "paragraph",
      attrs: { section },
      content: [{ type: "text", text }],
    })),
  });

const topics = [
  ["seed-top-trabalho", "trabalho", "Trabalho"],
  ["seed-top-comportamento", "comportamento", "Comportamento"],
  ["seed-top-economia", "economia", "Economia"],
  ["seed-top-tecnologia", "tecnologia", "Tecnologia"],
  ["seed-top-politica", "politica", "Política"],
];

// pos 1 = capa; 2 a 7 = perguntas menores
const questions = [
  { pos: 1, slug: "home-office-reduz-produtividade", title: "O home office reduz produtividade?",
    topic: "seed-top-trabalho", dek: "Linha fina de teste para a capa.",
    image: "seed/home-office.jpg", alt: "Pessoa trabalhando com notebook em uma mesa de cozinha" },
  { pos: 2, slug: "por-que-pessoas-competentes-duvidam-de-si",
    title: "Por que pessoas competentes duvidam da própria competência?", topic: "seed-top-comportamento",
    dek: "Linha fina de teste.", image: "seed/duvida.jpg", alt: "Pessoa olhando pela janela, pensativa" },
  { pos: 3, slug: "tarifas-fortalecem-economias", title: "Tarifas fortalecem economias?",
    topic: "seed-top-economia", dek: "Linha fina de teste.",
    image: "seed/porto.jpg", alt: "Contêineres empilhados em um porto" },
  { pos: 4, slug: "a-comparacao-destroi-sonhos", title: "A comparação realmente destrói sonhos?",
    topic: "seed-top-comportamento", dek: "Linha fina de teste.",
    image: "seed/comparacao.jpg", alt: "Duas pessoas lado a lado olhando seus celulares" },
  { pos: 5, slug: "o-que-faz-empresas-reterem-talentos",
    title: "O que faz algumas empresas reterem talentos e outras não?", topic: "seed-top-trabalho",
    dek: "Linha fina de teste.", image: "seed/equipe.jpg", alt: "Pessoas conversando em um ambiente de trabalho" },
  { pos: 6, slug: "ia-vai-mudar-o-primeiro-emprego",
    title: "A inteligência artificial vai mudar o primeiro emprego?", topic: "seed-top-tecnologia",
    dek: "Linha fina de teste.", image: "seed/ia.jpg", alt: "Mãos digitando em um teclado iluminado" },
  { pos: 7, slug: "por-que-a-confianca-nas-instituicoes-cai",
    title: "Por que a confiança nas instituições está caindo?", topic: "seed-top-politica",
    dek: "Linha fina de teste.", image: "seed/instituicoes.jpg", alt: "Fachada de um prédio público com colunas" },
].map((x) => ({ ...x, id: `seed-q${x.pos}` }));

const sql = [
  "DELETE FROM question_sources WHERE question_id LIKE 'seed-%';",
  "UPDATE editions SET status = 'draft', published_at = NULL, cover_question_id = NULL WHERE id LIKE 'seed-%';",
  "DELETE FROM questions WHERE id LIKE 'seed-%';",
  "DELETE FROM editions WHERE id LIKE 'seed-%';",
  "DELETE FROM topics WHERE id LIKE 'seed-%';",
  ...topics.map(([id, slug, name]) =>
    `INSERT INTO topics (id, slug, name, created_at) VALUES (${q(id)}, ${q(slug)}, ${q(name)}, ${NOW});`),
  `INSERT INTO editions (id, number, week, created_at, updated_at) VALUES ('seed-ed1', 1, '2026-W49', ${NOW}, ${NOW});`,
  ...questions.map((x) => {
    const content = doc(x.title);
    return `INSERT INTO questions (id, edition_id, position, slug, title, dek, topic_id, status,
      ai_draft_json, content_json, image_key, image_alt, image_credit,
      reviewed_by, reviewed_at, published_at, created_at, updated_at)
      VALUES (${q(x.id)}, 'seed-ed1', ${x.pos}, ${q(x.slug)}, ${q(x.title)}, ${q(x.dek)}, ${q(x.topic)}, 'published',
      ${q(content)}, ${q(content)}, ${q(x.image)}, ${q(x.alt)}, 'Imagem de teste',
      'user0001', ${NOW}, ${NOW}, ${NOW}, ${NOW});`;
  }),
  `INSERT INTO question_sources (question_id, work_id, position, created_at)
     SELECT 'seed-q1', id, 1, ${NOW} FROM works WHERE doi = '10.1038/nature14539' LIMIT 1;`,
  `UPDATE editions SET cover_question_id = 'seed-q1', status = 'published', published_at = ${NOW}, updated_at = ${NOW}
     WHERE id = 'seed-ed1';`,
].join("\n");

const file = "/tmp/seed-editorial.sql";
writeFileSync(file, sql);
execFileSync("npx", ["wrangler", "d1", "execute", "resenha-cafe-db", "--local", "--file", file], { stdio: "inherit" });
console.log("seed editorial: ok");
