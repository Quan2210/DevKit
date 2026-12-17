import { RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Input } from "../../components/common/Input";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ToolShell } from "../../components/layout/ToolShell";
import { useHotkeys } from "../../hooks/useHotkeys";
import { useIsClient } from "../../hooks/useIsClient";
import { getGuide } from "../../i18n";
import { formatDateTime, formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import type { MessageKey } from "../../i18n";
import { MOD_ENTER_ARIA, MOD_ENTER_LABEL } from "../../lib/shortcuts";
import { getTool } from "../../registry/tools.meta";
import { MAX_UUIDS, formatUuid, generateIds, inspectUuid, type IdKind } from "./core/uuid";

const KINDS: ReadonlyArray<{ value: IdKind; label: MessageKey }> = [
  { value: "v4", label: "uuid.kindV4" },
  { value: "v7", label: "uuid.kindV7" },
  { value: "ulid", label: "uuid.kindUlid" },
  { value: "nil", label: "uuid.kindNil" },
];

const VARIANT_LABEL = {
  rfc: "uuid.variantRfc",
  ncs: "uuid.variantNcs",
  microsoft: "uuid.variantMicrosoft",
  future: "uuid.variantFuture",
} as const satisfies Record<string, MessageKey>;

export function UuidGenerator() {
  const t = useT();
  const tool = getTool("uuid");
  const [count, setCount] = useState("5");
  const [kind, setKind] = useState<IdKind>("v4");
  const [uppercase, setUppercase] = useState(false);
  const [noHyphens, setNoHyphens] = useState(false);
  const [braces, setBraces] = useState(false);
  // Generated ids are kept in canonical form; the options only change how they are shown.
  const [generated, setGenerated] = useState<string[]>([]);
  const [probe, setProbe] = useState("");
  // One ready to copy on arrival; random values wait for the client so the prerendered page matches.
  const isClient = useIsClient();
  const first = useMemo(() => {
    if (!isClient) return [];
    const result = generateIds("v4", 1);
    return result.ok ? result.value : [];
  }, [isClient]);
  const raw = generated.length > 0 ? generated : first;
  const uuids = useMemo(
    () =>
      kind === "ulid" ? raw : raw.map((id) => formatUuid(id, { uppercase, noHyphens, braces })),
    [raw, kind, uppercase, noHyphens, braces],
  );
  const [error, setError] = useState<string | null>(null);

  const generate = (nextKind: IdKind = kind) => {
    const n = Number(count);
    const result = generateIds(nextKind, n);
    if (result.ok) {
      setGenerated(result.value);
      setError(null);
    } else {
      setError(result.error.message);
    }
  };
  const pick = (next: IdKind) => {
    setKind(next);
    generate(next);
  };

  useHotkeys([{ key: "Enter", mod: true, allowInInput: true, handler: () => generate() }]);

  const inspected = probe.trim() === "" ? null : inspectUuid(probe);
  const ulid = kind === "ulid";

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <Segmented<IdKind>
            label={t("uuid.kind")}
            value={kind}
            onChange={pick}
            options={KINDS.map((k) => ({ value: k.value, label: t(k.label) }))}
          />
          <div className="w-40">
            <Input
              label={t("uuid.count")}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_UUIDS}
              value={count}
              onChange={(event) => setCount(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  generate();
                }
              }}
              hint={t("uuid.countHint")}
            />
          </div>
          <Button
            variant="primary"
            icon={<RefreshCw aria-hidden className="size-4" />}
            onClick={() => generate()}
            title={t("shortcut.hint", { label: t("uuid.generate"), keys: MOD_ENTER_LABEL })}
            aria-keyshortcuts={MOD_ENTER_ARIA}
          >
            {t("uuid.generate")}
          </Button>
          <CopyButton
            text={() => uuids.join("\n")}
            label={t("uuid.copyAll")}
            variant="secondary"
            disabled={uuids.length === 0}
          />
        </>
      }
      notice={error ? <ErrorBanner title={error} /> : null}
      status={
        <span className="tabular-nums">
          {uuids.length > 0
            ? t("uuid.total", { count: formatNumber(uuids.length) })
            : t("uuid.empty")}
        </span>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-sm text-text-muted">{t(`uuid.kindHint.${kind}` as MessageKey)}</p>
          <fieldset className="flex flex-wrap items-center gap-x-4" disabled={ulid}>
            <legend className="sr-only">{t("uuid.options")}</legend>
            <Checkbox
              label={t("uuid.uppercase")}
              checked={uppercase}
              onChange={(e) => setUppercase(e.target.checked)}
            />
            <Checkbox
              label={t("uuid.noHyphens")}
              checked={noHyphens}
              onChange={(e) => setNoHyphens(e.target.checked)}
            />
            <Checkbox
              label={t("uuid.braces")}
              checked={braces}
              onChange={(e) => setBraces(e.target.checked)}
            />
            {ulid ? <span className="text-sm text-text-muted">{t("uuid.optionsUlid")}</span> : null}
          </fieldset>
        </div>

        <Panel title={t("uuid.list")}>
          {uuids.length === 0 ? (
            <p className="p-4 text-text-muted">{t("uuid.empty")}</p>
          ) : (
            <ul
              aria-label={t("uuid.list")}
              className="max-h-[50dvh] divide-y divide-border overflow-y-auto"
            >
              {uuids.map((uuid, index) => (
                <li
                  key={`${index}-${uuid}`}
                  className="flex items-center justify-between gap-2 px-3 py-1"
                >
                  <code className="break-all text-[13.5px] tabular-nums">{uuid}</code>
                  <CopyButton text={uuid} aria-label={`${t("uuid.copyOne")} ${uuid}`} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={t("uuid.validate")}>
          <div className="space-y-2 p-3">
            <Input
              label={t("uuid.validateInput")}
              value={probe}
              onChange={(event) => setProbe(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              className="font-mono"
            />
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              {inspected === null ? (
                <span className="text-text-muted">{t("uuid.validateEmpty")}</span>
              ) : !inspected.valid ? (
                <StatusBadge tone="danger">{t("uuid.validateBad")}</StatusBadge>
              ) : (
                <>
                  <StatusBadge tone="success">
                    {inspected.family === "ulid"
                      ? t("uuid.validateUlid")
                      : inspected.nil
                        ? t("uuid.validateNil")
                        : inspected.max
                          ? t("uuid.validateMax")
                          : t("uuid.validateUuid", { version: inspected.version ?? 0 })}
                  </StatusBadge>
                  {inspected.variant ? (
                    <span>
                      {t("uuid.variant", { variant: t(VARIANT_LABEL[inspected.variant]) })}
                    </span>
                  ) : null}
                  {inspected.timestampMs !== undefined ? (
                    <span>
                      {t("uuid.embeddedTime", {
                        time: formatDateTime(new Date(inspected.timestampMs)),
                      })}
                    </span>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </Panel>
      </div>
    </ToolShell>
  );
}
