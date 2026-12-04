"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ClientSignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="tap text-sm text-slate-400 underline decoration-slate-600 underline-offset-2 hover:text-slate-200"
      onClick={async () => {
        setBusy(true);
        await fetch("/api/account/logout", { method: "POST" }).catch(() => null);
        router.replace("/account");
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
