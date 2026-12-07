import {
  CREDIT_PACKS,
  EARNED_CREDIT_EXPIRY_DAYS,
  formatAmount,
  marketPricing,
  MAX_QUOTES_PER_JOB,
  PRO_MONTHLY_CREDITS,
  REFERRAL_CREDITS,
  REFERRAL_WELCOME_BONUS,
  REFUND_AFTER_DAYS,
  REVIEW_REWARD_CREDITS,
} from "@/config/credits";
import { absoluteUrl, SITE } from "@/config/site";

/**
 * The WhatsApp bot: what it tells people, and the limits that keep it cheap.
 *
 * Meta's rules (checked 7 December 2026, see docs/whatsapp-bot.md):
 *   - Replies within 24 hours of a person's last message are free, any content.
 *   - Templates outside those 24 hours cost money: utility (job alerts,
 *     welcome) about £0.016 in the UK and £0.0055 in South Africa; marketing
 *     (tips) about £0.046 UK and £0.027 South Africa per delivered message.
 *   - Marketing templates are not delivered to US (+1) numbers at all.
 *   - A business bot may answer questions about its own service; open-ended
 *     "ask me anything" AI bots are banned since 15 January 2026.
 */

/** Days between tips sent as paid templates (free tips inside 24 hours ignore this). */
export const TIP_EVERY_DAYS = 7;
/** Most paid tip templates sent in a calendar month, across everyone (spending cap). */
export function paidTipsPerMonth(): number {
  const value = Number(process.env.WHATSAPP_TIPS_PER_MONTH);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 100;
}
/** Most AI answers one number gets in a day. */
export const AI_REPLIES_PER_DAY = 15;

/** Template names. Created on Meta from the admin WhatsApp page. */
export const TEMPLATES = {
  jobAlert: process.env.WHATSAPP_TEMPLATE || "new_job_alert",
  welcome: "alerts_welcome",
  tip: "pilot_tip",
} as const;

export const TEMPLATE_LANG = process.env.WHATSAPP_TEMPLATE_LANG || "en_GB";

/** Button and list ids the bot understands. */
export const BUTTON = {
  howItWorks: "How it works",
  stopAlerts: "Stop alerts",
  moreTips: "More tips",
  stopTips: "Stop tips",
  help: "Help",
} as const;

export interface BotContext {
  /** Pilot's country (market code) for local prices, or null for an unknown number. */
  country: string | null;
  /** Pilot's own invite link, when we know who they are. */
  referralLink: string | null;
}

export interface Topic {
  id: string;
  /** List row title: 24 characters at most (Meta's limit). */
  title: string;
  /** List row description: 72 characters at most. */
  description: string;
  text: (ctx: BotContext) => string;
  /** Pilots only (clients get a shorter menu). */
  pilotOnly?: boolean;
}

function prices(ctx: BotContext) {
  const code = ctx.country ?? "uk";
  const p = marketPricing(code);
  return {
    pro: formatAmount(p.proMonthly, code),
    starter: `${CREDIT_PACKS[0].credits} credits for ${formatAmount(p.packs[0], code)}`,
    bulk: `${CREDIT_PACKS[2].credits} for ${formatAmount(p.packs[2], code)}`,
  };
}

/**
 * Feature topics. Each one is a menu item, and the tips are sent in this
 * order (one a week, see TIP_EVERY_DAYS). Keep every line true: these are
 * read by real pilots and checked against src/config/credits.ts.
 */
export const TOPICS: Topic[] = [
  {
    id: "quote",
    title: "How quoting works",
    description: "See jobs free, pay credits only to quote",
    pilotOnly: true,
    text: (ctx) =>
      `*How quoting works*\n\nEvery job near you comes to you free: service, area and timing. When you want it, you send a quote from the job link. A quote costs 4, 6 or 10 credits depending on the job size, and it shows you the client's contact details.\n\nAt most ${MAX_QUOTES_PER_JOB} pilots can quote on a job, so every quote has a fair chance.\n\nCredits: ${prices(ctx).starter}, or ${prices(ctx).bulk}.\nYour pilot desk: ${absoluteUrl("/pilot/bids")}`,
  },
  {
    id: "lowrisk",
    title: "Half credits back",
    description: `If the client hires nobody within ${REFUND_AFTER_DAYS} days`,
    pilotOnly: true,
    text: () =>
      `*Low-risk quoting*\n\nIf a client hires nobody within ${REFUND_AFTER_DAYS} days of your quote, half the credits you spent come back to you automatically. If they chose another pilot, nothing comes back, because you had a fair chance at a real job.\n\nRefunded credits last ${EARNED_CREDIT_EXPIRY_DAYS} days. Details: ${absoluteUrl("/join")}`,
  },
  {
    id: "autobids",
    title: "Automatic quotes",
    description: "Be the first quote on every matching job, even asleep",
    pilotOnly: true,
    text: () =>
      `*Automatic quotes*\n\nSet a standing price for the services you do. When a matching job comes in, your quote goes to the client straight away, often before anyone else has seen the job. Credits are only spent when a quote is actually sent, and you can set a weekly limit.\n\nSet them up on your pilot desk: ${absoluteUrl("/pilot/bids")} (enter your email and we send you your private link).`,
  },
  {
    id: "reviews",
    title: "Credits for reviews",
    description: `${REVIEW_REWARD_CREDITS} credits for each 4 or 5 star review`,
    pilotOnly: true,
    text: () =>
      `*Earn credits for good work*\n\nWhen a client who chose you rates you 4 or 5 stars, you get ${REVIEW_REWARD_CREDITS} free credits. Reviews also show on your profile, which helps you win the next job.`,
  },
  {
    id: "invite",
    title: "Invite a pilot",
    description: `${REFERRAL_CREDITS} credits for you, ${REFERRAL_WELCOME_BONUS} for them`,
    pilotOnly: true,
    text: (ctx) =>
      `*Know another drone pilot?*\n\nSend them your invite link. When they make their first payment you get ${REFERRAL_CREDITS} credits and they get ${REFERRAL_WELCOME_BONUS} extra.\n\n${
        ctx.referralLink ? `Your link: ${ctx.referralLink}` : `Your invite link is on your pilot desk: ${absoluteUrl("/pilot/bids")}`
      }`,
  },
  {
    id: "pro",
    title: "Pro Verified",
    description: "Alerts first, top placement, monthly credits",
    pilotOnly: true,
    text: (ctx) =>
      `*Pro Verified* (${prices(ctx).pro} a month, cancel any time)\n\n- ${PRO_MONTHLY_CREDITS} credits every month\n- Your job alerts go out first on every matching job\n- Top placement in your country and city listings\n- Pro Verified badge after a manual check of your licence and insurance\n\nYour free listing keeps working without it. More: ${absoluteUrl("/join#pro")}`,
  },
  {
    id: "alerts",
    title: "Faster job alerts",
    description: "Turn on browser alerts as well as WhatsApp",
    pilotOnly: true,
    text: () =>
      `*Never miss a job*\n\nThe first pilots to quote win most jobs. As well as WhatsApp, you can get a pop-up alert on your phone or computer: open your pilot desk and tap "Turn on alerts".\n\n${absoluteUrl("/pilot/bids")}`,
  },
  {
    id: "hire",
    title: "Hire a drone pilot",
    description: "Post a job free and get quotes from local pilots",
    text: () =>
      `*Need a drone pilot?*\n\nPost your job free and get quotes from licensed, insured local pilots, often within 30 minutes. You only deal with the pilot you choose.\n\n${absoluteUrl("/")}`,
  },
  {
    id: "join",
    title: "Join as a pilot",
    description: "Free listing and new jobs near you",
    text: () =>
      `*Fly for ${SITE.name}*\n\nList your drone business free and get new jobs near you by email and WhatsApp. New pilots get free welcome credits.\n\n${absoluteUrl("/join")}`,
  },
  {
    id: "human",
    title: "Talk to a person",
    description: "Leave a message for the team",
    text: () =>
      `Got it. Type your message here and a person from the team will read it and reply, usually within a working day. You can also email dispatch@hireadrone.co.`,
  },
];

/** Tips that are sent to pilots one by one, in order. */
export const TIP_TOPICS = ["autobids", "lowrisk", "reviews", "invite", "alerts", "pro"];

export function topicById(id: string): Topic | undefined {
  return TOPICS.find((t) => t.id === id);
}

/** Facts the AI answers from. It may say nothing beyond these. */
export function botFacts(ctx: BotContext): string {
  const lines = TOPICS.filter((t) => t.id !== "human").map((t) => t.text(ctx).replace(/\*/g, ""));
  return [
    `${SITE.name} (${SITE.url}) is an online marketplace that connects clients who need drone work (roof inspections, aerial photos, surveys, thermal, construction progress and more) with licensed, insured local drone pilots. It works in many countries; prices are shown in local currency.`,
    "Clients post jobs free. Pilots list free and pay credits only to quote.",
    "Reply STOP to turn job alerts off, START to turn them back on, STOP TIPS to stop tips, MENU for the menu.",
    ...lines,
  ].join("\n\n");
}

/** Plain text of the templates, as they are created on Meta. */
export const TEMPLATE_DEFINITIONS = () => {
  const site = SITE.url.replace(/\/+$/, "");
  return [
    {
      name: TEMPLATES.jobAlert,
      category: "UTILITY",
      language: TEMPLATE_LANG,
      components: [
        {
          type: "BODY",
          text: "New {{1}} job in {{2}}, needed {{3}}. Quote for {{4}} credits before other pilots do.",
          example: { body_text: [["Roof inspection", "Leeds LS6", "this week", "6"]] },
        },
        {
          type: "BUTTONS",
          buttons: [
            { type: "URL", text: "View job", url: `${site}/lead/{{1}}`, example: [`${site}/lead/abc123`] },
            { type: "QUICK_REPLY", text: BUTTON.help },
          ],
        },
      ],
    },
    {
      name: TEMPLATES.welcome,
      category: "UTILITY",
      language: TEMPLATE_LANG,
      components: [
        {
          type: "BODY",
          text: "Hi {{1}}, your WhatsApp job alerts from Hire a Drone are on. When a client near you posts a job, we will send it here with a link to quote. Reply STOP at any time to turn the alerts off.",
          example: { body_text: [["Sam"]] },
        },
        {
          type: "BUTTONS",
          buttons: [
            { type: "QUICK_REPLY", text: BUTTON.howItWorks },
            { type: "QUICK_REPLY", text: BUTTON.stopAlerts },
          ],
        },
      ],
    },
    {
      name: TEMPLATES.tip,
      category: "MARKETING",
      language: TEMPLATE_LANG,
      components: [
        {
          type: "BODY",
          text: "Hi {{1}}, here is this week's tip to help you win more drone jobs on Hire a Drone:\n\n{{2}}\n\nTap More tips for the next one, or Stop tips to stop these messages. Your job alerts are not affected.",
          example: {
            body_text: [["Sam", "Set automatic quotes on your pilot desk and your price reaches the client the moment a matching job comes in."]],
          },
        },
        {
          type: "BUTTONS",
          buttons: [
            { type: "QUICK_REPLY", text: BUTTON.moreTips },
            { type: "QUICK_REPLY", text: BUTTON.stopTips },
          ],
        },
      ],
    },
  ];
};

/** One-line teaser of a tip, used inside the paid tip template (no new lines allowed there). */
export const TIP_TEASERS: Record<string, string> = {
  autobids:
    "Set automatic quotes on your pilot desk and your price reaches the client the moment a matching job comes in, often before anyone else.",
  lowrisk: `If a client hires nobody within ${REFUND_AFTER_DAYS} days of your quote, half your credits come back automatically.`,
  reviews: `Each 4 or 5 star review from a client who chose you earns you ${REVIEW_REWARD_CREDITS} free credits.`,
  invite: `Invite another drone pilot with your link: you get ${REFERRAL_CREDITS} credits when they make their first payment.`,
  alerts: "Turn on pop-up job alerts on your pilot desk too. The first pilots to quote win most jobs.",
  pro: `Pro Verified sends your job alerts first, puts you at the top of listings and includes ${PRO_MONTHLY_CREDITS} credits a month.`,
};
