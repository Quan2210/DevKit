import { X } from "lucide-react";
import { Link } from "react-router";
import { useRecentTools } from "../../hooks/useRecentTools";
import { useT } from "../../i18n/useT";
import { toolPath, type ToolMeta } from "../../registry/tools.meta";
import { ToolIcon } from "./ToolIcon";

/** Home shortcut: the last tools opened on this device (ids only), with a button that forgets them. */
export function RecentTools({ tools }: { tools: ReadonlyArray<ToolMeta> }) {
  const t = useT();
  const { recent, clear } = useRecentTools();
  const items = recent.flatMap((id) => tools.find((tool) => tool.id === id) ?? []);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="recent-title" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recent-title" className="text-sm font-semibold text-text-muted">
          {t("recent.title")}
        </h2>
        <button
          type="button"
          onClick={clear}
          title={t("recent.hint")}
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm text-text-muted hover:bg-surface-muted hover:text-text sm:min-h-9"
        >
          <X aria-hidden className="size-4" />
          {t("recent.clear")}
        </button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map((tool) => (
          <li key={tool.id}>
            <Link
              to={toolPath(tool)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium transition-colors hover:bg-surface-muted sm:min-h-9"
            >
              <ToolIcon name={tool.icon} className="size-4 shrink-0 text-text-muted" />
              {t(tool.titleKey)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
