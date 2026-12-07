import { timingSafeEqual } from "node:crypto";
import { isDeployed, readSecret } from "./config";

const SECRET_HEADER = "x-max-bot-api-secret";

function equal(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function webhookSecretFrom(request: Request): string {
  return request.headers.get(SECRET_HEADER) ?? "";
}

export type SecretCheck =
  | { ok: true }
  | { ok: false; status: number; error: string };

export function checkWebhookSecret(request: Request): SecretCheck {
  const expected = readSecret("MAX_WEBHOOK_SECRET");
  if (expected === "") {
    if (isDeployed()) {
      return { ok: false, status: 401, error: "webhook_secret_required" };
    }
    return { ok: true };
  }
  if (!equal(webhookSecretFrom(request), expected)) {
    return { ok: false, status: 401, error: "unauthorized" };
  }
  return { ok: true };
}
