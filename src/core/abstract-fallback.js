// Se o registro escolhido não tem resumo, completa com o mais longo entre os outros providers.
const hasText = v => typeof v === "string" && v.trim().length > 0;

export function completeAbstract(best, candidates = []) {
  if (!best || hasText(best.abstract)) return best;

  let donor = null;
  for (const c of candidates) {
    if (c === best || !hasText(c?.abstract)) continue;
    if (!donor || c.abstract.length > donor.abstract.length) donor = c;
  }
  return donor ? { ...best, abstract: donor.abstract } : best;
}

export default completeAbstract;
