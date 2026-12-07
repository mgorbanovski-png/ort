import { isDeployed, isMock, secretsPresent } from "@/lib/config";
import { recentEvents } from "@/lib/events";

export const dynamic = "force-dynamic";

function flag(present: boolean): string {
  return present ? "set" : "missing";
}

export default function Page() {
  const secrets = secretsPresent();
  const mock = isMock();
  const events = recentEvents();
  const deployed = isDeployed();

  return (
    <main>
      <h1>MAX → Telegram bridge</h1>
      <p className="lede">
        Public webhook for MAX messenger updates. Photos and files are downloaded from MAX and sent
        to a Telegram chat. This page never shows secret values.
      </p>

      {mock ? (
        <div className="banner">
          Mock mode: one or more secrets are unset. Incoming webhooks are accepted and parsed, but
          nothing is fetched from MAX or sent to Telegram.
        </div>
      ) : null}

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
        <h2>Secrets present</h2>
        {Object.entries(secrets).map(([name, present]) => (
          <div className="row" key={name}>
            <code>{name}</code>
            <span className={present ? "ok" : "miss"}>{flag(present)}</span>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Set remaining secrets</h2>
        <ol>
          <li>
            Add values in <strong>Cursor app secrets</strong> (not in chat). Names:{" "}
            <code>TELEGRAM_BOT_TOKEN</code>, <code>MAX_BOT_TOKEN</code>, <code>TELEGRAM_CHAT_ID</code>
            , required <code>MAX_WEBHOOK_SECRET</code>.
          </li>
          <li>
            <strong>MAX bot token:</strong> business.max.ru → Chat bots → your bot → menu → Settings.
            Copy the token into <code>MAX_BOT_TOKEN</code>.
          </li>
          <li>
            <strong>Telegram chat id:</strong> message your bot (or add it to a group/channel and
            send a message). Then call Telegram <code>getUpdates</code> with the bot token locally
            and read <code>message.chat.id</code>. Put that id in <code>TELEGRAM_CHAT_ID</code>. For
            a channel the bot must be an admin; ids often look like <code>-100…</code>
          </li>
          <li>
            <strong>Webhook secret (required on the published host):</strong> 5–256 chars in{" "}
            <code>[A-Za-z0-9_-]</code>. Same value in <code>MAX_WEBHOOK_SECRET</code> and in MAX{" "}
            <code>POST /subscriptions</code> as <code>secret</code>. The published app rejects
            webhook POSTs until this is set. Local mock may omit it.
            {deployed && !secrets.MAX_WEBHOOK_SECRET
              ? " This host currently requires it and will answer 401 until it is bound."
              : null}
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

      <section className="card">
        <h2>Recent webhook events</h2>
        {events.length === 0 ? (
          <p className="empty">None yet. POSTs to the webhook appear here as counts only, never message text.</p>
        ) : (
          <ul className="events">
            {events.map((event) => (
              <li key={`${event.at}-${event.updateType}-${event.note}`}>
                {event.at} · {event.updateType} · images {event.images}, files {event.files}
                {event.mock ? " · mock" : ""} · {event.note}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
