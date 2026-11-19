// POST /api/transactions/submit { transaction } → POST /v1/transactions/submit
//
// Sends a transaction Rip Cars built (a pack payment or a sell-back) once the
// wallet has signed it. The API refuses anything it did not build, so this is
// not an open relay. Sending through your own RPC would be just as good; going
// through the API means the app needs no RPC of its own for money.
import { forward } from "@/lib/ripcars";
import { badRequest, readJson } from "@/lib/validate";

export async function POST(req: Request) {
  const body = await readJson(req);
  const transaction = body?.transaction;
  if (typeof transaction !== "string" || transaction.length > 4000 || !/^[A-Za-z0-9+/]+=*$/.test(transaction)) {
    return badRequest("transaction is a base64 signed transaction");
  }
  return forward("/v1/transactions/submit", { method: "POST", body: { transaction } });
}
