// POST /api/buyback/confirm { signature, mints } → POST /v1/buyback/confirm
//
// Checks both legs on chain and settles each car. The API answers 200 when every
// car is settled and 202 while any is pending; both bodies carry `settled`, which
// is what the page polls on. A sale that landed is settled by Rip Cars within
// minutes even if nobody confirms it.
import { forward } from "@/lib/ripcars";
import { badRequest, isAddress, isSignature, readJson } from "@/lib/validate";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return badRequest("send a JSON body");
  const { signature, mints } = body;
  if (!isSignature(signature)) return badRequest("signature is not a transaction id");
  if (!Array.isArray(mints) || mints.length < 1 || mints.length > 10 || !mints.every(isAddress)) {
    return badRequest("mints is 1 to 10 car addresses");
  }
  return forward("/v1/buyback/confirm", { method: "POST", body: { signature, mints } });
}
