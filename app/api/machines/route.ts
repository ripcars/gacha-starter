// GET /api/machines → GET /v1/machines: every pack, its price, odds, value bands and status.
import { forward } from "@/lib/ripcars";

// Ask on every request: stock and sold-out change with every pull. (Without
// this, `next build` would call the API once and bake the answer in.)
export const dynamic = "force-dynamic";

export function GET() {
  return forward("/v1/machines");
}
