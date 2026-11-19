"use client";

// The wallet: Solana's wallet adapter, with NO wallet list. Phantom, Solflare,
// Backpack and the rest announce themselves through the Wallet Standard, and
// the adapter picks up whichever the browser has.
//
// The RPC endpoint is only here because the adapter wants one. This app never
// sends through it: payments and sales go out through /api/transactions/submit.
// Mainnet always — the sandbox is mainnet too, at 1/100 of the price.

import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import type { WalletError } from "@solana/wallet-adapter-base";
import { useCallback, type ReactNode } from "react";

const ENDPOINT = process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.mainnet-beta.solana.com";
const WALLETS: never[] = [];

export function Providers({ children }: { children: ReactNode }) {
  // A declined connection is the user's choice, not an error worth a red console.
  const onError = useCallback((e: WalletError) => console.warn(`[wallet] ${e.name}: ${e.message}`), []);
  return (
    <ConnectionProvider endpoint={ENDPOINT}>
      <WalletProvider wallets={WALLETS} autoConnect onError={onError}>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
