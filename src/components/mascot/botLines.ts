import type { MessageKey } from "../../i18n/locales/vi";
import { lineKeys, moodKey, pickOne, type BotId, type SpeakingMood } from "./bots";

/**
 * Lines taken from what people were saying online (docs/design/bot-lines-checklist.md), shared by
 * every bot. `t1` belongs to T1 Con only, `tired` is said when the bot stops to rest, `route` is only said on the pages named in ROUTE_PAGES.
 */
export const POOL_SIZES = {
  greet: 8,
  cheer: 12,
  error: 10,
  idle: 8,
  fun: 12,
  season: 8,
  click: 1,
  route: 1,
  t1: 4,
  tired: 1,
} as const;
export type Pool = keyof typeof POOL_SIZES;

/** Pages where the `route` line fits (UUID and password generators). */
const ROUTE_PAGES = ["uuid-generator", "password-generator"];

export const poolKeys = (pool: Pool): MessageKey[] =>
  Array.from(
    { length: POOL_SIZES[pool] },
    (_, index) => `bot.pool.${pool}.${index + 1}` as MessageKey,
  );

let lastKey: MessageKey | null = null;

/** Pick a key, never the one said just before. */
function pick(keys: ReadonlyArray<MessageKey>): MessageKey {
  const fresh = keys.filter((key) => key !== lastKey);
  const key = pickOne(fresh.length > 0 ? fresh : keys);
  lastKey = key;
  return key;
}

const own = (id: BotId): Pool[] => (id === "mochi" ? ["t1"] : []);

/** An ordinary line: the bot's own, the shared pools, and (for T1 Con) its chants. */
export function ordinaryLine(id: BotId, path: string): MessageKey {
  const pools: Pool[] = ["greet", "cheer", "fun", "season", ...own(id)];
  if (ROUTE_PAGES.some((page) => path.includes(page))) pools.push("route");
  return pick([...lineKeys(id), ...pools.flatMap(poolKeys)]);
}

/** A line for a situation: the bot's face line plus the shared pool of that situation. */
export function situationLine(id: BotId, mood: SpeakingMood): MessageKey {
  const shared = mood === "sad" ? poolKeys("error") : mood === "sleepy" ? poolKeys("idle") : [];
  return pick([moodKey(id, mood), ...shared]);
}

/** A line after a poke: the face line, an ordinary line or the poke-only line. */
export function clickLine(id: BotId, mood: SpeakingMood, path: string): MessageKey {
  const roll = Math.random();
  if (roll < 0.35) return moodKey(id, mood);
  if (roll < 0.5) return pick([...poolKeys("click"), ...own(id).flatMap(poolKeys)]);
  return ordinaryLine(id, path);
}
