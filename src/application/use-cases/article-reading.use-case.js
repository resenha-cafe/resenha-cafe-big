import { toCslJson } from "../../domain/csl/to-csl-json.js";
import { inTextCitation } from "../../domain/citation-text.js";

const PROMPT_VERSION = 1; // subir quando o texto das instruções da IA mudar: invalida o cache
const TTL_SECONDS = 2592000; // 30 dias
const MIN_ABSTRACT_CHARS = 200; // abaixo disso não há base para uma leitura
const DOI_RE = /^10\.\d{4,9}\/\S+$/;

const coded = (code, message) => Object.assign(new Error(message), { code });

/**
 * Pílula (gratuita) e Leitura completa (sob clique) de um artigo.
 * Ambas são geradas uma vez por DOI e ficam em cache. Sem resumo, não há leitura.
 */
export class ArticleReadingUseCase {
  constructor({ getArticle, aiProvider, cache = null, logger = console } = {}) {
    if (!getArticle) throw new Error("ArticleReadingUseCase requires getArticle use case");
    if (!aiProvider) throw new Error("ArticleReadingUseCase requires an aiProvider");
    this.getArticle = getArticle;
    this.aiProvider = aiProvider;
    this.cache = cache;
    this.logger = logger;
  }

  pill(doi) {
    return this.#run("pill", doi, (article) => this.aiProvider.generatePill(article));
  }

  reading(doi) {
    return this.#run("reading", doi, async (article) => ({
      ...(await this.aiProvider.generateReading(article)),
      // a referência completa em ABNT entra quando o citeproc tiver um lugar para rodar
      citation: { indirect: this.#indirectCitation(article), reference: null },
    }));
  }

  async #run(kind, doi, generate) {
    const clean = typeof doi === "string" ? doi.trim() : "";
    if (!DOI_RE.test(clean)) throw coded("INVALID_DOI", "DOI inválido");

    const key = this.cache?.generateKey(`reading-${kind}`, {
      doi: clean.toLowerCase(),
      v: PROMPT_VERSION,
      provider: this.aiProvider.id || "unknown",
    });
    if (key) {
      const cached = await this.cache.get(key);
      if (cached) return { ...cached, fromCache: true };
    }

    const found = await this.getArticle.execute(clean, { useCache: true });
    const article = found?.article;
    if (!article) throw coded("ARTICLE_NOT_FOUND", `Artigo com DOI "${clean}" não encontrado`);

    if (String(article.abstract || "").trim().length < MIN_ABSTRACT_CHARS) {
      throw coded("NO_ABSTRACT", "Este artigo não tem resumo disponível: não geramos leitura sem uma base");
    }

    const payload = {
      doi: clean,
      title: article.title,
      basis: "abstract",
      ...(await generate(article)),
      generatedAt: new Date().toISOString(),
      fromCache: false,
    };

    if (key) await this.cache.set(key, payload, { ttl: TTL_SECONDS });
    return payload;
  }

  #indirectCitation(article) {
    try {
      return inTextCitation(toCslJson(article));
    } catch {
      return null; // dados incompletos (sem autor ou ano): a tela explica
    }
  }
}

export default ArticleReadingUseCase;
