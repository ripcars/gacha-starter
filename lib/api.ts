// The browser's side: calls THIS app's /api routes (never the Rip Cars API
// directly — that needs the key, which stays on the server).

/** A refusal: `detail` is a sentence to show, `code` the machine-readable reason (PAYMENT_PENDING, …). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly code?: string,
    /** Seconds to wait, when the server said so. */
    readonly retryAfter?: number,
  ) {
    super(detail);
    this.name = "ApiError";
  }
}

export async function api<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? "GET",
      headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    // status 0: no answer at all. What was asked may still have happened.
    throw new ApiError(0, "No answer from the server: check your connection.");
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const d = (data ?? {}) as { detail?: unknown; code?: unknown };
    throw new ApiError(
      res.status,
      typeof d.detail === "string" ? d.detail : `Request failed (${res.status}).`,
      typeof d.code === "string" ? d.code : undefined,
      Number(res.headers.get("retry-after")) || undefined,
    );
  }
  return data as T;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Send a transaction the wallet has signed. SEND_UNKNOWN means Solana gave no
 * answer: it may be on its way, so the SAME transaction is sent again (it can
 * only land once). Never build a second payment instead.
 */
export async function submitSigned(transaction: string): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await api("/api/transactions/submit", { method: "POST", body: { transaction } });
      return;
    } catch (e) {
      if (i >= 3 || !(e instanceof ApiError) || e.code !== "SEND_UNKNOWN") throw e;
      await sleep(1_500);
    }
  }
}

/** The API's details are written in lower case without a full stop ("sold out"): make one a sentence. */
function sentence(s: string): string {
  const t = s.trim();
  if (!t) return "Something went wrong.";
  return `${t[0]!.toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? "" : "."}`;
}

/** The sentence to show for any failure. */
export function messageOf(e: unknown): string {
  if (e instanceof ApiError) return sentence(e.detail);
  if (e instanceof Error && e.message) return sentence(e.message);
  return "Something went wrong.";
}
