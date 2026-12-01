import { HttpError } from "../../http/http-error.js";
import { toCslJson } from "../../domain/csl/to-csl-json.js";

export class ImportWorkUseCase {
  constructor({ workRepository, getArticle } = {}) {
    if (!workRepository) throw new Error("ImportWorkUseCase requires workRepository");
    if (!getArticle) throw new Error("ImportWorkUseCase requires getArticle");
    this.workRepository = workRepository;
    this.getArticle = getArticle;
  }

  async execute({ ownerId, doi }) {
    const existing = await this.workRepository.findByDoi(ownerId, doi);
    if (existing) return { work: existing, created: false };

    const result = await this.getArticle.execute(doi, { useCache: true });
    const article = result?.article;
    if (!article) {
      throw new HttpError(404, "ARTICLE_NOT_FOUND", `Artigo com DOI "${doi}" não encontrado`);
    }

    let csl;
    try {
      csl = toCslJson(article);
    } catch (error) {
      throw new HttpError(422, "ARTICLE_INCOMPLETE", error.message);
    }
    if (!csl.DOI) csl.DOI = doi; // garante a unicidade por usuário

    try {
      const work = await this.workRepository.create({ ownerId, csl });
      return { work, created: true };
    } catch (error) {
      // duas importações simultâneas do mesmo DOI: devolve a que ganhou
      if (error?.code === "WORK_DUPLICATE_DOI") {
        const winner = await this.workRepository.findByDoi(ownerId, doi);
        if (winner) return { work: winner, created: false };
      }
      throw error;
    }
  }
}

export default ImportWorkUseCase;