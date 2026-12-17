import {
  BOT_FREQS,
  DEFAULT_BOT,
  BOT_MODES,
  parseSelected,
  type BotFreq,
  type BotId,
  type BotMode,
} from "../components/mascot/bots";
import { STORAGE_KEYS } from "../lib/storage";
import { parseBoolean, parseString, useStoredValue } from "./useStoredValue";

const oneOf =
  <T extends string>(values: ReadonlyArray<T>) =>
  (raw: unknown): T | undefined =>
    values.find((value) => value === raw);

export interface BotSettings {
  enabled: boolean;
  selected: BotId[];
  mode: BotMode;
  freq: BotFreq;
  animate: boolean;
  context: boolean;
  setEnabled: (next: boolean) => void;
  setSelected: (next: BotId[]) => void;
  setMode: (next: BotMode) => void;
  setFreq: (next: BotFreq) => void;
  setAnimate: (next: boolean) => void;
  setContext: (next: boolean) => void;
}

/** The Kun bot preferences, kept on this device (never any typed content). */
export function useBotSettings(): BotSettings {
  const [enabled, setEnabled] = useStoredValue(STORAGE_KEYS.botEnabled, parseBoolean, true);
  const [selectedRaw, setSelectedRaw] = useStoredValue(
    STORAGE_KEYS.botSelected,
    parseString,
    DEFAULT_BOT,
  );
  const [mode, setMode] = useStoredValue<BotMode>(STORAGE_KEYS.botMode, oneOf(BOT_MODES), "random");
  const [freq, setFreq] = useStoredValue<BotFreq>(STORAGE_KEYS.botFreq, oneOf(BOT_FREQS), "always");
  const [animate, setAnimate] = useStoredValue(STORAGE_KEYS.botAnim, parseBoolean, true);
  const [context, setContext] = useStoredValue(STORAGE_KEYS.botContext, parseBoolean, true);
  return {
    enabled,
    selected: parseSelected(selectedRaw),
    mode,
    freq,
    animate,
    context,
    setEnabled,
    setSelected: (next) => setSelectedRaw(next.join(",")),
    setMode,
    setFreq,
    setAnimate,
    setContext,
  };
}
