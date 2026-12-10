/**
 * Leitura Multi-IA: pílula gratuita + leitura completa sob clique.
 * O conteúdo é automático: a base (resumo) e o aviso aparecem sempre.
 * DOM montado com createElement/textContent: nada da API vira HTML.
 */
import { readingService } from "../../services/reading.service.js";

const BASIS_TEXT = { abstract: "Baseada no resumo do artigo." };

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function errorMessage(error) {
  if (error?.code === "NO_ABSTRACT") return "Este artigo não tem resumo disponível. Não geramos leitura sem uma base.";
  if (error?.code === "ARTICLE_NOT_FOUND") return "Não encontramos este artigo.";
  if (error?.status === 401 || error?.status === 402) return "A leitura completa é para assinantes.";
  return error?.message || "Não foi possível gerar a leitura agora.";
}

export class ReadingBlock {
  constructor({ root, doi }) {
    if (!root || typeof root.appendChild !== "function") {
      throw new Error("[ReadingBlock] root deve ser um nó DOM válido.");
    }
    if (!doi) throw new Error("[ReadingBlock] DOI é obrigatório.");
    this.root = root;
    this.doi = doi;
    this.pillRoot = null;
    this.fullBox = null;
    this.fullRoot = null;
    this.button = null;
    this.isMounted = false;
    this.isDestroyed = false;
    this.isLoadingFull = false;
  }

  mount() {
    if (this.isMounted) return;
    this.root.replaceChildren();
    this.root.hidden = false;

    const section = h("section", "rc-leitura");
    section.setAttribute("aria-labelledby", "rc-leitura-titulo");

    const title = h("h2", "rc-leitura-titulo", "Leitura Multi-IA");
    title.id = "rc-leitura-titulo";
    section.append(title, h("h3", "rc-leitura-subtitulo", "Em poucas linhas"));

    this.pillRoot = h("div", "rc-pilula");
    this.pillRoot.setAttribute("aria-live", "polite");
    this.pillRoot.append(h("p", "rc-leitura-texto", "Lendo o resumo do artigo…"));
    section.append(this.pillRoot);

    this.fullBox = h("div", "rc-leitura-completa");
    this.button = h("button", "rc-leitura-botao", "Gerar leitura completa");
    this.button.type = "button";
    this.button.addEventListener("click", () => this.loadFull());
    this.fullRoot = h("div", "rc-leitura-resultado");
    this.fullRoot.setAttribute("aria-live", "polite");
    this.fullBox.append(
      h("h3", "rc-leitura-subtitulo", "Leitura completa"),
      h("p", "rc-leitura-texto", "Como este estudo pode entrar no seu trabalho, com a citação pronta."),
      this.button,
      this.fullRoot
    );
    section.append(this.fullBox);

    this.root.append(section);
    this.isMounted = true;
    this.loadPill();
  }

  async loadPill() {
    try {
      const pill = await readingService.pill(this.doi);
      if (this.isDestroyed) return;
      this.renderPill(pill);
    } catch (error) {
      if (this.isDestroyed) return;
      this.pillRoot.replaceChildren(h("p", "rc-leitura-erro", errorMessage(error)));
      if (error?.code === "NO_ABSTRACT") this.fullBox.hidden = true;
    }
  }

  renderPill(pill) {
    const items = [
      ["O que o estudo perguntou", pill.asked],
      ["O que encontrou", pill.found],
      ["O principal limite", pill.limit],
      ["Para quem serve", pill.audience],
    ];
    const list = h("dl", "rc-pilula-lista");
    for (const [label, text] of items) {
      if (!text) continue;
      list.append(h("dt", null, label), h("dd", null, text));
    }
    this.pillRoot.replaceChildren(list, this.notice(pill));
  }

  async loadFull() {
    if (this.isLoadingFull) return;
    this.isLoadingFull = true;
    this.button.disabled = true;
    this.button.textContent = "Gerando…";
    this.fullRoot.replaceChildren();

    try {
      const reading = await readingService.full(this.doi);
      if (this.isDestroyed) return;
      this.renderFull(reading);
      this.button.hidden = true; // o resultado fica em cache por DOI: gerar de novo devolveria o mesmo texto
    } catch (error) {
      if (this.isDestroyed) return;
      this.fullRoot.replaceChildren(h("p", "rc-leitura-erro", errorMessage(error)));
      this.button.disabled = false;
      this.button.textContent = "Tentar novamente";
    } finally {
      this.isLoadingFull = false;
    }
  }

  renderFull(reading) {
    const blocks = [
      ["O que encontrou", reading.found],
      ["Como usar no seu trabalho", reading.useInYourWork],
    ];
    const nodes = [];
    for (const [label, text] of blocks) {
      if (!text) continue;
      const block = h("div", "rc-leitura-bloco");
      block.append(h("h4", null, label), h("p", "rc-leitura-paragrafo", text));
      nodes.push(block);
    }

    const citation = h("div", "rc-leitura-bloco");
    citation.append(h("h4", null, "Citação pronta"));
    if (reading.citation?.indirect) {
      citation.append(
        h("p", "rc-citacao", reading.citation.indirect),
        h("p", "rc-leitura-nota", "Citação indireta, no formato da NBR 10520.")
      );
    } else {
      citation.append(h("p", "rc-leitura-nota", "Não foi possível montar a citação: faltam autor ou ano nos dados do artigo."));
    }
    nodes.push(citation, this.notice(reading));

    this.fullRoot.replaceChildren(...nodes);
  }

  notice(data) {
    const box = h("div", "rc-leitura-aviso");
    const text = [BASIS_TEXT[data.basis], "Gerada automaticamente, não revisada pela equipe."].filter(Boolean).join(" ");
    box.append(h("p", null, text));
    if (data.demo) box.append(h("p", "rc-leitura-demo", "Conteúdo de demonstração: ainda não é gerado por uma IA real."));
    if (Array.isArray(data.models) && data.models.length) box.append(h("p", null, `Modelos: ${data.models.join(", ")}.`));
    return box;
  }

  destroy() {
    this.isDestroyed = true;
    this.root.replaceChildren();
    this.isMounted = false;
  }
}

export default ReadingBlock;
