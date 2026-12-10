import { describe, it, expect } from "vitest";
import { inTextCitation } from "../src/domain/citation-text.js";

const authors = (...families) => families.map((family) => ({ family, given: "X" }));
const issued = (year, extra = {}) => ({ "date-parts": [[year]], ...extra });

describe("inTextCitation (NBR 10520:2023)", () => {
  it("um autor", () => {
    expect(inTextCitation({ author: authors("Severino"), issued: issued(2016) })).toBe("(Severino, 2016)");
  });
  it("três autores, separados por ponto e vírgula", () => {
    expect(inTextCitation({ author: authors("LeCun", "Bengio", "Hinton"), issued: issued(2015) }))
      .toBe("(LeCun; Bengio; Hinton, 2015)");
  });
  it("quatro ou mais autores: et al.", () => {
    expect(inTextCitation({ author: authors("Silva", "Oliveira", "Souza", "Lima"), issued: issued(2021) }))
      .toBe("(Silva et al., 2021)");
  });
  it("entidade (literal)", () => {
    expect(inTextCitation({ author: [{ literal: "IBGE" }], issued: issued(2022) })).toBe("(IBGE, 2022)");
  });
  it("data estimada", () => {
    expect(inTextCitation({ author: authors("Ramos"), issued: issued(2015, { circa: true }) }))
      .toBe("(Ramos, [2015?])");
  });
  it("sem autor ou sem ano: null", () => {
    expect(inTextCitation({ author: [], issued: issued(2020) })).toBeNull();
    expect(inTextCitation({ author: authors("Ramos") })).toBeNull();
    expect(inTextCitation(null)).toBeNull();
  });
});
