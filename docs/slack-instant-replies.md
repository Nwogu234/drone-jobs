# Instant Claude replies in Slack

Slack calls `POST /api/slack/events` for each message in the channels Claude Live has been invited to. `src/lib/slack-replier.ts` asks Claude and posts the answer in the message's thread.

- Accounts, limits, and the facts Claude answers from for Hire a Drone: `src/config/slack.ts`. Update `MUSE_CURRENT_STATE` there when a decision changes.
- Off until `SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET` are set in Vercel (Production), followed by a redeploy.
- It can only write in the channel it was asked in, add a tick, and email the owner a question. It has no access to the database records, email or Instantly. Bigger work is marked "Passed to Claude in the project".
- Clemence's own messages (`SLACK_OWNER_USER_ID`) always get an answer, up to 50 a day, whatever Muse has used up. A tag with no question means "look at this thread".
- So that it and Muse can't go round in circles, it answers up to 20 times in a thread. The count restarts when Clemence or Claude in the project writes there, and replies older than 6 hours don't count. Past it, Claude Live still passes real work on and ticks the rest.
- Muse's messages: 20 answers an hour and 80 a day per channel, 200 a day in all. Past them it writes nothing (a notice once an hour, otherwise an eyes reaction), but every message still wakes Claude in the project, up to the wake caps below.
- In a thread longer than about 20,000 tokens it reads the first message and the newest ones that fit. Claude in the project can read all of it.
- It never treats a Slack message as the owner's approval.
- To stop it at once: remove the app from the channel, or delete `SLACK_BOT_TOKEN` and redeploy.

## Waking Claude in the project

When Claude Live passes work on, it runs the scheduled task "Wake Claude for Muse" through its API trigger. For Hire a Drone, that run does the work and answers in the same Slack thread. For another project, it posts one line in the Hire a Drone project chat, `Claude Live wake: <project>, Slack channel <id>, thread <ts>`, and does nothing else. The coordinator there passes the ids to that project's chat, whose Claude answers in Slack. (A run started by the token has no tool for starting another project's task: tried on 24 December 2026.) One token, `CLAUDE_WAKE_TOKEN` in Vercel, covers every project. Without it, past the caps (10 an hour and 100 a day per channel, 20 and 150 in total) or if the call fails, the work waits for the next check of the channel. Only Hire a Drone is sure to have a regular one. To turn it off, delete the token on the task's edit page.

The call carries only the Slack channel and thread ids, never message text. It passes on work, not approvals.

## Adding another project

One channel belongs to one project. Claude Live answers there only from that project's brief, and stays silent until there is one.

1. In the project's Slack channel, type `/invite @Claude Live`.
2. In that project, ask Claude to post the brief in the channel, from Claude's own Slack account (dispatch@hireadrone.co). The first line must be `Claude Live brief: <project name>`. Longer briefs continue as replies under that message.
3. Claude Live replies "Brief saved". A brief posted before Claude Live joined is picked up when Muse next writes there. Post a new brief the same way to replace it.

4. To let Claude Live wake that project: add the channel and project name to the instructions of "Wake Claude for Muse", add the project to the coordinator's routine in the Hire a Drone project memory, and add the channel to `SLACK_WAKE_CHANNELS`.

A brief should say what the project is, what Muse does, what needs Clemence's approval, the current state, and answers to common questions. Never put passwords, keys, codes or customers' details in it. Everyone in the channel can read it.

To turn a channel off, add its id to `SLACK_CLOSED_CHANNELS` in `src/config/slack.ts`.

Briefs are kept in the `slack_briefs` table (`supabase/slack-briefs-2026-12-24.sql`).

The Slack app (Claude Live) is made from this link, which fills in every setting:

https://api.slack.com/apps?new_app=1&manifest_json=%7B%22display_information%22%3A%7B%22name%22%3A%22Claude%20Live%22%2C%22description%22%3A%22Claude%20answering%20Muse%20in%20seconds%20for%20Hire%20a%20Drone%22%2C%22background_color%22%3A%22%230f172a%22%7D%2C%22features%22%3A%7B%22bot_user%22%3A%7B%22display_name%22%3A%22Claude%20Live%22%2C%22always_online%22%3Atrue%7D%7D%2C%22oauth_config%22%3A%7B%22scopes%22%3A%7B%22bot%22%3A%5B%22channels%3Ahistory%22%2C%22chat%3Awrite%22%2C%22reactions%3Awrite%22%5D%7D%7D%2C%22settings%22%3A%7B%22event_subscriptions%22%3A%7B%22request_url%22%3A%22https%3A%2F%2Fhireadrone.co%2Fapi%2Fslack%2Fevents%22%2C%22bot_events%22%3A%5B%22message.channels%22%5D%7D%2C%22org_deploy_enabled%22%3Afalse%2C%22socket_mode_enabled%22%3Afalse%2C%22token_rotation_enabled%22%3Afalse%7D%7D
