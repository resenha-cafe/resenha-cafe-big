/**
 * Citação autor-data no texto (NBR 10520:2023), a partir de CSL-JSON.
 * Determinística: sem IA e sem citeproc. Até 3 autores: "(A; B; C, 2015)";
 * 4 ou mais: "(A et al., 2015)". Data estimada (circa): "[2015?]".
 * Devolve null quando faltam autor ou ano (não inventa).
 */
export function inTextCitation(csl) {
  if (!csl || typeof csl !== "object") return null;

  const names = (Array.isArray(csl.author) ? csl.author : [])
    .map((a) => String(a?.family || a?.literal || "").trim())
    .filter(Boolean);
  if (names.length === 0) return null;

  const year = yearOf(csl);
  if (!year) return null;

  const author = names.length >= 4 ? `${names[0]} et al.` : names.join("; ");
  return `(${author}, ${year})`;
}

function yearOf(csl) {
  const year = Number.parseInt(csl.issued?.["date-parts"]?.[0]?.[0], 10);
  if (!Number.isInteger(year) || year <= 0) return null;
  return csl.issued.circa ? `[${year}?]` : String(year);
}
