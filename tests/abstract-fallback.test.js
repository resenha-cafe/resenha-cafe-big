import { describe, it, expect } from "vitest";
import { completeAbstract } from "../src/core/abstract-fallback.js";

describe("completeAbstract", () => {
  it("completa o resumo ausente com o de outro registro", () => {
    const best = { title: "A", abstract: null };
    const other = { title: "A", abstract: "Resumo do Crossref" };
    expect(completeAbstract(best, [best, other]).abstract).toBe("Resumo do Crossref");
  });
  it("não mexe quando o registro já tem resumo", () => {
    const best = { abstract: "Original" };
    expect(completeAbstract(best, [best, { abstract: "Outro mais longo ainda" }])).toBe(best);
  });
  it("escolhe o resumo mais longo entre os candidatos", () => {
    const best = { abstract: "" };
    const out = completeAbstract(best, [best, { abstract: "curto" }, { abstract: "bem mais longo" }]);
    expect(out.abstract).toBe("bem mais longo");
  });
  it("devolve o mesmo registro quando ninguém tem resumo", () => {
    const best = { abstract: null };
    expect(completeAbstract(best, [best, { abstract: null }])).toBe(best);
  });
});
