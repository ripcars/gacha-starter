"use client";

import { useEffect, useState } from "react";

import type { PurchaseState, RevealSlot, Step } from "@/hooks/usePackPurchase";
import { tierClass, usd } from "@/lib/format";
import { imageOf } from "@/lib/types";

import { VerifyLink } from "./VerifyLink";

const STEPS: { step: Step; label: string }[] = [
  { step: "building", label: "Build" },
  { step: "signing", label: "Approve" },
  { step: "sending", label: "Send" },
  { step: "opening", label: "Open" },
];

/** Seconds left to approve in the wallet. Approximate: Solana counts blocks, not seconds. */
function Countdown({ until }: { until: number }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [until]);
  if (left === null) return null;
  return (
    <p className={`countdown ${left <= 5 ? "countdown-late" : ""}`}>
      {left > 0
        ? `About ${left} s left to approve. After that the payment expires, and nothing is charged.`
        : "This payment has probably expired: if you approve now it will be refused, and nothing is charged."}
    </p>
  );
}

const WAITING: Record<string, string> = {
  queued: "Queued",
  opening: "Opening…",
  unopened: "Waiting",
  refunded: "Refunded",
  needs_review: "Being checked by Rip Cars",
};

function CarCard({ slot }: { slot: RevealSlot }) {
  const car = slot.car;
  if (!car) {
    return (
      <article className="car car-waiting">
        <div className="car-img">{WAITING[slot.status] ?? slot.status}</div>
        <p className="muted small">Pack {slot.slot + 1}</p>
      </article>
    );
  }
  return (
    <article className="car">
      <div className="car-img">{imageOf(car) ? <img src={imageOf(car)!} alt={car.name} loading="lazy" /> : "No picture"}</div>
      <span className={tierClass(car.rarity)}>{car.rarity}</span>
      <h4>{car.name}</h4>
      {car.split && (
        <ul className="bundle-cars muted small">
          {car.contents?.map((c) => (
            <li key={c.id}>
              {c.name} · {usd(c.fmv)}
            </li>
          ))}
        </ul>
      )}
      {(car.collectorRarity || car.series) && <p className="muted small">{[car.collectorRarity, car.series].filter(Boolean).join(" · ")}</p>}
      <dl>
        <dt>Value</dt>
        <dd>{usd(car.fmv ?? car.price)}</dd>
        {car.turbo ? (
          <>
            <dt>Turbo</dt>
            <dd>
              Sold for {usd(car.turbo.offer)} ({car.turbo.payout === "paid" ? "paid" : "paying"})
            </dd>
          </>
        ) : (
          car.buyback !== null && (
            <>
              <dt>Sell back</dt>
              <dd>{usd(car.buyback)}</dd>
            </>
          )
        )}
      </dl>
      {car.turboSkipped && <p className="muted small">Delivered instead of sold: {car.turboSkipped}</p>}
      <VerifyLink drawId={slot.memo} />
    </article>
  );
}

export function PurchaseDialog({ state, onClose }: { state: PurchaseState; onClose: () => void }) {
  // Closing while the payment is being sent would hide whether it went out.
  // Any other time it is safe: an unsent payment costs nothing, and a paid one
  // opens by itself and is listed under "Unopened packs".
  const canClose = state.phase !== "sending";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && canClose && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canClose, onClose]);

  const reached = state.phase === "done" ? STEPS.length : STEPS.findIndex((s) => s.step === state.step);
  const finished = state.phase === "done" || state.phase === "error";

  return (
    <div className="overlay" role="presentation" onClick={(e) => e.target === e.currentTarget && canClose && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={state.title}>
        <div className="dialog-head">
          <h2>{state.title}</h2>
          <button type="button" className="close" onClick={onClose} disabled={!canClose} aria-label="Close">
            ×
          </button>
        </div>

        <ol className="steps">
          {STEPS.map((s, i) => {
            const cls = i < reached ? "step-done" : i === reached ? (state.phase === "error" ? "step-failed" : "step-active") : "";
            return (
              <li key={s.step} className={cls}>
                {s.label}
              </li>
            );
          })}
        </ol>

        {state.phase === "signing" && state.signBy && <Countdown until={state.signBy} />}
        {state.message && <p className={state.phase === "error" ? (state.nothingCharged ? "notice notice-warn" : "notice notice-error") : "muted"}>{state.message}</p>}

        {state.slots.length > 0 && (
          <div className="reveal">
            {state.slots.map((s) => (
              <CarCard key={s.slot} slot={s} />
            ))}
          </div>
        )}

        {finished && (
          <div className="dialog-foot">
            <button type="button" className="primary" onClick={onClose}>
              {state.phase === "done" ? "Done" : "Close"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
