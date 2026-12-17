import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/common/Button";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Input } from "../../components/common/Input";
import { useDebounced } from "../../hooks/useDebounced";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import type { MessageKey } from "../../i18n";
import { getTool, toolPath } from "../../registry/tools.meta";
import { browserParser } from "./core/xml";
import { runXPath } from "./core/xpath";

/** XPath on the XML in the left editor, and a way into Data Converter for XML to JSON. */
export function XmlExtras({ text }: { text: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [expression, setExpression] = useState("");
  const debouncedText = useDebounced(text, 250);
  const debouncedExpression = useDebounced(expression, 250);

  const result = useMemo(
    () =>
      open && debouncedExpression.trim() !== ""
        ? runXPath(debouncedText, debouncedExpression, browserParser())
        : null,
    [open, debouncedText, debouncedExpression],
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-x-2">
        <Button variant="ghost" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {t("xml.xpath.open")}
        </Button>
        <Link
          to={toolPath(getTool("data-converter"))}
          title={t("xml.toJsonHint")}
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-3.5 text-sm font-medium text-primary underline-offset-2 hover:underline sm:min-h-9"
        >
          {t("xml.toJson")}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      {open ? (
        <section
          aria-label={t("xml.xpath.title")}
          className="space-y-2 rounded-md border border-border p-3 text-sm"
        >
          <Input
            label={t("xml.xpath.label")}
            hint={t("xml.xpath.hint")}
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            placeholder={t("xml.xpath.placeholder")}
            spellCheck={false}
            autoComplete="off"
            className="font-mono"
          />
          {result && !result.ok ? <ErrorBanner title={result.error.message} /> : null}
          {result?.ok ? (
            result.value.total === 0 ? (
              <p className="text-text-muted">{t("xml.xpath.none")}</p>
            ) : (
              <>
                <p className="text-text-muted" role="status">
                  {result.value.items.length < result.value.total
                    ? t("xml.xpath.count", {
                        shown: formatNumber(result.value.items.length),
                        total: formatNumber(result.value.total),
                      })
                    : t("xml.xpath.countAll", { total: formatNumber(result.value.total) })}
                </p>
                <ul
                  aria-label={t("xml.xpath.list")}
                  className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border"
                >
                  {result.value.items.map((item, index) => (
                    <li key={index} className="space-y-0.5 px-3 py-1.5">
                      <p className="text-xs text-text-muted">
                        {t(`xml.xpath.kind.${item.kind}` as MessageKey)}
                        {item.path ? ` · ${item.path}` : ""}
                      </p>
                      <code className="block whitespace-pre-wrap break-all text-[13px]">
                        {item.text}
                      </code>
                    </li>
                  ))}
                </ul>
              </>
            )
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
