"use client";

import { useState } from "react";

interface Props {
  token: string;
  packs: { id: string; label: string }[];
  subscription: { label: string; active: boolean } | null;
}

/** Buttons that start a Stripe checkout. The server decides the price; this only says which pack. */
export default function BuyCredits({ token, packs, subscription }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(body: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/credits/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: token, ...body }),
      });
      const data = (await response.json()) as { ok: boolean; url?: string; error?: string };
      if (data.ok && data.url) window.location.href = data.url;
      else setError(data.error ?? "Something went wrong.");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {packs.map((pack) => (
        <button key={pack.id} disabled={busy} onClick={() => start({ kind: "pack", pack: pack.id })}>
          Buy {pack.label}
        </button>
      ))}
      {subscription &&
        (subscription.active ? (
          <button disabled={busy} onClick={() => start({ kind: "portal" })}>
            Manage or cancel your subscription
          </button>
        ) : (
          <button disabled={busy} onClick={() => start({ kind: "subscription" })}>
            Subscribe to {subscription.label}
          </button>
        ))}
      {error && <p style={{ color: "#b91c1c" }}>{error}</p>}
    </div>
  );
}
