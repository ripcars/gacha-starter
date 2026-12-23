import { ConnectButton } from "@/components/ConnectButton";
import { Shop } from "@/components/Shop";
import { apiInfo } from "@/lib/ripcars";

// Read the server's settings on each request (they can change without a rebuild).
export const dynamic = "force-dynamic";

const MODE_LABEL = { sandbox: "Sandbox · 1/100 prices", live: "Live", custom: "Custom API" } as const;

export default function Home() {
  const info = apiInfo();
  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo">RIP CARS</span>
          <span className={`badge badge-${info.mode}`}>{MODE_LABEL[info.mode]}</span>
        </div>
        <ConnectButton />
      </header>

      {!info.configured && (
        <p className="notice notice-error page-notice">
          <strong>RIPCARS_API_KEY is not set.</strong> Copy <code>.env.example</code> to <code>.env.local</code>, paste your
          sandbox key (<code>rc_test_…</code>) and restart the server.
        </p>
      )}
      {info.mismatch && (
        <p className="notice notice-warn page-notice">
          Your key is for the other environment: <code>rc_test_…</code> keys work on https://api-sandbox.ripcars.com,{" "}
          <code>rc_live_…</code> keys on https://api.ripcars.com. Set <code>RIPCARS_API_URL</code> to match.
        </p>
      )}

      <Shop />

      <footer className="footer">
        Real die-cast cars, vaulted and insured, each one an NFT; every draw provably fair. Built on the{" "}
        <a href="https://docs.ripcars.com" target="_blank" rel="noreferrer">
          Rip Cars Partner API
        </a>
        .
      </footer>
    </>
  );
}
