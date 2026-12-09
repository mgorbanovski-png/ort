import { isMock, MAX_JSON_BYTES } from "./config";
import { downloadAttachment, counts, parseMaxUpdate } from "./max";
import { checkRateLimit } from "./rate-limit";
import { recordEvent, seenMid } from "./events";
import { checkWebhookSecret } from "./secret";
import {
  sendTelegramAudio,
  sendTelegramDocument,
  sendTelegramPhoto,
  sendTelegramText,
  sendTelegramVideo,
} from "./telegram";

function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "no-store", ...extra },
  });
}

function captionFor(sender: string, text: string, usedOnce: { value: boolean }): string {
  if (usedOnce.value) return "";
  usedOnce.value = true;
  const head = `MAX · ${sender}`;
  return text ? `${head}\n${text}` : head;
}

export async function handleMaxWebhook(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  const secret = checkWebhookSecret(request);
  if (!secret.ok) {
    const unauth = checkRateLimit("unauth", 60);
    if (!unauth.ok) {
      return json(
        { error: "rate_limited" },
        429,
        { "retry-after": String(unauth.retryAfterSec) },
      );
    }
    const notice = checkRateLimit("unauth-notice", 1);
    if (notice.ok && !isMock()) {
      await sendTelegramText(`MAX вызвал Ort, отказ: ${secret.error}`);
    }
    return json({ error: secret.error }, secret.status);
  }

  const limited = checkRateLimit("webhook");
  if (!limited.ok) {
    return json(
      { error: "rate_limited" },
      429,
      { "retry-after": String(limited.retryAfterSec) },
    );
  }

  const raw = await request.arrayBuffer().catch(() => null);
  if (!raw) return json({ error: "invalid_body" }, 400);
  if (raw.byteLength > MAX_JSON_BYTES) return json({ error: "payload_too_large" }, 413);

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const parsed = parseMaxUpdate(body);
  if ("error" in parsed) return json({ error: parsed.error }, 400);

  const mock = isMock();
  const media = counts(parsed.attachments);

  if (parsed.updateType !== "message_created") {
    recordEvent({
      updateType: parsed.updateType,
      images: media.images,
      files: media.files,
      mock,
      note: "skipped update_type",
    });
    return json({ ok: true, skipped: true, reason: "update_type" });
  }

  if (parsed.mid && seenMid(parsed.mid)) {
    recordEvent({
      updateType: parsed.updateType,
      images: media.images,
      files: media.files,
      mock,
      note: "duplicate",
    });
    return json({ ok: true, duplicate: true });
  }

  if (!parsed.text && parsed.attachments.length === 0) {
    recordEvent({
      updateType: parsed.updateType,
      images: 0,
      files: 0,
      mock,
      note: "skipped empty",
    });
    return json({ ok: true, skipped: true, reason: "empty" });
  }

  if (mock) {
    recordEvent({
      updateType: parsed.updateType,
      images: media.images,
      files: media.files,
      mock: true,
      note: "mock",
    });
    return json({ ok: true, mock: true, images: media.images, files: media.files });
  }

  const usedCaption = { value: false };
  const failures: string[] = [];

  if (parsed.attachments.length === 0) {
    const sent = await sendTelegramText(`MAX · ${parsed.sender}\n${parsed.text}`.trim());
    if (!sent.ok) failures.push(sent.error);
  }

  for (const item of parsed.attachments) {
    const file = await downloadAttachment(item, parsed.mid);
    if ("error" in file) {
      failures.push(file.error);
      continue;
    }
    const caption = captionFor(parsed.sender, parsed.text, usedCaption);
    const sent =
      item.kind === "image"
        ? await sendTelegramPhoto(file, caption)
        : item.kind === "video"
          ? await sendTelegramVideo(file, caption)
          : item.kind === "audio"
            ? await sendTelegramAudio(file, caption)
            : await sendTelegramDocument(file, caption);
    if (!sent.ok) failures.push(sent.error);
  }

  if (parsed.text && parsed.attachments.length > 0 && !usedCaption.value) {
    const sent = await sendTelegramText(`MAX · ${parsed.sender}\n${parsed.text}`.trim());
    if (!sent.ok) failures.push(sent.error);
  }

  recordEvent({
    updateType: parsed.updateType,
    images: media.images,
    files: media.files,
    mock: false,
    note: failures.length ? failures[0] : "forwarded",
  });

  return json({
    ok: failures.length === 0,
    mock: false,
    images: media.images,
    files: media.files,
    errors: failures.length ? failures.slice(0, 5) : undefined,
  });
}
