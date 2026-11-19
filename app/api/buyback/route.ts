// POST /api/buyback { wallet, mints[1..10] } → POST /v1/buyback
//
// One swap for up to ten cars: every car back to the Rip Cars vault and their
// summed offers paid to the wallet in USDC, all or nothing. Pre-signed by Rip
// Cars; the holder signs it, the page submits it, then confirms it with the
// `signature` this answers (never one a wallet reports).
import { forward } from "@/lib/ripcars";
import { badRequest, isAddress, readJson } from "@/lib/validate";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return badRequest("send a JSON body");
  const { wallet, mints } = body;
  if (!isAddress(wallet)) return badRequest("wallet is not a Solana address");
  if (!Array.isArray(mints) || mints.length < 1 || mints.length > 10 || !mints.every(isAddress)) {
    return badRequest("mints is 1 to 10 car addresses");
  }
  if (new Set(mints).size !== mints.length) return badRequest("a car is named twice");
  return forward("/v1/buyback", { method: "POST", body: { wallet, mints } });
}
