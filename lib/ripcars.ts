// The ONE place that talks to the Rip Cars Partner API.
//
// Every call carries your secret key in `x-api-key`. The key is read from the
// server's environment and never leaves this process: the browser calls this
// app's own /api/* routes, which call this helper. Rip Cars enforces that too —
// a browser on another site cannot send `x-api-key` to the API at all — so a
// key in client code would not even work, it would only leak.
//
// `import "server-only"` turns an accidental import from a client component
// into a build error rather than a key in your JavaScript bundle.

import "server-only";

/** The sandbox: real mainnet USDC at 1/100 of the price. Live is https://api.ripcars.com. */
export const SANDBOX_URL = "https://api-sandbox.ripcars.com";
export const LIVE_URL = "https://api.ripcars.com";

/** How long one call may take. POST /v1/packs/open waits up to ~25 s for the payment to confirm. */
const TIMEOUT_MS = 60_000;

/** A refusal, from the API ({ detail, code }) or from reaching it. `detail` is written to be shown to people. */
export class RipcarsError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly code?: string,
    /** Seconds, when the API sent Retry-After (429). */
    readonly retryAfter?: string,
  ) {
    super(detail);
    this.name = "RipcarsError";
  }
}

function config(): { key: string; base: string } {
  const key = process.env.RIPCARS_API_KEY?.trim();
  if (!key) {
    throw new RipcarsError(500, "RIPCARS_API_KEY is not set: copy .env.example to .env.local, add your key and restart", "NO_API_KEY");
  }
  const base = (process.env.RIPCARS_API_URL?.trim() || SANDBOX_URL).replace(/\/+$/, "");
  return { key, base };
}

/** What this server is set up for, for the page's banner. Never the key itself. */
export function apiInfo(): { configured: boolean; mode: "sandbox" | "live" | "custom"; mismatch: boolean } {
  const key = process.env.RIPCARS_API_KEY?.trim() ?? "";
  const base = (process.env.RIPCARS_API_URL?.trim() || SANDBOX_URL).replace(/\/+$/, "");
  const mode = base === SANDBOX_URL ? "sandbox" : base === LIVE_URL ? "live" : "custom";
  // The environment is in the key: a live key on the sandbox (or the reverse) is refused with WRONG_ENV.
  const mismatch = (mode === "sandbox" && key.startsWith("rc_live_")) || (mode === "live" && key.startsWith("rc_test_"));
  return { configured: key !== "", mode, mismatch };
}

interface CallOptions {
  method?: "GET" | "POST";
  /** Sent as JSON. */
  body?: unknown;
  /** Query parameters; empty values are left out. */
  query?: Record<string, string | number | undefined | null>;
  headers?: Record<string, string>;
  /** Abort with the caller (a closed browser tab). */
  signal?: AbortSignal;
  /** Off for the event stream, which stays open. */
  timeout?: boolean;
}

/** An answer that is not 2xx, as a RipcarsError carrying the API's own `detail` and `code`. */
async function refusal(res: Response): Promise<RipcarsError> {
  const text = await res.text().catch(() => "");
  let detail = `the Rip Cars API answered ${res.status}`;
  let code: string | undefined;
  try {
    const body = JSON.parse(text) as { detail?: unknown; code?: unknown };
    if (typeof body.detail === "string" && body.detail) detail = body.detail;
    if (typeof body.code === "string") code = body.code;
  } catch {
    /* not JSON (a proxy's error page): keep the status line */
  }
  return new RipcarsError(res.status, detail, code, res.headers.get("retry-after") ?? undefined);
}

/** Make the call; resolve with the raw 2xx Response, or throw a RipcarsError. */
async function call(path: string, opts: CallOptions = {}): Promise<Response> {
  const { key, base } = config();
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const search = qs.toString();
  const url = `${base}${path}${search ? `?${search}` : ""}`;

  const signals = [opts.signal, opts.timeout === false ? undefined : AbortSignal.timeout(TIMEOUT_MS)].filter((s): s is AbortSignal => !!s);
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      headers: {
        "x-api-key": key,
        accept: "application/json",
        ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
        ...opts.headers,
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: signals.length ? AbortSignal.any(signals) : undefined,
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = (e as Error)?.name === "TimeoutError";
    throw new RipcarsError(
      timedOut ? 504 : 502,
      timedOut ? "the Rip Cars API took too long to answer: try again" : `could not reach the Rip Cars API at ${base}`,
      timedOut ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNREACHABLE",
    );
  }
  if (!res.ok) throw await refusal(res);
  return res;
}

/**
 * Call the API and return its JSON. Throws a RipcarsError for anything that is
 * not a 2xx — including the ones a client acts on, like 503 PAYMENT_PENDING
 * ("not confirmed yet, ask again") and 410 PAYMENT_EXPIRED ("nothing charged").
 */
export async function ripcars<T>(path: string, opts: CallOptions = {}): Promise<T> {
  const res = await call(path, opts);
  try {
    return (await res.json()) as T;
  } catch {
    throw new RipcarsError(502, "the Rip Cars API answered with something that is not JSON", "UPSTREAM_BAD_JSON");
  }
}

/** Open an event stream (text/event-stream) and return the raw Response to pipe on. */
export function ripcarsStream(path: string, opts: { signal?: AbortSignal; lastEventId?: string | null } = {}): Promise<Response> {
  return call(path, {
    signal: opts.signal,
    timeout: false,
    headers: { accept: "text/event-stream", ...(opts.lastEventId ? { "last-event-id": opts.lastEventId } : {}) },
  });
}

const NO_STORE = { "cache-control": "no-store" };

/** Any failure as the JSON the browser reads: `{ detail, code }`, with the API's status. Never a stack trace. */
export function errorResponse(e: unknown): Response {
  if (e instanceof RipcarsError) {
    return Response.json(
      { detail: e.detail, ...(e.code ? { code: e.code } : {}) },
      { status: e.status, headers: { ...NO_STORE, ...(e.retryAfter ? { "retry-after": e.retryAfter } : {}) } },
    );
  }
  console.error("[ripcars]", e);
  return Response.json({ detail: "something went wrong on this server" }, { status: 500, headers: NO_STORE });
}

/** A route handler's whole job, most of the time: call the API, hand its answer (or refusal) to the browser. */
export async function forward(path: string, opts: CallOptions = {}): Promise<Response> {
  try {
    return Response.json(await ripcars<unknown>(path, opts), { headers: NO_STORE });
  } catch (e) {
    return errorResponse(e);
  }
}
