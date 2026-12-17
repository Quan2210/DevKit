import { Shuffle } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../../components/common/Button";
import { CopyButton } from "../../../components/common/CopyButton";
import { Input } from "../../../components/common/Input";
import { Panel } from "../../../components/common/Panel";
import { Segmented } from "../../../components/common/Segmented";
import { ToolShell } from "../../../components/layout/ToolShell";
import { getGuide } from "../../../i18n";
import { useT } from "../../../i18n/useT";
import { getTool } from "../../../registry/tools.meta";
import {
  HARMONY_MODES,
  HARMONY_RANGE,
  SHADE_EXPORT_FORMATS,
  clampCount,
  exportShades,
  generateHarmony,
  generateShades,
  hslToRgb,
  opaque,
  toCssVariables,
  toHex,
  type Color,
  type HarmonyMode,
  type ShadeExportFormat,
} from "../shared/color-core";
import { ColorField } from "../shared/ColorField";
import { NumberField } from "../shared/NumberField";
import { Swatch } from "../shared/Swatch";

const START: Color = opaque(79, 70, 229);

function randomBase(): Color {
  const values = new Uint32Array(2);
  crypto.getRandomValues(values);
  const [h, s] = values as unknown as [number, number];
  return hslToRgb({ h: h % 360, s: 50 + (s % 41), l: 50 });
}

export function ColorPalette() {
  const t = useT();
  const tool = getTool("color-palette");
  const [base, setBase] = useState<Color>(START);
  const [mode, setMode] = useState<HarmonyMode>("analogous");
  const [requested, setRequested] = useState(5);
  const [prefix, setPrefix] = useState("color");
  const [shadeName, setShadeName] = useState("primary");
  const [format, setFormat] = useState<ShadeExportFormat>("tailwind");

  const range = HARMONY_RANGE[mode];
  const count = clampCount(mode, requested);
  const palette = useMemo(() => generateHarmony(base, mode, count), [base, mode, count]);
  const colors = palette.map((entry) => entry.color);
  const css = toCssVariables(colors, prefix);
  const all = colors.map(toHex).join("\n");
  const shades = useMemo(() => generateShades(base), [base]);
  const exported = exportShades(shades, shadeName, format);

  return (
    <ToolShell
      status={<span className="font-mono tabular-nums">{colors.map(toHex).join(" ")}</span>}
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <Segmented<HarmonyMode>
            label={t("palette.rule")}
            value={mode}
            onChange={(next) => {
              setMode(next);
              setRequested((current) => clampCount(next, current));
            }}
            options={HARMONY_MODES.map((value) => ({
              value,
              label: t(`palette.mode.${value}`),
            }))}
          />
          <Button
            icon={<Shuffle aria-hidden className="size-4" />}
            onClick={() => setBase(randomBase())}
          >
            {t("palette.random")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Panel title={t("palette.base")}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <ColorField label={t("palette.base")} value={base} onChange={setBase} />
            <NumberField
              label={t("palette.count")}
              min={range.min}
              max={range.max}
              step={1}
              value={count}
              hint={t("palette.countHint", { min: range.min, max: range.max })}
              onCommit={(next) => setRequested(Math.round(next))}
            />
          </div>
        </Panel>

        <Panel
          title={t("palette.swatches")}
          actions={<CopyButton text={all} label={t("palette.copyAll")} />}
        >
          <ul
            aria-label={t("palette.swatches")}
            className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-5"
          >
            {palette.map((entry, index) => (
              <li key={`${index}-${toHex(entry.color)}`} className="min-w-0 space-y-2">
                <Swatch
                  color={entry.color}
                  className="h-20 w-full"
                  label={t("palette.swatchLabel", { index: index + 1, value: toHex(entry.color) })}
                />
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="min-w-0">
                    <p className="font-mono text-sm">{toHex(entry.color)}</p>
                    {entry.isBase ? (
                      <p className="text-xs text-text-muted">{t("palette.baseTag")}</p>
                    ) : null}
                  </div>
                  <CopyButton
                    text={toHex(entry.color)}
                    aria-label={t("palette.copyColor", { value: toHex(entry.color) })}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t("palette.shades")}>
          <ul
            aria-label={t("palette.shadesLabel")}
            className="grid grid-cols-5 gap-2 p-4 sm:grid-cols-10"
          >
            {shades.map((shade) => (
              <li key={shade.step} className="min-w-0 space-y-1">
                <Swatch
                  color={shade.color}
                  className="h-14 w-full"
                  label={t("palette.shadeSwatch", { step: shade.step, value: toHex(shade.color) })}
                />
                <p className="text-xs font-medium tabular-nums">
                  {shade.step}
                  {shade.isBase ? (
                    <span className="ml-1 font-normal text-text-muted">
                      {t("palette.shadeBase")}
                    </span>
                  ) : null}
                </p>
                <p className="truncate font-mono text-xs text-text-muted">{toHex(shade.color)}</p>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title={t("palette.exportTitle")}
          actions={<CopyButton text={exported} label={t("palette.copyExport")} />}
        >
          <div className="space-y-3 p-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-48">
                <Input
                  label={t("palette.shadeName")}
                  value={shadeName}
                  spellCheck={false}
                  onChange={(event) => setShadeName(event.target.value)}
                />
              </div>
              <Segmented<ShadeExportFormat>
                label={t("palette.exportFormat")}
                value={format}
                onChange={setFormat}
                options={SHADE_EXPORT_FORMATS.map((value) => ({
                  value,
                  label: t(`palette.fmt.${value}`),
                }))}
              />
            </div>
            {/* A scrollable region must be reachable by keyboard (axe: scrollable-region-focusable). */}
            <pre
              role="region"
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
              aria-label={t("palette.exportLabel")}
              className="max-h-72 overflow-auto rounded-md bg-surface-muted p-3 font-mono text-sm"
            >
              {exported}
            </pre>
          </div>
        </Panel>

        <Panel
          title={t("palette.css")}
          actions={<CopyButton text={css} aria-label={t("palette.copyCss")} />}
        >
          <div className="space-y-3 p-3">
            <div className="max-w-xs">
              <Input
                label={t("palette.prefix")}
                value={prefix}
                spellCheck={false}
                onChange={(event) => setPrefix(event.target.value)}
              />
            </div>
            <div className="h-48">
              <pre
                aria-label={t("palette.cssLabel")}
                className="h-full overflow-auto rounded-md bg-surface-muted p-3 font-mono text-sm"
              >
                {css}
              </pre>
            </div>
          </div>
        </Panel>
      </div>
    </ToolShell>
  );
}
