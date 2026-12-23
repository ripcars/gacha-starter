"use client";

import { useState } from "react";

import { pct, tierClass, usd } from "@/lib/format";
import { TIERS, type Machine } from "@/lib/types";

/** Why a pack cannot be bought right now, or null when it can. */
function unavailable(m: Machine): string | null {
  if (m.stopped) return m.stopped.reason ? `Paused: ${m.stopped.reason}` : "Switched off for now";
  if (m.soldOut || m.maxQuantity < 1) return "Sold out";
  if (m.paused) return "Paused while it is restocked";
  if (m.codesOnly) return "Opened with a code only";
  return null;
}

export function PackCard(props: {
  machine: Machine;
  turboOffered: boolean;
  canBuy: boolean;
  onBuy: (quantity: number, turbo: boolean) => void;
}) {
  const m = props.machine;
  const [wanted, setWanted] = useState(1);
  const [turbo, setTurbo] = useState(false);
  const max = Math.max(1, Math.min(10, m.maxQuantity));
  const quantity = Math.min(wanted, max); // the pack's maxQuantity can drop under a choice made earlier
  const why = unavailable(m);

  return (
    <article className="pack">
      <div className="pack-head">
        <h3>{m.name}</h3>
        {m.isNew && <span className="pill">NEW</span>}
      </div>
      <p className="blurb">{m.blurb}</p>

      <div className="price">
        {m.wasPriceUsdc !== undefined && <s className="muted">{usd(m.wasPriceUsdc)}</s>}
        <strong>{usd(m.chargeUsdc)}</strong>
        {m.chargeUsdc !== m.priceUsdc && <span className="muted small">sandbox price of {usd(m.priceUsdc)}</span>}
      </div>

      <table className="odds">
        <tbody>
          {TIERS.filter((t) => (m.odds[t] ?? 0) > 0).map((t) => {
            const band = m.bands[t];
            return (
              <tr key={t}>
                <td>
                  <span className={tierClass(t)}>{t}</span>
                </td>
                <td className="num">{pct(m.odds[t])}</td>
                <td className="num muted">{band ? `${usd(band.min)}–${usd(band.max)}` : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="muted small">
        Sell any car back for {pct(m.buybackPct)} of its value
        {m.pullsLeft !== null && !why ? ` · about ${m.pullsLeft} ${m.pullsLeft === 1 ? "pull" : "pulls"} left` : ""}
      </p>

      {why ? (
        <p className="status">{why}</p>
      ) : (
        <div className="buy">
          <div className="stepper" aria-label="How many packs">
            <button type="button" onClick={() => setWanted(Math.max(1, quantity - 1))} disabled={quantity <= 1} aria-label="One less">
              −
            </button>
            <span>{quantity}</span>
            <button type="button" onClick={() => setWanted(Math.min(max, quantity + 1))} disabled={quantity >= max} aria-label="One more">
              +
            </button>
          </div>
          {props.turboOffered && (
            <label className="turbo" title="Commons are sold back for USDC the moment they are drawn, instead of being delivered.">
              <input type="checkbox" checked={turbo} onChange={(e) => setTurbo(e.target.checked)} /> Turbo: sell Commons instantly
            </label>
          )}
          <button type="button" className="primary" disabled={!props.canBuy} onClick={() => props.onBuy(quantity, turbo)}>
            Buy {quantity > 1 ? `${quantity} packs` : "pack"} · {usd(m.chargeUsdc * quantity)}
          </button>
        </div>
      )}
    </article>
  );
}
