"use client";

import { useState } from "react";

import { api, messageOf } from "@/lib/api";
import type { VerifyResponse } from "@/lib/types";

/**
 * Every draw is rolled by an ECVRF proof anyone can replay. This asks the API
 * to replay one, on demand (verification reads the chain, so it is not done for
 * every car shown), and links to the public page that shows the whole proof.
 */
export function VerifyLink({ drawId }: { drawId: string }) {
  const [state, setState] = useState<{ kind: "idle" } | { kind: "loading" } | { kind: "ok"; v: VerifyResponse } | { kind: "error"; message: string }>({
    kind: "idle",
  });

  if (state.kind === "ok") {
    const { v } = state;
    return (
      <a className={`verify ${v.valid ? "verify-ok" : "verify-bad"}`} href={v.verifyUrl} target="_blank" rel="noreferrer">
        {v.valid ? `✓ Fair draw${v.commitPending ? " (on-chain commit pending)" : ""}` : "✗ Did not verify"} · see the proof ↗
      </a>
    );
  }
  return (
    <span className="verify">
      <button
        type="button"
        className="link"
        disabled={state.kind === "loading"}
        onClick={async () => {
          setState({ kind: "loading" });
          try {
            setState({ kind: "ok", v: await api<VerifyResponse>(`/api/verify/${encodeURIComponent(drawId)}`) });
          } catch (e) {
            setState({ kind: "error", message: messageOf(e) });
          }
        }}
      >
        {state.kind === "loading" ? "Verifying…" : "Verify this draw"}
      </button>
      {state.kind === "error" && <span className="muted small"> {state.message}</span>}
    </span>
  );
}
