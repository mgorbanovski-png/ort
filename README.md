# MAX → Telegram bridge

Forwards MAX messenger updates to a Telegram chat. Photos and files are downloaded from MAX (allowlisted hosts only) and uploaded to Telegram.

## Endpoints

- `GET /health` — liveness and whether secrets are set (booleans only)
- `POST /api/max/webhook` — MAX webhook
- `POST /webhook` — alias

## Secrets

Set these as Cursor app secrets. Do not paste values into chat or commit them.

| Name | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Telegram bot from @BotFather |
| `TELEGRAM_CHAT_ID` | Destination chat, group, or channel |
| `MAX_BOT_TOKEN` | MAX bot token from business.max.ru |
| `MAX_WEBHOOK_SECRET` | Required on the published host. 5–256 chars `[A-Za-z0-9_-]`. Same value in MAX `POST /subscriptions`. |

If Telegram or MAX tokens are unset, the app runs in mock mode: webhooks are parsed, nothing is fetched or sent.

On the published host a webhook secret is required. Requests without a matching `X-Max-Bot-Api-Secret` header are rejected. The webhook is rate-limited (30 requests / minute / IP).

## Subscribe the MAX bot

Publish the app as **public** (MAX must POST without Cursor sign-in). Then:

```bash
curl -X POST "https://platform-api2.max.ru/subscriptions" \
  -H "Authorization: $MAX_BOT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<published-host>/api/max/webhook","update_types":["message_created"],"secret":"<MAX_WEBHOOK_SECRET>"}'
```

Do not use BotHelp subscriber webhooks; they do not include the original message or photo.
