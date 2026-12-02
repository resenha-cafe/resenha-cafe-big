import fs from "node:fs";
import { plugins } from "@citation-js/core";
import "@citation-js/plugin-csl";

const FORMAT = process.env.FORMAT || "text"; // use FORMAT=html para ver negrito/itálico
const { PROJECT_ID, TOKEN = "dev-token", API = "http://localhost:8787" } = process.env;

const STYLES = {
  base: "csl/abnt-base.csl",
  ufrgs: "csl/abnt-ufrgs.csl",
  pucpr: "csl/abnt-pucpr.csl",
};

const config = plugins.config.get("@csl");
if (!config) {
  console.error("Plugin @citation-js/plugin-csl não registrou a configuração @csl.");
  process.exit(1);
}

// Os nomes das propriedades mudam entre versões do plugin:
// localizo os registros de estilos e de locales pelo conteúdo.
const findRegister = (probeKey) =>
  Object.values(config).find(
    (r) => r && typeof r.add === "function" && typeof r.has === "function" && r.has(probeKey)
  );
const templates = findRegister("apa");
const locales = findRegister("en-US");
if (!templates || !locales) {
  console.error("Estrutura inesperada de @csl. Chaves encontradas:", Object.keys(config));
  process.exit(1);
}

const createEngine =
  typeof config.engine === "function" ? config.engine.bind(config) : plugins.engine;
if (typeof createEngine !== "function") {
  console.error("Não encontrei a função engine. Chaves de @csl:", Object.keys(config));
  process.exit(1);
}

locales.add("pt-BR", fs.readFileSync("csl/locales-pt-BR.xml", "utf8"));

const available = Object.entries(STYLES).filter(([, file]) => fs.existsSync(file));
if (available.length === 0) {
  console.error("Nenhum estilo encontrado em csl/.");
  process.exit(1);
}
for (const [name, file] of available) {
  templates.add(name, fs.readFileSync(file, "utf8"));
}

// Dados fictícios, no formato que o Worker grava (CSL-JSON)
const ITEMS = [
  {
    id: "fx-lecun", type: "article-journal", title: "Deep learning",
    author: [
      { family: "LeCun", given: "Yann" },
      { family: "Bengio", given: "Yoshua" },
      { family: "Hinton", given: "Geoffrey E." },
    ],
    issued: { "date-parts": [[2015, 5, 27]] },
    "container-title": "Nature", volume: "521", issue: "7553", page: "436-444",
    ISSN: "0028-0836", DOI: "10.1038/nature14539", URL: "https://doi.org/10.1038/nature14539",
  },
  {
    id: "fx-severino", type: "book", title: "Metodologia do trabalho científico",
    author: [{ family: "Severino", given: "Antônio Joaquim" }],
    issued: { "date-parts": [[2016]] },
    publisher: "Cortez", "publisher-place": "São Paulo", edition: "24",
  },
  {
    id: "fx-silva", type: "article-journal", title: "Avaliação formativa no ensino superior",
    author: [
      { family: "Silva", given: "Ana Paula" },
      { family: "Oliveira", given: "Carlos Eduardo" },
      { family: "Souza", given: "Marina" },
      { family: "Lima", given: "João Pedro" },
    ],
    issued: { "date-parts": [[2021, 3]] },
    "container-title": "Revista Brasileira de Educação", volume: "26", issue: "1", page: "1-20",
  },
  {
    id: "fx-capitulo", type: "chapter", title: "Escrita acadêmica e autoria",
    author: [{ family: "Souza", given: "Ana Beatriz" }],
    editor: [{ family: "Lima", given: "Pedro" }],
    "container-title": "Caminhos da pesquisa em educação",
    publisher: "Editora UFSC", "publisher-place": "Florianópolis",
    issued: { "date-parts": [[2019]] }, page: "45-67",
  },
  {
    id: "fx-tese", type: "thesis", title: "Letramento acadêmico de graduandos",
    author: [{ family: "Costa", given: "Maria Aparecida" }],
    genre: "Tese (Doutorado em Educação)",
    publisher: "Universidade Federal de Santa Catarina", "publisher-place": "Florianópolis",
    issued: { "date-parts": [[2018]] },
  },
  {
    id: "fx-norma", type: "book",
    title: "NBR 6023: informação e documentação: referências: elaboração",
    author: [{ literal: "Associação Brasileira de Normas Técnicas" }],
    publisher: "ABNT", "publisher-place": "Rio de Janeiro",
    issued: { "date-parts": [[2018]] }, "number-of-pages": "68",
  },
  {
    id: "fx-site", type: "webpage", title: "Censo demográfico 2022",
    author: [{ literal: "Instituto Brasileiro de Geografia e Estatística" }],
    URL: "https://censo2022.ibge.gov.br/",
    issued: { "date-parts": [[2022]] }, accessed: { "date-parts": [[2026, 12, 2]] },
  },
  {
    id: "fx-vazio", type: "book", title: "Um livro sem editora, local ou data",
    author: [{ family: "Pereira", given: "João" }],
  },
  {
    id: "fx-circa", type: "book", title: "Livro com data estimada",
    author: [{ family: "Ramos", given: "Clara" }],
    publisher: "Vozes", "publisher-place": "Petrópolis",
    issued: { "date-parts": [[2015]], circa: true },
  },
];

// Obras reais do seu projeto (o Worker precisa estar rodando)
if (PROJECT_ID) {
  try {
    const res = await fetch(`${API}/api/projects/${PROJECT_ID}/works`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    const { works = [] } = await res.json();
    for (const w of works) ITEMS.push({ ...w.csl, id: w.citeKey });
    console.log(`(${works.length} obra(s) do projeto adicionadas)`);
  } catch (error) {
    console.error("Não consegui buscar as obras do projeto:", error.message);
  }
}

const rule = (s) => console.log(`\n${"=".repeat(8)} ${s} ${"=".repeat(8)}`);

for (const [style] of available) {
  try {
    const engine = createEngine(ITEMS, style, "pt-BR", FORMAT);
    engine.updateItems(ITEMS.map((i) => i.id));

    rule(`${style}: REFERÊNCIAS`);
    const [, entries] = engine.makeBibliography();
    for (const entry of entries) console.log(entry.trim());

    rule(`${style}: CITAÇÕES NO TEXTO`);
    const cite = (items) => engine.makeCitationCluster(items);
    console.log("indireta           :", cite([{ id: "fx-severino" }]));
    console.log("direta, com página :", cite([{ id: "fx-severino", locator: "15", label: "page" }]));
    console.log("3 autores          :", cite([{ id: "fx-lecun" }]));
    console.log("4 autores          :", cite([{ id: "fx-silva" }]));
    console.log("entidade           :", cite([{ id: "fx-norma" }]));
    console.log("duas obras         :", cite([{ id: "fx-lecun" }, { id: "fx-severino" }]));
  } catch (error) {
    rule(`${style}: ERRO`);
    console.error(error);
  }
}