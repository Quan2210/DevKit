import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router";
import { useHotkeys } from "../../hooks/useHotkeys";
import { useRecentTools } from "../../hooks/useRecentTools";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { filterTools, groupTools } from "../../lib/toolSearch";
import { GROUPS, toolPath, type ToolMeta } from "../../registry/tools.meta";
import { ToolIcon } from "../common/ToolIcon";

type Row =
  { type: "group"; id: string; label: string } | { type: "tool"; tool: ToolMeta; option: number };

/** Groups act as parent rows: a group whose name matches brings all its tools. */
function buildRows(
  tools: ReadonlyArray<ToolMeta>,
  query: string,
  groupLabel: (tool: ToolMeta) => string,
  labelOf: (id: string) => string,
  recent: ReadonlyArray<ToolMeta> = [],
  recentLabel = "",
): Row[] {
  const needle = query.trim().toLowerCase();
  const matched = new Set(filterTools(tools, query).map((tool) => tool.id));
  const visible = tools.filter(
    (tool) =>
      matched.has(tool.id) || (needle !== "" && groupLabel(tool).toLowerCase().includes(needle)),
  );
  const rows: Row[] = [];
  let option = 0;
  // With nothing typed, the last tools opened come first.
  if (needle === "" && recent.length > 0) {
    rows.push({ type: "group", id: "recent", label: recentLabel });
    for (const tool of recent) {
      rows.push({ type: "tool", tool, option });
      option += 1;
    }
  }
  for (const group of groupTools(visible)) {
    rows.push({ type: "group", id: group.id, label: labelOf(group.id) });
    for (const tool of group.tools) {
      rows.push({ type: "tool", tool, option });
      option += 1;
    }
  }
  return rows;
}

/** Top-nav quick jump to a tool page: Ctrl/Cmd+K focuses it, arrows pick, Enter opens. */
export function QuickSearch({ tools }: { tools: ReadonlyArray<ToolMeta> }) {
  const t = useT();
  const navigate = useNavigate();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const { recent: recentIds } = useRecentTools();
  const recentKey = recentIds.join(",");

  const rows = useMemo(
    () =>
      buildRows(
        tools,
        query,
        (tool) => t(GROUPS.find((g) => g.id === tool.group)?.labelKey ?? "app.name"),
        (id) => t(GROUPS.find((g) => g.id === id)?.labelKey ?? "app.name"),
        recentKey === ""
          ? []
          : recentKey.split(",").flatMap((id) => tools.find((tool) => tool.id === id) ?? []),
        t("recent.title"),
      ),
    [tools, query, t, recentKey],
  );
  const matches = rows.flatMap((row) => (row.type === "tool" ? [row.tool] : []));
  const showList = open;

  // Keep the arrow-picked row in view when the list scrolls.
  useEffect(() => {
    if (!showList) return;
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, showList, listId]);

  useHotkeys([
    {
      key: "k",
      mod: true,
      allowInInput: true,
      handler: () => {
        input.current?.focus();
        input.current?.select();
      },
    },
  ]);

  const go = (tool: ToolMeta) => {
    setQuery("");
    setOpen(false);
    input.current?.blur();
    void navigate(toolPath(tool));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && matches.length > 0) {
      event.preventDefault();
      setActive((active + 1) % matches.length);
    } else if (event.key === "ArrowUp" && matches.length > 0) {
      event.preventDefault();
      setActive((active - 1 + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      const target = matches[active] ?? matches[0];
      if (target) {
        event.preventDefault();
        go(target);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
      input.current?.blur();
    }
  };

  // Phone: an icon that opens a full-width search over the top bar while it has focus.
  return (
    <div className="relative w-full max-w-sm sm:min-w-44 max-sm:ml-auto max-sm:w-11 max-sm:focus-within:fixed max-sm:focus-within:inset-x-0 max-sm:focus-within:top-0 max-sm:focus-within:z-50 max-sm:focus-within:flex max-sm:focus-within:h-[var(--topnav-h)] max-sm:focus-within:w-auto max-sm:focus-within:max-w-none max-sm:focus-within:items-center max-sm:focus-within:bg-region-topnav max-sm:focus-within:px-3">
      {showList ? (
        // Dims the page behind the palette so the list reads as the one thing to look at; a click closes it.
        <div aria-hidden className="fixed inset-0 z-0 bg-black/40" />
      ) : null}
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-label={t("nav.quickSearch")}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={query}
        placeholder={t("nav.quickSearchPlaceholder")}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="relative z-10 min-h-11 sm:min-h-9 w-full rounded-lg border border-border-strong bg-surface py-1 pr-16 pl-3 text-sm placeholder:text-text-muted max-sm:cursor-pointer max-sm:px-0 max-sm:text-transparent max-sm:placeholder:text-transparent max-sm:focus:cursor-text max-sm:focus:pr-10 max-sm:focus:pl-3 max-sm:focus:text-text max-sm:focus:placeholder:text-text-muted [&::-webkit-search-cancel-button]:hidden"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-2 flex items-center gap-1.5 text-text-muted"
      >
        <kbd className="hidden rounded border border-border px-1 font-mono text-xs lg:inline">
          {"Ctrl K"}
        </kbd>
        <Search className="size-4" />
      </span>
      {showList ? (
        <div className="absolute top-full right-0 z-50 mt-1 w-[min(28rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border bg-surface shadow-lg max-sm:left-0 max-sm:w-auto">
          <ul
            id={listId}
            role="listbox"
            aria-label={t("nav.quickResults")}
            className="max-h-[min(32rem,calc(100dvh-8rem))] overflow-y-auto overscroll-contain p-1"
          >
            {rows.length === 0 ? (
              <li role="option" aria-selected={false} className="px-3 py-2 text-sm text-text-muted">
                {t("nav.noResults", { query })}
              </li>
            ) : (
              rows.map((row) =>
                row.type === "group" ? (
                  <li
                    key={`g-${row.id}`}
                    role="presentation"
                    className="px-2 pt-2 pb-1 text-xs font-semibold tracking-wide text-text-muted"
                  >
                    {row.label}
                  </li>
                ) : (
                  <li
                    key={`${row.option}-${row.tool.id}`}
                    id={`${listId}-${row.option}`}
                    role="option"
                    aria-selected={row.option === active}
                    // mousedown, not click: the input's blur would close the list before a click lands
                    onMouseDown={(event) => {
                      event.preventDefault();
                      go(row.tool);
                    }}
                    onMouseEnter={() => setActive(row.option)}
                    className={cn(
                      "flex min-h-11 sm:min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-sm",
                      row.option === active && "bg-surface-muted",
                    )}
                  >
                    <ToolIcon name={row.tool.icon} className="size-4 shrink-0" />
                    {t(row.tool.titleKey)}
                  </li>
                ),
              )
            )}
          </ul>
          <p className="hidden border-t border-border bg-surface-muted px-3 py-1.5 text-xs text-text-muted sm:block">
            {t("nav.quickHint")}
          </p>
        </div>
      ) : null}
    </div>
  );
}
