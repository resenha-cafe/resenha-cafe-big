import { describe, it, expect } from "vitest";
import { reconstructAbstract } from "../src/utils/openalex-abstract.js";
import { ArticleMapper } from "../src/application/mappers/article.mapper.js";

describe("reconstructAbstract", () => {
  it("reconstrói o texto pela posição das palavras", () => {
    const idx = { Hello: [0], world: [1, 3], big: [2] };
    expect(reconstructAbstract(idx)).toBe("Hello world big world");
  });
  it("ignora chaves fora de ordem e posições inválidas", () => {
    const idx = { b: [1], a: [0], x: [-1, 1.5, "2"] };
    expect(reconstructAbstract(idx)).toBe("a b");
  });
  it("mantém símbolos como < sem apagar", () => {
    expect(reconstructAbstract({ "p": [0], "<": [1], "0,05": [2] })).toBe("p < 0,05");
  });
  it("devolve null para entrada vazia ou inválida", () => {
    expect(reconstructAbstract(null)).toBeNull();
    expect(reconstructAbstract({})).toBeNull();
    expect(reconstructAbstract("texto")).toBeNull();
  });
});

describe("ArticleMapper + OpenAlex", () => {
  it("preenche o abstract a partir do abstract_inverted_index", () => {
    const raw = {
      title: "T", doi: "https://doi.org/10.1/x", authorships: [],
      abstract_inverted_index: { Este: [0], estudo: [1], mede: [2] },
    };
    const plain = ArticleMapper.toDomain(raw, "openalex").toPlainObject();
    expect(plain.abstract).toBe("Este estudo mede");
  });
});
