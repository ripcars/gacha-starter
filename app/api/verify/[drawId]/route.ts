// GET /api/verify/:drawId → GET /v1/verify/{drawId}: replays a draw's ECVRF proof.
// `drawId` is the open's `memo`; the answer's `verifyUrl` is the same check as a
// public page your users can open.
import { forward } from "@/lib/ripcars";
import { badRequest, isDrawId } from "@/lib/validate";

export async function GET(_req: Request, ctx: { params: Promise<{ drawId: string }> }) {
  const { drawId } = await ctx.params;
  if (!isDrawId(drawId)) return badRequest("not a draw id");
  return forward(`/v1/verify/${encodeURIComponent(drawId)}`);
}
