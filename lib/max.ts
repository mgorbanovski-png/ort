import { MAX_ATTACHMENTS, readSecret } from "./config";
import { downloadAllowedUrl, type DownloadedFile } from "./download";

export type MediaKind = "image" | "video" | "audio" | "file";

export type ParsedAttachment = {
  kind: MediaKind;
  url: string;
  filename: string;
  token?: string;
  photoId?: string;
};

export type ParsedUpdate = {
  updateType: string;
  mid: string;
  text: string;
  sender: string;
  attachments: ParsedAttachment[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function senderName(message: Record<string, unknown>): string {
  const sender = asRecord(message.sender);
  if (!sender) return "MAX";
  return asString(sender.name) || asString(sender.username) || "MAX";
}

function payloadUrl(payload: Record<string, unknown> | null): string {
  if (!payload) return "";
  return asString(payload.url);
}

function idString(value: unknown): string {
  if (typeof value === "string" && /^\d{1,20}$/.test(value)) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return String(value);
  return "";
}

function mediaKind(type: string): MediaKind | null {
  if (type === "image") return "image";
  if (type === "video") return "video";
  if (type === "audio") return "audio";
  if (type === "file") return "file";
  return null;
}

function filenameFor(kind: MediaKind, item: Record<string, unknown>): string {
  if (kind === "image") return "photo.jpg";
  if (kind === "video") return "video.mp4";
  if (kind === "audio") return "audio.mp3";
  return asString(item.filename) || "file.bin";
}

function parseAttachment(raw: unknown): ParsedAttachment | null {
  const item = asRecord(raw);
  if (!item) return null;
  const kind = mediaKind(asString(item.type));
  const payload = asRecord(item.payload);
  if (!kind || !payload) return null;
  const url = payloadUrl(payload);
  const token = asString(payload.token);
  const photoId = idString(payload.photo_id);
  if (!url && !token && !photoId) return null;
  return {
    kind,
    url,
    filename: filenameFor(kind, item),
    token: token || undefined,
    photoId: photoId || undefined,
  };
}

export function parseMaxUpdate(body: unknown): ParsedUpdate | { error: string } {
  const root = asRecord(body);
  if (!root) return { error: "invalid_json" };
  const updateType = asString(root.update_type) || "unknown";
  const message = asRecord(root.message);
  const innerBody = asRecord(message?.body);
  const mid = asString(innerBody?.mid) || asString(root.mid);
  const text = asString(innerBody?.text) || asString(message?.text);
  const rawAttachments = Array.isArray(innerBody?.attachments) ? innerBody.attachments : [];
  const attachments: ParsedAttachment[] = [];
  for (const item of rawAttachments) {
    if (attachments.length >= MAX_ATTACHMENTS) break;
    const parsed = parseAttachment(item);
    if (parsed) attachments.push(parsed);
  }
  return {
    updateType,
    mid,
    text,
    sender: message ? senderName(message) : "MAX",
    attachments,
  };
}

export function counts(attachments: ParsedAttachment[]): { images: number; files: number } {
  let images = 0;
  let files = 0;
  for (const item of attachments) {
    if (item.kind === "image") images += 1;
    else files += 1;
  }
  return { images, files };
}

export async function fetchMaxVideoUrl(token: string): Promise<string> {
  const videoToken = token.trim();
  if (!/^[\w-]+$/.test(videoToken)) return "";
  const auth = readSecret("MAX_BOT_TOKEN");
  let response: Response;
  try {
    response = await fetch(`https://platform-api2.max.ru/videos/${encodeURIComponent(videoToken)}`, {
      headers: { Authorization: auth },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return "";
  }
  if (!response.ok) return "";
  const data = asRecord(await response.json().catch(() => null));
  const urls = asRecord(data?.urls);
  if (!urls) return "";
  return (
    asString(urls.mp4_720) ||
    asString(urls.mp4_480) ||
    asString(urls.mp4_360) ||
    asString(urls.mp4_1080) ||
    asString(urls.mp4_240) ||
    ""
  );
}

function safeMessageId(mid: string): string {
  const value = mid.trim();
  return /^[A-Za-z0-9._-]{1,128}$/.test(value) ? value : "";
}

function attachmentsFrom(data: unknown): unknown[] {
  const root = asRecord(data);
  if (!root) return [];
  const entries = Array.isArray(root.messages) ? root.messages : [root.message ?? root];
  const found: unknown[] = [];
  for (const entry of entries) {
    const message = asRecord(entry);
    if (!message) continue;
    const body = asRecord(message.body) ?? message;
    if (Array.isArray(body.attachments)) found.push(...body.attachments);
  }
  return found;
}

async function maxGet(path: string): Promise<unknown> {
  const auth = readSecret("MAX_BOT_TOKEN");
  if (!auth) return null;
  try {
    const response = await fetch(`https://platform-api2.max.ru${path}`, {
      headers: { Authorization: auth },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  }
}

async function fetchMessageMediaUrl(mid: string, item: ParsedAttachment): Promise<string> {
  const messageId = safeMessageId(mid);
  if (!messageId) return "";
  const data = await maxGet(`/messages/${encodeURIComponent(messageId)}`);
  const parsed = attachmentsFrom(data)
    .map((raw) => parseAttachment(raw))
    .filter((entry): entry is ParsedAttachment => entry !== null && entry.kind === item.kind && entry.url !== "");
  const byToken = item.token ? parsed.find((entry) => entry.token === item.token) : undefined;
  if (byToken) return byToken.url;
  const byPhoto = item.photoId ? parsed.find((entry) => entry.photoId === item.photoId) : undefined;
  if (byPhoto) return byPhoto.url;
  return parsed.length === 1 ? parsed[0].url : "";
}

export async function downloadAttachment(
  item: ParsedAttachment,
  mid = "",
): Promise<DownloadedFile | { error: string }> {
  let url = item.url;
  if (item.kind === "video" && item.token) {
    const resolved = await fetchMaxVideoUrl(item.token);
    if (resolved) url = resolved;
  }
  if (!url) url = await fetchMessageMediaUrl(mid, item);
  if (!url) return { error: "no_url" };
  return downloadAllowedUrl(url, item.filename);
}
