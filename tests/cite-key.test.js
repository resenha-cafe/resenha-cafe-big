import { describe, it, expect } from "vitest";
import { baseCiteKey, uniqueCiteKey } from "../src/domain/cite-key.js";

describe("cite key", () => {
  it("tira acento e junta sobrenome + ano", () => {
    expect(baseCiteKey({ firstAuthor: "Antônio", year: 2020 })).toBe("antonio2020");
    expect(baseCiteKey({ firstAuthor: "Santos Neto", year: 2020 })).toBe("santosneto2020");
  });
  it("sem data vira sd; sem autor usa o título", () => {
    expect(baseCiteKey({ firstAuthor: "Silva", year: null })).toBe("silvasd");
    expect(baseCiteKey({ firstAuthor: null, year: 2016, title: "Metodologia do trabalho" })).toBe("metodologia2016");
  });
  it("resolve colisões com sufixo a, b, ... aa", () => {
    expect(uniqueCiteKey("silva2020", new Set())).toBe("silva2020");
    expect(uniqueCiteKey("silva2020", new Set(["silva2020"]))).toBe("silva2020a");
    expect(uniqueCiteKey("silva2020", new Set(["silva2020", "silva2020a"]))).toBe("silva2020b");
    const all = new Set(["silva2020", ..."abcdefghijklmnopqrstuvwxyz".split("").map((c) => "silva2020" + c)]);
    expect(uniqueCiteKey("silva2020", all)).toBe("silva2020aa");
  });
});