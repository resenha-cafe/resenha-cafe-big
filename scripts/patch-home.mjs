import fs from "node:fs";

const HTML = "frontend/pages/revista.html";
const PAGE = "frontend/src/pages/revista.page.js";
const BACKUP_DIR = "/tmp/patch-home-backup";

const die = (msg) => {
  console.error("✘ " + msg);
  process.exit(1);
};
const warn = (msg) => console.warn("⚠ " + msg);

for (const f of [HTML, PAGE]) {
  if (!fs.existsSync(f)) die(`${f} não encontrado (rode a partir da raiz do projeto)`);
}
if (!fs.existsSync("frontend/src/components/revista/site-header.js")) {
  die("site-header.js não encontrado: extraia o pacote (busca-pack.zip) antes de rodar este script");
}

let html = fs.readFileSync(HTML, "utf8");
let page = fs.readFileSync(PAGE, "utf8");
const originalHtml = html;
const originalPage = page;
const changes = [];

// ---------------------------------------------------------------
// revista.html: o <header> inteiro vira #header-root
// ---------------------------------------------------------------
if (html.includes('id="header-root"')) {
  console.log("• revista.html: já usa #header-root");
} else {
  const re = /[ \t]*<!-- Cabeçalho compacto -->[\s\S]*?<\/header>/;
  if (!re.test(html)) die("revista.html: não achei o bloco <!-- Cabeçalho compacto --> ... </header>");
  html = html.replace(re, '    <div id="header-root"></div>');
  changes.push("revista.html: cabeçalho substituído por #header-root");
}

// ---------------------------------------------------------------
// revista.page.js
// ---------------------------------------------------------------
const replaceOnce = (label, from, to) => {
  if (!page.includes(from)) die(`revista.page.js: trecho não encontrado (${label}). Me mande o arquivo.`);
  if (page.split(from).length - 1 !== 1) die(`revista.page.js: trecho ambíguo (${label}).`);
  page = page.replace(from, () => to);
};

if (page.includes("SiteHeader")) {
  console.log("• revista.page.js: já usa SiteHeader");
} else {
  replaceOnce(
    "import",
    "import { Footer } from '../components/footer.js';",
    "import { Footer } from '../components/footer.js';\nimport { SiteHeader } from '../components/revista/site-header.js';"
  );

  replaceOnce(
    "headerRoot",
    "    this.footerRoot = document.getElementById('footer-root');",
    "    this.headerRoot = document.getElementById('header-root');\n    this.footerRoot = document.getElementById('footer-root');"
  );

  replaceOnce(
    "header",
    "    this.footer = new Footer({ root: this.footerRoot });",
    "    this.header = new SiteHeader({ root: this.headerRoot });\n    this.footer = new Footer({ root: this.footerRoot });"
  );

  replaceOnce(
    "mount",
    "  mount() {\n    this.footer.mount();\n    this.searchForm.mount();\n    this.resultsList.mount();",
    "  mount() {\n    this.header.mount();\n    this.footer.mount();\n    this.searchForm.mount();\n    this.resultsList.mount();\n\n" +
      "    // na home a busca só leva à página de resultados: os filtros ficam lá\n" +
      "    this.searchFormRoot\n" +
      "      .querySelectorAll('.search-form__filters, .search-form__limit')\n" +
      "      .forEach((node) => { node.hidden = true; });"
  );

  // o menu agora é do SiteHeader: se o bindMenu continuasse, o clique abriria e fecharia
  replaceOnce("bindMenu()", "    this.bindMenu();\n", "");

  replaceOnce(
    "onSubmit",
    "onSubmit: (query) => this.handleSearch(query),",
    "onSubmit: (query) => this.goToSearch(query),"
  );

  replaceOnce(
    "goToSearch",
    "  async handleSearch(searchQuery) {",
    "  goToSearch(searchQuery) {\n" +
      "    if (!searchQuery?.isValid) return;\n" +
      "    window.location.assign(`/pages/busca.html?${new URLSearchParams(searchQuery.toQueryParams())}`);\n" +
      "  }\n\n" +
      "  async handleSearch(searchQuery) {"
  );

  // remove o método bindMenu (agora sem uso)
  const bindMenuMethod = /  bindMenu\(\) \{[\s\S]*?\n  \}\n\n/;
  if (bindMenuMethod.test(page)) {
    page = page.replace(bindMenuMethod, "");
  } else {
    warn("revista.page.js: não consegui remover o método bindMenu (sem uso, pode ficar)");
  }

  changes.push("revista.page.js: SiteHeader, busca leva a /pages/busca.html, filtros ocultos na home");
}

// ---------------------------------------------------------------
if (html === originalHtml && page === originalPage) {
  console.log("• nada a alterar (já aplicado)");
} else {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.writeFileSync(`${BACKUP_DIR}/revista.html`, originalHtml);
  fs.writeFileSync(`${BACKUP_DIR}/revista.page.js`, originalPage);
  fs.writeFileSync(HTML, html);
  fs.writeFileSync(PAGE, page);
  console.log(`✔ aplicado (backup em ${BACKUP_DIR})`);
  for (const c of changes) console.log("  - " + c);
}
