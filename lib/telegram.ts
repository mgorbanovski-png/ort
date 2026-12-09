import { readSecret } from "./config";
import type { DownloadedFile } from "./download";

const TELEGRAM_API = "https://api.telegram.org";

type TelegramResult = { ok: true } | { ok: false; error: string };

function apiUrl(method: string): string {
  return `${TELEGRAM_API}/bot${readSecret("TELEGRAM_BOT_TOKEN")}/${method}`;
}

function chatId(): string {
  return readSecret("TELEGRAM_CHAT_ID");
}

function threadId(): string {
  const fromEnv = (process.env.TELEGRAM_MESSAGE_THREAD_ID ?? "").trim();
  return fromEnv || "35188";
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function fillChat(form: FormData): void {
  form.set("chat_id", chatId());
  const thread = threadId();
  if (/^\d+$/.test(thread)) form.set("message_thread_id", thread);
}

async function telegramError(response: Response): Promise<string> {
  const raw = await response.text().catch(() => "");
  try {
    const parsed = JSON.parse(raw) as { description?: unknown };
    if (typeof parsed.description === "string" && parsed.description.trim()) {
      return truncate(parsed.description.trim(), 180);
    }
  } catch {
    // Telegram sometimes returns a non-JSON body.
  }
  return "telegram_failed";
}

async function postForm(method: string, form: FormData): Promise<TelegramResult> {
  let response: Response;
  try {
    response = await fetch(apiUrl(method), {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, error: "telegram_unreachable" };
  }
  if (!response.ok) return { ok: false, error: await telegramError(response) };
  return { ok: true };
}

export async function sendTelegramText(text: string): Promise<TelegramResult> {
  const form = new FormData();
  fillChat(form);
  form.set("text", truncate(text, 4000));
  return postForm("sendMessage", form);
}

function filePart(file: DownloadedFile): File {
  const bytes = new Uint8Array(file.bytes);
  return new File([bytes], file.filename, {
    type: file.contentType || "application/octet-stream",
  });
}

export async function sendTelegramPhoto(
  file: DownloadedFile,
  caption: string,
): Promise<TelegramResult> {
  const form = new FormData();
  fillChat(form);
  if (caption) form.set("caption", truncate(caption, 1024));
  form.set("photo", filePart(file), file.filename);
  return postForm("sendPhoto", form);
}

export async function sendTelegramDocument(
  file: DownloadedFile,
  caption: string,
): Promise<TelegramResult> {
  const form = new FormData();
  fillChat(form);
  if (caption) form.set("caption", truncate(caption, 1024));
  form.set("document", filePart(file), file.filename);
  return postForm("sendDocument", form);
}

export async function sendTelegramVideo(
  file: DownloadedFile,
  caption: string,
): Promise<TelegramResult> {
  const form = new FormData();
  fillChat(form);
  if (caption) form.set("caption", truncate(caption, 1024));
  form.set("video", filePart(file), file.filename);
  return postForm("sendVideo", form);
}

export async function sendTelegramAudio(
  file: DownloadedFile,
  caption: string,
): Promise<TelegramResult> {
  const form = new FormData();
  fillChat(form);
  if (caption) form.set("caption", truncate(caption, 1024));
  form.set("audio", filePart(file), file.filename);
  return postForm("sendAudio", form);
}
