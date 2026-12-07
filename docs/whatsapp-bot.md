# WhatsApp bot

The Hire a Drone WhatsApp number sends job alerts and answers people who write to it.

## What it does

| Who | What happens | Cost (Meta, 1 Oct 2026 rate cards) |
|---|---|---|
| Pilot ticks "Send me new jobs on WhatsApp" | Welcome message with "How it works" and "Stop alerts" buttons | Utility template: about £0.016 UK, £0.0055 South Africa. Free if they wrote to us in the last 24 hours |
| New job near a pilot | `new_job_alert` with "View job" link and "Help" button | Same as above, per pilot per job |
| Anyone writes to the number | Menu of features (list), topic answers, STOP/START, STOP TIPS, AI answers about Hire a Drone only, hand-over to a person | Free (replies within 24 hours of their message) |
| Pilot said yes to tips (separate box, or tapped More tips) | One feature tip a week, 6 tips in all | Free inside 24 hours; otherwise marketing template about £0.046 UK, £0.027 SA. Never to US numbers. Capped by `WHATSAPP_TIPS_PER_MONTH` (default 100) |

AI answers use the existing `ANTHROPIC_API_KEY` (model `AGENT_MODEL`, low effort), at most 15 per number per day; after that messages are emailed to `ADMIN_NOTIFY_EMAIL`.

## Rules followed (checked 7 Dec 2026)

- Meta per-message pricing since 1 July 2025: only delivered templates are charged; service replies inside the 24-hour window are free; utility templates inside the window are free. https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- Marketing templates need opt-in and are not delivered to +1 (US) numbers since 1 April 2025 (still paused as of Aug 2026).
- General-purpose AI chatbots are banned on the WhatsApp Business API from 15 Jan 2026; bots that answer about the business's own service are allowed. The system prompt limits answers to `botFacts()`.
- Tips are opt-in with their own box (job-alert consent does not cover marketing), and STOP TIPS stops them.

## Files

- `src/config/whatsapp-bot.ts`: topics, tips, template text, limits.
- `src/lib/whatsapp.ts`: Meta Cloud API calls (Graph v25.0), logging, template creation.
- `src/lib/whatsapp-bot.ts`: inbound handling, welcome, weekly tips.
- `src/app/api/whatsapp/webhook/route.ts`: Meta webhook (signature checked, duplicates ignored).
- `src/app/api/cron/whatsapp-tips/route.ts`: daily 11:00 UTC.
- `src/app/admin/whatsapp/page.tsx`: setup status, templates, cost this month, message log, reply box.
- `supabase/whatsapp-bot-2026-12-07.sql`: `whatsapp_contacts`, `whatsapp_messages`.

## Environment variables

`WHATSAPP_TOKEN` (permanent system user token), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, optional `WHATSAPP_TIPS_PER_MONTH`.

Webhook URL for Meta: `https://hireadrone.co/api/whatsapp/webhook`, subscribe to `messages`.
