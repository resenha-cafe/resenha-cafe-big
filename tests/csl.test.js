import { describe, it, expect } from "vitest";
import { parseAuthorName } from "../src/domain/csl/author-name.js";
import { toCslJson } from "../src/domain/csl/to-csl-json.js";

describe("parseAuthorName", () => {
  it("usa o último nome como sobrenome", () => {
    expect(parseAuthorName("Maria da Silva Santos")).toEqual({ family: "Santos", given: "Maria da Silva" });
  });
  it("junta sufixo de parentesco ao sobrenome", () => {
    expect(parseAuthorName("João Santos Neto")).toEqual({ family: "Santos Neto", given: "João" });
  });
  it("aceita 'Sobrenome, Prenome'", () => {
    expect(parseAuthorName("Silva, Maria")).toEqual({ family: "Silva", given: "Maria" });
  });
  it("nome de uma palavra vira literal", () => {
    expect(parseAuthorName("CAPES")).toEqual({ literal: "CAPES" });
  });
});

describe("toCslJson", () => {
  it("mapeia artigo de periódico", () => {
    const csl = toCslJson({
      title: " Um título ",
      type: "journal-article",
      doi: "10.1000/xyz",
      publicationDate: "2020-05-03",
      authors: [{ name: "Ana Souza" }],
      journal: { name: "Revista X", issn: "1234-5678" },
    });
    expect(csl).toMatchObject({
      type: "article-journal",
      title: "Um título",
      DOI: "10.1000/xyz",
      issued: { "date-parts": [[2020, 5, 3]] },
      "container-title": "Revista X",
      author: [{ family: "Souza", given: "Ana" }],
    });
  });
  it("recusa obra sem título", () => {
    expect(() => toCslJson({ doi: "10.1000/xyz" })).toThrow();
  });
});