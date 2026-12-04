import { NextResponse } from "next/server";
import { getOtherCountry } from "@/config/countries";
import { MARKET_LIST, getMarket } from "@/config/markets";
import { isServiceSlug } from "@/config/services";
import { adminNotificationEmail, pilotRegistrationEmail, sendEmails, type EmailMessage } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString, isEmail, normalizeUrl } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number, field?: string) {
  return NextResponse.json({ ok: false, error: message, field }, { status });
}

/**
 * Registers a pilot in a country outside the launch markets. Nothing is made
 * public and no jobs are sent: the row tells us where pilots are waiting.
 */
export async function POST(request: Request) {
  if (!rateLimit(`pilot-register:${clientIp(request)}`, 5, 10 * 60 * 1000)) {
    return fail("Too many requests. Please try again in a few minutes.", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request body.", 400);
  }

  // Honeypot: real visitors never fill this hidden field.
  if (cleanString(body.company_site, 200)) return NextResponse.json({ ok: true, count: 0 });

  const code = cleanString(body.country_code, 4).toLowerCase();
  if (getMarket(code) || MARKET_LIST.some((m) => m.isoCode.toLowerCase() === code)) {
    return fail("Jobs are already open in that country. Please use the main sign-up form.", 400, "country_code");
  }
  const country = getOtherCountry(code);
  if (!country) return fail("Please choose your country.", 400, "country_code");

  const businessName = cleanString(body.business_name, 120);
  if (businessName.length < 2) return fail("Please enter your business or trading name.", 400, "business_name");
  const contactName = cleanString(body.contact_name, 120);
  if (contactName.length < 2) return fail("Please enter your name.", 400, "contact_name");
  const email = cleanString(body.email, 254).toLowerCase();
  if (!isEmail(email)) return fail("Please enter a valid email address.", 400, "email");
  const city = cleanString(body.city, 100);
  if (city.length < 2) return fail("Please enter your base city.", 400, "city");

  const licenceRef = cleanString(body.licence_ref, 80);
  const rawWebsite = cleanString(body.website, 300);
  const website = rawWebsite ? normalizeUrl(rawWebsite) : "";
  if (rawWebsite && !website) return fail("Please enter a valid website link, or leave it blank.", 400, "website");

  const specialties = Array.isArray(body.specialties)
    ? Array.from(new Set(body.specialties.filter(isServiceSlug))).slice(0, 20)
    : [];
  if (specialties.length === 0) return fail("Please choose at least one service you offer.", 400, "specialties");

  const launchUpdates = body.launch_updates === true;
  const source = cleanString(body.source, 60) || null;

  try {
    const supabase = getServiceClient();
    const { error } = await supabase.from("pilot_registrations").insert({
      country_code: country.code,
      business_name: businessName,
      contact_name: contactName,
      email,
      city,
      licence_ref: licenceRef || null,
      specialties,
      website: website || null,
      launch_updates: launchUpdates,
      source,
    });
    const duplicate = error?.code === "23505";
    if (error && !duplicate) throw new Error(error.message);

    const { count } = await supabase
      .from("pilot_registrations")
      .select("id", { count: "exact", head: true })
      .eq("country_code", country.code);

    if (!duplicate) {
      const messages: EmailMessage[] = [
        pilotRegistrationEmail({ email, contact_name: contactName, business_name: businessName, countryName: country.name, launchUpdates }),
      ];
      const admin = adminNotificationEmail(`Pilot registered for ${country.name}`, [
        `${businessName} (${contactName}) in ${city}, ${country.name}.`,
        `Pilots registered for ${country.name}: ${count ?? "?"}.`,
      ]);
      if (admin) messages.push(admin);
      await sendEmails(messages).catch(() => []);
    }

    return NextResponse.json({ ok: true, alreadyRegistered: duplicate, count: count ?? null, country: country.name });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Sign-ups are not available right now. Please try again later.", 503);
    console.error("[pilot-register]", error instanceof Error ? error.message : error);
    return fail("Something went wrong. Please try again.", 500);
  }
}
