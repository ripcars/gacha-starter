// POST /api/webhooks/ripcars: where Rip Cars POSTs your events, if you asked for a webhook.
//
// Each delivery is one event as JSON — { id, type, createdAt, livemode, data } —
// with three headers:
//   ripcars-signature:  t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
//   ripcars-event-id:   the event's id; deliveries can repeat, so dedupe on it
//   ripcars-event-type: pack.opened | buyback.settled | webhook.test
//
// Checking the signature is what tells you the POST came from Rip Cars and not
// from anyone who found this URL. Three rules make the check sound:
//   1. HMAC the RAW body, byte for byte: re-serialising parsed JSON can change it.
//   2. Compare in constant time, so the comparison leaks nothing about the secret.
//   3. Refuse an old `t`: a captured delivery cannot be replayed later.
//
// Answer 2xx within 10 s. Anything else is retried (30 s, doubling to an hour,
// for 24 hours), and every event is also on GET /v1/events if one is missed.
import { createHmac, timingSafeEqual } from "node:crypto";

const TOLERANCE_S = 5 * 60;

/** Event ids already handled. In memory, so a restart or a second instance forgets them: in production keep them in your database. */
const seen = new Set<string>();
const SEEN_MAX = 10_000;

function remember(id: string): void {
  seen.add(id);
  if (seen.size > SEEN_MAX) seen.delete(seen.values().next().value as string); // the oldest
}

/** Whether `header` is a valid signature of `body` under `secret`, at a time within the tolerance. */
function verify(secret: string, header: string | null, body: string, nowS: number): boolean {
  if (!header) return false;
  const parts = new Map(header.split(",").map((kv) => kv.trim().split("=", 2) as [string, string]));
  const t = Number(parts.get("t"));
  const v1 = parts.get("v1") ?? "";
  if (!Number.isInteger(t) || Math.abs(nowS - t) > TOLERANCE_S) return false;
  if (!/^[0-9a-f]{64}$/.test(v1)) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${body}`).digest();
  return timingSafeEqual(expected, Buffer.from(v1, "hex"));
}

export async function POST(req: Request) {
  const secret = process.env.RIPCARS_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return Response.json({ detail: "RIPCARS_WEBHOOK_SECRET is not set" }, { status: 500 });
  }
  const raw = await req.text();
  if (!verify(secret, req.headers.get("ripcars-signature"), raw, Math.floor(Date.now() / 1000))) {
    return Response.json({ detail: "bad or expired signature" }, { status: 401 });
  }

  let event: { id?: unknown; type?: unknown; createdAt?: unknown; livemode?: unknown; data?: unknown };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ detail: "not JSON" }, { status: 400 });
  }
  const id = typeof event.id === "string" ? event.id : req.headers.get("ripcars-event-id");
  if (!id) return Response.json({ detail: "no event id" }, { status: 400 });

  // A repeat (a retry after a slow answer, say): it was handled, so say yes again.
  if (seen.has(id)) return Response.json({ received: true, duplicate: true });

  // Your handling goes here: credit a quest, post to Discord, update your own
  // records. Keep it quick, or queue it and answer first.
  switch (event.type) {
    case "pack.opened":
      // data: drawId, paymentId, slot, wallet, machine, rarity, roll, car { mint, name, image, valueUsdc }, turbo, openedAt, verifyUrl
      console.log(`[ripcars] pack opened ${id}`, event.data);
      break;
    case "buyback.settled":
      // data: drawId, paymentId, mint, seller, offerUsdc, signature, source (live | turbo), settledAt
      console.log(`[ripcars] sold back ${id}`, event.data);
      break;
    default:
      console.log(`[ripcars] ${String(event.type)} ${id}`, event.data);
  }
  remember(id);
  return Response.json({ received: true });
}
