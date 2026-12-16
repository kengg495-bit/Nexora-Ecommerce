// Money helpers. The database stores whole centavos (bigint); PHP 599.00 = 59900.
// Parsing works on the text, never through floating point, so "0.1 + 0.2" problems cannot happen.

const peso = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pesoWhole = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });

/** 1234567 -> "₱12,345.67"; negative -> "−₱12,345.67". */
export function formatPeso(centavos: number | bigint | null | undefined, opts: { whole?: boolean } = {}) {
  const c = Number(centavos ?? 0);
  const sign = c < 0 ? "−" : "";
  const abs = Math.abs(c) / 100;
  return `${sign}₱${opts.whole ? pesoWhole.format(Math.round(abs)) : peso.format(abs)}`;
}

/** Short form for chart labels: 1250000 -> "₱12.5k". */
export function formatPesoShort(centavos: number) {
  const v = centavos / 100;
  const sign = v < 0 ? "−" : "";
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${sign}₱${(a / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (a >= 1_000) return `${sign}₱${(a / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${sign}₱${Math.round(a)}`;
}

/** basis points -> "12.5%". */
export function formatBps(bps: number | null | undefined) {
  if (bps === null || bps === undefined) return "—";
  return `${(bps / 100).toFixed(1).replace(/\.0$/, "")}%`;
}

/**
 * Text from a spreadsheet -> centavos, or null when the cell is empty.
 * Accepts "₱1,299.50", "PHP 1299", "1,299", "-50", "(50)" (accounting negative).
 * Throws on anything else so the row can be reported. Rounds a third decimal half away from zero.
 */
export function parseMoney(input: unknown): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) throw new Error(`not an amount: ${input}`);
    return parseMoney(input.toFixed(4));
  }
  let s = String(input).trim();
  if (s === "" || s === "-" || s === "—") return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/php|₱|p(?=\s*\d)|\s|,/gi, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  }
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`not an amount: "${String(input).trim()}"`);
  const [whole, frac = ""] = s.split(".");
  const cents = Number((frac + "000").slice(0, 2));
  const third = Number((frac + "000")[2]);
  let total = Number(whole) * 100 + cents + (third >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(total)) throw new Error(`amount too large: "${String(input).trim()}"`);
  if (negative) total = -total;
  return total;
}

/** Pesos typed in a form ("1,299.50") -> centavos. Empty -> 0. */
export function pesoInputToCentavos(input: FormDataEntryValue | null) {
  return parseMoney(typeof input === "string" ? input : "") ?? 0;
}

/** Centavos -> plain text for an input box: 129950 -> "1299.50". */
export function centavosToInput(centavos: number | null | undefined) {
  if (!centavos) return "";
  return (centavos / 100).toFixed(2);
}
