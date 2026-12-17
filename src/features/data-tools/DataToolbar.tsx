import {
  ArrowDownAZ,
  ArrowUpDown,
  ArrowUpZA,
  ChevronsDownUp,
  ChevronsUpDown,
  Eraser,
  Filter,
  FileText,
  ListTree,
  Redo2,
  Search,
  Shrink,
  Table2,
  Undo2,
} from "lucide-react";
import { MenuButton, type MenuItem } from "../../components/common/MenuButton";
import { Segmented } from "../../components/common/Segmented";
import { ToolbarButton } from "../../components/common/ToolbarButton";
import { useT } from "../../i18n/useT";
import type { Indent, Sort, View } from "./types";
import { usePaneWide } from "./usePaneWide";
import { useWide } from "./useWide";

const ICON = "size-4";

export interface DataToolbarProps {
  /** Pane title, used to tell the two panes' groups apart for assistive tech. */
  title: string;
  view: View;
  onView: (view: View) => void;
  indent: Indent;
  onIndent: (indent: Indent) => void;
  /** Tree actions (JSON only). */
  tree?: { available: boolean; onExpandAll: () => void; onCollapseAll: () => void };
  /** Sort (JSON only): the full label says the state, the icon follows it. */
  sort?: { value: Sort; label: string; onNext: () => void };
  filter?: { open: boolean; disabled: boolean; onToggle: () => void };
  search?: { open: boolean; disabled: boolean; onToggle: () => void };
  onSample: () => void;
  onClear: () => void;
  clearDisabled: boolean;
  onUndo: () => void;
  onRedo: () => void;
  historyDisabled: boolean;
}

/**
 * The pane toolbar. From 768px every action carries a short word beside its icon, so nothing has to
 * be hovered to be understood (B1); the buttons wrap onto at most two rows at 1280px. Below that,
 * only the view and indent switches stay and the rest move into one "Thêm" menu.
 */
export function DataToolbar(props: DataToolbarProps) {
  const t = useT();
  const wide = useWide();
  const { ref: paneRef, wide: paneWide } = usePaneWide();
  const { title } = props;

  const views = (
    <Segmented<View>
      label={`${t("view.label")} · ${title}`}
      iconOnly={!wide || !paneWide}
      value={props.view}
      onChange={props.onView}
      options={[
        { value: "text", label: t("view.text"), icon: <FileText aria-hidden className={ICON} /> },
        { value: "minify", label: t("view.minify"), icon: <Shrink aria-hidden className={ICON} /> },
        { value: "tree", label: t("view.tree"), icon: <ListTree aria-hidden className={ICON} /> },
        { value: "table", label: t("view.table"), icon: <Table2 aria-hidden className={ICON} /> },
      ]}
    />
  );
  const indents = (
    <Segmented<"2" | "4">
      label={`${t("json.indent")} · ${title}`}
      iconOnly
      value={String(props.indent) as "2" | "4"}
      onChange={(value) => props.onIndent(Number(value) as Indent)}
      options={[
        { value: "2", label: t("json.indent2"), icon: <span aria-hidden>{"2"}</span> },
        { value: "4", label: t("json.indent4"), icon: <span aria-hidden>{"4"}</span> },
      ]}
    />
  );

  const sortIcon =
    props.sort?.value === "asc" ? (
      <ArrowDownAZ aria-hidden className={ICON} />
    ) : props.sort?.value === "desc" ? (
      <ArrowUpZA aria-hidden className={ICON} />
    ) : (
      <ArrowUpDown aria-hidden className={ICON} />
    );

  if (!wide) {
    const items: MenuItem[] = [
      ...(props.tree
        ? [
            {
              label: t("tree.expandAll"),
              disabled: !props.tree.available,
              onSelect: props.tree.onExpandAll,
            },
            {
              label: t("tree.collapseAll"),
              disabled: !props.tree.available,
              onSelect: props.tree.onCollapseAll,
            },
          ]
        : []),
      ...(props.sort ? [{ label: props.sort.label, onSelect: props.sort.onNext }] : []),
      ...(props.filter
        ? [
            {
              label: t("query.open"),
              disabled: props.filter.disabled,
              onSelect: props.filter.onToggle,
            },
          ]
        : []),
      ...(props.search
        ? [
            {
              label: t("search.open"),
              disabled: props.search.disabled,
              onSelect: props.search.onToggle,
            },
          ]
        : []),
      { label: t("action.sample"), onSelect: props.onSample },
      { label: t("action.clear"), disabled: props.clearDisabled, onSelect: props.onClear },
      { label: t("pane.undo"), disabled: props.historyDisabled, onSelect: props.onUndo },
      { label: t("pane.redo"), disabled: props.historyDisabled, onSelect: props.onRedo },
    ];
    return (
      <>
        {views}
        {indents}
        <MenuButton label={t("toolbar.more")} items={items} />
      </>
    );
  }

  return (
    <>
      <span ref={paneRef} aria-hidden className="hidden" />
      {views}
      {indents}
      {props.tree ? (
        <>
          <ToolbarButton
            label={t("tree.expandAll")}
            text={t("tree.expandAll")}
            icon={<ChevronsUpDown aria-hidden className={ICON} />}
            disabled={!props.tree.available}
            onClick={props.tree.onExpandAll}
          />
          <ToolbarButton
            label={t("tree.collapseAll")}
            text={t("tree.collapseAll")}
            icon={<ChevronsDownUp aria-hidden className={ICON} />}
            disabled={!props.tree.available}
            onClick={props.tree.onCollapseAll}
          />
        </>
      ) : null}
      {props.sort ? (
        <ToolbarButton
          label={props.sort.label}
          text={t("toolbar.sort")}
          aria-pressed={props.sort.value !== "off"}
          icon={sortIcon}
          onClick={props.sort.onNext}
        />
      ) : null}
      {props.filter ? (
        <ToolbarButton
          label={t("query.open")}
          text={t("toolbar.filter")}
          aria-pressed={props.filter.open}
          icon={<Filter aria-hidden className={ICON} />}
          disabled={props.filter.disabled}
          onClick={props.filter.onToggle}
        />
      ) : null}
      {props.search ? (
        <ToolbarButton
          label={t("search.open")}
          text={t("toolbar.search")}
          aria-pressed={props.search.open}
          icon={<Search aria-hidden className={ICON} />}
          disabled={props.search.disabled}
          onClick={props.search.onToggle}
        />
      ) : null}
      <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
      <ToolbarButton
        label={t("action.sample")}
        text={t("action.sample")}
        icon={<FileText aria-hidden className={ICON} />}
        onClick={props.onSample}
      />
      <ToolbarButton
        label={t("action.clear")}
        text={t("action.clear")}
        icon={<Eraser aria-hidden className={ICON} />}
        disabled={props.clearDisabled}
        onClick={props.onClear}
      />
      <ToolbarButton
        label={t("pane.undo")}
        text={t("toolbar.undo")}
        icon={<Undo2 aria-hidden className={ICON} />}
        disabled={props.historyDisabled}
        onClick={props.onUndo}
      />
      <ToolbarButton
        label={t("pane.redo")}
        text={t("toolbar.redo")}
        icon={<Redo2 aria-hidden className={ICON} />}
        disabled={props.historyDisabled}
        onClick={props.onRedo}
      />
    </>
  );
}
