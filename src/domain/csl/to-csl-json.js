import { parseAuthorName } from "./author-name.js";

const TYPE_MAP = {
  "article": "article-journal",
  "journal-article": "article-journal",
  "review": "article-journal",
  "preprint": "article",
  "posted-content": "article",
  "book": "book",
  "monograph": "book",
  "edited-book": "book",
  "book-chapter": "chapter",
  "chapter": "chapter",
  "dissertation": "thesis",
  "thesis": "thesis",
  "proceedings-article": "paper-conference",
  "conference-paper": "paper-conference",
  "report": "report",
};

function mapType(type, hasJournal) {
  const key = String(type ?? "").toLowerCase();
  return TYPE_MAP[key] ?? (hasJournal ? "article-journal" : "document");
}

/** Aceita "2024-05-03", "2024-05", "2024" ou 2024 e devolve [ano, mês?, dia?]. */
function toDateParts(publicationDate) {
  if (typeof publicationDate === "number" && publicationDate >= 1000 && publicationDate <= 9999) {
    return [publicationDate];
  }
  if (typeof publicationDate !== "string") return null;

  const m = publicationDate.match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  if (!m) return null;

  const parts = [Number(m[1])];
  const month = Number(m[2]);
  if (month >= 1 && month <= 12) {
    parts.push(month);
    const day = Number(m[3]);
    if (day >= 1 && day <= 31) parts.push(day);
  }
  return parts;
}

const text = (v) => (typeof v === "string" ? v : v?.name) || null;

/** Article (entidade ou objeto plano) -> CSL-JSON. */
export function toCslJson(article) {
  const plain = typeof article?.toPlainObject === "function" ? article.toPlainObject() : article;
  const title = typeof plain?.title === "string" ? plain.title.trim() : "";
  if (!title) throw new Error("Obra sem título não pode virar referência");

  const csl = { type: mapType(plain.type, Boolean(plain.journal?.name)), title };

  const authors = (plain.authors ?? []).map((a) => parseAuthorName(a?.name)).filter(Boolean);
  if (authors.length > 0) csl.author = authors;

  const issued = toDateParts(plain.publicationDate);
  if (issued) csl.issued = { "date-parts": [issued] };

  if (plain.journal?.name) csl["container-title"] = plain.journal.name;
  const issn = plain.journal?.issn || plain.journal?.eissn;
  if (issn) csl.ISSN = issn;

  const publisher = text(plain.publisher) || plain.journal?.publisher;
  if (publisher) csl.publisher = publisher;

  if (plain.doi) csl.DOI = plain.doi;
  if (plain.url) csl.URL = plain.url;
  if (plain.language) csl.language = plain.language;

  const meta = plain.metadata ?? {};
  if (meta.volume) csl.volume = String(meta.volume);
  if (meta.issue) csl.issue = String(meta.issue);
  if (meta.pages) csl.page = String(meta.pages);

  return csl;
}