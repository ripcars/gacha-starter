"use client";

// Every pack sold through this app, as it opens: GET /api/pulls for what
// already happened, then the live stream (/api/pulls/stream, Server-Sent
// Events) for each pack opened and each car sold back after that.
//
// A pull names its buyer's wallet. It is public on chain, but this list does
// not show it: a feed of strangers' addresses is not something to put on a page.

import { useEffect, useState } from "react";

import { api, messageOf } from "@/lib/api";
import { tierClass, time, usd } from "@/lib/format";
import type { PartnerEvent, Pull, SoldBack } from "@/lib/types";

/** A sell-back onto the pull it belongs to: on the car it names, when the pack held a bundle. */
function withSale(p: Pull, sale: SoldBack): Pull {
  if (p.drawId !== sale.drawId) return p;
  if (!p.bundle) return { ...p, soldBack: sale };
  return { ...p, bundle: { ...p.bundle, cars: p.bundle.cars.map((c) => (c.mint === sale.mint ? { ...c, soldBack: sale } : c)) } };
}

function soldLabel(p: Pull): string | null {
  if (p.turbo) return "turbo sold";
  if (!p.bundle) return p.soldBack ? "sold back" : null;
  const sold = p.bundle.cars.filter((c) => c.soldBack).length;
  return sold === 0 ? null : sold === p.bundle.cars.length ? "sold back" : `${sold} of ${p.bundle.cars.length} sold back`;
}

const KEEP = 30;
/** After the stream route answers an error (not a dropped connection), try again this much later. */
const RECONNECT_MS = 15_000;

/** New pulls into the list: one per draw, newest first, the most recent KEEP. */
function merge(list: Pull[], incoming: Pull[]): Pull[] {
  const byId = new Map(list.map((p) => [p.drawId, p]));
  for (const p of incoming) byId.set(p.drawId, { ...byId.get(p.drawId), ...p });
  return [...byId.values()].sort((a, b) => b.openedAt.localeCompare(a.openedAt)).slice(0, KEEP);
}

function parse<T>(raw: string): PartnerEvent<T> | null {
  try {
    return JSON.parse(raw) as PartnerEvent<T>;
  } catch {
    return null;
  }
}

export function RecentPulls({ names }: { names: Record<string, string> }) {
  const [pulls, setPulls] = useState<Pull[]>([]);
  const [status, setStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;

    api<{ pulls: Pull[] }>("/api/pulls?limit=20")
      .then((r) => {
        if (!off) setPulls((prev) => merge(prev, r.pulls));
      })
      .catch((e) => {
        if (!off) setError(messageOf(e));
      });

    const connect = () => {
      const es = new EventSource("/api/pulls/stream");
      source = es;
      es.addEventListener("ready", () => {
        setStatus("live");
        setError(null);
      });
      es.addEventListener("pack.opened", (m) => {
        const e = parse<Pull>((m as MessageEvent<string>).data);
        if (e) setPulls((prev) => merge(prev, [e.data]));
      });
      es.addEventListener("buyback.settled", (m) => {
        const e = parse<SoldBack>((m as MessageEvent<string>).data);
        if (e) setPulls((prev) => prev.map((p) => withSale(p, e.data)));
      });
      es.onerror = () => {
        if (off) return;
        if (es.readyState === EventSource.CLOSED) {
          // Our route answered an error instead of a stream (no key, say), and
          // EventSource does not retry that by itself.
          setStatus("offline");
          retry = setTimeout(connect, RECONNECT_MS);
        } else {
          // A dropped connection: EventSource reconnects by itself, sending
          // Last-Event-ID, and the API replays what was missed.
          setStatus("connecting");
        }
      };
    };
    connect();

    return () => {
      off = true;
      source?.close();
      clearTimeout(retry);
    };
  }, []);

  return (
    <section className="panel">
      <div className="section-head">
        <h2>Recent pulls</h2>
        <span className={`live live-${status}`}>{status === "live" ? "Live" : status === "connecting" ? "Connecting…" : "Offline"}</span>
      </div>
      {error && <p className="notice notice-error">{error}</p>}
      {pulls.length === 0 && !error && <p className="muted">No packs opened yet.</p>}
      <ul className="pulls">
        {pulls.map((p) => (
          <li key={p.drawId}>
            <div className="thumb">{p.car.image ? <img src={p.car.image} alt="" loading="lazy" /> : null}</div>
            <div className="pull-text">
              <span className="pull-name">{p.car.name ?? "A car"}</span>
              <span className="muted small">
                <span className={tierClass(p.rarity)}>{p.rarity ?? "?"}</span> {p.machine ? (names[p.machine] ?? p.machine) : ""} · {time(p.openedAt)}
              </span>
            </div>
            <div className="pull-money">
              <span>{usd(p.car.valueUsdc)}</span>
              {soldLabel(p) && <span className="muted small">{soldLabel(p)}</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
