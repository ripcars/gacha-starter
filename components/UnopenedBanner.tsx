"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { time } from "@/lib/format";
import type { PendingResponse } from "@/lib/types";

type Pending = PendingResponse["purchases"][number];

/**
 * Paid packs this wallet has not opened: a tab closed mid-purchase, an answer
 * lost on the way. The API lists every such payment made through your key
 * within about a minute of it landing, so nothing paid is ever stuck behind a
 * browser that forgot it. Opening one again is safe: a pack opens once.
 */
export function UnopenedBanner(props: {
  wallet: string;
  version: number;
  names: Record<string, string>;
  busy: boolean;
  /** The purchase on screen right now, which is not "unopened". */
  skip: string | null;
  onOpen: (p: Pending) => void;
}) {
  const { wallet, version } = props;
  const [list, setList] = useState<Pending[]>([]);

  useEffect(() => {
    let off = false;
    const load = () =>
      api<PendingResponse>(`/api/purchases?wallet=${encodeURIComponent(wallet)}`)
        .then((r) => {
          if (!off) setList(r.purchases);
        })
        .catch(() => {
          /* a banner, not a page: try again on the next tick */
        });
    void load();
    const timer = setInterval(load, 30_000);
    return () => {
      off = true;
      clearInterval(timer);
    };
  }, [wallet, version]);

  const shown = list.filter((p) => p.txSignature !== props.skip);
  if (shown.length === 0) return null;
  return (
    <section className="banner">
      <strong>
        You have {shown.length === 1 ? "a paid purchase" : `${shown.length} paid purchases`} with packs to open.
      </strong>
      <ul>
        {shown.map((p) => (
          <li key={p.txSignature}>
            <span>
              {props.names[p.machine] ?? p.machine} · {p.slots - p.opened} of {p.slots} to open · paid {time(p.paidAt)}
            </span>
            <button type="button" className="primary" disabled={props.busy} onClick={() => props.onOpen(p)}>
              Open
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
