"use client";

import { useEffect, useState } from "react";

interface JobAlertsPromptProps {
  /** Private settings link token, or a job link code: whichever page the pilot is on. */
  token?: string;
  code?: string;
  className?: string;
}

type State = "hidden" | "ask" | "working" | "on" | "blocked" | "ios-install" | "error";

const SNOOZE_KEY = "dj-alerts-snoozed-until";
const SNOOZE_DAYS = 3;

function urlBase64ToBuffer(base64: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function snoozed(): boolean {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

/**
 * Our own friendly ask before the browser's permission prompt, so the
 * browser's one-shot prompt is only shown to pilots who already said yes.
 */
export default function JobAlertsPrompt({ token, code, className = "" }: JobAlertsPromptProps) {
  const [state, setState] = useState<State>("hidden");
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    if (!publicKey || (!token && !code)) return;
    if (!("serviceWorker" in navigator)) return;
    if (isIos() && !("PushManager" in window) && !isStandalone()) {
      if (!snoozed()) setState("ios-install");
      return;
    }
    if (!("PushManager" in window) || !("Notification" in window)) return;
    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }
    // Already on for this browser: re-save quietly so it follows the pilot.
    navigator.serviceWorker.getRegistration("/sw.js").then(async (reg) => {
      const existing = await reg?.pushManager.getSubscription();
      if (existing && Notification.permission === "granted") {
        await save(existing).catch(() => undefined);
        setState("on");
      } else if (!snoozed()) {
        setState("ask");
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey, token, code]);

  async function save(subscription: PushSubscription) {
    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, code, subscription: subscription.toJSON() }),
    });
    if (!response.ok) throw new Error("save failed");
  }

  async function turnOn() {
    if (!publicKey) return;
    setState("working");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "ask");
        return;
      }
      const ready = await navigator.serviceWorker.ready;
      const subscription =
        (await ready.pushManager.getSubscription()) ??
        (await (reg.active ? reg : ready).pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToBuffer(publicKey),
        }));
      await save(subscription);
      setState("on");
    } catch {
      setState("error");
    }
  }

  function notNow() {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000));
    } catch {
      // Private browsing: just hide it for now.
    }
    setState("hidden");
  }

  if (state === "hidden") return null;

  const box = `rounded-2xl border p-4 sm:p-5 ${className}`;

  if (state === "on") {
    return (
      <div className={`${box} border-emerald-500/40 bg-emerald-500/10`} role="status">
        <p className="text-sm font-semibold text-emerald-100">Instant job alerts are on for this device.</p>
        <p className="mt-1 text-xs text-emerald-200/80">
          We&apos;ll ping you the second a job near you is posted.
        </p>
      </div>
    );
  }

  if (state === "blocked") {
    return (
      <div className={`${box} border-slate-700 bg-slate-900/80`}>
        <p className="text-sm font-semibold text-white">Job alerts are blocked in this browser</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          To get new jobs the second they&apos;re posted, allow notifications for this site in your
          browser settings, then reload this page.
        </p>
      </div>
    );
  }

  if (state === "ios-install") {
    return (
      <div className={`${box} border-amber-400/40 bg-amber-400/10`}>
        <p className="text-sm font-semibold text-white">Get new jobs on your iPhone the second they land</p>
        <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
          Tap the <strong>Share</strong> button, then <strong>Add to Home Screen</strong>. Open Drone
          Jobs from your home screen and turn on alerts there.
        </p>
        <button type="button" onClick={notNow} className="mt-3 text-xs text-amber-200 underline">
          Not now
        </button>
      </div>
    );
  }

  return (
    <div className={`${box} dj-rise border-amber-400/50 bg-slate-950/90 shadow-lg shadow-amber-500/10`}>
      <div className="flex items-start gap-3">
        <span className="relative mt-1 flex h-3 w-3 shrink-0" aria-hidden="true">
          <span className="dj-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-60" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-400" />
        </span>
        <div className="min-w-0">
          <p className="text-base font-semibold text-white">
            Get new drone jobs near you the second they&apos;re posted
          </p>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">
            Only 5 pilots can quote on each job, and the first quotes usually win. Turn on instant
            alerts so you&apos;re never late to a job on your patch.
          </p>
          {state === "error" && (
            <p role="alert" className="mt-2 text-xs text-red-300">
              That didn&apos;t work in this browser. Try again. On an iPhone or iPad, first add this page to your Home Screen (Share, then Add to Home Screen) and open it from there. On a computer or Android phone, Chrome, Edge or Firefox work best.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={turnOn} className="btn-amber !px-4 !py-2" disabled={state === "working"}>
              {state === "working" ? "Turning on..." : "Yes, alert me"}
            </button>
            <button type="button" onClick={notNow} className="btn-secondary !px-4 !py-2">
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
