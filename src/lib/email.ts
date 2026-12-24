import { SITE, absoluteUrl } from "@/config/site";
import { EARNED_CREDIT_EXPIRY_DAYS, JOB_CREDIT_EXPIRY_MONTHS, LAUNCH_OFFER_DAYS } from "@/config/credits";
import { JOB_CALL_WHOLE_COUNTRY } from "@/config/job-calls";
import { getMarket } from "@/config/markets";
import { urgencyLabel } from "@/config/services";
import { briefReference, briefServiceLabel, countryName, serviceName } from "@/lib/brief-text";
import type { JobBrief, Pilot, PublicBid } from "@/lib/types";
import { escapeHtml } from "@/lib/validation";
import { alertsOffUrl } from "@/lib/alert-optout";

/** RESEND_API_URL lets the test copy point at a fake mail server. Never set in production. */
const RESEND_ENDPOINT = process.env.RESEND_API_URL || "https://api.resend.com/emails";
const DEFAULT_FROM = `${SITE.name} <onboarding@resend.dev>`;

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe on job alerts. */
  headers?: Record<string, string>;
}

export interface EmailOutcome {
  to: string;
  ok: boolean;
  error?: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail(message: EmailMessage): Promise<EmailOutcome> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { to: message.to, ok: false, error: "RESEND_API_KEY is not set" };
  }
  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || DEFAULT_FROM,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.headers ? { headers: message.headers } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return { to: message.to, ok: false, error: `Resend ${response.status}: ${detail.slice(0, 200)}` };
    }
    return { to: message.to, ok: true };
  } catch (error) {
    return {
      to: message.to,
      ok: false,
      error: error instanceof Error ? error.message : "Unknown email error",
    };
  }
}

export async function sendEmails(messages: EmailMessage[]): Promise<EmailOutcome[]> {
  const outcomes = await Promise.all(messages.map((m) => sendEmail(m)));
  const failed: EmailMessage[] = [];
  outcomes.forEach((outcome, i) => {
    if (outcome.ok) return;
    console.error(`[email] failed for ${outcome.to}: ${outcome.error}`);
    if (isEmailConfigured()) failed.push(messages[i]);
  });
  // Nothing is lost if Resend is down: failed emails wait in the outbox and the
  // daily job sends them again (F13).
  if (failed.length > 0) await queueForRetry(failed, outcomes.find((o) => !o.ok)?.error ?? "");
  return outcomes;
}

async function queueForRetry(messages: EmailMessage[], error: string): Promise<void> {
  try {
    const { getServiceClient } = await import("@/lib/supabase");
    const { error: insertError } = await getServiceClient()
      .from("email_outbox")
      .insert(
        messages.map((m) => ({
          to_email: m.to,
          subject: m.subject,
          html: m.html,
          text: m.text,
          reply_to: m.replyTo ?? null,
          attempts: 1,
          last_error: error.slice(0, 500),
        })),
      );
    if (insertError) console.error("[email] could not queue for retry", insertError.message);
  } catch (queueError) {
    console.error("[email] could not queue for retry", queueError);
  }
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#0f172a;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0f172a;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="background:#0891b2;padding:18px 24px;color:#ffffff;font-size:18px;font-weight:bold;">
                ${escapeHtml(SITE.name)}
              </td>
            </tr>
            <tr>
              <td style="padding:24px;color:#0f172a;font-size:15px;line-height:1.6;">
                <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;">${escapeHtml(title)}</h1>
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px;background:#f1f5f9;color:#64748b;font-size:12px;line-height:1.5;">
                ${escapeHtml(SITE.name)} connects businesses with licensed, insured drone pilots.
                0% commission. Clients pay pilots directly.<br />
                <a href="${escapeHtml(absoluteUrl("/"))}" style="color:#0891b2;">${escapeHtml(SITE.url.replace(/^https?:\/\//, ""))}</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function row(label: string, value: string): string {
  return `<tr>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;width:140px;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${value}</td>
  </tr>`;
}

function table(rows: string[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate;margin:16px 0;">${rows.join("")}</table>`;
}

function button(label: string, url: string, color = "#0891b2"): string {
  return `<p style="margin:16px 0;">
       <a href="${escapeHtml(url)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">${escapeHtml(label)}</a>
     </p>`;
}

function multiline(value: string): string {
  return escapeHtml(value).replace(/\n/g, "<br />");
}

type BriefForEmail = Pick<
  JobBrief,
  | "country_code"
  | "client_name"
  | "client_email"
  | "client_phone"
  | "job_location_query"
  | "service_slug"
  | "urgency"
  | "project_details"
> &
  Partial<Pick<JobBrief, "id" | "custom_title">>;

/**
 * New job alert. Shows the job but not the client: the pilot opens the job
 * link and spends credits to quote, which also shows the client's details.
 */
export function pilotAlertEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name"> & { id?: string },
  info: {
    distanceKm: number;
    outsideRadius: boolean;
    jobUrl: string;
    credits: number;
    missedAutoBid: boolean;
    /** First alert: the Founders' launch deal just opened, e.g. "4 months of Pro for £29". */
    launchDeal?: string | null;
  },
): EmailMessage {
  const service = briefServiceLabel(brief);
  const launchLine = info.launchDeal
    ? `Your first job alert unlocks the Founders' launch deal: ${info.launchDeal}, paid once. It is open for the next ${LAUNCH_OFFER_DAYS} days only. Open the job to see it.`
    : "";
  const country = countryName(brief.country_code);
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const distance = `${Math.round(info.distanceKm)} km from your base`;
  const subject = `New job: ${service} in ${brief.job_location_query}`;
  // Every alert can be switched off in one click (Manus 49).
  const stopUrl = pilot.id ? alertsOffUrl(pilot.id) : null;

  const rows = [
    ...(brief.id ? [row("Job reference", escapeHtml(briefReference(brief.id)))] : []),
    row("Service", escapeHtml(service)),
    row("Location", `${escapeHtml(brief.job_location_query)}, ${escapeHtml(country)}<br /><span style="color:#64748b;">About ${escapeHtml(distance)}</span>`),
    row("Timing", escapeHtml(urgencyLabel(brief.urgency))),
    row("To quote", `${info.credits} credits`),
  ];

  const notes = [
    info.missedAutoBid
      ? `<p style="margin:0 0 12px;color:#b45309;">Your automatic bid matched this job but was not sent because you are out of credits. Top up and quote now.</p>`
      : "",
    info.outsideRadius
      ? `<p style="margin:0 0 12px;color:#b45309;">This job is outside your usual travel radius. You are one of the nearest pilots, so it has been sent to you in case you can cover it.</p>`
      : "",
  ].join("");

  const html = layout(
    `New job: ${service}`,
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">A client near you wants quotes now. Up to 5 pilots can quote on each job, and the first quotes usually win the work.</p>
     ${notes}
     ${table(rows)}
     <p style="margin:0 0 16px;">
       <a href="${escapeHtml(info.jobUrl)}" style="display:inline-block;background:#0891b2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">See the job and quote</a>
     </p>
     ${launchLine ? `<p style="margin:0 0 12px;padding:10px 12px;background:#fef3c7;border-radius:8px;color:#78350f;">${escapeHtml(launchLine)}</p>` : ""}
     <p style="margin:0;color:#64748b;">When you quote, the client gets your price straight away and you get their contact details. 0% commission: the client pays you directly.</p>
     ${stopUrl ? `<p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">Don't want job alert emails? <a href="${escapeHtml(stopUrl)}" style="color:#94a3b8;">Turn them off</a>.</p>` : ""}`,
  );

  const text = [
    `Hi ${firstName},`,
    "",
    "A client near you wants quotes now. Up to 5 pilots can quote on each job.",
    info.missedAutoBid ? "Your automatic bid matched but was not sent: you are out of credits." : "",
    "",
    `Service: ${service}`,
    `Location: ${brief.job_location_query}, ${country} (about ${distance})`,
    `Timing: ${urgencyLabel(brief.urgency)}`,
    `To quote: ${info.credits} credits`,
    "",
    `See the job and quote: ${info.jobUrl}`,
    "",
    launchLine,
    stopUrl ? `\nDon't want job alert emails? Turn them off: ${stopUrl}` : "",
  ]
    .filter((line, index, all) => !(line === "" && all[index - 1] === ""))
    .join("\n");

  const headers = stopUrl
    ? { "List-Unsubscribe": `<${stopUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    : undefined;
  return { to: pilot.email, subject, html, text, headers };
}

/** The pilot's own quote, with the client's details now unlocked. */
export function quoteSentPilotEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name">,
  bid: PublicBid,
): EmailMessage {
  return autoBidPilotEmail(brief, pilot, bid, false);
}

export function clientConfirmationEmail(
  brief: BriefForEmail,
  matchedCount: number,
  bidCount = 0,
  /** Private sign-in link to the client's quotes dashboard. */
  dashboardUrl?: string,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const market = getMarket(brief.country_code);
  const firstName = brief.client_name.trim().split(/\s+/)[0] || "there";
  const subject = `Brief received: ${service} in ${brief.job_location_query}`;

  const bidNote =
    bidCount > 0
      ? ` ${bidCount} of them quoted straight away. Each quote arrives as its own email, and replying goes straight to that pilot.`
      : "";
  const status =
    matchedCount > 0
      ? `We have sent your brief to ${matchedCount} licensed, insured drone pilot${matchedCount === 1 ? "" : "s"} who can cover ${escapeHtml(brief.job_location_query)}. They will contact you directly with quotes, usually within 30 minutes during working hours.${bidNote}`
      : market
        ? `We are hand-picking pilots who can cover ${escapeHtml(brief.job_location_query)} and will introduce them to you by email shortly.`
        : `${escapeHtml(countryName(brief.country_code))} is outside the countries where we match automatically, so we are checking our network for a licensed, insured pilot who is based near ${escapeHtml(brief.job_location_query)} or can travel there. We will email you with what we find.`;

  const rows = [
    ...(brief.id ? [row("Job reference", escapeHtml(briefReference(brief.id)))] : []),
    row("Service", escapeHtml(service)),
    row("Location", `${escapeHtml(brief.job_location_query)}, ${escapeHtml(countryName(brief.country_code))}`),
    row("Timing", escapeHtml(urgencyLabel(brief.urgency))),
    row("Project details", brief.project_details ? multiline(brief.project_details) : "Not provided"),
  ];

  const compliance = market
    ? `<p style="margin:16px 0 8px;font-weight:bold;">Before you book, ask your pilot for:</p>
       <ul style="margin:0 0 12px;padding-left:20px;">
         <li>Their ${escapeHtml(market.regulator)} credentials</li>
         <li>Proof of insurance: ${escapeHtml(market.insurance)}</li>
         <li>A written quote that lists the deliverables and turnaround</li>
       </ul>`
    : "";

  const html = layout(
    market ? "Brief received" : "Brief received. We are checking our network",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${status}</p>
     ${dashboardUrl ? `${button("See and compare my quotes", dashboardUrl)}
     <p style="margin:0 0 12px;color:#64748b;font-size:13px;">This opens your free ${escapeHtml(SITE.name)} account, where every quote for this job lands side by side and you can choose your pilot. No password needed. The link is private to you.</p>` : ""}
     ${table(rows)}
     ${compliance}
     <p style="margin:0;color:#64748b;">This service is free for clients. You agree the price with your chosen pilot and pay them directly.</p>`,
  );

  const text = [
    `Hi ${firstName},`,
    "",
    matchedCount > 0
      ? `We have sent your brief to ${matchedCount} licensed, insured drone pilot${matchedCount === 1 ? "" : "s"} who can cover ${brief.job_location_query}. They will contact you directly with quotes.${bidNote}`
      : market
        ? `We are hand-picking pilots who can cover ${brief.job_location_query} and will introduce them to you by email shortly.`
        : `${countryName(brief.country_code)} is outside the countries where we match automatically, so we are checking our network for a licensed, insured pilot who is based near ${brief.job_location_query} or can travel there. We will email you with what we find.`,
    "",
    `Service: ${service}`,
    `Location: ${brief.job_location_query}, ${countryName(brief.country_code)}`,
    `Timing: ${urgencyLabel(brief.urgency)}`,
    `Project details: ${brief.project_details || "Not provided"}`,
    "",
    ...(dashboardUrl ? ["", `See and compare your quotes (your free account, no password): ${dashboardUrl}`] : []),
    "",
    "This service is free for clients. You pay your chosen pilot directly.",
  ].join("\n");

  return { to: brief.client_email, subject, html, text };
}

export function pilotWelcomeEmail(
  pilot: Pick<Pilot, "email" | "contact_name" | "business_name" | "city" | "country_code" | "travel_radius_km">,
  settingsUrl?: string,
  freeCredits = 0,
): EmailMessage {
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const country = countryName(pilot.country_code);
  const subject = `Listing live: you are cleared for briefs on ${SITE.name}`;

  const html = layout(
    "Your Founding Pilot listing is live",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(pilot.business_name)} is now listed in the ${escapeHtml(country)} directory, covering ${escapeHtml(String(pilot.travel_radius_km ?? 50))} km around ${escapeHtml(pilot.city)}.</p>
     ${freeCredits > 0 ? `<p style="margin:0 0 12px;"><strong>${freeCredits} free credits</strong> are in your account, enough to quote on your first jobs.</p>` : ""}
     <p style="margin:0 0 8px;font-weight:bold;">How it works</p>
     <ul style="margin:0 0 12px;padding-left:20px;">
       <li>When a client posts a job inside your travel radius, we alert you straight away.</li>
       <li>Seeing a job is free. Quoting costs 4, 6 or 10 credits, depending on the size of the job; the job alert tells you which. The client gets your price instantly and you get their contact details. Up to 5 pilots quote per job.</li>
       <li>0% commission. The client pays you, not us.</li>
     </ul>
     ${settingsUrl ? `<p style="margin:0 0 8px;font-weight:bold;">Quote instantly with automatic bids</p>
     <p style="margin:0 0 12px;">Set your usual price for each service once. When a matching job comes in, your quote reaches the client the moment they send the brief, ahead of everyone replying by hand.</p>
     <p style="margin:0 0 16px;">
       <a href="${escapeHtml(settingsUrl)}" style="display:inline-block;background:#0891b2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">Set up automatic bids</a>
     </p>
     <p style="margin:0 0 16px;color:#64748b;font-size:13px;">This link is private to you. Keep it safe and do not share it.</p>` : `<p style="margin:0 0 16px;">
       <a href="${escapeHtml(absoluteUrl("/pilots"))}" style="display:inline-block;background:#0891b2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">View the pilot directory</a>
     </p>`}
     <p style="margin:0;color:#64748b;">Want leads first? Reply to this email and ask about Pro Verified / Priority Dispatch.</p>`,
  );

  const text = [
    `Hi ${firstName},`,
    "",
    `${pilot.business_name} is now listed in the ${country} directory, covering ${pilot.travel_radius_km ?? 50} km around ${pilot.city}.`,
    "",
    "When a client posts a job inside your travel radius, we alert you straight away.",
    freeCredits > 0 ? `${freeCredits} free credits are in your account, enough to quote on your first jobs.` : "",
    "Seeing a job is free. Quoting costs 4, 6 or 10 credits depending on the size of the job, and you get the client's contact details. 0% commission, the client pays you.",
    "",
    settingsUrl ? `Set up automatic bids (private link, keep it safe): ${settingsUrl}` : `Directory: ${absoluteUrl("/pilots")}`,
  ].join("\n");

  return { to: pilot.email, subject, html, text };
}

export function adminNotificationEmail(subject: string, lines: string[]): EmailMessage | null {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) return null;
  const html = layout(
    subject,
    `${lines.map((line) => `<p style="margin:0 0 8px;">${multiline(line)}</p>`).join("")}
     <p style="margin:16px 0 0;"><a href="${escapeHtml(absoluteUrl("/admin"))}" style="color:#0891b2;">Open the dispatch dashboard</a></p>`,
  );
  return { to, subject, html, text: [...lines, "", absoluteUrl("/admin")].join("\n") };
}

/** Found jobs near a signed-up pilot, before any of them is a client's job request (src/lib/job-calls.ts). */
export function jobCallEmail(
  pilot: Pick<Pilot, "id" | "email" | "contact_name" | "travel_radius_km" | "country_code">,
  areas: string[],
  paragraphs: string[],
): EmailMessage {
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const subject = `Drone work around ${areas.slice(0, 2).join(" and ")}`;
  const stopUrl = alertsOffUrl(pilot.id);
  const ask =
    "Would you take work like this? If so, just reply with your usual price for half a day, and we will come back to you if they want to go ahead. Putting you forward costs you no credits.";
  const distance = JOB_CALL_WHOLE_COUNTRY.includes(pilot.country_code)
    ? `We send you jobs from all over ${countryName(pilot.country_code)}. Reply with how far you will travel, so we know which ones suit you.`
    : pilot.travel_radius_km
      ? `Your profile says you travel up to ${pilot.travel_radius_km} km. If that is wrong, reply with where you will travel to.`
      : "Reply with where you will travel to, so we only send you work you can reach.";
  const lines = [`Hi ${firstName},`, ...paragraphs, ask, distance];
  const html = layout(
    subject,
    `${lines.map((line) => `<p style="margin:0 0 12px;">${escapeHtml(line)}</p>`).join("")}
     <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">Don't want job alert emails? <a href="${escapeHtml(stopUrl)}" style="color:#94a3b8;">Turn them off</a>.</p>`,
  );
  return {
    to: pilot.email,
    subject,
    html,
    text: [...lines, `Don't want job alert emails? Turn them off: ${stopUrl}`].join("\n\n"),
    headers: { "List-Unsubscribe": `<${stopUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** Tells a pilot their standing quote was sent to a client, with the client's details. */
export function autoBidPilotEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name">,
  bid: PublicBid,
  automatic = true,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const country = countryName(brief.country_code);
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const subject = `Quote sent: ${service} in ${brief.job_location_query}`;
  const rows = [
    row("Your quote", escapeHtml(bid.price)),
    row("Service", escapeHtml(service)),
    row("Location", `${escapeHtml(brief.job_location_query)}, ${escapeHtml(country)}${bid.distanceKm !== null ? `<br /><span style="color:#64748b;">About ${bid.distanceKm} km from your base</span>` : ""}`),
    row("Timing", escapeHtml(urgencyLabel(brief.urgency))),
    row("Project details", brief.project_details ? multiline(brief.project_details) : "Not provided"),
    row("Client", escapeHtml(brief.client_name)),
    row("Email", `<a href="mailto:${escapeHtml(brief.client_email)}" style="color:#0891b2;">${escapeHtml(brief.client_email)}</a>`),
    row("Phone", brief.client_phone ? `<a href="tel:${escapeHtml(brief.client_phone)}" style="color:#0891b2;">${escapeHtml(brief.client_phone)}</a>` : "Not provided"),
  ];
  const html = layout(
    automatic ? `Your automatic quote went out` : `Your quote went out`,
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${automatic ? "A client just sent a brief that fits your automatic bid, so they saw your quote the moment they pressed send." : "The client has your quote."} Follow up now to win the job.</p>
     ${table(rows)}
     <p style="margin:0;color:#64748b;">Reply to this email to reach the client directly. 0% commission, the client pays you.</p>`,
  );
  const text = [
    `Hi ${firstName},`,
    "",
    automatic
      ? "A client just sent a brief that fits your automatic bid. They saw your quote straight away."
      : "The client has your quote. Follow up now to win the job.",
    "",
    `Your quote: ${bid.price}`,
    `Service: ${service}`,
    `Location: ${brief.job_location_query}, ${country}`,
    `Timing: ${urgencyLabel(brief.urgency)}`,
    `Project details: ${brief.project_details || "Not provided"}`,
    "",
    `Client: ${brief.client_name}`,
    `Email: ${brief.client_email}`,
    `Phone: ${brief.client_phone || "Not provided"}`,
    "",
    "Reply to this email to reach the client directly.",
  ].join("\n");
  return { to: pilot.email, subject, html, text, replyTo: brief.client_email };
}

/** One pilot's instant quote, sent to the client. Replying reaches the pilot. */
export function bidToClientEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email">,
  bid: PublicBid,
  /** True for an automatic quote sent the moment the brief arrived; false for one the pilot wrote. */
  automatic = true,
  /** Private sign-in link to the client's quotes dashboard. */
  dashboardUrl?: string,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = brief.client_name.trim().split(/\s+/)[0] || "there";
  const subject = `Quote from ${bid.pilotName}: ${bid.price}`;
  const rows = [
    row("Pilot", `${escapeHtml(bid.pilotName)}${bid.isPro ? " ★ Pro" : ""}`),
    row("Quote", escapeHtml(bid.price)),
    row("Based in", `${escapeHtml(bid.city)}${bid.distanceKm !== null ? `, about ${bid.distanceKm} km away` : ""}`),
    row("Licence", escapeHtml(bid.certification)),
    row("Insurance", bid.insured ? "Commercial insurance confirmed" : "Ask for proof of insurance"),
    ...(bid.message ? [row("Message", multiline(bid.message))] : []),
  ];
  const html = layout(
    `Quote for your ${service.toLowerCase()}`,
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(bid.pilotName)} quoted for your job in ${escapeHtml(brief.job_location_query)}${automatic ? " as soon as you sent it, using their standard price" : ""}.</p>
     ${table(rows)}
     <p style="margin:0 0 12px;">Reply to this email to talk to ${escapeHtml(bid.pilotName)} directly. The final price depends on the site, so confirm the details with them before you book.</p>
     ${dashboardUrl ? button("Compare all my quotes", dashboardUrl) : ""}
     <p style="margin:0;color:#64748b;">Free for clients. You pay your chosen pilot directly.</p>`,
  );
  const text = [
    `Hi ${firstName},`,
    "",
    `${bid.pilotName} quoted for your job in ${brief.job_location_query}${automatic ? " as soon as you sent it, using their standard price" : ""}.`,
    "",
    `Quote: ${bid.price}`,
    `Based in: ${bid.city}`,
    `Licence: ${bid.certification}`,
    bid.message ? `Message: ${bid.message}` : "",
    "",
    `Reply to this email to talk to ${bid.pilotName} directly.`,
    ...(dashboardUrl ? ["", `Compare all your quotes: ${dashboardUrl}`] : []),
  ].join("\n");
  return { to: brief.client_email, subject, html, text, replyTo: pilot.email };
}

/** Sends a pilot a fresh private link to their automatic bid settings. */
export function pilotSettingsLinkEmail(
  pilot: Pick<Pilot, "email" | "contact_name">,
  settingsUrl: string,
): EmailMessage {
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const subject = `Your private link for automatic bids`;
  const html = layout(
    "Your automatic bid settings",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 16px;">Here is your private link. Any older link you had has stopped working.</p>
     <p style="margin:0 0 16px;">
       <a href="${escapeHtml(settingsUrl)}" style="display:inline-block;background:#0891b2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">Open my automatic bids</a>
     </p>
     <p style="margin:0;color:#64748b;">Keep this link to yourself. If you did not ask for it, you can ignore this email.</p>`,
  );
  const text = [
    `Hi ${firstName},`,
    "",
    "Your private link for automatic bids (older links have stopped working):",
    settingsUrl,
    "",
    "Keep this link to yourself.",
  ].join("\n");
  return { to: pilot.email, subject, html, text };
}

/**
 * Job for credits, to the client: the pilot does the work and carries the
 * liability, and the company collects the fee as the pilot's payment agent.
 * For a free redo, tells them there is nothing to pay.
 */
export function creditJobClientEmail(
  brief: BriefForEmail,
  pilotName: string,
  kind: "collect" | "redo" | "free",
  payment?: { url: string; amount: string } | null,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = brief.client_name.trim().split(/\s+/)[0] || "there";
  const ref = brief.id ? ` (${briefReference(brief.id)})` : "";
  const subject =
    kind !== "collect"
      ? `Your free ${service.toLowerCase()} with ${pilotName}`
      : `Pay for your ${service.toLowerCase()}${ref}`;
  const agent = `${pilotName} is your service provider: they do the work and are responsible for it, including their licence and insurance. ${SITE.name} collects the fee on ${pilotName}'s behalf, as their payment agent.`;
  const body =
    kind === "free"
      ? `<p style="margin:0 0 12px;">Good news: ${escapeHtml(pilotName)} will carry out your ${escapeHtml(service.toLowerCase())} in ${escapeHtml(brief.job_location_query)} free of charge. There is nothing to pay.</p>
         <p style="margin:0 0 12px;">${escapeHtml(pilotName)} is your service provider and is responsible for the work, including their licence and insurance. They will contact you to arrange a time.</p>`
      : kind === "redo"
      ? `<p style="margin:0 0 12px;">We are sorry your last job did not go as it should. As a goodwill gesture, ${escapeHtml(pilotName)} will carry out your ${escapeHtml(service.toLowerCase())} in ${escapeHtml(brief.job_location_query)} free of charge. There is nothing to pay.</p>
         <p style="margin:0 0 12px;">${escapeHtml(pilotName)} will contact you to arrange a time.</p>`
      : `<p style="margin:0 0 12px;">For this job, please pay ${escapeHtml(SITE.name)} rather than paying ${escapeHtml(pilotName)} directly.</p>
         <p style="margin:0 0 12px;">${escapeHtml(agent)}</p>
         ${
           payment
             ? `<p style="margin:0 0 16px;"><a href="${escapeHtml(payment.url)}" style="display:inline-block;background:#0891b2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">Pay ${escapeHtml(payment.amount)} securely</a></p>`
             : ""
         }`;
  const html = layout(subject, `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>${body}`);
  const text = [
    `Hi ${firstName},`,
    "",
    kind === "free"
      ? `Good news: ${pilotName} will carry out your ${service.toLowerCase()} in ${brief.job_location_query} free of charge. There is nothing to pay. They will contact you to arrange a time.`
      : kind === "redo"
      ? `As a goodwill gesture, ${pilotName} will carry out your ${service.toLowerCase()} in ${brief.job_location_query} free of charge. There is nothing to pay.`
      : `For this job, please pay ${SITE.name} rather than ${pilotName} directly. ${agent}`,
    payment && kind === "collect" ? `Pay ${payment.amount}: ${payment.url}` : "",
  ].join("\n");
  return { to: brief.client_email, subject, html, text };
}

/** Job for credits, to the pilot: what they get and what to do. */
export function creditJobPilotEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name">,
  kind: "collect" | "redo" | "free",
  credits: number,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const subject =
    kind === "free"
      ? `It's yours: ${service} in ${brief.job_location_query} for ${credits} credits`
      : kind === "redo" ? `Free redo for ${credits} credits: ${service} in ${brief.job_location_query}` : `Job for credits: ${service} in ${brief.job_location_query}`;
  const line =
    kind === "free"
      ? `You took this job free for credits. Contact the client, do the job to your usual standard at no charge to them, and tell us when it's done. We then add ${credits} credits to your account.`
      : kind === "redo"
      ? `We are asking you to do a free redo for a client we are making things right with. Please do it to your usual standard at no charge to the client. Once it's done, we add ${credits} credits to your account.`
      : `The client now has a payment link for this job. You get ${credits} credits as soon as they pay. You still do the job as the service provider and carry the liability, so please don't invoice them.`;
  const expiryLine = `Credits earned from jobs last ${JOB_CREDIT_EXPIRY_MONTHS} months from the day they're added, so use them on quotes before then.`;
  const html = layout(
    kind === "free" ? "Free job, paid in credits" : kind === "redo" ? "A free redo, paid in credits" : "Job for credits",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     <p style="margin:0 0 12px;">${escapeHtml(expiryLine)}</p>
     ${table([
       row("Service", escapeHtml(service)),
       row("Location", escapeHtml(brief.job_location_query)),
       row("Client", escapeHtml(brief.client_name)),
       row("Email", escapeHtml(brief.client_email)),
       row("Phone", escapeHtml(brief.client_phone ?? "Not provided")),
       row("Credits", String(credits)),
     ])}`,
  );
  const text = [
    `Hi ${firstName},`,
    "",
    line,
    "",
    expiryLine,
    "",
    `Service: ${service}`,
    `Location: ${brief.job_location_query}`,
    `Client: ${brief.client_name}, ${brief.client_email}${brief.client_phone ? `, ${brief.client_phone}` : ""}`,
  ].join("\n");
  return { to: pilot.email, subject, html, text };
}

/** Reminds a pilot that job credits are about to expire. */
export function creditExpiryReminderEmail(
  pilot: Pick<Pilot, "email" | "contact_name">,
  credits: number,
  expiresAt: string,
  daysLeft: number,
  settingsUrl: string | null,
): EmailMessage {
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const date = new Date(expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const subject = `${credits} of your credits expire in ${daysLeft} days`;
  const line = `${credits} credits you earned from a job expire on ${date}. Quote on a few jobs before then so they don't go to waste, and finish them to earn your next job for credits.`;
  const html = layout(
    "Use your credits before they expire",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     ${settingsUrl ? `<p style="margin:0 0 12px;"><a href="${escapeHtml(settingsUrl)}">Get the link to your credits and jobs</a></p>` : ""}`,
  );
  const text = [`Hi ${firstName},`, "", line, ...(settingsUrl ? ["", settingsUrl] : [])].join("\n");
  return { to: pilot.email, subject, html, text };
}

/** Emails from the Dispute Lab to one side of a case. */
export function disputeEmail(
  to: string,
  subject: string,
  caseTitle: string,
  paragraphs: string[],
  button: { label: string; url: string },
): EmailMessage {
  const html = layout(
    subject,
    `<p style="margin:0 0 12px;color:#64748b;font-size:13px;">${escapeHtml(caseTitle)}</p>
     ${paragraphs.map((p) => `<p style="margin:0 0 12px;">${multiline(p)}</p>`).join("")}
     <p style="margin:16px 0;">
       <a href="${escapeHtml(button.url)}" style="display:inline-block;background:#0891b2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">${escapeHtml(button.label)}</a>
     </p>
     <p style="margin:0;color:#64748b;font-size:13px;">This link is private to you. Do not forward it. ${escapeHtml(SITE.name)} does not hold money and its decisions are platform decisions, not legal rulings.</p>`,
  );
  const text = [caseTitle, "", ...paragraphs, "", `${button.label}: ${button.url}`, "", "This link is private to you. Do not forward it."].join("\n");
  return { to, subject, html, text };
}

/** Offers a job to a pilot free for credits: first to take it gets it. */
export function freeJobOfferEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name">,
  credits: number,
  jobUrl: string,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const subject = `Earn ${credits} credits: free ${service.toLowerCase()} in ${brief.job_location_query}`;
  const line = `Do this job at no charge to the client and we pay you ${credits} credits once it's done. The first pilot to take it gets it.`;
  const html = layout(
    "Free job, paid in credits",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     ${table([
       row("Job", escapeHtml(service)),
       row("Location", escapeHtml(brief.job_location_query)),
       row("Timing", escapeHtml(urgencyLabel(brief.urgency))),
       row("Credits", String(credits)),
     ])}
     <p style="margin:16px 0;">
       <a href="${escapeHtml(jobUrl)}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">See the job and take it</a>
     </p>
     <p style="margin:0;color:#64748b;">Credits earned from jobs last ${JOB_CREDIT_EXPIRY_MONTHS} months.</p>`,
  );
  const text = [`Hi ${firstName},`, "", line, "", `Job: ${service}`, `Location: ${brief.job_location_query}`, "", jobUrl].join("\n");
  return { to: pilot.email, subject, html, text };
}

// ---------------------------------------------------------------------------
// Client accounts
// ---------------------------------------------------------------------------

/** A client asked for a link to their quotes dashboard. */
export function clientSignInEmail(email: string, url: string, hours: number): EmailMessage {
  const subject = `Your ${SITE.name} sign-in link`;
  const html = layout(
    "Your quotes dashboard",
    `<p style="margin:0 0 12px;">Here is your private link to see your job requests and every quote pilots sent you.</p>
     ${button("Open my quotes", url)}
     <p style="margin:0;color:#64748b;">The link works for ${hours} hours. If you did not ask for it, you can ignore this email: nobody can sign in without it.</p>`,
  );
  const text = [
    "Your private link to see your job requests and quotes:",
    url,
    "",
    `The link works for ${hours} hours. If you did not ask for it, ignore this email.`,
  ].join("\n");
  return { to: email, subject, html, text };
}

/** A team member asked for a link to choose their admin password. */
export function adminPasswordLinkEmail(email: string, name: string, url: string, minutes: number): EmailMessage {
  const subject = `Choose your ${SITE.name} password`;
  const note = `The link works once and lasts ${minutes} minutes. If you did not ask for it, ignore this email: your password stays the same.`;
  const html = layout(
    "Choose your password",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(name)}, use this link to choose the password for your ${SITE.name} team account.</p>
     ${button("Choose my password", url)}
     <p style="margin:0;color:#64748b;">${note}</p>`,
  );
  const text = [`Hi ${name}, use this link to choose your ${SITE.name} team password:`, url, "", note].join("\n");
  return { to: email, subject, html, text };
}

/** Tells a team member their admin password was changed, in case it was not them. */
export function adminPasswordChangedEmail(email: string, name: string): EmailMessage {
  const subject = `Your ${SITE.name} password was changed`;
  const body = `Hi ${name}, the password for your ${SITE.name} team account was just changed from an emailed link. If this was not you, tell the owner straight away.`;
  const html = layout("Your password was changed", `<p style="margin:0;">${escapeHtml(body)}</p>`);
  return { to: email, subject, html, text: body };
}

/** To the pilot the client chose. */
export function pilotChosenEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name">,
  price: string,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const clientFirst = brief.client_name.trim().split(/\s+/)[0] || "The client";
  const subject = `You got the job: ${service} in ${brief.job_location_query}`;
  const rows = [
    ...(brief.id ? [row("Job reference", escapeHtml(briefReference(brief.id)))] : []),
    row("Job", escapeHtml(service)),
    row("Location", escapeHtml(brief.job_location_query)),
    row("Timing", escapeHtml(urgencyLabel(brief.urgency))),
    row("Your quote", escapeHtml(price)),
    row("Client", escapeHtml(brief.client_name)),
    row("Email", `<a href="mailto:${escapeHtml(brief.client_email)}" style="color:#0891b2;">${escapeHtml(brief.client_email)}</a>`),
    ...(brief.client_phone ? [row("Phone", escapeHtml(brief.client_phone))] : []),
  ];
  const html = layout(
    "You got the job",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(clientFirst)} chose your quote on ${escapeHtml(SITE.name)}. Get in touch today to confirm the date, the site details and the final price.</p>
     ${table(rows)}
     <p style="margin:0;color:#64748b;">Reply to this email to reach the client directly. No commission: the client pays you directly.</p>`,
  );
  const text = [
    `Hi ${firstName},`,
    "",
    `${clientFirst} chose your quote. Get in touch today to confirm the date, the site details and the final price.`,
    "",
    `Job: ${service}`,
    `Location: ${brief.job_location_query}`,
    `Your quote: ${price}`,
    `Client: ${brief.client_name}, ${brief.client_email}${brief.client_phone ? `, ${brief.client_phone}` : ""}`,
    "",
    "Reply to this email to reach the client directly.",
  ].join("\n");
  return { to: pilot.email, subject, html, text, replyTo: brief.client_email };
}

/** To a pilot who quoted but was not chosen, or whose job the client closed. */
export function pilotNotChosenEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name">,
  reason: "other_pilot" | "closed",
  /** Credits that will come back automatically 14 days after quoting (0 for none). */
  comingBack = 0,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const refundLine =
    comingBack > 0
      ? `Low-risk quoting: since nobody was hired, ${comingBack} credits come back to you automatically 14 days after you quoted (up to 5 refunds a month).`
      : "";
  const subject =
    reason === "other_pilot"
      ? `Job update: the client chose another pilot (${service}, ${brief.job_location_query})`
      : `Job update: the client no longer needs this job (${service}, ${brief.job_location_query})`;
  const line =
    reason === "other_pilot"
      ? "Thanks for quoting. This time the client went with another pilot, so there is no need to follow up."
      : "Thanks for quoting. The client has closed this request and no longer needs a pilot for it, so there is no need to follow up.";
  const html = layout(
    "Job update",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     ${refundLine ? `<p style="margin:0 0 12px;font-weight:600;color:#047857;">${escapeHtml(refundLine)}</p>` : ""}
     ${table([
       ...(brief.id ? [row("Job reference", escapeHtml(briefReference(brief.id)))] : []),
       row("Job", escapeHtml(service)),
       row("Location", escapeHtml(brief.job_location_query)),
     ])}
     <p style="margin:0;color:#64748b;">Fast, clear quotes win more often. You will keep getting job alerts as usual.</p>`,
  );
  const text = [
    `Hi ${firstName},`,
    "",
    line,
    ...(refundLine ? ["", refundLine] : []),
    "",
    `Job: ${service}`,
    `Location: ${brief.job_location_query}`,
  ].join("\n");
  return { to: pilot.email, subject, html, text };
}

/** To the client after choosing a pilot: who to expect and how to reach them. */
export function clientHiredEmail(
  brief: BriefForEmail,
  pilot: { businessName: string; email: string; phone: string | null },
  price: string,
  dashboardUrl: string,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = brief.client_name.trim().split(/\s+/)[0] || "there";
  const subject = `You chose ${pilot.businessName} for your ${service.toLowerCase()}`;
  const rows = [
    row("Pilot", escapeHtml(pilot.businessName)),
    row("Quote", escapeHtml(price)),
    row("Email", `<a href="mailto:${escapeHtml(pilot.email)}" style="color:#0891b2;">${escapeHtml(pilot.email)}</a>`),
    ...(pilot.phone ? [row("Phone", escapeHtml(pilot.phone))] : []),
  ];
  const html = layout(
    "Pilot chosen",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">We have told ${escapeHtml(pilot.businessName)} you chose them. They will get in touch to confirm the date and the final price. We have also let the other pilots know, so they will not chase you.</p>
     ${table(rows)}
     ${button("Open my quotes", dashboardUrl)}
     <p style="margin:0;color:#64748b;">Reply to this email to reach ${escapeHtml(pilot.businessName)} directly. You pay your pilot directly.</p>`,
  );
  const text = [
    `Hi ${firstName},`,
    "",
    `We have told ${pilot.businessName} you chose them. They will get in touch to confirm the date and the final price.`,
    "",
    `Quote: ${price}`,
    `Email: ${pilot.email}`,
    pilot.phone ? `Phone: ${pilot.phone}` : "",
    "",
    `Your quotes: ${dashboardUrl}`,
  ].join("\n");
  return { to: brief.client_email, subject, html, text, replyTo: pilot.email };
}

// ---------------------------------------------------------------------------
// Low-risk quoting
// ---------------------------------------------------------------------------

/** To a pilot: the client hired nobody within 14 days, so half the quote's credits are back. */
export function pilotCreditsRefundedEmail(
  brief: BriefForEmail,
  pilot: Pick<Pilot, "email" | "contact_name">,
  credits: number,
  days: number,
): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const subject = `${credits} credits back: no pilot hired for ${service.toLowerCase()} in ${brief.job_location_query}`;
  const line = `The client did not hire a pilot within ${days} days of your quote, so we have given you back ${credits} credits. That is our low-risk quoting promise. These credits last ${EARNED_CREDIT_EXPIRY_DAYS} days and are used first on your next quotes.`;
  const html = layout(
    "Credits back",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     ${table([
       ...(brief.id ? [row("Job reference", escapeHtml(briefReference(brief.id)))] : []),
       row("Job", escapeHtml(service)),
       row("Location", escapeHtml(brief.job_location_query)),
       row("Credits back", String(credits)),
     ])}
     <p style="margin:0;color:#64748b;">If the client chooses you later, the job is yours as normal and these credits are taken back.</p>`,
  );
  const text = [`Hi ${firstName},`, "", line, "", `Job: ${service}`, `Location: ${brief.job_location_query}`].join("\n");
  return { to: pilot.email, subject, html, text };
}

/** To a client a week after asking: have they chosen a pilot? */
export function clientDecisionNudgeEmail(brief: BriefForEmail, quotes: number, dashboardUrl: string): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = brief.client_name.trim().split(/\s+/)[0] || "there";
  const subject = `Did you choose a pilot for your ${service.toLowerCase()}?`;
  const line = `You have ${quotes} quote${quotes === 1 ? "" : "s"} for your ${service.toLowerCase()} in ${brief.job_location_query}. If you have picked a pilot, tap "Choose this pilot" so they know to go ahead and the others stop following up. If you no longer need it, close the request in one tap.`;
  const html = layout(
    "Have you chosen a pilot?",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     ${button("Open my quotes", dashboardUrl)}
     <p style="margin:0;color:#64748b;">Still deciding? No problem, your quotes stay on your dashboard.</p>`,
  );
  const text = [`Hi ${firstName},`, "", line, "", dashboardUrl].join("\n");
  return { to: brief.client_email, subject, html, text };
}

/** To a client a few days after choosing a pilot: rate them. */
export function clientReviewRequestEmail(brief: BriefForEmail, pilotName: string, dashboardUrl: string): EmailMessage {
  const service = briefServiceLabel(brief);
  const firstName = brief.client_name.trim().split(/\s+/)[0] || "there";
  const subject = `How did ${pilotName} do?`;
  const line = `Once ${pilotName} has done your ${service.toLowerCase()}, please give them a quick star rating. It takes ten seconds and helps good pilots win more work.`;
  const html = layout(
    "Rate your pilot",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     ${button("Rate my pilot", dashboardUrl)}
     <p style="margin:0;color:#64748b;">Something went wrong? Reply to this email and we will help.</p>`,
  );
  const text = [`Hi ${firstName},`, "", line, "", dashboardUrl].join("\n");
  return { to: brief.client_email, subject, html, text };
}

/** To a pilot who earned credits (a good review or an invite). */
export function pilotEarnedCreditsEmail(
  pilot: Pick<Pilot, "email" | "contact_name">,
  credits: number,
  why: string,
): EmailMessage {
  const firstName = pilot.contact_name.trim().split(/\s+/)[0] || "there";
  const subject = `You earned ${credits} free credits`;
  const line = `${why} We have added ${credits} credits to your balance. Earned credits last ${EARNED_CREDIT_EXPIRY_DAYS} days and are used first.`;
  const html = layout(
    "Free credits earned",
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(firstName)},</p>
     <p style="margin:0 0 12px;">${escapeHtml(line)}</p>
     <p style="margin:0;"><a href="${escapeHtml(absoluteUrl("/pilot/bids"))}">Open your pilot desk</a></p>`,
  );
  const text = [`Hi ${firstName},`, "", line, "", absoluteUrl("/pilot/bids")].join("\n");
  return { to: pilot.email, subject, html, text };
}
