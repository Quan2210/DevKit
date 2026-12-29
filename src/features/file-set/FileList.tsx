import { ChevronDown, FileText, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { Dialog } from "../../components/common/Dialog";
import { IconButton } from "../../components/common/IconButton";
import { Input } from "../../components/common/Input";
import { Notice } from "../../components/common/Notice";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { MAX_LISTED_FILES, MAX_SET_FILES, baseName } from "../../lib/io/fileSet";
import type { FileSetState } from "./useFileSet";

const icon = "size-4";

/** What could not be listed; shown with the tool's other notices. */
export function FileSetNotices({ files }: { files: FileSetState }) {
  const t = useT();
  const set = files.set;
  if (!set) return null;
  return (
    <>
      {set.truncated ? (
        <Notice tone="warning">{t("files.truncated", { max: MAX_LISTED_FILES })}</Notice>
      ) : null}
      {set.capped ? (
        <Notice tone="warning">{t("files.capped", { max: MAX_SET_FILES })}</Notice>
      ) : null}
      {set.unreadable > 0 ? (
        <Notice tone="warning">{t("files.unreadable", { count: set.unreadable })}</Notice>
      ) : null}
    </>
  );
}

/** The opened files beside the workspace: a column from lg, a drop-down above it below that. */
export function FileSetLayout({ files, children }: { files: FileSetState; children: ReactNode }) {
  const t = useT();
  const wide = useMediaQuery("(min-width: 1024px)");
  const [collapsed, setCollapsed] = useState(false);
  const [openList, setOpenList] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const { set, active } = files;

  const dialog = (
    <Dialog
      open={files.confirmOpen}
      onClose={files.cancel}
      title={t("files.discardTitle")}
      footer={
        <>
          <Button onClick={files.cancel}>{t("action.cancel")}</Button>
          <Button variant="primary" onClick={files.confirm}>
            {t("files.discardConfirm")}
          </Button>
        </>
      }
    >
      <p>{t("files.discardBody", { count: files.modified.size })}</p>
    </Dialog>
  );

  if (!set) {
    return (
      <>
        {children}
        {dialog}
      </>
    );
  }

  const title = t("files.title", { count: set.listed.length });
  const close = (
    <IconButton
      label={t("files.close")}
      icon={<X aria-hidden className={icon} />}
      onClick={() => files.close()}
    />
  );

  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 lg:absolute lg:inset-0",
        collapsed
          ? "lg:grid-cols-[auto_minmax(0,1fr)]"
          : "lg:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]",
        "grid-rows-[auto_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]",
      )}
    >
      {wide && collapsed ? (
        <div className="flex flex-col rounded-lg border border-border bg-surface p-0.5">
          <IconButton
            label={t("files.expand")}
            icon={<PanelLeftOpen aria-hidden className={icon} />}
            onClick={() => setCollapsed(false)}
          />
        </div>
      ) : wide ? (
        <section
          aria-label={title}
          className="flex min-h-0 flex-col rounded-lg border border-border bg-surface"
        >
          <header className="flex min-h-10 items-center justify-between border-b border-border bg-region-panel-header pl-3">
            <h2 className="text-sm font-semibold">{title}</h2>
            <div className="flex">
              <IconButton
                label={t("files.collapse")}
                icon={<PanelLeftClose aria-hidden className={icon} />}
                onClick={() => setCollapsed(true)}
              />
              {close}
            </div>
          </header>
          <Entries files={files} />
        </section>
      ) : (
        <section aria-label={title} className="rounded-lg border border-border bg-surface">
          <div className="flex items-center gap-1 pr-1">
            <button
              ref={toggle}
              type="button"
              aria-expanded={openList}
              onClick={() => setOpenList((value) => !value)}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 text-left text-sm font-medium"
            >
              <ChevronDown aria-hidden className={cn(icon, openList && "rotate-180")} />
              <span className="truncate">
                {title}
                {active ? `: ${active}` : ""}
              </span>
            </button>
            {close}
          </div>
          {openList ? (
            <div className="flex max-h-[50dvh] flex-col border-t border-border">
              <Entries
                files={files}
                onSelected={() => {
                  setOpenList(false);
                  toggle.current?.focus(); // the chosen entry disappears with the list
                }}
              />
            </div>
          ) : null}
        </section>
      )}
      <div className="grid min-h-0 min-w-0 lg:grid-rows-[minmax(0,1fr)]">{children}</div>
      {dialog}
    </div>
  );
}

function Entries({ files, onSelected }: { files: FileSetState; onSelected?: () => void }) {
  const t = useT();
  const [filter, setFilter] = useState("");
  const set = files.set!;
  const needle = filter.trim().toLowerCase();
  const shown = set.listed.filter((item) => item.path.toLowerCase().includes(needle));

  const move = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    buttons[at + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  };

  const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);
  return (
    <>
      <div className="border-b border-border p-2 [&_label]:sr-only">
        <Input
          label={t("files.filter")}
          placeholder={t("files.filter")}
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      {/* Arrow keys only add to Tab: every entry stays a normal button. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <nav
        aria-label={t("files.list")}
        onKeyDown={move}
        className="min-h-0 flex-1 overflow-auto p-1 text-sm"
      >
        {shown.length === 0 ? <p className="p-2 text-text-muted">{t("files.noMatch")}</p> : null}
        <ul>
          {shown.map((item, index) => {
            const parent = folderOf(item.path);
            const above = index === 0 ? "" : folderOf(shown[index - 1]!.path);
            const heading = parent !== above ? parent : "";
            const current = item.path === files.active;
            const changed = files.modified.has(item.path);
            return (
              <li key={item.path}>
                {heading ? (
                  <p title={heading} className="truncate px-2 pt-2 pb-1 text-text-muted">
                    {heading}
                  </p>
                ) : null}
                <button
                  type="button"
                  title={item.path}
                  aria-current={current || undefined}
                  onClick={() => {
                    files.select(item.path);
                    onSelected?.();
                  }}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-2 rounded-md border-l-2 px-2 text-left hover:bg-surface-muted lg:min-h-8",
                    parent && "pl-4",
                    current ? "border-primary bg-surface-muted font-medium" : "border-transparent",
                  )}
                >
                  <FileText aria-hidden className={cn(icon, "shrink-0 text-text-muted")} />
                  <span className="min-w-0 flex-1 truncate">{baseName(item.path)}</span>
                  {changed ? (
                    <>
                      <span aria-hidden className="size-2 shrink-0 rounded-full bg-primary" />
                      <span className="sr-only">{t("files.modified")}</span>
                    </>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {set.others > 0 ? (
        <p className="border-t border-border px-3 py-1.5 text-sm text-text-muted">
          {t("files.others", { count: set.others })}
        </p>
      ) : null}
    </>
  );
}
