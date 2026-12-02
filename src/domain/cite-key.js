const fold = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** 1 -> a, 26 -> z, 27 -> aa */
const letters = (n) => {
  let s = "";
  while (n > 0) {
    n--;
    s = String.fromCharCode(97 + (n % 26)) + s;
    n = Math.floor(n / 26);
  }
  return s;
};

/** sobrenome sem acento + ano (sd = sem data). Sem autor, usa a 1ª palavra do título. */
export function baseCiteKey({ firstAuthor, year, title }) {
  const name = fold(firstAuthor) || fold(String(title ?? "").split(/\s+/)[0]) || "obra";
  return `${name.slice(0, 20)}${year ?? "sd"}`;
}

export function uniqueCiteKey(base, used) {
  if (!used.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = base + letters(i);
    if (!used.has(candidate)) return candidate;
  }
}