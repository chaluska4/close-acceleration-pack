// Finance formatting helpers. These mirror the conventions already
// established in the Python backend (close_pack/variance.py format_k,
// close_pack/kpi.py _format_value) so a number reads identically here and
// in the Excel deliverables — never reformatted to a different convention
// just because it's now on a web page.

/** 83268 -> "$83K"; -58521 -> "-$59K"; 476 -> "$476" (amounts under $1,000
 * fall back to whole dollars rather than misleadingly rounding to "$0K"). */
export function formatCurrencyK(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "N/M";
  const magnitude = Math.abs(amount);
  const sign = amount < 0 && magnitude >= 0.5 ? "-" : "";
  if (magnitude < 1_000) {
    return `${sign}$${magnitude.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
  return `${sign}$${(magnitude / 1000).toLocaleString("en-US", { maximumFractionDigits: 0 })}K`;
}

/** Amounts within half a cent of zero are zero (floating-point residue). */
const HALF_CENT = 0.005;

function withCents(magnitude: number): string {
  return magnitude.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Whole dollars with separators, e.g. 775349.93 -> "$775,350", -58521.26 ->
 * "-$58,521". A rounded zero never shows a minus sign, and an amount that is
 * not zero but would round to "$0" keeps its cents ("-$0.40") so a real
 * difference never disappears. */
export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "N/M";
  const magnitude = Math.abs(amount);
  if (magnitude < HALF_CENT) return "$0";
  const sign = amount < 0 ? "-" : "";
  if (magnitude < 0.5) return `${sign}$${withCents(magnitude)}`;
  return `${sign}$${Math.round(magnitude).toLocaleString("en-US")}`;
}

/** Whole dollars with an explicit sign for a change: "+$1,000", "-$83,268", "$0". */
export function formatSignedCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "N/M";
  const text = formatCurrency(amount);
  if (text === "$0") return text;
  return amount > 0 ? `+${text}` : text;
}

/** Cents-exact reconciliation difference: "$0.00" for zero, negative zero or
 * floating-point residue under half a cent; otherwise the signed amount in
 * cents ("-$0.01", "$12.50"). Never hides a real nonzero difference. */
export function formatDifference(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "N/M";
  const magnitude = Math.abs(amount);
  if (magnitude < HALF_CENT) return "$0.00";
  return `${amount < 0 ? "-" : ""}$${withCents(magnitude)}`;
}

/** True when a floating-point difference is zero to the cent. */
export function isZeroToTheCent(amount: number | null | undefined): boolean {
  return amount !== null && amount !== undefined && !Number.isNaN(amount) && Math.abs(amount) < HALF_CENT;
}

/** 0.4209 -> "42.1%". */
export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/M";
  return `${(value * 100).toFixed(decimals)}%`;
}

/** 0.0829 -> "+8.3%"; -0.0202 -> "-2.0%" — always signed, for variance/trend display. */
export function formatSignedPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/M";
  const pct = value * 100;
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${pct.toFixed(decimals)}%`;
}

/** Percentage-point delta, e.g. 0.0208 -> "+2.1 pts". Used for MoM moves on
 * margin/ratio KPIs, where a relative-percent-of-a-percent is confusing. */
export function formatPpoints(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/M";
  const pts = value * 100;
  const sign = pts >= 0 ? "+" : "";
  return `${sign}${pts.toFixed(decimals)} pts`;
}

/** Signed dollar amount at $K scale, e.g. -83268 -> "-$83K", 27549 -> "+$28K".
 * Used only for compact chart axes; tables and headlines use whole dollars. */
export function formatSignedCurrencyK(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "N/M";
  const formatted = formatCurrencyK(Math.abs(amount));
  if (Math.abs(amount) < 0.5) return formatted;
  return amount > 0 ? `+${formatted}` : `-${formatted}`;
}

/** 0.0241 absolute gap between two ratios -> "+241 bps". */
export function formatBps(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/M";
  const bps = value * 10_000;
  const sign = bps >= 0 ? "+" : "";
  return `${sign}${bps.toFixed(0)} bps`;
}

export function formatMonthShort(monthLabel: string): string {
  // "December 2025" -> "Dec"
  return monthLabel.split(" ")[0]?.slice(0, 3) ?? monthLabel;
}


/** "2026-12-12T18:53:00+00:00" -> "December 12, 2026, 6:53 PM UTC". */
export function formatGeneratedAt(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
}

/** An exact decimal string from the engine ("-58521.26") -> "-$58,521.26".
 * Works on the string, so cents are never rounded by floating point. */
export function formatExactDollars(decimal: string): string {
  const m = /^(-?)(\d+)\.(\d{2})$/.exec(decimal);
  if (!m) return decimal;
  const [, sign, whole, cents] = m;
  const isZero = BigInt(whole) === 0n && cents === "00";
  return `${isZero ? "" : sign}$${BigInt(whole).toLocaleString("en-US")}.${cents}`;
}

/** An exact decimal string -> whole dollars, rounding half away from zero
 * ("-58521.26" -> "-$58,521"). Keeps the cents when the amount is nonzero
 * but under 50 cents, so it never reads as "$0". */
export function formatExactWholeDollars(decimal: string): string {
  const m = /^(-?)(\d+)\.(\d{2})$/.exec(decimal);
  if (!m) return decimal;
  const [, sign, whole, cents] = m;
  const totalCents = BigInt(whole) * 100n + BigInt(cents);
  if (totalCents === 0n) return "$0";
  if (totalCents < 50n) return formatExactDollars(decimal);
  const dollars = (totalCents + 50n) / 100n;
  return `${sign}$${dollars.toLocaleString("en-US")}`;
}

/** Difference of two exact decimal strings, as an exact decimal string. */
export function diffExact(a: string, b: string): string {
  const toCents = (s: string) => BigInt(s.replace(".", ""));
  const d = toCents(a) - toCents(b);
  const neg = d < 0n;
  const abs = (neg ? -d : d).toString().padStart(3, "0");
  return `${neg ? "-" : ""}${abs.slice(0, -2)}.${abs.slice(-2)}`;
}
