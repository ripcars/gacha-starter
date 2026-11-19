// POST /api/packs/buy { wallet, machine, quantity?, turbo? } → POST /v1/packs/buy
//
// Answers the USDC payment as a base64 transaction that Rip Cars already signed
// as fee payer (the buyer needs no SOL), plus the `paymentId` that opens the
// packs. The browser has the wallet SIGN it — not send it — and hands it back
// to /api/transactions/submit within about 30 seconds.
import { forward } from "@/lib/ripcars";
import { badRequest, isAddress, isIntIn, isMachineCode, readJson } from "@/lib/validate";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return badRequest("send a JSON body");
  const { wallet, machine, quantity, turbo } = body;
  if (!isAddress(wallet)) return badRequest("wallet is not a Solana address");
  if (!isMachineCode(machine)) return badRequest("machine is not a pack code");
  if (quantity !== undefined && !isIntIn(quantity, 1, 10)) return badRequest("quantity is 1 to 10");
  if (turbo !== undefined && typeof turbo !== "boolean") return badRequest("turbo is true or false");
  return forward("/v1/packs/buy", { method: "POST", body: { wallet, machine, quantity, turbo } });
}
