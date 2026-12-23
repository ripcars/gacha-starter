"use client";

// The wallet's cars, and selling them back for USDC:
//
//   POST /api/buyback          → one swap for up to 10 cars, pre-signed by Rip Cars, + its `signature`
//   the wallet SIGNS it        → within ~30 s
//   POST /api/transactions/submit
//   POST /api/buyback/confirm  → `settled`, or not yet: ask again every 2 s
//
// A bundle is one item here and is sold by its cars (`mintsOf`), each of which
// counts towards the ten.
//
// Confirm with the `signature` the build answered, never with one a wallet
// reports. A swap that landed is settled by Rip Cars within minutes even if
// nobody confirms it, so giving up on confirming loses nothing.

import { useEffect, useState } from "react";

import { api, ApiError, messageOf, sleep, submitSigned } from "@/lib/api";
import { tierClass, usd } from "@/lib/format";
import { signBase64, walletMessage, type SignTransaction } from "@/lib/solana";
import { imageOf, mintsOf, type ConfirmResponse, type MyCar, type SellResponse } from "@/lib/types";

/** Cars per swap: the API's limit, a transaction-size fact. */
const MAX_PER_SALE = 10;
const CONFIRM_GIVE_UP_MS = 60_000;

type Sale = { phase: "idle" | "working" | "done" | "error"; message?: string };

export function MyCars(props: { wallet: string; sign: SignTransaction | null; version: number; onSold: () => void }) {
  const { wallet, version } = props;
  const [cars, setCars] = useState<MyCar[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [sale, setSale] = useState<Sale>({ phase: "idle" });

  useEffect(() => {
    let off = false;
    api<MyCar[]>(`/api/wallets/${encodeURIComponent(wallet)}/cars`)
      .then((list) => {
        if (off) return;
        setCars(list);
        setError(null);
        setPicked((prev) => prev.filter((id) => list.some((c) => c.id === id && c.buyback !== null)));
      })
      .catch((e) => {
        if (!off) setError(messageOf(e));
      });
    return () => {
      off = true;
    };
  }, [wallet, version]);

  const working = sale.phase === "working";
  const pickedCars = (cars ?? []).filter((c) => picked.includes(c.id));
  const pickedMints = pickedCars.flatMap(mintsOf);
  const total = pickedCars.reduce((s, c) => s + (c.buyback ?? 0), 0);
  const fits = (c: MyCar) => pickedMints.length + mintsOf(c).length <= MAX_PER_SALE;

  function toggle(c: MyCar) {
    setPicked((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : fits(c) ? [...prev, c.id] : prev));
  }

  async function sell() {
    const sign = props.sign;
    const mints = [...pickedMints];
    if (!sign || mints.length === 0) return;
    const n = mints.length === 1 ? "1 car" : `${mints.length} cars`;
    try {
      setSale({ phase: "working", message: "Building the sale…" });
      const built = await api<SellResponse>("/api/buyback", { method: "POST", body: { wallet, mints } });

      setSale({ phase: "working", message: `Approve selling ${n} for ${usd(built.offer)} USDC in your wallet (about 30 s).` });
      let signed: string;
      try {
        signed = await signBase64(sign, built.transaction);
      } catch (e) {
        return setSale({ phase: "error", message: walletMessage(e, "Nothing was sold.") });
      }

      setSale({ phase: "working", message: "Sending…" });
      try {
        await submitSigned(signed);
      } catch (e) {
        // Refused: never sent. No answer: it may have gone out, so confirm anyway.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
          return setSale({ phase: "error", message: `${messageOf(e)} Nothing was sold.` });
        }
      }

      setSale({ phase: "working", message: "Confirming on Solana…" });
      const began = Date.now();
      for (;;) {
        const c = await api<ConfirmResponse>("/api/buyback/confirm", { method: "POST", body: { signature: built.signature, mints } }).catch(() => null);
        if (c?.settled) {
          setSale({ phase: "done", message: `Sold ${n} for ${usd(built.offer)} USDC.` });
          break;
        }
        if (c && c.items.every((i) => i.status !== "pending")) {
          setSale({ phase: "error", message: "The sale did not go through, so nothing was sold." });
          break;
        }
        if (Date.now() - began > CONFIRM_GIVE_UP_MS) {
          setSale({ phase: "done", message: "The sale was sent and is still confirming: if it landed, it settles within a few minutes." });
          break;
        }
        await sleep(2_000);
      }
      setPicked([]);
      props.onSold();
    } catch (e) {
      setSale({ phase: "error", message: messageOf(e) });
    }
  }

  return (
    <section>
      <div className="section-head">
        <h2>My cars</h2>
        {cars && cars.length > 0 && <span className="muted">{cars.length} in this wallet</span>}
      </div>
      {error && <p className="notice notice-error">{error}</p>}
      {!cars && !error && <p className="muted">Loading your cars…</p>}
      {cars && cars.length === 0 && <p className="muted">No cars yet: open a pack.</p>}

      {cars && cars.length > 0 && (
        <>
          <ul className="garage">
            {cars.map((c) => {
              const sellable = c.buyback !== null;
              const on = picked.includes(c.id);
              return (
                <li key={c.id} className={on ? "picked" : ""}>
                  <label>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!sellable || working || (!on && !fits(c))}
                      onChange={() => toggle(c)}
                    />
                    <div className="thumb">{imageOf(c) ? <img src={imageOf(c)!} alt="" loading="lazy" /> : null}</div>
                    <div className="garage-name">
                      <span>{c.name}</span>
                      {c.split && <span className="muted small">{c.contents?.map((x) => x.name).join(", ")}</span>}
                      <span className={tierClass(c.rarity)}>{c.rarity}</span>
                    </div>
                    <div className="garage-money">
                      <span>{usd(c.fmv ?? c.price)}</span>
                      <span className="muted small">{sellable ? `sell ${usd(c.buyback)}` : "not sellable"}</span>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>

          <div className="sellbar">
            <span className="muted">
              {picked.length ? `${pickedMints.length} ${pickedMints.length === 1 ? "car" : "cars"} picked · about ${usd(total)}` : `Pick up to ${MAX_PER_SALE} cars to sell back for USDC.`}
            </span>
            <button type="button" className="primary" disabled={!props.sign || picked.length === 0 || working} onClick={sell}>
              Sell back
            </button>
          </div>
        </>
      )}
      {sale.message && (
        <p className={sale.phase === "error" ? "notice notice-error" : sale.phase === "done" ? "notice notice-ok" : "muted"}>{sale.message}</p>
      )}
    </section>
  );
}
