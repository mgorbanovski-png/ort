export type BridgeEvent = {
  at: string;
  updateType: string;
  images: number;
  files: number;
  mock: boolean;
  note: string;
};

const MAX_EVENTS = 20;

const g = globalThis as typeof globalThis & { __ortEvents?: BridgeEvent[] };
g.__ortEvents ??= [];

export function recordEvent(event: Omit<BridgeEvent, "at">): BridgeEvent {
  const full: BridgeEvent = { at: new Date().toISOString(), ...event };
  const list = g.__ortEvents!;
  list.unshift(full);
  if (list.length > MAX_EVENTS) list.length = MAX_EVENTS;
  return full;
}

export function recentEvents(): BridgeEvent[] {
  return [...(g.__ortEvents ?? [])];
}

const gMids = globalThis as typeof globalThis & { __ortMids?: Map<string, number> };
gMids.__ortMids ??= new Map();
const MID_TTL_MS = 10 * 60 * 1000;

export function seenMid(mid: string): boolean {
  const now = Date.now();
  const map = gMids.__ortMids!;
  for (const [key, exp] of map) {
    if (exp <= now) map.delete(key);
  }
  if (map.has(mid)) return true;
  map.set(mid, now + MID_TTL_MS);
  return false;
}
