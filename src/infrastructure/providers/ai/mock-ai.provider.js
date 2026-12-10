export class MockAIProvider {
  constructor({ logger } = {}) {
    this.logger = logger || console;
    // entra na chave do cache: trocar o mock por IA real não reaproveita conteúdo de demonstração
    this.id = "mock";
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

  // ---------- Pílula e Leitura (demonstração) ----------
  // Só reaproveita frases do resumo: não inventa conclusões. Tudo sai marcado como demonstração.

  async generatePill(article) {
    const sentences = splitSentences(article.abstract);
    return {
      asked: demo(sentences[0] || "Resumo não disponível."),
      found: demo(sentences[sentences.length - 1] || "Resumo não disponível."),
      limit: demo("A IA real vai apontar o principal limite do estudo."),
      audience: demo("A IA real vai indicar para quem este estudo serve."),
      models: [],
      demo: true,
    };
  }

  async generateReading(article) {
    const sentences = splitSentences(article.abstract);
    return {
      found: demo(sentences.slice(0, 3).join(" ") || "Resumo não disponível."),
      useInYourWork: demo(
        "A IA real vai indicar onde este estudo pode entrar no seu trabalho (fundamentação, discussão) e se apoia ou contradiz o seu tema."
      ),
      models: [],
      demo: true,
    };
  }
}

const demo = (text) => `[Demonstração] ${text}`;

function splitSentences(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);
}

export default MockAIProvider;
