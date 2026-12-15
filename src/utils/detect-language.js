/**
 * Detecção leve de idioma por palavras funcionais (sem dependências).
 * Serve para conferir o rótulo `language` dos provedores, que costuma errar
 * em artigos com resumo em vários idiomas. Devolve null quando inconclusivo.
 */
const WORDS = {
  pt: "da do das dos na no nas nos para com uma um que não sobre entre ao pelo pela ou como mais seu sua em um uma os as",
  es: "el los las del en una con por y su sus al más para sobre entre como",
  en: "the of and in for with on to an from by at is are as its their between",
  fr: "le les des du et en une dans pour avec sur par au aux",
  de: "der die das und von mit für auf dem den im ein eine",
  it: "il lo gli della delle dei del e di per con una nel nella",
};

const SETS = Object.fromEntries(
  Object.entries(WORDS).map(([lang, list]) => [lang, new Set(list.split(/\s+/))]),
);

const tokens = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    .filter(Boolean);

export function detectLanguage(text) {
  const words = tokens(text);
  const scores = {};
  for (const [lang, set] of Object.entries(SETS)) {
    const own = new Set([...set].map((w) => tokens(w)[0]));
    scores[lang] = words.filter((w) => own.has(w)).length;
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  if (best[1] >= 2 && best[1] > second[1]) return best[0];
  return null;
}

/**
 * Decide se o artigo atende ao idioma pedido.
 * - idioma detectado no título (ou, se inconclusivo, no início do resumo) manda;
 * - sem detecção, vale o rótulo do provedor.
 */
export function matchesLanguage(article, wanted) {
  if (!wanted) return true;
  const detected =
    detectLanguage(article?.title) || detectLanguage(String(article?.abstract || "").slice(0, 200));
  if (detected) return detected === wanted;
  return !article?.language || article.language === wanted;
}
