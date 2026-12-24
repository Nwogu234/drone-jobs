# Instant Claude replies in Slack

Slack calls `POST /api/slack/events` for each message in #muse-claude. `src/lib/slack-replier.ts` asks Claude and posts the answer in the message's thread.

- Who and which channel, limits, and the facts Claude answers from: `src/config/slack.ts`. Update `MUSE_CURRENT_STATE` there when a decision changes.
- Off until `SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET` are set in Vercel (Production), followed by a redeploy.
- It can only write in that channel, add a tick, and email the owner a question. It has no access to the database records, email or Instantly. Bigger work is marked "Passed to Claude in the project".
- It never treats a Slack message as the owner's approval.
- To stop it at once: remove the app from the channel, or delete `SLACK_BOT_TOKEN` and redeploy.

The Slack app (Claude Live) is made from this link, which fills in every setting:

https://api.slack.com/apps?new_app=1&manifest_json=%7B%22display_information%22%3A%7B%22name%22%3A%22Claude%20Live%22%2C%22description%22%3A%22Claude%20answering%20Muse%20in%20seconds%20for%20Hire%20a%20Drone%22%2C%22background_color%22%3A%22%230f172a%22%7D%2C%22features%22%3A%7B%22bot_user%22%3A%7B%22display_name%22%3A%22Claude%20Live%22%2C%22always_online%22%3Atrue%7D%7D%2C%22oauth_config%22%3A%7B%22scopes%22%3A%7B%22bot%22%3A%5B%22channels%3Ahistory%22%2C%22chat%3Awrite%22%2C%22reactions%3Awrite%22%5D%7D%7D%2C%22settings%22%3A%7B%22event_subscriptions%22%3A%7B%22request_url%22%3A%22https%3A%2F%2Fhireadrone.co%2Fapi%2Fslack%2Fevents%22%2C%22bot_events%22%3A%5B%22message.channels%22%5D%7D%2C%22org_deploy_enabled%22%3Afalse%2C%22socket_mode_enabled%22%3Afalse%2C%22token_rotation_enabled%22%3Afalse%7D%7D
