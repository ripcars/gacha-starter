"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { usePackPurchase } from "@/hooks/usePackPurchase";
import { api, messageOf } from "@/lib/api";
import type { MachinesResponse } from "@/lib/types";

import { MyCars } from "./MyCars";
import { PackCard } from "./PackCard";
import { PurchaseDialog } from "./PurchaseDialog";
import { RecentPulls } from "./RecentPulls";
import { UnopenedBanner } from "./UnopenedBanner";

export function Shop() {
  const { publicKey, signTransaction } = useWallet();
  const wallet = publicKey?.toBase58() ?? null;

  // Bumped whenever money moves (a purchase opened, a sale settled): the
  // catalog, the wallet's cars and its unopened packs are read again.
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const purchase = usePackPurchase(refresh);
  const busy = purchase.state.phase !== "idle" && purchase.state.phase !== "done" && purchase.state.phase !== "error";

  const [catalog, setCatalog] = useState<MachinesResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    api<MachinesResponse>("/api/machines")
      .then((m) => {
        if (off) return;
        setCatalog(m);
        setCatalogError(null);
      })
      .catch((e) => {
        if (!off) setCatalogError(messageOf(e));
      });
    return () => {
      off = true;
    };
  }, [version]);

  const names = useMemo(() => Object.fromEntries((catalog?.machines ?? []).map((m) => [m.code, m.name])), [catalog]);
  const canSign = Boolean(wallet && signTransaction);

  return (
    <div className="layout">
      <main className="main">
        {wallet && (
          <UnopenedBanner
            wallet={wallet}
            version={version}
            names={names}
            busy={busy}
            skip={purchase.state.paymentId}
            onOpen={(p) => purchase.resume(p.txSignature, names[p.machine] ?? p.machine)}
          />
        )}

        <section>
          <div className="section-head">
            <h2>Packs</h2>
            {!wallet && <span className="muted">Connect a wallet to buy.</span>}
            {wallet && !signTransaction && <span className="muted">This wallet cannot sign transactions: try another.</span>}
          </div>
          {catalogError && <p className="notice notice-error">{catalogError}</p>}
          {!catalog && !catalogError && <p className="muted">Loading packs…</p>}
          {catalog && !catalog.enabled && <p className="notice notice-warn">The packs are closed right now.</p>}
          <div className="packs">
            {catalog?.machines.map((m) => (
              <PackCard
                key={m.code}
                machine={m}
                turboOffered={catalog.turbo}
                canBuy={canSign && !busy}
                onBuy={(quantity, turbo) => {
                  if (wallet && signTransaction) void purchase.buy({ wallet, sign: signTransaction, machine: m, quantity, turbo });
                }}
              />
            ))}
          </div>
        </section>

        {wallet && <MyCars wallet={wallet} sign={signTransaction ?? null} version={version} onSold={refresh} />}
      </main>

      <aside className="side">
        <RecentPulls names={names} />
      </aside>

      {purchase.state.phase !== "idle" && <PurchaseDialog state={purchase.state} onClose={purchase.close} />}
    </div>
  );
}
