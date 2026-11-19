// GET /api/wallets/:wallet/cars → GET /v1/wallets/{wallet}/cars: the cars a wallet holds,
// each with its sell-back offer (`buyback`, null when it cannot be sold back).
import { forward } from "@/lib/ripcars";
import { badRequest, isAddress } from "@/lib/validate";

export async function GET(_req: Request, ctx: { params: Promise<{ wallet: string }> }) {
  const { wallet } = await ctx.params;
  if (!isAddress(wallet)) return badRequest("wallet is not a Solana address");
  return forward(`/v1/wallets/${encodeURIComponent(wallet)}/cars`);
}
