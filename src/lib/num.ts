/**
 * Reads a number written in Indonesian or international style:
 * "Rp 1.234.567,89", "1,234,567.89", "1 234 567", "(500)", "1.2E+09". Anything unreadable is 0.
 */
export function parseNum(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const t = String(v ?? "").trim();
  if (!t) return 0;
  if (/^-?\d+([.,]\d+)?e[+-]?\d+$/i.test(t)) return Number(t.replace(",", ".")) || 0;
  const neg = /^\(.*\)$/.test(t) || /^[^0-9]*-\s*[0-9.,]/.test(t) || /[0-9]\s*-$/.test(t);
  const s = t.replace(/[^0-9,.]/g, "");
  const ld = s.lastIndexOf("."), lc = s.lastIndexOf(",");
  let dec = -1;
  if (ld >= 0 && lc >= 0) dec = Math.max(ld, lc); // both marks used: the last one is the decimal mark
  else if (ld >= 0 || lc >= 0) {
    const parts = s.split(ld >= 0 ? "." : ","), tail = parts[parts.length - 1]!, first = parts[0]!;
    // one kind of mark: groups of exactly three digits are thousands, anything else ends in a decimal part
    const thousands = tail.length === 3 && first.length >= 1 && first.length <= 3 && first !== "0" && parts.slice(1).every((p) => p.length === 3);
    if (!thousands) dec = Math.max(ld, lc);
  }
  const digits = (x: string) => x.replace(/[.,]/g, "");
  const n = dec >= 0 ? Number(`${digits(s.slice(0, dec)) || "0"}.${digits(s.slice(dec + 1)) || "0"}`) : Number(digits(s));
  return Number.isFinite(n) ? (neg ? -n : n) : 0;
}

/**
 * Whole number from a typed or pasted amount shown with Indonesian dots ("448.604.205").
 * A pasted decimal part ("448.604.205,00" or "448,604,205.00") is dropped instead of being glued on as extra digits.
 */
export function typedInt(s: string): number {
  const t = s.trim().replace(/,\d{1,2}$/, "").replace(/^(.*,.*)\.\d{1,2}$/, "$1");
  return Number(t.replace(/[^0-9-]/g, "")) || 0;
}
