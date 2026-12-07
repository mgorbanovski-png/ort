import { lookup } from "node:dns/promises";
import https from "node:https";
import { BlockList, isIP } from "node:net";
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

const blocked = new BlockList();
blocked.addSubnet("0.0.0.0", 8, "ipv4");
blocked.addSubnet("10.0.0.0", 8, "ipv4");
blocked.addSubnet("100.64.0.0", 10, "ipv4");
blocked.addSubnet("127.0.0.0", 8, "ipv4");
blocked.addSubnet("169.254.0.0", 16, "ipv4");
blocked.addSubnet("172.16.0.0", 12, "ipv4");
blocked.addSubnet("192.0.0.0", 24, "ipv4");
blocked.addSubnet("192.0.2.0", 24, "ipv4");
blocked.addSubnet("192.168.0.0", 16, "ipv4");
blocked.addSubnet("198.18.0.0", 15, "ipv4");
blocked.addSubnet("198.51.100.0", 24, "ipv4");
blocked.addSubnet("203.0.113.0", 24, "ipv4");
blocked.addSubnet("224.0.0.0", 4, "ipv4");
blocked.addAddress("255.255.255.255", "ipv4");
blocked.addAddress("::", "ipv6");
blocked.addAddress("::1", "ipv6");
blocked.addSubnet("100::", 64, "ipv6");
blocked.addSubnet("2001:db8::", 32, "ipv6");
blocked.addSubnet("fc00::", 7, "ipv6");
blocked.addSubnet("fe80::", 10, "ipv6");
blocked.addSubnet("ff00::", 8, "ipv6");

function hostAllowed(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_HOSTS.has(host)) return true;
  return ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function isBlockedIp(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  const kind = isIP(address);
  if (kind === 4) return blocked.check(address, "ipv4");
  if (kind === 6) return blocked.check(address, "ipv6");
  return true;
}

function isBlockedLiteralHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|]$/g, "");
  if (host === "localhost") return true;
  if (isIP(host) && isBlockedIp(host)) return true;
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

type PinnedResponse = {
  status: number;
  headers: Headers;
  body: Uint8Array;
};

async function httpsGetPinned(url: URL, address: string, family: number): Promise<PinnedResponse> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: address,
        family,
        servername: url.hostname,
        setHost: false,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: { Host: url.hostname },
        timeout: 8000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_DOWNLOAD_BYTES) {
            req.destroy();
            reject(new Error("too_large"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          const headers = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (typeof value === "string") headers.set(key, value);
            else if (Array.isArray(value)) headers.set(key, value.join(", "));
          }
          resolve({
            status: res.statusCode ?? 0,
            headers,
            body: new Uint8Array(Buffer.concat(chunks)),
          });
        });
      },
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout"));
    });
    req.end();
  });
}

export async function downloadAllowedUrl(
  rawUrl: string,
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

    let resolved: { address: string; family: number };
    try {
      resolved = await lookup(url.hostname, { all: false });
    } catch {
      return { error: "unknown_host" };
    }
    if (isBlockedIp(resolved.address)) return { error: "private_host" };

    let response: PinnedResponse;
    try {
      response = await httpsGetPinned(url, resolved.address, resolved.family);
    } catch (error) {
      return { error: error instanceof Error && error.message === "too_large" ? "too_large" : "download_failed" };
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { error: "bad_redirect" };
      current = new URL(location, url).toString();
      continue;
    }
    if (response.status < 200 || response.status >= 300) return { error: "download_failed" };

    const declared = Number(response.headers.get("content-length") ?? 0);
    if (Number.isFinite(declared) && declared > MAX_DOWNLOAD_BYTES) {
      return { error: "too_large" };
    }
    if (response.body.byteLength > MAX_DOWNLOAD_BYTES) return { error: "too_large" };

    const contentType = (response.headers.get("content-type") ?? "application/octet-stream")
      .split(";")[0]
      .trim();
    return {
      bytes: response.body,
      contentType,
      filename: filenameFrom(url, fallbackName, contentType),
    };
  }
  return { error: "too_many_redirects" };
}
