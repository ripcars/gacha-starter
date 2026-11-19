/** "$5", "$4.50", "$0.05", "$1,250" */
export function usd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** 0.75 → "75%", 0.005 → "0.5%" */
export function pct(fraction: number): string {
  return `${Number((fraction * 100).toFixed(2))}%`;
}

/** "14:32", in the viewer's own clock. */
export function time(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** A CSS class for a tier's colour. */
export function tierClass(tier: string | null | undefined): string {
  return `tier tier-${(tier ?? "none").toLowerCase()}`;
}
