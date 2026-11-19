// GET /api/purchases?wallet= → GET /v1/purchases: this wallet's purchases through you with
// packs left to open (a closed tab, a lost answer). Opening them again is safe.
import { forward } from "@/lib/ripcars";
import { badRequest, isAddress } from "@/lib/validate";

export function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet");
  if (!isAddress(wallet)) return badRequest("wallet is not a Solana address");
  return forward("/v1/purchases", { query: { wallet } });
}
