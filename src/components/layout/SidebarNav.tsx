import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { NavLink } from "react-router";
import { parseString, useStoredValue } from "../../hooks/useStoredValue";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { STORAGE_KEYS } from "../../lib/storage";
import { filterTools, groupTools } from "../../lib/toolSearch";
import { toolPath, type ToolMeta } from "../../registry/tools.meta";
import { ToolIcon } from "../common/ToolIcon";

/** Logo glyph; a brand mark, not translatable text. */
const BRAND_GLYPH = "K";

export interface SidebarNavProps {
  tools: ReadonlyArray<ToolMeta>;
  /** Called when a link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  /** Icon rail: labels are hidden (kept as tooltip and accessible name). */
  collapsed?: boolean;
  /** In-list search; the top nav has the quick search, so the shell turns this off. */
  showSearch?: boolean;
}

export function SidebarNav({
  tools,
  onNavigate,
  collapsed = false,
  showSearch = true,
}: SidebarNavProps) {
  const t = useT();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const matches = filterTools(tools, query);
  const label = collapsed ? "sr-only" : "";
  // Groups the user folded, remembered as a comma-separated list of group ids.
  const [foldedRaw, setFoldedRaw] = useStoredValue(
    STORAGE_KEYS.sidebarCollapsedGroups,
    parseString,
    "",
  );
  const folded = new Set(foldedRaw.split(",").filter(Boolean));
  const toggleGroup = (id: string) => {
    const next = new Set(folded);
    if (!next.delete(id)) next.add(id);
    setFoldedRaw([...next].join(","));
  };
  // The icon rail and an active search always show every tool.
  const foldable = !collapsed && query.trim() === "";

  return (
    <nav aria-label={t("nav.main")} className="flex flex-col gap-2 px-2 pb-3">
      <NavLink
        to="/"
        onClick={onNavigate}
        title={t("app.name")}
        className="sticky top-0 z-10 -mx-2 flex min-h-12 items-center gap-2.5 border-b border-border bg-region-nav px-4 text-base font-semibold"
      >
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-sm font-bold text-on-primary shadow-sm"
        >
          {BRAND_GLYPH}
        </span>
        <span className={label}>{t("app.name")}</span>
      </NavLink>

      {showSearch ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={searchId} className="text-sm font-medium">
            {t("nav.search")}
          </label>
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("nav.searchPlaceholder")}
            className="min-h-11 sm:min-h-9 w-full rounded-md border border-border-strong bg-surface px-3 text-sm placeholder:text-text-muted"
          />
        </div>
      ) : null}

      {tools.length === 0 ? (
        <p className={cn("text-sm text-text-muted", label)}>{t("nav.empty")}</p>
      ) : matches.length === 0 ? (
        <p role="status" className={cn("text-sm text-text-muted", label)}>
          {t("nav.noResults", { query })}
        </p>
      ) : (
        groupTools(matches).map((group) => {
          const isFolded = foldable && folded.has(group.id);
          const listId = `${searchId}-${group.id}`;
          return (
            <div
              key={group.id}
              className="border-t border-border pt-2 first-of-type:border-t-0 first-of-type:pt-0"
            >
              {collapsed ? (
                <p className="sr-only">{t(group.labelKey)}</p>
              ) : foldable ? (
                <button
                  type="button"
                  aria-expanded={!isFolded}
                  aria-controls={listId}
                  onClick={() => toggleGroup(group.id)}
                  className="mb-1 flex min-h-11 w-full items-center gap-1 rounded-md bg-surface-muted px-2 text-left text-xs font-semibold tracking-wide text-text uppercase hover:bg-border sm:min-h-8"
                >
                  <ChevronDown
                    aria-hidden
                    className={cn("size-4 shrink-0 transition-transform", isFolded && "-rotate-90")}
                  />
                  <span className="flex-1">{t(group.labelKey)}</span>
                  <span aria-hidden className="text-xs font-normal tabular-nums">
                    {group.tools.length}
                  </span>
                </button>
              ) : (
                <p className="mb-1 rounded-md bg-surface-muted px-2 py-1.5 text-xs font-semibold tracking-wide text-text uppercase">
                  {t(group.labelKey)}
                </p>
              )}
              <ul
                id={listId}
                hidden={isFolded}
                // Children sit one step in from their group, on a guide line, so the levels read at a glance.
                className={cn("space-y-px", !collapsed && "ml-4 border-l border-border pl-1.5")}
              >
                {group.tools.map((tool) => (
                  <li key={tool.id}>
                    <NavLink
                      to={toolPath(tool)}
                      onClick={onNavigate}
                      title={t(tool.titleKey)}
                      className={({ isActive }) =>
                        cn(
                          "flex min-h-11 items-center gap-2 rounded-md px-2 text-sm sm:min-h-8",
                          isActive
                            ? "bg-surface-muted font-medium text-primary"
                            : "hover:bg-surface-muted",
                        )
                      }
                    >
                      <ToolIcon name={tool.icon} className="size-4 shrink-0" />
                      <span className={label}>{t(tool.titleKey)}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })
      )}
    </nav>
  );
}
