// GET /api/pool?machine=&q=&page=&limit= → GET /v1/pool: the cars a pack can draw, paged.
import { forward } from "@/lib/ripcars";
import { badRequest, isDigits, isMachineCode } from "@/lib/validate";

export function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const machine = p.get("machine");
  const q = p.get("q");
  const page = p.get("page");
  const limit = p.get("limit");
  if (machine !== null && !isMachineCode(machine)) return badRequest("machine is not a pack code");
  if (q !== null && q.length > 100) return badRequest("q is at most 100 characters");
  if (!isDigits(page) || !isDigits(limit, 3)) return badRequest("page and limit are whole numbers");
  return forward("/v1/pool", { query: { machine, q, page, limit } });
}
