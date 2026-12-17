import type { MessageKey } from "../../i18n/locales/vi";

export const BOT_IDS = ["dog", "pig", "pup", "mochi"] as const;
export type BotId = (typeof BOT_IDS)[number];

export type Mood = "normal" | "happy" | "wow" | "special" | "wink" | "sad" | "sleepy" | "hype";
/** Faces a plain click can show. */
export const CLICK_MOODS: ReadonlyArray<Mood> = ["happy", "wow", "wink", "hype"];
/** Faces that have a line of their own. */
export type SpeakingMood = "happy" | "wow" | "wink" | "hype" | "sad" | "sleepy";

export const BOT_MODES = ["random", "rotate", "all"] as const;
export type BotMode = (typeof BOT_MODES)[number];

/** `always`: one bot walks all the time; `often`..`rare`: visits; `click`: parked in the corner. */
export const BOT_FREQS = ["always", "often", "normal", "rare", "click"] as const;
export type BotFreq = (typeof BOT_FREQS)[number];

/** Delay between visits in milliseconds, [min, max]. "always" and "click" keep the bot on screen. */
export const FREQ_MS: Record<Exclude<BotFreq, "always" | "click">, readonly [number, number]> = {
  often: [50_000, 70_000],
  normal: [90_000, 120_000],
  rare: [240_000, 360_000],
};

/** Seconds a bot needs to cross the window and come back. */
export const WALK_SECONDS: Record<BotId, number> = { dog: 20, pig: 26, pup: 32, mochi: 23 };

export const LINES_PER_BOT = 8;

/** Little pictures thrown up when the bot is poked. */
export const BOT_PARTICLES: Record<BotId, ReadonlyArray<string>> = {
  dog: ["🐾", "❤️", "✨"],
  pig: ["🍼", "🍃", "💗"],
  pup: ["💤", "⭐", "✨"],
  mochi: ["📣", "🔥", "⭐"],
};

/** The move a bot makes on its fifth poke. */
export const SPECIAL_MOVE: Record<BotId, "spin" | "sip" | "sleep" | "shake"> = {
  dog: "spin",
  pig: "sip",
  pup: "sleep",
  mochi: "shake",
};

/** The bot that is on when nothing was chosen. */
export const DEFAULT_BOT: BotId = "mochi";

export const isBotId = (value: unknown): value is BotId =>
  typeof value === "string" && (BOT_IDS as ReadonlyArray<string>).includes(value);

/** Message key of one string of a bot (name, desc, lineN, special, mood.x). */
export const botKey = (id: BotId, part: string): MessageKey => `bot.${id}.${part}` as MessageKey;

export const lineKeys = (id: BotId): MessageKey[] =>
  Array.from({ length: LINES_PER_BOT }, (_, index) => botKey(id, `line${index + 1}`));

export const moodKey = (id: BotId, mood: SpeakingMood): MessageKey => botKey(id, `mood.${mood}`);

/** Stored list of bot ids: unknown ids are dropped, and the list is never empty. */
export function parseSelected(raw: string): BotId[] {
  const ids = raw.split(",").filter(isBotId);
  const unique = BOT_IDS.filter((id) => ids.includes(id));
  return unique.length > 0 ? unique : [DEFAULT_BOT];
}

export const pickOne = <T>(items: ReadonlyArray<T>): T =>
  items[Math.floor(Math.random() * items.length)]!;
