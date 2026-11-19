// POST /api/packs/open { paymentId, slot?, lastValidBlockHeight? } → POST /v1/packs/open
//
// Rolls, commits and sends the car to the wallet that paid. Safe to repeat: a
// pack opens once and asking again answers the same car. The answers a page
// acts on pass through with their status and code:
//   503 PAYMENT_PENDING  the payment is not confirmed yet: ask again in ~2 s
//   410 PAYMENT_EXPIRED  it never reached Solana: nothing was charged
// `paymentId` is ALWAYS the one /api/packs/buy gave, never what a wallet
// reports after sending (some wallets report the buyer's own signature).
import { forward } from "@/lib/ripcars";
import { badRequest, isIntIn, isSignature, readJson } from "@/lib/validate";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return badRequest("send a JSON body");
  const { paymentId, slot, lastValidBlockHeight } = body;
  if (!isSignature(paymentId)) return badRequest("paymentId is not a transaction id");
  if (slot !== undefined && !isIntIn(slot, 0, 9)) return badRequest("slot is 0 to 9");
  if (lastValidBlockHeight !== undefined && !isIntIn(lastValidBlockHeight, 1, Number.MAX_SAFE_INTEGER)) {
    return badRequest("lastValidBlockHeight is a block height");
  }
  return forward("/v1/packs/open", { method: "POST", body: { paymentId, slot, lastValidBlockHeight }, signal: req.signal });
}
