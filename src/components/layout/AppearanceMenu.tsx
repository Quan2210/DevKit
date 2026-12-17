import { Bot, Palette, RotateCcw, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppearance } from "../../hooks/useAppearance";
import { useT } from "../../i18n/useT";
import type { MessageKey } from "../../i18n/locales/vi";
import {
  PRESETS,
  normalizeHex,
  resolveAppearance,
  type Appearance,
  type NavStyle,
  type RegionId,
} from "../../lib/appearance";
import { cn } from "../../lib/cn";
import { storage } from "../../lib/storage";
import { Button } from "../common/Button";
import { Checkbox } from "../common/Checkbox";
import { Dialog } from "../common/Dialog";
import { Segmented } from "../common/Segmented";
import { StatusBadge } from "../common/StatusBadge";
import { Tabs } from "../common/Tabs";
import { BotSettings } from "../mascot/BotSettings";
import { DraftSettings } from "./DraftSettings";
import { ThemeSwitcher } from "./ThemeSwitcher";

const REGIONS: ReadonlyArray<{ id: RegionId; label: MessageKey }> = [
  { id: "page", label: "appearance.regionPage" },
  { id: "nav", label: "appearance.regionNav" },
  { id: "panel", label: "appearance.regionPanel" },
  { id: "status", label: "appearance.regionStatus" },
];

const PRESET_LABEL: Record<string, MessageKey> = {
  teal: "appearance.teal",
  blue: "appearance.blue",
  violet: "appearance.violet",
  pink: "appearance.pink",
  orange: "appearance.orange",
  green: "appearance.green",
  slate: "appearance.slate",
};

/** One choice of base colour: a radio with a swatch and its name (colour is never the only cue). */
function BaseOption({
  checked,
  onSelect,
  swatch,
  label,
}: {
  checked: boolean;
  onSelect: () => void;
  swatch: string | null;
  label: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 sm:min-h-9 cursor-pointer items-center gap-2 rounded-md border px-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary",
        checked
          ? "border-primary bg-surface-muted font-medium"
          : "border-border hover:bg-surface-muted",
      )}
    >
      <input
        type="radio"
        name="appearance-base"
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <span
        aria-hidden
        className="size-4 shrink-0 rounded-full border border-border-strong"
        style={swatch ? { backgroundColor: swatch } : undefined}
      />
      {label}
    </label>
  );
}

/** The panel: choose a base colour and where it applies. Every change is saved and applied at once. */
function AppearancePanel() {
  const t = useT();
  const [appearance, setAppearance, reset] = useAppearance();
  const [draft, setDraft] = useState<string | null>(null);
  const [blurred, setBlurred] = useState(false);
  const custom = appearance.base !== null;
  const resolved = custom ? resolveAppearance(appearance) : null;

  const change = (patch: Partial<Appearance>) => setAppearance({ ...appearance, ...patch });
  const pick = (hex: string | null) => {
    setDraft(null);
    setBlurred(false);
    if (hex === null) reset();
    else change({ base: hex });
  };

  const shown = draft ?? appearance.base ?? "";
  const invalid = draft !== null && draft.trim() !== "" && normalizeHex(draft) === null && blurred;
  const statusKey: MessageKey | null = resolved
    ? resolved.status === "ok"
      ? "appearance.ok"
      : resolved.status === "adjusted"
        ? "appearance.adjusted"
        : "appearance.rejected"
    : null;

  return (
    // Tall content must scroll inside the popover: it sits in a sticky header, so the page cannot scroll to it.
    <div className="max-h-[calc(100dvh-5rem)] space-y-4 overflow-y-auto pr-1">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">{t("appearance.base")}</legend>
        <div className="grid grid-cols-2 gap-1.5">
          <BaseOption
            checked={!custom}
            onSelect={() => pick(null)}
            swatch={null}
            label={t("appearance.default")}
          />
          {PRESETS.map((preset) => (
            <BaseOption
              key={preset.id}
              checked={appearance.base === preset.hex}
              onSelect={() => pick(preset.hex)}
              swatch={preset.hex}
              label={t(PRESET_LABEL[preset.id]!)}
            />
          ))}
        </div>
        <div className="flex items-end gap-2 pt-1">
          <input
            type="color"
            aria-label={t("appearance.picker")}
            title={t("appearance.picker")}
            value={appearance.base ?? PRESETS[0]!.hex}
            onChange={(event) => pick(event.target.value)}
            className="size-11 shrink-0 cursor-pointer rounded-md border border-border-strong bg-surface p-1"
          />
          <div className="min-w-0 flex-1">
            <label htmlFor="appearance-hex" className="mb-1 block text-xs font-medium">
              {t("appearance.hex")}
            </label>
            <input
              id="appearance-hex"
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={7}
              value={shown}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? "appearance-hex-error" : undefined}
              onChange={(event) => {
                setDraft(event.target.value);
                setBlurred(false);
                if (/^#?[0-9a-f]{6}$/i.test(event.target.value.trim())) {
                  change({ base: normalizeHex(event.target.value)! });
                }
              }}
              onBlur={() => {
                const hex = draft === null ? null : normalizeHex(draft);
                if (hex) pick(hex);
                else setBlurred(true);
              }}
              className={cn(
                "min-h-11 sm:min-h-9 w-full rounded-md border bg-surface px-2 font-mono text-sm",
                invalid ? "border-danger" : "border-border-strong",
              )}
            />
          </div>
        </div>
        {invalid ? (
          <p id="appearance-hex-error" role="alert" className="text-sm text-danger">
            {t("appearance.hexInvalid")}
          </p>
        ) : null}
      </fieldset>

      {custom ? null : <p className="text-sm text-text-muted">{t("appearance.pickToEnable")}</p>}

      <fieldset disabled={!custom} className="space-y-3 disabled:opacity-60">
        <div>
          <legend className="mb-1 text-sm font-semibold">{t("appearance.apply")}</legend>
          <div className="grid grid-cols-2 gap-x-2">
            {REGIONS.map((region) => (
              <Checkbox
                key={region.id}
                label={t(region.label)}
                checked={appearance.regions[region.id]}
                onChange={(event) =>
                  change({
                    regions: { ...appearance.regions, [region.id]: event.target.checked },
                  })
                }
              />
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-sm font-semibold">{t("appearance.navStyle")}</div>
          <Segmented<NavStyle>
            label={t("appearance.navStyle")}
            value={appearance.navStyle}
            onChange={(navStyle) => change({ navStyle })}
            options={[
              { value: "tint", label: t("appearance.navTint") },
              { value: "solid", label: t("appearance.navSolid") },
            ]}
          />
        </div>
      </fieldset>

      <div role="status" className="min-h-7">
        {resolved && statusKey ? (
          <StatusBadge
            tone={
              resolved.status === "ok"
                ? "success"
                : resolved.status === "adjusted"
                  ? "info"
                  : "warning"
            }
          >
            {t(statusKey)}
          </StatusBadge>
        ) : null}
      </div>
      {custom && !storage.persistent ? (
        <p className="text-sm text-text-muted">{t("appearance.notSaved")}</p>
      ) : null}

      <Button
        icon={<RotateCcw aria-hidden className="size-4" />}
        onClick={() => pick(null)}
        disabled={!custom}
      >
        {t("appearance.reset")}
      </Button>
    </div>
  );
}

export const OPEN_SETTINGS_EVENT = "devkit:open-settings";

/** Ask the settings dialog to open, on the given tab ("colors", "bot" or "data"). */
export function openSettings(tab: "colors" | "bot" | "data"): void {
  window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT, { detail: tab }));
}

/**
 * Top-nav button that opens the settings dialog, grouped in tabs by purpose: frame colours, the Kun
 * bots, and what is kept on this device. A dot in the chosen colour shows that a custom colour is on.
 */
export function AppearanceMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<{ n: number; tab: string }>({ n: 0, tab: "colors" });
  const [appearance] = useAppearance();
  const icon = (
    <span className="relative inline-flex">
      <Palette aria-hidden className="size-4" />
      {appearance.base ? (
        <span
          aria-hidden
          className="absolute -top-1 -right-1 size-2 rounded-full border border-surface"
          style={{ backgroundColor: appearance.base }}
        />
      ) : null}
    </span>
  );

  // Other parts of the page (the bot in the sidebar) open the dialog on a given tab.
  useEffect(() => {
    const onOpen = (event: Event) => {
      const tab = (event as CustomEvent<string>).detail;
      setRequest((prev) => ({ n: prev.n + 1, tab: typeof tab === "string" ? tab : "colors" }));
      setOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpen);
  }, []);

  return (
    <>
      <button
        type="button"
        title={t("appearance.button")}
        aria-label={t("appearance.button")}
        aria-haspopup="dialog"
        className="inline-flex size-11 items-center justify-center rounded-md text-text hover:bg-surface-muted sm:size-9"
        onClick={() => setOpen(true)}
      >
        {icon}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("appearance.title")} size="lg">
        <Tabs
          key={request.n}
          initial={request.tab}
          label={t("settings.tabs")}
          items={[
            {
              id: "colors",
              label: t("settings.tabColors"),
              icon: <Palette className="size-4" />,
              content: (
                <div className="space-y-4">
                  {/* Below sm the three theme buttons live here, so the top bar keeps room for the tool name. */}
                  <div className="space-y-1 sm:hidden">
                    <div className="text-sm font-semibold">{t("theme.label")}</div>
                    <ThemeSwitcher />
                  </div>
                  <AppearancePanel />
                </div>
              ),
            },
            {
              id: "bot",
              label: t("settings.tabBot"),
              icon: <Bot className="size-4" />,
              content: <BotSettings />,
            },
            {
              id: "data",
              label: t("settings.tabData"),
              icon: <ShieldCheck className="size-4" />,
              content: <DraftSettings />,
            },
          ]}
        />
      </Dialog>
    </>
  );
}
