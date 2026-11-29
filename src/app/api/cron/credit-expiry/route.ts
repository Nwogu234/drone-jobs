import { NextResponse } from "next/server";
import { EXPIRY_REMINDER_DAYS, LAUNCH_OFFER_MONTHS, PRO_MONTHLY_CREDITS, addMonths } from "@/config/credits";
import { absoluteUrl } from "@/config/site";
import { addCredits, expireCredits } from "@/lib/credits";
import { creditExpiryReminderEmail, sendEmail } from "@/lib/email";
import { getServiceClient } from "@/lib/supabase";
import type { Pilot } from "@/lib/types";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Runs once a day (vercel.json). Removes job credits that expired unused and
 * emails pilots whose job credits expire in 14 or 3 days. Balances are also
 * checked for expiry whenever a pilot views them or quotes, so a missed run
 * never lets expired credits be spent. Also runs the Founders' launch deal:
 * monthly credits for months 2-4, and Pro off when the paid months end.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = getServiceClient();
  const now = Date.now();
  let expiredPilots = 0;
  let reminders = 0;

  // 1. Credits that expired in the last week.
  const { data: expiredRows } = await supabase
    .from("credit_ledger")
    .select("pilot_id")
    .not("expires_at", "is", null)
    .lte("expires_at", new Date(now).toISOString())
    .gte("expires_at", new Date(now - 7 * DAY).toISOString());
  for (const pilotId of new Set((expiredRows ?? []).map((r) => r.pilot_id as string))) {
    try {
      const state = await expireCredits(supabase, pilotId);
      if (state.expired.size > 0) expiredPilots += 1;
    } catch (error) {
      console.error("[credit-expiry] expire failed", pilotId, error);
    }
  }

  // 2. Reminders. Each grant falls in a one-day window once, so each reminder goes once.
  for (const days of EXPIRY_REMINDER_DAYS) {
    const { data: soonRows } = await supabase
      .from("credit_ledger")
      .select("id, pilot_id")
      .not("expires_at", "is", null)
      .gte("expires_at", new Date(now + days * DAY).toISOString())
      .lt("expires_at", new Date(now + (days + 1) * DAY).toISOString());
    const grantsByPilot = new Map<string, Set<string>>();
    for (const r of soonRows ?? []) {
      const set = grantsByPilot.get(r.pilot_id as string) ?? new Set<string>();
      set.add(r.id as string);
      grantsByPilot.set(r.pilot_id as string, set);
    }
    for (const [pilotId, grants] of grantsByPilot) {
      try {
        const state = await expireCredits(supabase, pilotId);
        const due = state.upcoming.filter((u) => grants.has(u.grantId));
        const credits = due.reduce((sum, u) => sum + u.credits, 0);
        if (credits <= 0) continue;
        const { data: pilot } = await supabase
          .from("pilots")
          .select("email, contact_name")
          .eq("id", pilotId)
          .maybeSingle();
        if (!pilot) continue;
        await sendEmail(
          creditExpiryReminderEmail(
            pilot as Pick<Pilot, "email" | "contact_name">,
            credits,
            due[0].expiresAt,
            days,
            absoluteUrl("/pilot/bids"),
          ),
        );
        reminders += 1;
      } catch (error) {
        console.error("[credit-expiry] reminder failed", pilotId, error);
      }
    }
  }

  // 3. Founders' launch deal.
  let launchCredits = 0;
  let proEnded = 0;
  const { data: launchRows } = await supabase
    .from("pilots")
    .select("id, pro_until, launch_offer_used_at")
    .not("pro_until", "is", null);
  for (const row of launchRows ?? []) {
    try {
      const pilotId = row.id as string;
      if (Date.parse(row.pro_until as string) <= now) {
        await supabase.from("pilots").update({ is_pro: false, pro_until: null }).eq("id", pilotId);
        proEnded += 1;
        continue;
      }
      if (!row.launch_offer_used_at) continue;
      const startedAt = row.launch_offer_used_at as string;
      for (let month = 2; month <= LAUNCH_OFFER_MONTHS; month += 1) {
        if (addMonths(startedAt, month - 1).getTime() > now) break;
        const added = await addCredits(supabase, {
          pilotId,
          delta: PRO_MONTHLY_CREDITS,
          reason: "pro_monthly",
          externalRef: `launch:${pilotId}:${startedAt.slice(0, 10)}:${month}`,
          note: `Founders' launch deal, month ${month}`,
        });
        if (added) launchCredits += 1;
      }
    } catch (error) {
      console.error("[credit-expiry] launch deal failed", row.id, error);
    }
  }

  return NextResponse.json({ expiredPilots, reminders, launchCredits, proEnded });
}
