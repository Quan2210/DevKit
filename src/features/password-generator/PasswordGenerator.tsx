import { Eye, EyeOff, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { IconButton } from "../../components/common/IconButton";
import { Input } from "../../components/common/Input";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ToolShell } from "../../components/layout/ToolShell";
import { useHotkeys } from "../../hooks/useHotkeys";
import { useIsClient } from "../../hooks/useIsClient";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { flag, intBetween, oneOf, readParam } from "../../lib/share";
import { MOD_ENTER_ARIA, MOD_ENTER_LABEL } from "../../lib/shortcuts";
import { getTool } from "../../registry/tools.meta";
import {
  GROUPS,
  MAX_COUNT,
  MAX_LENGTH,
  MAX_STRING_LENGTH,
  MAX_WORDS,
  MIN_COUNT,
  MIN_LENGTH,
  MIN_WORDS,
  generatePassphrases,
  generatePasswords,
  generateStrings,
  strengthOf,
  type CharGroup,
  type Strength,
  type StringKind,
} from "./core/generate";
import { webCryptoFill } from "./core/random";

type Mode = "password" | "passphrase" | "string";

const MODES: ReadonlyArray<Mode> = ["password", "passphrase", "string"];
const LENGTH_PRESETS = [16, 24, 32, 64] as const;

const GROUP_LABEL: Record<CharGroup, MessageKey> = {
  lower: "password.groupLower",
  upper: "password.groupUpper",
  digit: "password.groupDigit",
  symbol: "password.groupSymbol",
};
const STRENGTH_LABEL: Record<Strength, MessageKey> = {
  weak: "password.strength.weak",
  fair: "password.strength.fair",
  strong: "password.strength.strong",
  veryStrong: "password.strength.veryStrong",
};
const STRENGTH_TONE: Record<Strength, "danger" | "warning" | "info" | "success"> = {
  weak: "danger",
  fair: "warning",
  strong: "info",
  veryStrong: "success",
};
const GENERATE_LABEL: Record<Mode, MessageKey> = {
  password: "password.generatePassword",
  passphrase: "password.generatePassphrase",
  string: "password.generateString",
};

export function PasswordGenerator() {
  const t = useT();
  const tool = getTool("password");
  const [mode, setMode] = useState<Mode>("password");
  const [length, setLength] = useState("20");
  const [count, setCount] = useState("5");
  const [groups, setGroups] = useState<CharGroup[]>(["lower", "upper", "digit", "symbol"]);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
  const [wordCount, setWordCount] = useState("6");
  const [separator, setSeparator] = useState("-");
  const [capitalize, setCapitalize] = useState(false);
  const [addNumber, setAddNumber] = useState(false);
  const [kind, setKind] = useState<StringKind>("hex");
  const [stringLength, setStringLength] = useState("32");
  const [charset, setCharset] = useState("abcdefghijklmnopqrstuvwxyz0123456789");
  const [hidden, setHidden] = useState(false);
  // Per-value choice that beats the global setting; keyed by the value, so a new draw starts clean.
  const [overrideState, setOverrideState] = useState<{
    draw: unknown;
    map: ReadonlyMap<string, boolean>;
  }>({ draw: null, map: new Map() });
  const [nonce, setNonce] = useState(0);
  // "Copy all" while values are hidden asks first: the clipboard would carry what the screen hides.
  const [confirmCopy, setConfirmCopy] = useState(false);

  // Share link: mode, length and character groups only; never a generated value.
  useSharedOptions((params) => {
    const sharedMode = readParam(params, "mode", oneOf(MODES));
    if (sharedMode) setMode(sharedMode);
    const sharedLength = readParam(params, "length", intBetween(MIN_LENGTH, MAX_LENGTH));
    if (sharedLength !== undefined) setLength(String(sharedLength));
    const rawGroups = params.get("groups");
    if (rawGroups !== null) {
      const known = Object.keys(GROUPS) as CharGroup[];
      const picked = known.filter((group) => rawGroups.split(",").includes(group));
      if (picked.length > 0) setGroups(picked);
    }
    const sharedAmbiguous = readParam(params, "noAmbiguous", flag);
    if (sharedAmbiguous !== undefined) setExcludeAmbiguous(sharedAmbiguous);
  });
  const [words, setWords] = useState<readonly string[] | null>(null);

  // Random values exist only in the browser: the prerendered page must not contain one.
  const isClient = useIsClient();
  const fill = useMemo(() => (isClient ? webCryptoFill() : null), [isClient]);

  // The EFF list (~60 KB) is fetched only when passphrases are first wanted.
  useEffect(() => {
    if (mode !== "passphrase" || words !== null) return;
    let live = true;
    void import("./core/wordlist").then((module) => {
      if (live) setWords(module.WORDS);
    });
    return () => {
      live = false;
    };
  }, [mode, words]);

  const result = useMemo(() => {
    if (!fill?.ok) return null;
    const n = Number(count);
    // `nonce` is read so that pressing the button draws again with the same options.
    void nonce;
    if (mode === "password") {
      return generatePasswords(
        { length: Number(length), groups, excludeAmbiguous, count: n },
        fill.value,
      );
    }
    if (mode === "passphrase") {
      if (words === null) return null;
      return generatePassphrases(
        { words: Number(wordCount), separator, capitalize, addNumber, count: n },
        words,
        fill.value,
      );
    }
    return generateStrings({ kind, length: Number(stringLength), charset, count: n }, fill.value);
  }, [
    fill,
    nonce,
    mode,
    length,
    count,
    groups,
    excludeAmbiguous,
    wordCount,
    separator,
    capitalize,
    addNumber,
    kind,
    stringLength,
    charset,
    words,
  ]);

  const generated = result?.ok ? result.value : null;
  // Choices belong to one draw: a new draw starts clean and the old plaintext is not kept.
  const overrides =
    overrideState.draw === generated ? overrideState.map : new Map<string, boolean>();
  const error =
    fill && !fill.ok ? fill.error.message : result && !result.ok ? result.error.message : null;
  const strength = generated ? strengthOf(generated.entropy) : null;
  const regenerate = () => {
    setConfirmCopy(false);
    setNonce((n) => n + 1);
  };
  const lengthNumber = Number(length);
  const sliderValue = Number.isFinite(lengthNumber)
    ? Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(lengthNumber)))
    : MIN_LENGTH;
  const copyAllText = () => generated?.values.join("\n") ?? "";
  useHotkeys([{ key: "Enter", mod: true, allowInInput: true, handler: regenerate }]);

  const toggleGroup = (group: CharGroup, on: boolean) =>
    setGroups((current) =>
      (Object.keys(GROUPS) as CharGroup[]).filter((g) => (g === group ? on : current.includes(g))),
    );

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <Segmented<Mode>
            label={t("password.mode")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "password", label: t("password.modePassword") },
              { value: "passphrase", label: t("password.modePassphrase") },
              { value: "string", label: t("password.modeString") },
            ]}
          />
          <Button
            variant="primary"
            icon={<RefreshCw aria-hidden className="size-4" />}
            onClick={regenerate}
            title={t("shortcut.hint", { label: t(GENERATE_LABEL[mode]), keys: MOD_ENTER_LABEL })}
            aria-keyshortcuts={MOD_ENTER_ARIA}
            disabled={!fill?.ok}
          >
            {t(GENERATE_LABEL[mode])}
          </Button>
          {hidden ? (
            <Button
              variant="secondary"
              aria-expanded={confirmCopy}
              disabled={!generated}
              onClick={() => setConfirmCopy((open) => !open)}
            >
              {t("password.copyAll")}
            </Button>
          ) : (
            <CopyButton
              variant="secondary"
              label={t("password.copyAll")}
              text={copyAllText}
              disabled={!generated}
            />
          )}
          <ShareSettingsButton
            params={{
              mode: mode === "password" ? undefined : mode,
              length: mode === "password" && /^\d+$/.test(length) ? length : undefined,
              groups: mode === "password" ? groups.join(",") : undefined,
              noAmbiguous: mode === "password" && excludeAmbiguous ? "1" : undefined,
            }}
          />
        </>
      }
      notice={
        error || (hidden && confirmCopy) ? (
          <div className="space-y-2">
            {error ? <ErrorBanner title={error} /> : null}
            {hidden && confirmCopy ? (
              <Notice tone="warning">
                <p>{t("password.copyHiddenWarning")}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <CopyButton
                    variant="secondary"
                    label={t("password.copyHiddenConfirm")}
                    text={copyAllText}
                  />
                  <Button variant="ghost" onClick={() => setConfirmCopy(false)}>
                    {t("password.copyHiddenCancel")}
                  </Button>
                </div>
              </Notice>
            ) : null}
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-3">
        <Panel title={t("password.mode")}>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3 p-3">
            {mode === "password" ? (
              <>
                <div className="flex min-w-64 flex-col gap-1.5">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="w-28">
                      <Input
                        label={t("password.length")}
                        type="number"
                        inputMode="numeric"
                        min={MIN_LENGTH}
                        max={MAX_LENGTH}
                        value={length}
                        onChange={(event) => setLength(event.target.value)}
                      />
                    </div>
                    <div
                      role="group"
                      aria-label={t("password.lengthPresets")}
                      className="flex flex-wrap gap-1.5"
                    >
                      {LENGTH_PRESETS.map((preset) => (
                        <Button
                          key={preset}
                          variant="secondary"
                          aria-pressed={Number(length) === preset}
                          className={cn(
                            "min-w-11 px-2.5",
                            Number(length) === preset && "border-primary bg-surface-muted",
                          )}
                          onClick={() => setLength(String(preset))}
                        >
                          {preset}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={MIN_LENGTH}
                    max={MAX_LENGTH}
                    value={sliderValue}
                    aria-label={t("password.lengthSlider")}
                    onChange={(event) => setLength(event.target.value)}
                    className="h-11 w-full accent-primary sm:h-5"
                  />
                </div>
                <div
                  role="group"
                  aria-label={t("password.groups")}
                  className="flex flex-wrap items-center gap-x-4"
                >
                  {(Object.keys(GROUPS) as CharGroup[]).map((group) => (
                    <Checkbox
                      key={group}
                      label={t(GROUP_LABEL[group])}
                      checked={groups.includes(group)}
                      onChange={(event) => toggleGroup(group, event.target.checked)}
                    />
                  ))}
                  <Checkbox
                    label={t("password.excludeAmbiguous")}
                    checked={excludeAmbiguous}
                    onChange={(event) => setExcludeAmbiguous(event.target.checked)}
                  />
                </div>
              </>
            ) : null}
            {mode === "passphrase" ? (
              <>
                <div className="w-28">
                  <Input
                    label={t("password.words")}
                    type="number"
                    inputMode="numeric"
                    min={MIN_WORDS}
                    max={MAX_WORDS}
                    value={wordCount}
                    onChange={(event) => setWordCount(event.target.value)}
                  />
                </div>
                <div className="w-28">
                  <Input
                    label={t("password.separator")}
                    maxLength={3}
                    spellCheck={false}
                    autoComplete="off"
                    value={separator}
                    onChange={(event) => setSeparator(event.target.value)}
                  />
                </div>
                <Checkbox
                  label={t("password.capitalize")}
                  checked={capitalize}
                  onChange={(event) => setCapitalize(event.target.checked)}
                />
                <Checkbox
                  label={t("password.addNumber")}
                  checked={addNumber}
                  onChange={(event) => setAddNumber(event.target.checked)}
                />
              </>
            ) : null}
            {mode === "string" ? (
              <>
                <Segmented<StringKind>
                  label={t("password.stringKind")}
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: "hex", label: t("password.kindHex") },
                    { value: "base64url", label: t("password.kindBase64url") },
                    { value: "custom", label: t("password.kindCustom") },
                  ]}
                />
                <div className="w-32">
                  <Input
                    label={t("password.length")}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_STRING_LENGTH}
                    value={stringLength}
                    onChange={(event) => setStringLength(event.target.value)}
                  />
                </div>
                {kind === "custom" ? (
                  <div className="min-w-56 flex-1">
                    <Input
                      label={t("password.charset")}
                      className="font-mono"
                      spellCheck={false}
                      autoComplete="off"
                      value={charset}
                      onChange={(event) => setCharset(event.target.value)}
                    />
                  </div>
                ) : null}
              </>
            ) : null}
            <div className="w-28">
              <Input
                label={t("password.count")}
                type="number"
                inputMode="numeric"
                min={MIN_COUNT}
                max={MAX_COUNT}
                value={count}
                onChange={(event) => setCount(event.target.value)}
              />
            </div>
            <Checkbox
              label={t("password.hideValues")}
              checked={hidden}
              onChange={(event) => {
                setHidden(event.target.checked);
                // The global choice wins: a value revealed earlier must not stay in plain sight.
                setOverrideState({ draw: null, map: new Map() });
              }}
            />
          </div>
        </Panel>

        {generated && strength ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="tabular-nums">
              {t("password.entropy", { bits: formatNumber(Math.round(generated.entropy)) })}
            </span>
            <StatusBadge tone={STRENGTH_TONE[strength]}>
              {t("password.strength", { label: t(STRENGTH_LABEL[strength]) })}
            </StatusBadge>
            {mode === "passphrase" ? null : (
              <span className="text-text-muted">{t("password.strengthNote")}</span>
            )}
          </p>
        ) : null}

        <Panel title={t("password.list")}>
          {mode === "passphrase" && words === null ? (
            <p className="p-4 text-text-muted">{t("password.loadingWords")}</p>
          ) : generated ? (
            <ul aria-label={t("password.list")} className="divide-y divide-border">
              {generated.values.map((value, index) => {
                const visible = overrides.get(String(index)) ?? !hidden;
                return (
                  <li key={index} className="flex items-center justify-between gap-2 px-3 py-1">
                    <code className="break-all text-[13.5px]">
                      {visible ? value : t("password.hidden")}
                    </code>
                    <span className="flex shrink-0 items-center">
                      <IconButton
                        label={t(visible ? "password.hideOne" : "password.showOne", {
                          n: index + 1,
                        })}
                        icon={
                          visible ? (
                            <EyeOff aria-hidden className="size-4" />
                          ) : (
                            <Eye aria-hidden className="size-4" />
                          )
                        }
                        onClick={() =>
                          setOverrideState({
                            draw: generated,
                            map: new Map(overrides).set(String(index), !visible),
                          })
                        }
                      />
                      <CopyButton
                        iconOnly
                        text={value}
                        label={t("password.copyOne", { n: index + 1 })}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="p-4 text-text-muted">{t("password.cannotGenerate")}</p>
          )}
        </Panel>
        <p role="status" className="sr-only">
          {generated ? t("password.announce", { count: generated.values.length }) : ""}
        </p>
        <Notice tone="info">
          {t("password.privacy")}
          {mode === "passphrase" ? ` ${t("password.credit")}` : ""}
        </Notice>
      </div>
    </ToolShell>
  );
}
