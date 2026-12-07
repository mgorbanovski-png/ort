import { MAX_DOWNLOAD_BYTES } from "./config";

const ALLOWED_HOSTS = new Set([
  "max.ru",
  "platform-api.max.ru",
  "platform-api2.max.ru",
  "okcdn.ru",
  "oneme.ru",
  "mycdn.me",
]);

const ALLOWED_SUFFIXES = [".max.ru", ".okcdn.ru", ".oneme.ru", ".mycdn.me"];

function hostAllowed(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_HOSTS.has(host)) return true;
  return ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function isBlockedLiteralHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|]$/g, "");
  if (host === "localhost" || host === "::1" || host === "0.0.0.0") return true;
  if (/^127\./.test(host)) return true;
  if (/^10\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return true;
  return false;
}

export type DownloadedFile = {
  bytes: Uint8Array;
  contentType: string;
  filename: string;
};

export type DownloadResult = DownloadedFile | { error: string };

function filenameFrom(url: URL, fallback: string, contentType: string): string {
  const last = url.pathname.split("/").filter(Boolean).pop() ?? "";
  const decoded = decodeURIComponent(last).replace(/[^A-Za-z0-9._-]/g, "_");
  if (decoded && decoded !== "_" && decoded.length < 180) return decoded;
  if (contentType.startsWith("image/")) return `${fallback}.jpg`;
  if (contentType.startsWith("video/")) return `${fallback}.mp4`;
  if (contentType.startsWith("audio/")) return `${fallback}.mp3`;
  return fallback;
}

export async function downloadAllowedUrl(
  rawUrl: string,
  authToken?: string,
  fallbackName = "attachment",
): Promise<DownloadResult> {
  let current = rawUrl;
  for (let hop = 0; hop < 3; hop += 1) {
    let url: URL;
    try {
      url = new URL(current);
    } catch {
      return { error: "invalid_url" };
    }
    if (url.protocol !== "https:") return { error: "insecure_url" };
    if (url.port && url.port !== "443") return { error: "bad_port" };
    if (isBlockedLiteralHost(url.hostname) || !hostAllowed(url.hostname)) {
      return { error: "unknown_host" };
    }

    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = authToken;

    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        headers,
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      return { error: "download_failed" };
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { error: "bad_redirect" };
      current = new URL(location, url).toString();
      continue;
    }
    if (!response.ok) return { error: "download_failed" };

    const declared = Number(response.headers.get("content-length") ?? 0);
    if (Number.isFinite(declared) && declared > MAX_DOWNLOAD_BYTES) {
      return { error: "too_large" };
    }

    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.byteLength > MAX_DOWNLOAD_BYTES) return { error: "too_large" };

    const contentType = (response.headers.get("content-type") ?? "application/octet-stream")
      .split(";")[0]
      .trim();
    return {
      bytes: buffer,
      contentType,
      filename: filenameFrom(url, fallbackName, contentType),
    };
  }
  return { error: "too_many_redirects" };
}
