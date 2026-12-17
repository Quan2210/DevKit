import { Eraser, FileText, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { Textarea } from "../../components/common/Input";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { UndoBar } from "../../components/common/UndoBar";
import { ValueRow } from "../../components/common/ValueRow";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDraft } from "../../hooks/useDraft";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import { useT } from "../../i18n/useT";
import { formatNumber } from "../../i18n/format";
import { flag, readParam } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import { CASE_KINDS, convertText, type CaseKind } from "./core/case";

const LABEL: Record<CaseKind, string> = {
  camel: "camelCase",
  pascal: "PascalCase",
  snake: "snake_case",
  kebab: "kebab-case",
  constant: "CONSTANT_CASE",
  title: "Title Case",
  sentence: "Sentence case",
  dot: "dot.case",
  slug: "slug",
  train: "Train-Case",
  lower: "lowercase",
  upper: "UPPERCASE",
};

/** Above this many characters the nine conversions run on request, not on every keystroke (PRD 3.14). */
const LARGE_INPUT = 200_000;

export function CaseConverter() {
  const t = useT();
  const tool = getTool("case-converter");
  const [text, setText] = useState("");
  const [perLine, setPerLine] = useState(false);
  const [stripMarks, setStripMarks] = useState(false);
  const [cleared, setCleared] = useState<string | null>(null);
  const [ranLarge, setRanLarge] = useState<string | null>(null);

  useDraft("case-converter", text, setText);
  // Share link: the two options only; never the text.
  useSharedOptions((params) => {
    const sharedPerLine = readParam(params, "perLine", flag);
    if (sharedPerLine !== undefined) setPerLine(sharedPerLine);
    const sharedStrip = readParam(params, "stripMarks", flag);
    if (sharedStrip !== undefined) setStripMarks(sharedStrip);
  });

  const large = text.length > LARGE_INPUT;
  const source = large ? (ranLarge ?? "") : text;
  const rows = useMemo(
    () =>
      source === ""
        ? []
        : CASE_KINDS.map((kind) => [kind, convertText(source, kind, perLine, stripMarks)] as const),
    [source, perLine, stripMarks],
  );

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      status={
        text === "" ? (
          <span className="text-text-muted">{t("case.statusEmpty")}</span>
        ) : (
          <span className="tabular-nums">
            {t("case.status", {
              chars: formatNumber(text.length),
              words: formatNumber(text.split(/\s+/).filter(Boolean).length),
              lines: formatNumber(text.split("\n").length),
            })}
          </span>
        )
      }
      toolbar={
        <>
          <Checkbox
            label={t("case.stripMarks")}
            checked={stripMarks}
            onChange={(event) => setStripMarks(event.target.checked)}
          />
          <Checkbox
            label={t("case.perLine")}
            checked={perLine}
            onChange={(event) => setPerLine(event.target.checked)}
          />
          {large ? (
            <Button
              variant="primary"
              icon={<Play aria-hidden className="size-4" />}
              onClick={() => setRanLarge(text)}
            >
              {t("convert.run")}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            icon={<FileText aria-hidden className="size-4" />}
            onClick={() => setText(t("case.sample"))}
          >
            {t("action.sample")}
          </Button>
          <Button
            variant="secondary"
            icon={<Eraser aria-hidden className="size-4" />}
            disabled={text === ""}
            onClick={() => {
              setCleared(text);
              setText("");
            }}
          >
            {t("action.clear")}
          </Button>
          <ShareSettingsButton
            params={{
              perLine: perLine ? "1" : undefined,
              stripMarks: stripMarks ? "1" : undefined,
            }}
          />
        </>
      }
      notice={
        large ? (
          <Notice tone="info">{t("convert.large")}</Notice>
        ) : cleared !== null ? (
          <UndoBar
            message={t("undo.cleared")}
            onUndo={() => {
              setText(cleared);
              setCleared(null);
            }}
            onExpire={() => setCleared(null)}
          />
        ) : null
      }
    >
      <div className="flex flex-col gap-3">
        <Panel title={t("case.text")}>
          <div className="p-3">
            <Textarea
              label={t("case.text")}
              rows={5}
              spellCheck={false}
              placeholder={t("case.placeholder")}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </div>
        </Panel>
        <Panel
          title={
            large && ranLarge !== null && ranLarge !== text
              ? `${t("case.results")} · ${t("convert.previous")}`
              : t("case.results")
          }
        >
          {rows.length === 0 ? (
            <p className="p-4 text-text-muted">{t("case.empty")}</p>
          ) : (
            <div className="divide-y divide-border">
              {rows.map(([kind, result]) => (
                <ValueRow
                  key={kind}
                  label={LABEL[kind]}
                  value={result === "" ? t("case.emptyResult") : result}
                  copyText={result}
                  muted={result === ""}
                  noCopy={result === ""}
                />
              ))}
            </div>
          )}
        </Panel>
      </div>
    </ToolShell>
  );
}
