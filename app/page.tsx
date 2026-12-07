export const dynamic = "force-static";

export default function Page() {
  return (
    <main>
      <h1>MAX → Telegram bridge</h1>
      <p className="lede">
        Public webhook for MAX messenger updates. Photos and files are downloaded from MAX and sent
        to a Telegram chat. This page never shows secret values or whether they are set.
      </p>

      <section className="card">
        <h2>Endpoints</h2>
        <div className="row">
          <span>Health</span>
          <code>GET /health</code>
        </div>
        <div className="row">
          <span>MAX webhook</span>
          <code>POST /api/max/webhook</code>
        </div>
        <div className="row">
          <span>Alias</span>
          <code>POST /webhook</code>
        </div>
      </section>

      <section className="card">
        <h2>Secrets</h2>
        <ol>
          <li>
            Add values in <strong>Cursor app secrets</strong> (not in chat):{" "}
            <code>TELEGRAM_BOT_TOKEN</code>, <code>MAX_BOT_TOKEN</code>, <code>TELEGRAM_CHAT_ID</code>
            , and <code>MAX_WEBHOOK_SECRET</code>.
          </li>
          <li>
            <strong>MAX bot token:</strong> business.max.ru → Chat bots → your bot → menu → Settings.
          </li>
          <li>
            <strong>Telegram chat id:</strong> message your bot, then read{" "}
            <code>message.chat.id</code> from Telegram <code>getUpdates</code>. Channel ids often
            look like <code>-100…</code>
          </li>
          <li>
            <strong>Webhook secret:</strong> 5–256 characters in <code>[A-Za-z0-9_-]</code>. Same
            value in <code>MAX_WEBHOOK_SECRET</code> and in MAX <code>POST /subscriptions</code>.
            The published host rejects webhook POSTs without a matching{" "}
            <code>X-Max-Bot-Api-Secret</code> header.
          </li>
        </ol>
      </section>

      <section className="card">
        <h2>Point MAX at this app</h2>
        <ol>
          <li>Publish this app as <strong>public</strong> so MAX can POST without Cursor sign-in.</li>
          <li>
            Webhook URL: <code>https://&lt;your-app-host&gt;/api/max/webhook</code> (HTTPS, port 443
            only).
          </li>
          <li>
            Subscribe with the MAX Bot API (Authorization header is the raw bot token, no Bearer):
            <br />
            <code>POST https://platform-api2.max.ru/subscriptions</code>
            <br />
            Body:{" "}
            <code>
              {"{"}&quot;url&quot;:&quot;https://&lt;host&gt;/api/max/webhook&quot;,&quot;update_types&quot;:[&quot;message_created&quot;],&quot;secret&quot;:&quot;&lt;MAX_WEBHOOK_SECRET&gt;&quot;{"}"}
            </code>
          </li>
          <li>
            Do not use BotHelp “send subscriber via webhook” — that payload has profile fields only,
            not the original message or photo.
          </li>
        </ol>
      </section>
    </main>
  );
}
