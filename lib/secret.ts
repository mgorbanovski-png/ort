import { timingSafeEqual } from "node:crypto";
import { isDeployed, readSecret } from "./config";

const SECRET_HEADER = "x-max-bot-api-secret";
const SECRET_PATTERN = /^[A-Za-z0-9_-]{5,256}$/;

function equal(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function isValidWebhookSecret(value: string): boolean {
  return SECRET_PATTERN.test(value);
}

export function webhookSecretFrom(request: Request): string {
  return request.headers.get(SECRET_HEADER) ?? "";
}

export type SecretCheck =
  | { ok: true }
  | { ok: false; status: number; error: string };

export function checkWebhookSecret(request: Request): SecretCheck {
  const expected = readSecret("MAX_WEBHOOK_SECRET");
  if (!isValidWebhookSecret(expected)) {
    if (isDeployed()) {
      return { ok: false, status: 401, error: "webhook_secret_required" };
    }
    if (expected === "") return { ok: true };
    return { ok: false, status: 401, error: "unauthorized" };
  }
  if (!equal(webhookSecretFrom(request), expected)) {
    return { ok: false, status: 401, error: "unauthorized" };
  }
  return { ok: true };
}
