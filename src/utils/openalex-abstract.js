// O OpenAlex entrega o resumo como índice invertido: { palavra: [posições] }.
// Reconstrói o texto ordenando as palavras pela posição.
// Não passa por cleanHtml: é texto puro e trechos como "p < 0,05" seriam apagados como se fossem tags.
const MAX_POSITION = 20000;

export function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== "object") return null;

  const words = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0 && pos < MAX_POSITION) words[pos] = word;
    }
  }

  const text = words.filter(w => typeof w === "string").join(" ").replace(/\s+/g, " ").trim();
  return text.length > 0 ? text : null;
}

export default reconstructAbstract;
