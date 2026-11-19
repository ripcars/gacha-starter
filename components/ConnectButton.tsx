"use client";

import dynamic from "next/dynamic";

// The button shows the wallets this browser has, which the server cannot know:
// it renders on the client only, or React would warn about a hydration mismatch.
const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), {
  ssr: false,
  loading: () => (
    <button className="wallet-adapter-button wallet-adapter-button-trigger" disabled>
      Select Wallet
    </button>
  ),
});

export function ConnectButton() {
  return <WalletMultiButton />;
}
