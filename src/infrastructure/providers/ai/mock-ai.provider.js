export class MockAIProvider {
  constructor({ logger } = {}) {
    this.logger = logger || console;
  }

  async generateMultiReview(article) {
    this.logger.info(`[MockAI] Solicitando reviews paralelas para: ${article.title}`);

    // Promise.all simula chamadas paralelas (como se fossem APIs reais)
    const [gptReview, claudeReview] = await Promise.all([
      this._simulateModel("gpt-4o", "OpenAI", article),
      this._simulateModel("claude-3-opus", "Anthropic", article),
    ]);

    return [gptReview, claudeReview];
  }

  async _simulateModel(model, provider, article) {
    // Simula latência de rede (1.5s)
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const shortAbstract = article.abstract
      ? article.abstract.substring(0, 100) + "..."
      : "Resumo não disponível.";

    return {
      model,
      provider,
      summary: `Análise gerada por ${model} para o artigo "${article.title}". O texto aborda: ${shortAbstract}`,
      strengths: [
        "Metodologia clara e bem estruturada.",
        "Relevância acadêmica e boa fundamentação teórica.",
      ],
      limitations: [
        "Amostragem limitada a um contexto regional.",
        "Falta de discussão sobre implicações práticas.",
      ],
      score: Number((Math.random() * 2 + 7).toFixed(1)), // Nota entre 7.0 e 9.0
      generatedAt: new Date().toISOString(),
    };
  }
}

export default MockAIProvider;