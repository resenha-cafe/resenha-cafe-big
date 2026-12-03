/**
 * Edição da semana: destaque (capa + coluna lateral), resenha principal e,
 * se houver mais de LATERAL_MAX perguntas, uma grade com as restantes.
 * Monta o DOM com createElement/textContent: nada da API vira HTML.
 */
const QUESTION_PAGE = "/pages/pergunta.html";
const LATERAL_MAX = 3;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const questionHref = (slug) => `${QUESTION_PAGE}?slug=${encodeURIComponent(slug)}`;

/** Texto puro de um parágrafo da resenha (world, evidence, market, why). */
function paragraphText(doc, section) {
  const paragraph = doc?.content?.find((n) => n.type === "paragraph" && n.attrs?.section === section);
  if (!paragraph) return "";
  const walk = (node) => (node.type === "text" ? node.text : (node.content || []).map(walk).join(""));
  return walk(paragraph).trim();
}

function figure(image, topic, variant) {
  const media = image?.url
    ? el("img", {
        src: image.url,
        alt: image.alt || "",
        title: variant === "mini" ? image.credit : null,
        loading: variant === "capa" ? "eager" : "lazy",
        decoding: "async",
      })
    : el(
        "div",
        { class: "rc-imagem-vazia", role: "img", "aria-label": image?.alt || "Imagem ainda não disponível" },
        el("span", { "aria-hidden": "true" }, topic?.name || "Resenha & Café")
      );
  const showCredit = variant !== "mini" && image?.credit;
  return el(
    "figure",
    { class: `rc-figura rc-figura--${variant}` },
    media,
    showCredit ? el("figcaption", { class: "rc-credito" }, image.credit) : null
  );
}

function sectionHead(number, label, sub) {
  return el(
    "div",
    { class: "rc-secao-cab" },
    el("span", { class: "rc-secao-num" }, `${number} / ${label}`),
    el("span", { class: "rc-secao-sub" }, sub)
  );
}

function lead(cover) {
  return el(
    "article",
    { class: "rc-lead" },
    el(
      "a",
      { class: "rc-lead-link", href: questionHref(cover.slug) },
      figure(cover.image, cover.topic, "capa"),
      el("p", { class: "rc-selo" }, "A grande pergunta da semana"),
      el("h1", { class: "rc-lead-titulo" }, cover.title),
      cover.dek ? el("p", { class: "rc-lead-linha-fina" }, cover.dek) : null
    )
  );
}

function sideItem(story) {
  return el(
    "li",
    { class: "rc-item" },
    el(
      "a",
      { class: "rc-item-link", href: questionHref(story.slug) },
      el(
        "div",
        { class: "rc-item-texto" },
        el("h2", { class: "rc-item-titulo" }, story.title),
        story.topic ? el("p", { class: "rc-item-tema" }, story.topic.name) : null
      ),
      figure(story.image, story.topic, "mini")
    )
  );
}

function featured(cover, sideStories) {
  return el(
    "section",
    { class: `rc-destaque${sideStories.length ? "" : " rc-destaque--solo"}`, id: "pergunta" },
    cover ? lead(cover) : null,
    sideStories.length
      ? el(
          "aside",
          { class: "rc-lateral", id: "outras", "aria-label": "Outras perguntas da semana" },
          el("ul", { class: "rc-lista" }, sideStories.map(sideItem))
        )
      : null
  );
}

function mainReview(cover, coverQuestion) {
  const world = paragraphText(coverQuestion?.content, "world");
  return el(
    "section",
    { class: "rc-secao rc-resenha", id: "resenha" },
    sectionHead("02", "A resenha principal", "Um jeito de olhar"),
    el(
      "div",
      { class: "rc-resenha-corpo" },
      el("div", { class: "rc-resenha-marca", "aria-hidden": "true" }, "?"),
      el(
        "div",
        { class: "rc-resenha-texto" },
        el("p", { class: "rc-sobretitulo" }, "Do acontecimento à evidência"),
        el("h2", { class: "rc-resenha-titulo" }, cover.title),
        world ? el("p", { class: "rc-resenha-paragrafo" }, world) : null,
        el("a", { class: "rc-link", href: questionHref(cover.slug) }, "Continuar lendo →")
      )
    )
  );
}

function storyCard(story) {
  return el(
    "article",
    { class: "rc-card" },
    el(
      "a",
      { class: "rc-card-link", href: questionHref(story.slug) },
      figure(story.image, story.topic, "card"),
      story.topic ? el("p", { class: "rc-item-tema" }, story.topic.name) : null,
      el("h3", { class: "rc-card-titulo" }, story.title),
      story.dek ? el("p", { class: "rc-card-linha-fina" }, story.dek) : null
    )
  );
}

function moreQuestions(stories) {
  return el(
    "section",
    { class: "rc-fileira", id: "mais-perguntas", "aria-label": "Mais perguntas da semana" },
    el("div", { class: "rc-grade" }, stories.map(storyCard))
  );
}

export class EditionView {
  /** @param {{root: HTMLElement, data: {edition, cover, stories, coverQuestion}}} options */
  constructor({ root, reviewRoot = null, data }) {
    this.root = root;
    this.reviewRoot = reviewRoot;
    this.data = data;
  }

  mount() {
    const { cover, stories = [], coverQuestion = null } = this.data;
    const side = stories.slice(0, LATERAL_MAX);
    const rest = stories.slice(LATERAL_MAX);
    const front = [
      cover || side.length ? featured(cover, side) : null,
      rest.length ? moreQuestions(rest) : null,
    ].filter(Boolean);
    const review = cover ? [mainReview(cover, coverQuestion)] : [];
    if (this.reviewRoot) {
      this.root.replaceChildren(...front);
      this.reviewRoot.replaceChildren(...review);
    } else {
      this.root.replaceChildren(...front, ...review);
    }
  }

  destroy() {
    this.root.replaceChildren();
    this.reviewRoot?.replaceChildren();
  }
}
