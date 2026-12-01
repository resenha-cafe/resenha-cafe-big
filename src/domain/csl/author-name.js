// Sufixos de parentesco ficam junto do sobrenome anterior (ABNT: SANTOS NETO, João)
const KINSHIP = new Set(["filho", "filha", "junior", "júnior", "jr", "jr.", "neto", "neta", "sobrinho", "sobrinha"]);

/**
 * Converte um nome em { family, given } ou { literal }.
 * Aceita "Sobrenome, Prenome" (comum em Crossref/SciELO) e "Prenome Sobrenome".
 * É heurístico: nomes compostos (Castelo Branco) e instituições precisam de revisão manual.
 */
export function parseAuthorName(raw) {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!name) return null;

  if (name.includes(",")) {
    const [familyPart, ...rest] = name.split(",");
    const family = familyPart.trim();
    const given = rest.join(" ").trim();
    if (family && given) return { family, given };
  }

  const parts = name.split(" ");
  if (parts.length === 1) return { literal: name };

  let familyStart = parts.length - 1;
  if (familyStart > 1 && KINSHIP.has(parts[familyStart].toLowerCase())) familyStart--;

  return {
    family: parts.slice(familyStart).join(" "),
    given: parts.slice(0, familyStart).join(" "),
  };
}