import { describe, it, expect } from "vitest";
import { stripAbstractLabel } from "../src/utils/abstract-label.js";
import { ArticleMapper } from "../src/application/mappers/article.mapper.js";

describe("stripAbstractLabel", () => {
  it("remove RESUMO em maiúsculas", () => {
    expect(stripAbstractLabel("RESUMO Esta pesquisa objetivou")).toBe("Esta pesquisa objetivou");
  });
  it("remove ABSTRACT com dois-pontos", () => {
    expect(stripAbstractLabel("ABSTRACT: This study")).toBe("This study");
  });
  it("remove 'Resumo:' com pontuação", () => {
    expect(stripAbstractLabel("Resumo: Texto do resumo")).toBe("Texto do resumo");
  });
  it("não mexe em frases que apenas começam com a palavra", () => {
    expect(stripAbstractLabel("Resumo dos resultados mostra que")).toBe("Resumo dos resultados mostra que");
    expect(stripAbstractLabel("Abstract Expressionism was a movement")).toBe("Abstract Expressionism was a movement");
  });
  it("devolve null se sobrar só o rótulo", () => {
    expect(stripAbstractLabel("RESUMO")).toBeNull();
  });
  it("aceita entrada que não é texto", () => {
    expect(stripAbstractLabel(null)).toBeNull();
  });
});

describe("ArticleMapper + rótulo do resumo", () => {
  it("tira o rótulo do resumo de um registro Crossref", () => {
    const raw = { title: "T", DOI: "10.1/x", abstract: "RESUMO Texto do resumo" };
    const plain = ArticleMapper.toDomain(raw, "crossref").toPlainObject();
    expect(plain.abstract).toBe("Texto do resumo");
  });
});
