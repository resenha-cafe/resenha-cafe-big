// Alguns editores deixam o rótulo "RESUMO" ou "ABSTRACT" no começo do texto do resumo.
// Remove só o rótulo em maiúsculas, ou escrito normal mas seguido de pontuação ("Resumo: ...").
// "Abstract Expressionism was..." e "Resumo dos resultados..." ficam como estão.
const UPPER = /^\s*(?:RESUMO|ABSTRACT|RESUMEN|RÉSUMÉ)(?=[\s:.\-–—]|$)\s*[:.\-–—]?\s*/;
const TITLE = /^\s*(?:Resumo|Abstract|Resumen|Résumé)\s*[:.\-–—]\s*/;

export function stripAbstractLabel(text) {
  if (typeof text !== "string") return text;
  let out = text.replace(UPPER, "");
  if (out === text) out = text.replace(TITLE, "");
  out = out.trim();
  return out.length > 0 ? out : null;
}

export default stripAbstractLabel;
