// GET /api/pulls/stream → GET /v1/pulls/stream, as Server-Sent Events.
//
// The browser cannot open the API's stream itself (it would need your key), so
// this route opens it with the key and pipes the bytes through UNCHANGED:
// `event: pack.opened | buyback.settled | ready`, `data:` the event as JSON,
// `id:` a cursor. When the connection drops, EventSource reconnects here with
// `Last-Event-ID`, which is passed on, and the API replays what was missed.
//
// Hosts that cap how long a request may run (serverless functions) simply end
// the stream at that limit; the reconnect makes that harmless.
import { errorResponse, ripcarsStream } from "@/lib/ripcars";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const upstream = await ripcarsStream("/v1/pulls/stream", {
      signal: req.signal, // the tab closed: close the upstream connection too
      lastEventId: req.headers.get("last-event-id"),
    });
    return new Response(upstream.body, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        // no-transform keeps a compressing server or proxy from buffering the
        // stream; X-Accel-Buffering does the same for nginx.
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      },
    });
  } catch (e) {
    // A JSON error, not a stream: EventSource gives up on it, and the page
    // tries again a little later.
    return errorResponse(e);
  }
}
