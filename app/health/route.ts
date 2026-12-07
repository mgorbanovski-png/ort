import { isMock, secretsPresent } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json(
    { ok: true, mock: isMock(), secrets: secretsPresent() },
    { headers: { "cache-control": "no-store" } },
  );
}
