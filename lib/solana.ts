// Signing a transaction Rip Cars built. The wallet SIGNS it and hands it back;
// it does not send it. Two reasons: the app then knows the exact bytes that go
// out (and sends them through /api/transactions/submit), and the transaction is
// already signed by Rip Cars as fee payer, so the buyer needs no SOL.
import { VersionedTransaction } from "@solana/web3.js";
import { WalletError } from "@solana/wallet-adapter-base";
import type { WalletContextState } from "@solana/wallet-adapter-react";

export type SignTransaction = NonNullable<WalletContextState["signTransaction"]>;

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Have the wallet sign a base64 transaction from the API; returns it fully signed, base64. */
export async function signBase64(sign: SignTransaction, transaction: string): Promise<string> {
  const tx = VersionedTransaction.deserialize(fromBase64(transaction));
  const signed = await sign(tx);
  return toBase64(signed.serialize());
}

/**
 * What to tell the user when the wallet did not sign. Nothing was sent, so
 * nothing moved: `after` says so ("Nothing was charged.", "Nothing was sold.").
 */
export function walletMessage(e: unknown, after: string): string {
  const msg = e instanceof Error ? e.message : "";
  if (/reject|denied|declined|cancel/i.test(msg)) return `You declined in your wallet. ${after}`;
  if (e instanceof WalletError) return `Your wallet could not sign${msg ? `: ${msg}` : ""}. ${after}`;
  return `Signing failed${msg ? `: ${msg}` : ""}. ${after}`;
}
