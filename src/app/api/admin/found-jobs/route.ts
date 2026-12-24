import { NextResponse } from "next/server";
import { hasContactDetails } from "@/lib/activity";
import { requireAdmin } from "@/lib/admin-auth";
import {
  CLAIMED_ONLY,
  JOB_STATUSES,
  MATCH_STATUSES,
  TRACKS,
  type Track,
  findPlace,
  loadCandidates,
  toFoundJob,
} from "@/lib/found-jobs";
import { getMarket } from "@/config/markets";
import { getOtherCountry } from "@/config/countries";
import { haversineKm } from "@/lib/geo";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** Add and correct found jobs and vacancies, record a yes, and match pilots. Nothing here publishes a job. */
export async function POST(request: Request) {
  if (!(await requireAdmin("foundJobs"))) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const text = (key: string, max = 200) => {
    const value = form?.get(key);
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  };
  const track: Track = text("track") === "full_time" ? "full_time" : "one_off";
  const t = TRACKS[track];
  const back = (result: string, anchor = "") =>
    NextResponse.redirect(new URL(`/admin/found-jobs?track=${track}&${result}${anchor ? `#${anchor}` : ""}`, request.url), 303);
  const action = text("action");
  const leadId = text("lead_id", 40).toUpperCase();
  const supabase = getServiceClient();

  const country = text("country", 2).toLowerCase();
  const countryOk = !country || Boolean(getMarket(country) ?? getOtherCountry(country));

  try {
    if (!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(leadId)) return back("error=lead", "add");

    if (action === "add" || action === "edit") {
      const anchor = action === "add" ? "add" : leadId;
      const who = text("who", 120);
      const what = text("what", 1000);
      const place = text("place", 160);
      const postedOn = text("posted_on", 10);
      const postUrl = text("post_url", 1000);
      if (!who || !what) return back("error=fields", anchor);
      if (!countryOk) return back("error=country", anchor);
      if (postUrl && !/^https?:\/\//i.test(postUrl)) return back("error=link", anchor);
      if (postedOn && !/^\d{4}-\d{2}-\d{2}$/.test(postedOn)) return back("error=fields", anchor);
      // Phone numbers and emails stay in the original post, not in our copy.
      if ([who, what, text("extra", 500), text("pay")].some(hasContactDetails)) return back("error=contact", anchor);

      const row: Record<string, unknown> = {
        [t.who]: who,
        [t.what]: what,
        platform: text("platform", 40) || "Other",
        place: place || null,
        country: country || null,
        posted_on: postedOn || null,
        pay: text("pay") || null,
        post_url: postUrl || null,
        [track === "one_off" ? "timing" : "requirements"]: text("extra", 500) || null,
      };
      if (action === "add") {
        // One lead, one record: the same number must not sit in both lists.
        const other = TRACKS[track === "one_off" ? "full_time" : "one_off"].table;
        const { data: clash, error: clashError } = await supabase.from(other).select("lead_id").eq("lead_id", leadId).maybeSingle();
        if (clashError) throw new Error(clashError.message);
        if (clash) return back("error=exists", "add");
        const point = await findPlace(place, country);
        const { error } = await supabase
          .from(t.table)
          .insert({ lead_id: leadId, ...row, latitude: point?.latitude ?? null, longitude: point?.longitude ?? null });
        if (error) {
          if (error.code === "23505") return back("error=exists", "add");
          throw new Error(error.message);
        }
        return back(point ? "done=added" : "done=added-no-map", leadId);
      }
      const { data: old, error: oldError } = await supabase.from(t.table).select("place, country").eq("lead_id", leadId).maybeSingle();
      if (oldError) throw new Error(oldError.message);
      if (!old) return back("error=missing");
      if ((old.place ?? "") !== place || (old.country ?? "") !== country) {
        const point = await findPlace(place, country);
        row.latitude = point?.latitude ?? null;
        row.longitude = point?.longitude ?? null;
      }
      const { error } = await supabase.from(t.table).update(row).eq("lead_id", leadId);
      if (error) throw new Error(error.message);
      return back(row.latitude === null ? "done=saved-no-map" : "done=saved", leadId);
    }

    if (action === "status") {
      const status = text("status", 40);
      const proof = text("proof", 1000);
      if (!(status in JOB_STATUSES[track])) return back("error=fields", leadId);
      if (status === t.yes && proof.length < 10) return back("error=proof", leadId);
      const { data, error } = await supabase
        .from(t.table)
        .update({ status, ...(status === t.yes ? { [t.proof]: proof, [t.yesAt]: new Date().toISOString() } : {}) })
        .eq("lead_id", leadId)
        .select("lead_id");
      if (error) throw new Error(error.message);
      return back(data.length > 0 ? "done=status" : "error=missing", leadId);
    }

    if (action === "match") {
      const [kind, id] = text("candidate", 60).split(":");
      const status = text("status", 40);
      if ((kind !== "pilot" && kind !== "prospect") || !UUID.test(id ?? "") || !(status in MATCH_STATUSES)) {
        return back("error=fields", leadId);
      }
      if (kind === "prospect" && CLAIMED_ONLY.includes(status)) return back("error=claimed", leadId);
      const column = kind === "pilot" ? "pilot_id" : "prospect_id";
      const { data: job, error: jobError } = await supabase.from(t.table).select("*").eq("lead_id", leadId).maybeSingle();
      if (jobError) throw new Error(jobError.message);
      if (!job) return back("error=missing");
      const found = toFoundJob(track, job);
      // A profile goes to the poster only after they said yes.
      if (status === "sent" && found.status !== t.yes) return back("error=poster-first", leadId);
      const { data: existing, error: existingError } = await supabase
        .from("job_matches")
        .select("id")
        .eq("track", track)
        .eq("lead_id", leadId)
        .eq(column, id)
        .maybeSingle();
      if (existingError) throw new Error(existingError.message);
      if (existing) {
        const { error } = await supabase
          .from("job_matches")
          .update({ status, updated_at: new Date().toISOString() })
          .eq("id", existing.id);
        if (error) throw new Error(error.message);
        return back("done=match", leadId);
      }
      const candidate = (await loadCandidates(supabase)).find((c) => c.kind === kind && c.id === id);
      if (!candidate) return back("error=pilot", leadId);
      const distance =
        found.latitude !== null && found.longitude !== null
          ? Math.round(haversineKm({ latitude: found.latitude, longitude: found.longitude }, candidate))
          : null;
      const { error } = await supabase
        .from("job_matches")
        .insert({ track, lead_id: leadId, [column]: id, distance_km: distance, status });
      if (error) throw new Error(error.message);
      return back("done=match", leadId);
    }

    if (action === "pilot_place") {
      const place = text("place", 120);
      if (!place || !country || !countryOk) return back("error=country", "pilot-place");
      const point = await findPlace(place, country);
      if (!point) return back("error=place", "pilot-place");
      const { data, error } = await supabase
        .from("prospects")
        .update({ city: place, country_code: country, ...point, updated_at: new Date().toISOString() })
        .contains("lead_ids", [leadId])
        .is("claimed_pilot_id", null)
        .select("id");
      if (error) throw new Error(error.message);
      return back(data.length > 0 ? "done=pilot-place" : "error=pilot", "pilot-place");
    }
    return back("error=fields");
  } catch (error) {
    console.error("[found-jobs] not saved", error);
    return back("error=save");
  }
}
