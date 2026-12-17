import { Eraser, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Input } from "../../components/common/Input";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ValueRow } from "../../components/common/ValueRow";
import { ToolShell } from "../../components/layout/ToolShell";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import { useT } from "../../i18n/useT";
import { intBetween, oneOf, readParam } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import {
  SIZE_UNITS,
  WIDTHS,
  bitPattern,
  convertSize,
  alignDecimals,
  formatBase,
  parseDecimal,
  parseInteger,
  parseOtherBase,
  twosComplement,
  withPrefix,
  type Width,
} from "./core/base";

type Tab = "base" | "size";
interface TextState {
  text: string;
  setText: (text: string) => void;
}
type ParsedBase = ReturnType<typeof parseInteger> | null;
type ParsedSize = ReturnType<typeof parseDecimal> | null;
const selectClass =
  "min-h-11 rounded-md border border-border-strong bg-surface px-2 text-sm text-text sm:min-h-9";

export function NumberBase() {
  const t = useT();
  const tool = getTool("number-base");
  const [tab, setTab] = useState<Tab>("base");
  const [baseText, setBaseText] = useState("");
  const [sizeText, setSizeText] = useState("");
  // Choices live here, not in the tabs, so the status bar can describe the current value.
  const [baseChoice, setBaseChoice] = useState<string>("auto");
  const [unitId, setUnitId] = useState("GiB");
  const text = tab === "base" ? baseText : sizeText;

  // Share link: tab, input base and size unit only; never the typed value.
  useSharedOptions((params) => {
    const sharedTab = readParam(params, "tab", oneOf<Tab>(["base", "size"]));
    if (sharedTab) setTab(sharedTab);
    const sharedBase = readParam(params, "base", intBetween(2, 36));
    if (sharedBase !== undefined) setBaseChoice(String(sharedBase));
    const sharedUnit = readParam(
      params,
      "unit",
      oneOf(SIZE_UNITS.map((unit) => unit.id as string)),
    );
    if (sharedUnit) setUnitId(sharedUnit);
  });
  const setText = tab === "base" ? setBaseText : setSizeText;

  const parsedBase = useMemo(
    () =>
      baseText.trim() === ""
        ? null
        : parseInteger(baseText, baseChoice === "auto" ? null : Number(baseChoice)),
    [baseText, baseChoice],
  );
  const parsedSize = useMemo(
    () => (sizeText.trim() === "" ? null : parseDecimal(sizeText)),
    [sizeText],
  );
  const parsed = tab === "base" ? parsedBase : parsedSize;

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      status={
        <span className="tabular-nums">
          {parsed === null ? (
            t("base.statusEmpty")
          ) : !parsed.ok ? (
            <StatusBadge tone="danger">{t("status.invalid")}</StatusBadge>
          ) : tab === "base" && parsedBase?.ok ? (
            <code className="font-mono break-all">
              {`${formatBase(parsedBase.value.value, 10, false)} = ${withPrefix(parsedBase.value.value, 16)}`}
            </code>
          ) : (
            t("base.statusSize", { text: sizeText.trim(), unit: unitId })
          )}
        </span>
      }
      toolbar={
        <>
          <Segmented<Tab>
            label={t("base.tabs")}
            value={tab}
            onChange={setTab}
            options={[
              { value: "base", label: t("base.tabBase") },
              { value: "size", label: t("base.tabSize") },
            ]}
          />
          <Button
            variant="secondary"
            icon={<FileText aria-hidden className="size-4" />}
            onClick={() => setText(tab === "base" ? t("base.sampleBase") : t("base.sampleSize"))}
          >
            {t("action.sample")}
          </Button>
          <Button
            variant="secondary"
            icon={<Eraser aria-hidden className="size-4" />}
            disabled={text === ""}
            onClick={() => setText("")}
          >
            {t("action.clear")}
          </Button>
          <ShareSettingsButton
            params={{
              tab: tab === "size" ? "size" : undefined,
              base: tab === "base" && baseChoice !== "auto" ? baseChoice : undefined,
              unit: tab === "size" ? unitId : undefined,
            }}
          />
        </>
      }
    >
      {tab === "base" ? (
        <BaseTab
          text={baseText}
          setText={setBaseText}
          parsed={parsedBase}
          baseChoice={baseChoice}
          setBaseChoice={setBaseChoice}
        />
      ) : (
        <SizeTab
          text={sizeText}
          setText={setSizeText}
          parsed={parsedSize}
          unitId={unitId}
          setUnitId={setUnitId}
        />
      )}
    </ToolShell>
  );
}

function BaseTab({
  text,
  setText,
  parsed,
  baseChoice,
  setBaseChoice,
}: TextState & {
  parsed: ParsedBase;
  baseChoice: string;
  setBaseChoice: (choice: string) => void;
}) {
  const t = useT();
  const [width, setWidth] = useState<Width>(32);
  const [otherBase, setOtherBase] = useState("36");
  const [prefixed, setPrefixed] = useState(false);

  const value = parsed?.ok ? parsed.value : null;
  const other = parseOtherBase(otherBase);
  // Copy text for a fixed base: with the 0b/0o/0x prefix when asked for.
  const copyIn = (base: number, n: bigint) =>
    prefixed ? withPrefix(n, base) : formatBase(n, base, false);
  const bits = value !== null ? bitPattern(value.value, width) : null;
  const twos = value !== null && value.value < 0n ? twosComplement(value.value, width) : null;

  return (
    <div className="flex flex-col gap-3">
      <Panel title={t("base.value")}>
        <div className="flex flex-wrap items-end gap-3 p-3">
          <div className="min-w-64 flex-1">
            <Input
              label={t("base.value")}
              className="font-mono"
              spellCheck={false}
              autoComplete="off"
              placeholder={t("base.placeholder")}
              aria-invalid={parsed && !parsed.ok ? true : undefined}
              aria-describedby={parsed && !parsed.ok ? "base-error" : undefined}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("base.inputBase")}
            <select
              className={selectClass}
              value={baseChoice}
              onChange={(event) => setBaseChoice(event.target.value)}
            >
              <option value="auto">{t("base.auto")}</option>
              {Array.from({ length: 35 }, (_, i) => i + 2).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("base.width")}
            <select
              className={selectClass}
              value={width}
              onChange={(event) => setWidth(Number(event.target.value) as Width)}
            >
              {WIDTHS.map((w) => (
                <option key={w} value={w}>
                  {t("base.widthOption", { n: w })}
                </option>
              ))}
            </select>
          </label>
        </div>
        {value?.detected ? (
          <p className="px-3 pb-3">
            <StatusBadge tone="info">{t("base.detected", { base: value.base })}</StatusBadge>
          </p>
        ) : null}
        <div className="border-t border-border px-3 py-2">
          <Checkbox
            label={t("base.copyPrefix")}
            checked={prefixed}
            onChange={(event) => setPrefixed(event.target.checked)}
          />
        </div>
      </Panel>

      {parsed && !parsed.ok ? (
        <ErrorBanner
          id="base-error"
          title={parsed.error.message}
          locationLabel={
            parsed.error.position
              ? t("convert.location", { line: 1, column: parsed.error.position.column })
              : undefined
          }
        />
      ) : null}

      <Panel title={t("base.results")}>
        {value ? (
          <div className="divide-y divide-border">
            <ValueRow
              label={t("base.bin")}
              value={formatBase(value.value, 2)}
              copyText={copyIn(2, value.value)}
            />
            <ValueRow
              label={t("base.oct")}
              value={formatBase(value.value, 8)}
              copyText={copyIn(8, value.value)}
            />
            <ValueRow
              label={t("base.dec")}
              value={formatBase(value.value, 10)}
              copyText={copyIn(10, value.value)}
            />
            <ValueRow
              label={t("base.hex")}
              value={formatBase(value.value, 16)}
              copyText={copyIn(16, value.value)}
            />
            <div className="px-3 py-2">
              <div className="w-48 max-w-full">
                <Input
                  label={t("base.otherBase")}
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={36}
                  value={otherBase}
                  error={other === null ? t("base.errOtherBase") : undefined}
                  onChange={(event) => setOtherBase(event.target.value)}
                />
              </div>
            </div>
            {other !== null ? (
              <ValueRow
                label={t("base.other", { base: other })}
                value={formatBase(value.value, other, false)}
              />
            ) : null}
            {value.value < 0n ? (
              <>
                <ValueRow
                  label={t("base.twosBin", { width })}
                  value={twos === null ? t("base.noFit", { width }) : formatBase(twos, 2)}
                  copyText={twos === null ? undefined : copyIn(2, twos)}
                  noCopy={twos === null}
                  muted={twos === null}
                />
                <ValueRow
                  label={t("base.twosHex", { width })}
                  value={twos === null ? t("base.noFit", { width }) : formatBase(twos, 16)}
                  copyText={twos === null ? undefined : copyIn(16, twos)}
                  noCopy={twos === null}
                  muted={twos === null}
                />
              </>
            ) : null}
          </div>
        ) : (
          <p className="p-4 text-text-muted">{t("base.empty")}</p>
        )}
      </Panel>

      {value ? (
        <Panel title={t("base.bits")}>
          {bits ? (
            <BitStrip bits={bits} />
          ) : (
            <p className="p-4 text-text-muted">{t("base.bitsTooWide")}</p>
          )}
        </Panel>
      ) : null}
    </div>
  );
}

/** Bits grouped in bytes, most significant first; each cell is read out as "bit n = v". */
function BitStrip({ bits }: { bits: string }) {
  const t = useT();
  const bytes = bits.match(/.{8}/g) ?? [];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-3 p-3">
      {bytes.map((byte, byteIndex) => (
        <li key={byteIndex} className="flex gap-0.5">
          {[...byte].map((bit, i) => {
            const index = bits.length - 1 - (byteIndex * 8 + i);
            return (
              <span
                key={i}
                role="img"
                aria-label={t("base.bitLabel", { n: index, value: bit })}
                className={`inline-flex size-8 flex-col items-center justify-center rounded-sm border font-mono text-[13px] tabular-nums ${bit === "1" ? "border-primary bg-surface-muted font-semibold" : "border-border text-text-muted"}`}
              >
                {bit}
                <span aria-hidden className="text-[9px] leading-none text-text-muted">
                  {index % 8 === 0 || index % 8 === 7 ? index : ""}
                </span>
              </span>
            );
          })}
        </li>
      ))}
    </ul>
  );
}

function SizeTab({
  text,
  setText,
  parsed,
  unitId,
  setUnitId,
}: TextState & { parsed: ParsedSize; unitId: string; setUnitId: (id: string) => void }) {
  const t = useT();
  const unit = SIZE_UNITS.find((u) => u.id === unitId) ?? SIZE_UNITS[0]!;

  // Every row of one table shows the same number of decimals (the longest needed).
  const rowsOf = (system: "si" | "iec") => {
    if (!parsed?.ok) return [];
    const units = SIZE_UNITS.filter((u) => u.system === system || u.id === "B");
    const texts = alignDecimals(units.map((u) => convertSize(parsed.value, unit, u)));
    return units.map((u, index) => ({ id: u.id, text: texts[index]! }));
  };

  return (
    <div className="flex flex-col gap-3">
      <Panel title={t("base.sizeValue")}>
        <div className="flex flex-wrap items-end gap-3 p-3">
          <div className="min-w-48 flex-1">
            <Input
              label={t("base.sizeValue")}
              className="font-mono"
              inputMode="decimal"
              spellCheck={false}
              autoComplete="off"
              placeholder={t("base.sizePlaceholder")}
              aria-invalid={parsed && !parsed.ok ? true : undefined}
              aria-describedby={parsed && !parsed.ok ? "size-error" : undefined}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("base.sizeUnit")}
            <select
              className={selectClass}
              value={unitId}
              onChange={(event) => setUnitId(event.target.value)}
            >
              {SIZE_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.id}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Panel>
      {parsed && !parsed.ok ? <ErrorBanner id="size-error" title={parsed.error.message} /> : null}
      {(["si", "iec"] as const).map((system) => (
        <Panel key={system} title={t(system === "si" ? "base.si" : "base.iec")}>
          {parsed?.ok ? (
            <div className="divide-y divide-border">
              {rowsOf(system).map(({ id, text: shown }) => (
                <ValueRow key={id} label={id} value={shown} />
              ))}
            </div>
          ) : (
            <p className="p-4 text-text-muted">{t("base.sizeEmpty")}</p>
          )}
        </Panel>
      ))}
    </div>
  );
}
