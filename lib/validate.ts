// Cheap checks on what the browser sends, before it is forwarded.
//
// The API validates everything itself; these exist so that garbage from a page
// (or from anyone calling your /api routes) is refused here, without spending
// your key's request budget (a burst of 60, then 10 a second).

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

/** A Solana address (wallet or mint): base58, 32 to 44 characters. */
export function isAddress(v: unknown): v is string {
  return typeof v === "string" && v.length >= 32 && v.length <= 44 && BASE58.test(v);
}

/** A transaction signature, which is what a paymentId is: base58, 64 to 88 characters. */
export function isSignature(v: unknown): v is string {
  return typeof v === "string" && v.length >= 64 && v.length <= 88 && BASE58.test(v);
}

/** A pack's code, as /v1/machines lists them (`garage_20`). */
export function isMachineCode(v: unknown): v is string {
  return typeof v === "string" && /^[a-z0-9_-]{1,40}$/i.test(v);
}

/** A draw's id: the open's `memo`, `cf-<paymentId>` or `cf-<paymentId>-<n>`. */
export function isDrawId(v: unknown): v is string {
  return typeof v === "string" && v.length <= 120 && /^[A-Za-z0-9:_-]+$/.test(v);
}

export function isIntIn(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

/** A string of digits, as a query parameter carries a number. */
export function isDigits(v: string | null, maxLen = 6): boolean {
  return v === null || (v.length <= maxLen && /^\d+$/.test(v));
}

/** One cursor of /v1/pulls or the event log: opaque base64url. */
export function isCursor(v: string | null): boolean {
  return v === null || (v.length <= 400 && /^[A-Za-z0-9_-]+$/.test(v));
}

/** 400 in the same `{ detail, code }` shape the API uses, so the page reads every refusal one way. */
export function badRequest(detail: string): Response {
  return Response.json({ detail, code: "BAD_REQUEST" }, { status: 400, headers: { "cache-control": "no-store" } });
}

/** The request's JSON body as an object, or null for anything else. */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
