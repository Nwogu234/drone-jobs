import { NextResponse } from "next/server";
import { DISPUTE_RULES } from "@/config/disputes";
import { serviceName, briefReference } from "@/lib/brief-text";
import { caseUrl, grantAccess, newReference, referencePrefix } from "@/lib/disputes";
import { disputeEmail, sendEmails } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { JobBrief, Pilot } from "@/lib/types";
import { cleanString, isEmail } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SENT = {
  ok: true,
  message:
    "If those details match a job, we have emailed you a private link to the Dispute Lab. It can take a few minutes. Nothing after 10 minutes? Check the job reference, the pilot or client name as it appears on the job, and use the same email address you used for the job.",
};

/**
 * Which of these pilots have a recorded link to the job: matched to it,
 * quoted on it, given it as a paid or free job, or invited to it by job rescue.
 */
async function linkedPilotIds(supabase: SupabaseClient, brief: JobBrief, pilotIds: string[]): Promise<Set<string>> {
  const linked = new Set<string>();
  if (pilotIds.length === 0) return linked;
  for (const id of pilotIds) {
    if (brief.matched_pilot_ids?.includes(id)) linked.add(id);
    if ((brief as JobBrief & { credit_job_pilot_id?: string | null }).credit_job_pilot_id === id) linked.add(id);
  }
  const [bids, rescues] = await Promise.all([
    supabase.from("bids").select("pilot_id").eq("brief_id", brief.id).in("pilot_id", pilotIds),
    supabase.from("job_rescues").select("claimed_pilot_id").eq("brief_id", brief.id).in("claimed_pilot_id", pilotIds),
  ]);
  for (const row of bids.data ?? []) linked.add(row.pilot_id as string);
  for (const row of rescues.data ?? []) if (row.claimed_pilot_id) linked.add(row.claimed_pilot_id as string);
  return linked;
}

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * Step 1 of a dispute: check the person is really part of the job, then email
 * them a private link. Nobody can open a case about a job without access to
 * the email address on it.
 */
export async function POST(request: Request) {
  if (!rateLimit(`dispute-start:${clientIp(request)}`, 6, 30 * 60 * 1000)) {
    return fail("Too many attempts. Try again in 30 minutes.", 429);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request.");
  if (cleanString(body.website, 200)) return NextResponse.json(SENT);

  const role = body.role === "pilot" ? "pilot" : body.role === "client" ? "client" : null;
  if (!role) return fail("Tell us whether you are the client or the pilot.");
  const email = cleanString(body.email, 254).toLowerCase();
  if (!isEmail(email)) return fail("Enter a valid email address.");
  const prefix = referencePrefix(cleanString(body.job_reference, 60));
  if (!prefix) return fail("Enter the job reference from your emails. It looks like DJ-1A2B3C4D.");
  const other = cleanString(body.other_party, 160).toLowerCase();
  if (role === "client" && other.length < 2) return fail("Enter the pilot's business name or email address.");

  try {
    const supabase = getServiceClient();
    const { data: briefs } = await supabase
      .from("job_briefs")
      .select("*")
      .gte("id", `${prefix}-0000-0000-0000-000000000000`)
      .lte("id", `${prefix}-ffff-ffff-ffff-ffffffffffff`)
      .limit(3);
    const brief = (briefs ?? [])[0] as JobBrief | undefined;
    if (!brief || (briefs ?? []).length > 1) return NextResponse.json(SENT);

    let pilot: Pilot | undefined;
    if (role === "client") {
      if (brief.client_email.toLowerCase() !== email) return NextResponse.json(SENT);
      const query = isEmail(other)
        ? supabase.from("pilots").select("*").eq("email", other)
        : supabase.from("pilots").select("*").ilike("business_name", other.replace(/[%_]/g, ""));
      const { data: pilots } = await query.limit(10);
      const list = (pilots ?? []) as Pilot[];
      // Only a pilot the job actually reached can be named.
      const linked = await linkedPilotIds(supabase, brief, list.map((p) => p.id));
      const matched = list.filter((p) => linked.has(p.id));
      pilot = matched.length === 1 ? matched[0] : undefined;
    } else {
      const { data } = await supabase.from("pilots").select("*").eq("email", email).maybeSingle();
      const candidate = (data ?? undefined) as Pilot | undefined;
      // A pilot can only raise a case about a job they were sent, quoted on or were given.
      if (candidate && (await linkedPilotIds(supabase, brief, [candidate.id])).has(candidate.id)) pilot = candidate;
    }
    if (!pilot) return NextResponse.json(SENT);

    // An open case about the same job and pilot gets a fresh link instead of a duplicate.
    const { data: existing } = await supabase
      .from("disputes")
      .select("id, claimant_role, status")
      .eq("brief_id", brief.id)
      .eq("pilot_id", pilot.id)
      .in("status", ["draft", "awaiting_response", "awaiting_info", "awaiting_review", "decided", "appealed"])
      .order("created_at", { ascending: false })
      .limit(1);

    let disputeId: string;
    let reference: string;
    let party: "claimant" | "respondent" = "claimant";
    if (existing?.length) {
      disputeId = existing[0].id as string;
      party = existing[0].claimant_role === role ? "claimant" : "respondent";
      // The other side only joins once the case has been filed.
      if (party === "respondent" && existing[0].status === "draft") return NextResponse.json(SENT);
      const { data: ref } = await supabase.from("disputes").select("reference").eq("id", disputeId).single();
      reference = ref?.reference as string;
    } else {
      reference = newReference();
      const { data: created, error } = await supabase
        .from("disputes")
        .insert({
          reference,
          brief_id: brief.id,
          pilot_id: pilot.id,
          client_email: brief.client_email.toLowerCase(),
          claimant_role: role,
          pilot_not_matched: !brief.matched_pilot_ids?.includes(pilot.id),
          category: "other",
          status: "draft",
        })
        .select("id")
        .single();
      if (error || !created) throw new Error(error?.message ?? "Could not open the case");
      disputeId = created.id as string;
    }

    const token = await grantAccess(disputeId, party, email);
    await sendEmails([
      disputeEmail(
        email,
        `Your Dispute Lab link for case ${reference}`,
        `${reference} · ${serviceName(brief.service_slug)} job ${briefReference(brief.id)}`,
        [
          existing?.length
            ? "Here is a fresh private link to your case."
            : "You asked to raise a dispute. Open the link to tell us what happened and upload your evidence: messages, invoices, payment receipts, photos and videos.",
          `Once you send it, the other side gets ${DISPUTE_RULES.responseDays} days to reply with their side and evidence. Our AI reads both sides and recommends a decision, and a member of our team checks it before it is final.`,
        ],
        { label: "Open the Dispute Lab", url: caseUrl(token) },
      ),
    ]);
    return NextResponse.json(SENT);
  } catch (error) {
    if (error instanceof ConfigError) return fail("The Dispute Lab is not set up yet.", 503);
    console.error("[disputes/start]", error);
    return fail("Something went wrong. Please try again.", 500);
  }
}
