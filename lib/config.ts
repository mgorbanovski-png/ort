export const SECRET_NAMES = [
  "MAX_BOT_TOKEN",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
  "MAX_WEBHOOK_SECRET",
] as const;

export type SecretName = (typeof SECRET_NAMES)[number];

export type SecretFlags = Record<SecretName, boolean>;

export function readSecret(name: SecretName): string {
  return (process.env[name] ?? "").trim();
}

export function secretsPresent(): SecretFlags {
  return {
    MAX_BOT_TOKEN: readSecret("MAX_BOT_TOKEN") !== "",
    TELEGRAM_BOT_TOKEN: readSecret("TELEGRAM_BOT_TOKEN") !== "",
    TELEGRAM_CHAT_ID: readSecret("TELEGRAM_CHAT_ID") !== "",
    MAX_WEBHOOK_SECRET: readSecret("MAX_WEBHOOK_SECRET") !== "",
  };
}

export function isMock(): boolean {
  return (
    readSecret("MAX_BOT_TOKEN") === "" ||
    readSecret("TELEGRAM_BOT_TOKEN") === "" ||
    readSecret("TELEGRAM_CHAT_ID") === ""
  );
}

export function isDeployed(): boolean {
  return Boolean(process.env.CURSOR_APP_ID || process.env.VERCEL);
}

export const MAX_JSON_BYTES = 256 * 1024;
export const MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_ATTACHMENTS = 10;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX = 30;
