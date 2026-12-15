/**
 * Detecção leve de idioma (sem dependências): palavras funcionais + letras e finais típicos.
 * Serve para conferir o rótulo `language` dos provedores, que costuma errar
 * em artigos com resumo em vários idiomas. Devolve null quando inconclusivo.
 */
const WORDS = {
  pt: "da do das dos na no nas nos para com uma um que nao sobre entre ao aos pelo pela pelos pelas ou como mais seu sua em os as pos estudo revisao",
  es: "el los las del en una con por y su sus al mas para sobre entre como estudio revision",
  en: "the of and in for with on to an from by at is are as its their between",
  fr: "le les des du et une dans pour avec sur par au aux",
  de: "der die das und von mit fur auf dem den im ein eine",
  it: "il lo gli della delle dei del di per con una nel nella",
};

const strip = (t) =>
  String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tokens = (t) => strip(t).split(/[^a-z]+/).filter(Boolean);
const SETS = Object.fromEntries(
  Object.entries(WORDS).map(([lang, list]) => [lang, new Set(list.split(/\s+/))]),
);

export function detectLanguage(text) {
  const raw = String(text || "").toLowerCase();
  const words = tokens(raw);
  const scores = {};
  for (const [lang, set] of Object.entries(SETS)) scores[lang] = words.filter((w) => set.has(w)).length;
  if (/[ãõ]/.test(raw)) scores.pt += 2; // reabilitação, atenção, pós-operatório
  if (/ñ|ci[oó]n\b|ciones\b/.test(raw)) scores.es += 2; // aplicación, años
  const [best, second] = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (best[1] >= 2 && best[1] > second[1]) return best[0];
  if (best[1] === 1 && second[1] === 0) return best[0];
  return null;
}

/**
 * Decide se o artigo atende ao idioma pedido.
 * Ordem: título; resumo (até 600 caracteres) se o título for inconclusivo; por fim o rótulo
 * do provedor. Para inglês, sem detecção não conta como inglês.
 */
export function matchesLanguage(article, wanted) {
  if (!wanted) return true;
  const title = String(article?.title || "");
  const detected = detectLanguage(title) || detectLanguage(String(article?.abstract || "").slice(0, 600));
  if (detected) return detected === wanted;
  // Sem evidência em inglês, o rótulo "en" dos provedores não basta (é o que mais erra).
  if (wanted === "en") return false;
  return !article?.language || article.language === wanted;
}
