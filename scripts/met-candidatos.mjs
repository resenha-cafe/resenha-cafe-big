// Candidatas de domínio público do Met para cada pergunta (folha de contato em HTML).
// Uso: ONLY=seed-q2,seed-q3 OUT=frontend/_met-candidatos2.html node scripts/met-candidatos.mjs
import { writeFileSync } from "node:fs";

const BASES = [
  "https://collectionapi.metmuseum.org/public/collection/v1",
  "https://collectionapi.metmuseum.org/public/collection/v1.1",
];
const API = BASES[0];
const OUT = process.env.OUT || "frontend/_met-candidatos.html";
const PER_QUERY = Number(process.env.PER_QUERY || 10);
const SHOW = Number(process.env.SHOW || 6);
const DELAY = Number(process.env.DELAY || 800);
const ONLY = (process.env.ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);

const ALL = [
  { slug: "seed-q1", title: "O home office reduz produtividade?", queries: ["man writing at desk", "woman reading by window interior", "scholar in study"] },
  { slug: "seed-q2", title: "Por que pessoas competentes duvidam de si?", queries: ["self portrait", "portrait pensive woman"] },
  { slug: "seed-q3", title: "Tarifas fortalecem economias?", queries: ["harbor ships cargo", "port docks"] },
  { slug: "seed-q4", title: "A comparação destrói sonhos?", queries: ["mirror", "two women", "double portrait"] },
  { slug: "seed-q5", title: "O que faz empresas reterem talentos?", queries: ["workshop", "artisans at work", "weavers"] },
  { slug: "seed-q6", title: "IA vai mudar o primeiro emprego?", queries: ["machine", "loom", "automaton", "calculating machine"] },
  { slug: "seed-q7", title: "Por que a confiança nas instituições cai?", queries: ["courthouse", "parliament", "column facade", "assembly"] },
];
const QUESTIONS = ONLY.length ? ALL.filter((q) => ONLY.includes(q.slug)) : ALL;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Pede devagar; resposta que não é JSON (desafio do Imperva) conta como falha e tenta de novo.
async function getJson(url, tries = 6) {
  for (let i = 0; i < tries; i++) {
    await sleep(DELAY + i * 1500);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; resenha-cafe-seed/1.0)", Accept: "application/json" },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
    } catch {
      /* tenta de novo */
    }
  }
  return null;
}

async function search(term) {
  const qs = `hasImages=true&isPublicDomain=true&q=${encodeURIComponent(term)}`;
  for (const base of BASES) {
    const data = await getJson(`${base}/search?${qs}`);
    const ids = data?.objectIDs || (data?.results || data?.objects || []).map((r) => r?.objectID ?? r);
    if (ids?.length) return ids;
  }
  console.warn(`  sem resultado para '${term}'`);
  return [];
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (typeof u === "string" && u.startsWith("https://") ? u : "");

const used = new Set();
const sections = [];

for (const q of QUESTIONS) {
  const ids = [];
  for (const term of q.queries) (await search(term)).slice(0, PER_QUERY).forEach((id) => ids.push(id));
  const unique = [...new Set(ids)].filter((id) => !used.has(id));
  const objs = [];
  for (const id of unique) {
    const o = await getJson(`${API}/objects/${id}`);
    if (o && o.isPublicDomain && safeUrl(o.primaryImageSmall)) objs.push(o);
  }
  objs.sort((a, b) => Number(b.isHighlight) - Number(a.isHighlight));
  const picked = objs.slice(0, SHOW);
  picked.forEach((o) => used.add(o.objectID));
  console.log(`${q.slug}: ${picked.length} candidatas`);
  sections.push({ q, picked });
}

const html = `<!doctype html><meta charset="utf-8"><title>Candidatas Met</title>
<style>
body{font:14px/1.4 system-ui,sans-serif;margin:24px;max-width:1200px}
h2{margin:32px 0 8px;border-top:2px solid #000;padding-top:12px}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px}
figure{margin:0}img{width:100%;height:180px;object-fit:cover;background:#eee}
code{background:#ff0;padding:0 4px;font-weight:700}small{color:#555;display:block}
</style>
<h1>Candidatas do Met (domínio público)</h1>
<p>Escolha um número (objectID) por pergunta e me mande no formato <code>seed-q1=436535</code>.</p>
${sections
  .map(
    ({ q, picked }) => `<h2>${esc(q.slug)} — ${esc(q.title)}</h2><div class="g">${
      picked
        .map(
          (o) => `<figure><img src="${esc(safeUrl(o.primaryImageSmall))}" loading="lazy" alt="">
<figcaption><code>${esc(o.objectID)}</code> ${esc(o.title)}<small>${esc(o.artistDisplayName || "Autor desconhecido")} · ${esc(o.objectDate)}</small>
<small><a href="${esc(safeUrl(o.objectURL))}" target="_blank" rel="noopener">ver no Met</a></small></figcaption></figure>`,
        )
        .join("") || "<p>Nenhuma candidata.</p>"
    }</div>`,
  )
  .join("\n")}`;

writeFileSync(OUT, html);
console.log(`Gerado: ${OUT}`);
