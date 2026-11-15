export class ReviewArticleUseCase {
  constructor({ getArticle, aiProvider, cache, logger } = {}) {
    if (!getArticle) throw new Error("ReviewArticleUseCase requires getArticle use case");
    if (!aiProvider) throw new Error("ReviewArticleUseCase requires an aiProvider");

    this.getArticle = getArticle;
    this.aiProvider = aiProvider;
    this.cache = cache || null;
    this.logger = logger || console;
  }

  async execute(doi) {
    if (!doi || typeof doi !== "string") {
      throw new Error("DOI is required to generate a review");
    }
    const sanitizedDoi = doi.trim();

    // 1. Verifica se já existe review no cache para este DOI
    if (this.cache) {
      const cacheKey = this.cache.generateKey("review", { doi: sanitizedDoi });
      const cached = await this.cache.get(cacheKey);
      if (cached) {
        return { ...cached, fromCache: true };
      }
    }

    // 2. Busca o artigo usando o UseCase existente
    const result = await this.getArticle.execute(sanitizedDoi, { useCache: true });
    const article = result?.article;

    if (!article) {
      const error = new Error(`Article with DOI "${sanitizedDoi}" not found.`);
      error.code = "ARTICLE_NOT_FOUND";
      throw error;
    }

    // 3. Chama o provedor de IA (Mock)
    const reviews = await this.aiProvider.generateMultiReview(article);

    const reviewResult = {
      doi: sanitizedDoi,
      title: article.title,
      reviews,
      generatedAt: new Date().toISOString(),
      fromCache: false,
    };

    // 4. Salva no cache (TTL de 30 dias)
    if (this.cache) {
      const cacheKey = this.cache.generateKey("review", { doi: sanitizedDoi });
      await this.cache.set(cacheKey, reviewResult, { ttl: 2592000 });
    }

    return reviewResult;
  }
}

export default ReviewArticleUseCase;