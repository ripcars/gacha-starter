// GET /api/pulls?before=&limit= → GET /v1/pulls: every pack sold through your key that
// has been opened, newest first (the page's first screen of "Recent pulls"; the
// stream adds to it). Each pull names its buyer's wallet: public on chain, but
// strip it here if your page should not show it.
import { forward } from "@/lib/ripcars";
import { badRequest, isCursor, isDigits } from "@/lib/validate";

export function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const before = p.get("before");
  const limit = p.get("limit");
  if (!isCursor(before) || !isDigits(limit, 3)) return badRequest("before is a cursor from `next`, limit 1 to 200");
  return forward("/v1/pulls", { query: { before, limit } });
}
