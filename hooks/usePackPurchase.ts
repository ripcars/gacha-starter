"use client";

// Buying packs, start to finish:
//
//   build   POST /api/packs/buy          → the payment (Rip Cars signed it as fee payer) + paymentId
//   approve the wallet SIGNS it          → within ~30 s, or Solana drops it and nothing is paid
//   send    POST /api/transactions/submit
//   open    POST /api/packs/open         → the first car; 503 PAYMENT_PENDING = ask again in 2 s
//   follow  GET  /api/purchases/:id      → the other packs of a multi-pack purchase, as they open
//
// The `paymentId` from the build is the purchase's id from then on. Never
// replace it with what a wallet reports after sending: some wallets report the
// buyer's own signature, which opens nothing.

import { useCallback, useEffect, useRef, useState } from "react";

import { api, ApiError, messageOf, sleep } from "@/lib/api";
import { usd } from "@/lib/format";
import { signBase64, walletMessage, type SignTransaction } from "@/lib/solana";
import type { BuyResponse, DrawCar, DrawResult, Machine, Purchase, SlotStatus } from "@/lib/types";

export type Step = "building" | "signing" | "sending" | "opening";
export type Phase = "idle" | Step | "done" | "error";

export interface RevealSlot {
  slot: number;
  /** The draw's id, for /api/verify. */
  memo: string;
  status: SlotStatus;
  car: DrawCar | null;
}

export interface PurchaseState {
  phase: Phase;
  /** The last step reached: where an error happened. */
  step: Step | null;
  title: string;
  paymentId: string | null;
  /** When the built payment stops being sendable, roughly (Solana counts blocks, not seconds). */
  signBy: number | null;
  slots: RevealSlot[];
  message: string | null;
  /** On an error: whether it is certain that nothing was charged. */
  nothingCharged: boolean;
  /** Packs still opening when we stopped watching. */
  stillOpening: number;
}

const IDLE: PurchaseState = {
  phase: "idle",
  step: null,
  title: "",
  paymentId: null,
  signBy: null,
  slots: [],
  message: null,
  nothingCharged: false,
  stillOpening: 0,
};

/**
 * A payment is good for 150 blocks from its blockhash: about 30 seconds at
 * today's block times. One approved later than that never lands, and costs nothing.
 */
export const SIGN_WINDOW_MS = 30_000;
const RETRY_MS = 2_000;
const OPEN_GIVE_UP_MS = 60_000;
const FOLLOW_GIVE_UP_MS = 3 * 60_000;
const FINAL: SlotStatus[] = ["done", "refunded", "needs_review"];

type Patch = (p: Partial<PurchaseState>) => void;

export function usePackPurchase(onSettled: () => void) {
  const [state, setState] = useState<PurchaseState>(IDLE);
  // Each run gets a number; a run that is no longer the latest (closed, or
  // replaced) stops touching the screen. Its money is safe either way: a paid
  // pack nobody opens is opened for its buyer, and the banner lists it.
  const runRef = useRef(0);
  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  });

  const start = useCallback((initial: Partial<PurchaseState>) => {
    const id = ++runRef.current;
    const live = () => runRef.current === id;
    const patch: Patch = (p) => {
      if (live()) setState((s) => ({ ...s, ...p }));
    };
    setState({ ...IDLE, ...initial });
    return { live, patch };
  }, []);

  /** Open the purchase's first pack (or read its car again: opening is idempotent), then follow the rest. */
  const openAndFollow = useCallback(async (live: () => boolean, patch: Patch, paymentId: string, lastValidBlockHeight?: number, quantity?: number) => {
    patch({ phase: "opening", step: "opening", message: "Waiting for Solana to confirm your payment…" });
    const began = Date.now();
    let draw: DrawResult | null = null;
    while (!draw) {
      try {
        draw = await api<DrawResult>("/api/packs/open", { method: "POST", body: { paymentId, lastValidBlockHeight } });
      } catch (e) {
        if (!live()) return;
        if (e instanceof ApiError && e.status === 410) {
          // PAYMENT_EXPIRED: it never reached Solana. PAYMENT_REFUNDED: the money went back.
          patch({
            phase: "error",
            nothingCharged: true,
            message: e.code === "PAYMENT_EXPIRED" ? "Your payment never reached Solana before it expired. Nothing was charged: you can buy again." : messageOf(e),
          });
          return settledRef.current();
        }
        // Not confirmed yet (PAYMENT_PENDING), a moment's failure, or no answer: ask again.
        const again =
          e instanceof ApiError &&
          (e.status === 0 || e.status === 429 || e.status === 502 || e.status === 504 || (e.status === 503 && e.code !== "MACHINE_STOPPED"));
        if (!again || Date.now() - began > OPEN_GIVE_UP_MS) {
          patch({
            phase: "error",
            nothingCharged: false,
            message: `${messageOf(e)} If you paid, your pack is safe: it is opened for you within about 10 minutes, and "Unopened packs" lists it until then.`,
          });
          return settledRef.current();
        }
        await sleep(e instanceof ApiError && e.retryAfter ? e.retryAfter * 1000 : RETRY_MS);
        if (!live()) return;
      }
    }
    if (!live()) return;
    patch({ slots: [{ slot: 0, memo: draw.memo, status: "done", car: draw.car }] });

    // The other packs open in the background; their cars appear on the purchase.
    if (quantity !== 1) {
      const following = Date.now();
      for (;;) {
        const p = await api<Purchase>(`/api/purchases/${encodeURIComponent(paymentId)}`).catch(() => null);
        if (!live()) return;
        if (p) {
          const left = p.items.filter((i) => !FINAL.includes(i.status)).length;
          patch({
            slots: p.items.map((i) => ({ slot: i.slot, memo: i.memo, status: i.status, car: i.car })),
            message: left ? `Opening… ${p.done} of ${p.slots} packs open.` : null,
          });
          if (!left) break;
          if (Date.now() - following > FOLLOW_GIVE_UP_MS) {
            patch({ phase: "done", stillOpening: left, message: `${left} more ${left === 1 ? "pack is" : "packs are"} still opening: they will appear in My cars.` });
            return settledRef.current();
          }
        }
        await sleep(RETRY_MS);
        if (!live()) return;
      }
    }
    patch({ phase: "done", message: null });
    settledRef.current();
  }, []);

  /** Buy `quantity` packs of `machine` for `wallet`. */
  const buy = useCallback(
    async (args: { wallet: string; sign: SignTransaction; machine: Machine; quantity: number; turbo: boolean }) => {
      const { machine, quantity } = args;
      const { live, patch } = start({
        phase: "building",
        step: "building",
        title: quantity > 1 ? `${machine.name} × ${quantity}` : machine.name,
        message: "Building your payment…",
      });

      let built: BuyResponse;
      try {
        built = await api<BuyResponse>("/api/packs/buy", {
          method: "POST",
          body: { wallet: args.wallet, machine: machine.code, quantity, turbo: args.turbo || undefined },
        });
      } catch (e) {
        return patch({ phase: "error", nothingCharged: true, message: messageOf(e) });
      }
      if (!live()) return;

      patch({
        phase: "signing",
        step: "signing",
        paymentId: built.paymentId,
        signBy: Date.now() + SIGN_WINDOW_MS,
        message: `Approve ${usd(built.amountUsdc)} USDC in your wallet. No SOL needed: Rip Cars pays the network fee.`,
      });
      let signed: string;
      try {
        signed = await signBase64(args.sign, built.transaction);
      } catch (e) {
        return patch({ phase: "error", signBy: null, nothingCharged: true, message: walletMessage(e, "Nothing was charged.") });
      }
      // Closed while the wallet was open: it is never sent, so it costs nothing.
      if (!live()) return;

      patch({ phase: "sending", step: "sending", signBy: null, message: "Sending your payment to Solana…" });
      try {
        await api("/api/transactions/submit", { method: "POST", body: { transaction: signed } });
      } catch (e) {
        // A refusal means it was never sent. No answer at all (or a server
        // error) means it may have been: the open below finds out, and answers
        // 410 PAYMENT_EXPIRED if it never landed.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
          return patch({
            phase: "error",
            nothingCharged: true,
            message:
              e.code === "BLOCKHASH_EXPIRED"
                ? "The payment expired before it was sent: approve within about 30 seconds. Nothing was charged."
                : `${messageOf(e)} Nothing was charged.`,
          });
        }
      }
      if (!live()) return;

      await openAndFollow(live, patch, built.paymentId, built.lastValidBlockHeight, built.quantity);
    },
    [start, openAndFollow],
  );

  /** Open a paid purchase found by the "Unopened packs" banner. Safe to repeat. */
  const resume = useCallback(
    async (paymentId: string, title: string) => {
      const { live, patch } = start({ phase: "opening", step: "opening", title, paymentId });
      await openAndFollow(live, patch, paymentId);
    },
    [start, openAndFollow],
  );

  const close = useCallback(() => {
    runRef.current++;
    setState(IDLE);
  }, []);

  return { state, buy, resume, close };
}
