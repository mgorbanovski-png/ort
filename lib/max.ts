import { MAX_ATTACHMENTS, readSecret } from "./config";
import { downloadAllowedUrl, type DownloadedFile } from "./download";

export type MediaKind = "image" | "video" | "audio" | "file";

export type ParsedAttachment = {
  kind: MediaKind;
  url: string;
  filename: string;
  token?: string;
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

function parseAttachment(raw: unknown): ParsedAttachment | null {
  const item = asRecord(raw);
  if (!item) return null;
  const type = asString(item.type);
  const payload = asRecord(item.payload);
  const url = payloadUrl(payload);
  if (!url) return null;
  const token = asString(payload?.token);
  if (type === "image") {
    return { kind: "image", url, filename: "photo.jpg", token };
  }
  if (type === "video") {
    return { kind: "video", url, filename: "video.mp4", token };
  }
  if (type === "audio") {
    return { kind: "audio", url, filename: "audio.mp3", token };
  }
  if (type === "file") {
    const filename = asString(item.filename) || "file.bin";
    return { kind: "file", url, filename, token };
  }
  return null;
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

export async function downloadAttachment(item: ParsedAttachment): Promise<DownloadedFile | { error: string }> {
  let url = item.url;
  if (item.kind === "video") {
    const resolved = item.token ? await fetchMaxVideoUrl(item.token) : "";
    if (resolved) url = resolved;
  }
  return downloadAllowedUrl(url, readSecret("MAX_BOT_TOKEN") || undefined, item.filename);
}
