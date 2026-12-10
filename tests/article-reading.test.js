import { describe, it, expect, vi } from "vitest";
import { ArticleReadingUseCase } from "../src/application/use-cases/article-reading.use-case.js";

const DOI = "10.1000/abc";
const ABSTRACT = "Este estudo investiga o efeito de X sobre Y. ".repeat(6) + "Os resultados indicam Z.";

const makeCache = () => {
  const store = new Map();
  return {
    generateKey: (prefix, obj) => `${prefix}:${JSON.stringify(obj)}`,
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => { store.set(key, value); },
  };
};
const makeProvider = (id = "mock") => ({
  id,
  generatePill: vi.fn(async () => ({ asked: "a", found: "b", limit: "c", audience: "d", models: [], demo: true })),
  generateReading: vi.fn(async () => ({ found: "f", useInYourWork: "u", models: [], demo: true })),
});
const makeGetArticle = (article) => ({ execute: vi.fn(async () => ({ article })) });
const build = (overrides = {}) =>
  new ArticleReadingUseCase({
    getArticle: makeGetArticle({ title: "Título", abstract: ABSTRACT }),
    aiProvider: makeProvider(),
    cache: makeCache(),
    logger: { info() {}, warn() {}, error() {} },
    ...overrides,
  });

describe("ArticleReadingUseCase", () => {
  it("pílula: devolve os campos, a base e fromCache=false", async () => {
    const result = await build().pill(DOI);
    expect(result).toMatchObject({ doi: DOI, basis: "abstract", asked: "a", found: "b", limit: "c", audience: "d", fromCache: false });
  });

  it("segunda chamada vem do cache e não chama a IA de novo", async () => {
    const aiProvider = makeProvider();
    const useCase = build({ aiProvider });
    await useCase.pill(DOI);
    const second = await useCase.pill(DOI);
    expect(second.fromCache).toBe(true);
    expect(aiProvider.generatePill).toHaveBeenCalledTimes(1);
  });

  it("outro provedor não reaproveita o cache do anterior", async () => {
    const cache = makeCache();
    const mock = makeProvider("mock");
    const real = makeProvider("real");
    await build({ cache, aiProvider: mock }).pill(DOI);
    const result = await build({ cache, aiProvider: real }).pill(DOI);
    expect(result.fromCache).toBe(false);
    expect(real.generatePill).toHaveBeenCalledTimes(1);
  });

  it("leitura: traz o bloco de citação (referência ainda null)", async () => {
    const result = await build().reading(DOI);
    expect(result.found).toBe("f");
    expect(result.citation).toHaveProperty("indirect");
    expect(result.citation.reference).toBeNull();
  });

  it("sem resumo: NO_ABSTRACT e a IA não é chamada", async () => {
    const aiProvider = makeProvider();
    const useCase = build({ aiProvider, getArticle: makeGetArticle({ title: "T", abstract: "curto" }) });
    await expect(useCase.pill(DOI)).rejects.toMatchObject({ code: "NO_ABSTRACT" });
    expect(aiProvider.generatePill).not.toHaveBeenCalled();
  });

  it("artigo inexistente: ARTICLE_NOT_FOUND", async () => {
    const useCase = build({ getArticle: makeGetArticle(null) });
    await expect(useCase.reading(DOI)).rejects.toMatchObject({ code: "ARTICLE_NOT_FOUND" });
  });

  it("DOI inválido: INVALID_DOI", async () => {
    await expect(build().pill("abc")).rejects.toMatchObject({ code: "INVALID_DOI" });
    await expect(build().pill(undefined)).rejects.toMatchObject({ code: "INVALID_DOI" });
  });
});
