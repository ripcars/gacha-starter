// GET /api/purchases/:paymentId → GET /v1/purchases/{paymentId}: what each pack of a
// purchase has become (done / queued / opening / unopened / refunded / needs_review).
// The page polls it while a multi-pack purchase opens.
import { forward } from "@/lib/ripcars";
import { badRequest, isSignature } from "@/lib/validate";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isSignature(id)) return badRequest("not a paymentId");
  return forward(`/v1/purchases/${encodeURIComponent(id)}`);
}
