/**
 * Edição da semana: capa, resenha principal e outras perguntas.
 * Monta o DOM com createElement/textContent: nada da API vira HTML.
 */
import { formatIsoWeek } from "../../utils/iso-week.js";

const QUESTION_PAGE = "/pages/pergunta.html";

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
        loading: variant === "capa" ? "eager" : "lazy",
        decoding: "async",
      })
    : el(
        "div",
        { class: "rc-imagem-vazia", role: "img", "aria-label": image?.alt || "Imagem ainda não disponível" },
        el("span", { "aria-hidden": "true" }, topic?.name || "Resenha & Café")
      );
  return el(
    "figure",
    { class: `rc-figura rc-figura--${variant}` },
    media,
    image?.credit ? el("figcaption", { class: "rc-credito" }, image.credit) : null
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

function hero(cover, edition) {
  const week = formatIsoWeek(edition.week);
  return el(
    "section",
    { class: "rc-hero", id: "pergunta" },
    el(
      "div",
      { class: "rc-hero-texto" },
      el("p", { class: "rc-selo" }, "A grande pergunta da semana", el("span", { class: "rc-selo-edicao" }, ` · Edição nº ${edition.number}`)),
      el("h1", { class: "rc-hero-titulo" }, cover.title),
      cover.dek ? el("p", { class: "rc-hero-linha-fina" }, cover.dek) : null,
      el("p", { class: "rc-hero-meta" }, [cover.topic?.name, week].filter(Boolean).join("   /   ")),
      el("a", { class: "rc-botao", href: questionHref(cover.slug) }, "Ler a resenha →")
    ),
    figure(cover.image, cover.topic, "capa")
  );
}

function mainReview(cover, coverQuestion) {
  const world = paragraphText(coverQuestion?.content, "world");
  return el(
    "section",
    { class: "rc-secao rc-resenha", id: "resenha" },
    sectionHead("01", "A resenha principal", "Um jeito de olhar"),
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
      story.topic ? el("p", { class: "rc-tema" }, story.topic.name) : null,
      el("h3", { class: "rc-card-titulo" }, story.title),
      story.dek ? el("p", { class: "rc-card-linha-fina" }, story.dek) : null
    )
  );
}

function otherQuestions(stories) {
  return el(
    "section",
    { class: "rc-secao", id: "outras" },
    sectionHead("02", "Outras perguntas da semana", "Para continuar pensando"),
    el("div", { class: "rc-grade" }, stories.map(storyCard))
  );
}

export class EditionView {
  /** @param {{root: HTMLElement, data: {edition, cover, stories, coverQuestion}}} options */
  constructor({ root, data }) {
    this.root = root;
    this.data = data;
  }

  mount() {
    const { edition, cover, stories = [], coverQuestion = null } = this.data;
    this.root.replaceChildren(
      ...[
        cover ? hero(cover, edition) : null,
        cover ? mainReview(cover, coverQuestion) : null,
        stories.length ? otherQuestions(stories) : null,
      ].filter(Boolean)
    );
  }

  destroy() {
    this.root.replaceChildren();
  }
}
