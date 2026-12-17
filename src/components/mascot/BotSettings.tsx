import { useState } from "react";
import { useBotSettings } from "../../hooks/useBotSettings";
import { useT } from "../../i18n/useT";
import type { MessageKey } from "../../i18n/locales/vi";
import { cn } from "../../lib/cn";
import { Checkbox } from "../common/Checkbox";
import { BotPortrait } from "./BotPortrait";
import {
  BOT_FREQS,
  BOT_IDS,
  BOT_MODES,
  botKey,
  type BotFreq,
  type BotId,
  type BotMode,
} from "./bots";

const MODE_LABEL: Record<BotMode, [MessageKey, MessageKey]> = {
  random: ["bot.modeRandom", "bot.modeRandomHint"],
  rotate: ["bot.modeRotate", "bot.modeRotateHint"],
  all: ["bot.modeAll", "bot.modeAllHint"],
};

const FREQ_LABEL: Record<BotFreq, MessageKey> = {
  always: "bot.freqAlways",
  often: "bot.freqOften",
  normal: "bot.freqNormal",
  rare: "bot.freqRare",
  click: "bot.freqClick",
};

/** Which bots are active and how they show up. Every change is saved and applied at once. */
export function BotSettings() {
  const t = useT();
  const s = useBotSettings();
  const [warn, setWarn] = useState(false);

  const toggle = (id: BotId, on: boolean) => {
    if (on) {
      setWarn(false);
      s.setSelected(BOT_IDS.filter((bot) => bot === id || s.selected.includes(bot)));
    } else if (s.selected.length === 1) {
      setWarn(true);
    } else {
      setWarn(false);
      s.setSelected(s.selected.filter((bot) => bot !== id));
    }
  };

  return (
    <section aria-labelledby="bot-settings-title" className="space-y-3">
      <h3 id="bot-settings-title" className="sr-only">
        {t("bot.title")}
      </h3>
      <Checkbox
        label={t("bot.enable")}
        checked={s.enabled}
        onChange={(event) => s.setEnabled(event.target.checked)}
      />

      <fieldset disabled={!s.enabled} className="space-y-4 disabled:opacity-60">
        <div className="space-y-1.5">
          <legend className="text-sm font-semibold">{t("bot.pick")}</legend>
          <div className="grid gap-1.5">
            {BOT_IDS.map((id) => {
              const checked = s.selected.includes(id);
              const name = t(botKey(id, "name"));
              return (
                <label
                  key={id}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-2 py-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary",
                    checked
                      ? "border-primary bg-surface-muted"
                      : "border-border hover:bg-surface-muted",
                  )}
                >
                  <span className="w-12 shrink-0">
                    <BotPortrait id={id} still />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{name}</span>
                  </span>
                  <input
                    type="checkbox"
                    aria-label={t("bot.enableOne", { name })}
                    checked={checked}
                    onChange={(event) => toggle(id, event.target.checked)}
                    className="size-4 shrink-0 accent-primary"
                  />
                </label>
              );
            })}
          </div>
          <p role="status" className="min-h-4 text-xs text-warning-fg">
            {warn ? t("bot.keepOne") : ""}
          </p>
        </div>

        <div className="space-y-1.5">
          <legend className="text-sm font-semibold">{t("bot.mode")}</legend>
          <div className="grid gap-1">
            {BOT_MODES.map((mode) => (
              <div key={mode} className="flex items-start gap-2 py-1 text-sm">
                <input
                  id={`bot-mode-${mode}`}
                  type="radio"
                  name="bot-mode"
                  checked={s.mode === mode}
                  onChange={() => s.setMode(mode)}
                  className="mt-1 size-4 accent-primary"
                />
                <label htmlFor={`bot-mode-${mode}`} className="cursor-pointer font-medium">
                  {t(MODE_LABEL[mode][0])}
                  <span className="block text-xs font-normal text-text-muted">
                    {t(MODE_LABEL[mode][1])}
                  </span>
                </label>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="bot-freq" className="text-sm font-semibold">
            {t("bot.freq")}
          </label>
          <select
            id="bot-freq"
            value={s.freq}
            onChange={(event) => s.setFreq(event.target.value as BotFreq)}
            className="min-h-11 w-full rounded-md border border-border-strong bg-surface px-2 text-sm sm:min-h-9"
          >
            {BOT_FREQS.map((freq) => (
              <option key={freq} value={freq}>
                {t(FREQ_LABEL[freq])}
              </option>
            ))}
          </select>
        </div>

        <div className="grid">
          <Checkbox
            label={t("bot.ctx")}
            checked={s.context}
            onChange={(event) => s.setContext(event.target.checked)}
          />
          <Checkbox
            label={t("bot.anim")}
            checked={s.animate}
            onChange={(event) => s.setAnimate(event.target.checked)}
          />
        </div>
      </fieldset>
    </section>
  );
}
