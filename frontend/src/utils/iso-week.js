/** Converte "2026-W49" no intervalo segunda a domingo (datas em UTC). */
export function isoWeekRange(week) {
  const match = /^(\d{4})-W(\d{2})$/.exec(week || "");
  if (!match) return null;
  const year = Number(match[1]);
  const weekNumber = Number(match[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4)); // 4 de janeiro está sempre na semana 1
  const weekday = jan4.getUTCDay() || 7;
  const start = new Date(jan4);
  start.setUTCDate(jan4.getUTCDate() - weekday + 1 + (weekNumber - 1) * 7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return { start, end };
}

export function formatIsoWeek(week) {
  const range = isoWeekRange(week);
  if (!range) return "";
  const fmt = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${fmt.format(range.start)} a ${fmt.format(range.end)} de ${range.end.getUTCFullYear()}`;
}
