import {
  Columns2,
  Eraser,
  Eye,
  FileText,
  FileUp,
  FolderOpen,
  Image as ImageIcon,
  PenLine,
  Redo2,
  Save,
  StretchHorizontal,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { Dialog } from "../../components/common/Dialog";
import { IconButton } from "../../components/common/IconButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { MenuButton } from "../../components/common/MenuButton";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { UndoBar } from "../../components/common/UndoBar";
import { CodeEditor, type CodeEditorHandle } from "../../components/editors/CodeEditor";
import { SplitWorkspace } from "../../components/layout/SplitWorkspace";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useIsClient } from "../../hooks/useIsClient";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { parseBoolean, parseString, useStoredValue } from "../../hooks/useStoredValue";
import { getGuide } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { copyText } from "../../lib/io/clipboard";
import { downloadText } from "../../lib/io/download";
import { STORAGE_KEYS } from "../../lib/storage";
import { fail, type ToolError } from "../../lib/result";
import { textStats } from "../../lib/text/stats";
import { getTool } from "../../registry/tools.meta";
import { buildHtmlDocument } from "./core/exportHtml";
import { checkFileSize, decodeMarkdownFile } from "./core/readFile";
import { PreviewPane } from "./PreviewPane";
import { useMarkdownRender } from "./useMarkdownRender";
import { loadImages } from "../file-set/assets";
import { FileSetLayout, FileSetNotices } from "../file-set/FileList";
import { useFileSet } from "../file-set/useFileSet";
import { baseName, fromDataTransfer, fromFileList, resolvePath } from "../../lib/io/fileSet";

type View = "edit" | "split" | "preview";

const parseView = (raw: unknown): View | undefined =>
  raw === "edit" || raw === "split" || raw === "preview" ? raw : undefined;

/** A draft above this size is not stored (PRD 3.10 opt-in draft, plan O5). */
const MAX_DRAFT = 1_000_000;
/** Word statistics on very large text would block typing, so only characters are shown above this. */
const STATS_LIMIT = 500_000;
// Images can be picked along with the documents that show them.
const FILE_ACCEPT = ".md,.markdown,.txt,text/markdown,text/plain,image/*";
const LISTED = [".md", ".markdown", ".txt"] as const;

export function MarkdownPreview() {
  const t = useT();
  const tool = getTool("markdown");
  const client = useIsClient();
  const narrow = useMediaQuery("(max-width: 639px)");

  const [view, setView] = useStoredValue(STORAGE_KEYS.mdView, parseView, "split");
  const [docWidth, setDocWidth] = useStoredValue(STORAGE_KEYS.mdDocWidth, parseBoolean, false);
  const [bannerDismissed, dismissBanner] = useStoredValue(
    STORAGE_KEYS.mdBannerDismissed,
    parseBoolean,
    false,
  );
  const [draftEnabled, setDraftEnabled, removeDraftEnabled] = useStoredValue(
    STORAGE_KEYS.mdDraftEnabled,
    parseBoolean,
    false,
  );
  const [draft, setDraft, removeDraft] = useStoredValue(STORAGE_KEYS.mdDraft, parseString, "");

  // `null` until the user types: then the stored draft (when enabled) is the content.
  const [typed, setTyped] = useState<string | null>(null);
  const input = typed ?? (draftEnabled ? draft : "");
  const [allowExternal, setAllowExternal] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cleared, setCleared] = useState<string | null>(null);
  const [replaced, setReplaced] = useState<string | null>(null);
  const [local, setLocal] = useState<{
    images: Record<string, string> | undefined;
    missing: number;
    tooBig: number;
    failed: number;
    assets: object;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const editor = useRef<CodeEditorHandle>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const effectiveView: View = narrow && view === "split" ? "edit" : view;
  const showPreview = effectiveView !== "edit";
  const rendered = useMarkdownRender(input, allowExternal, showPreview, local?.images);

  const statsSource = useDebounced(input, 300);
  const stats = useMemo(
    () => (statsSource.length <= STATS_LIMIT ? textStats(statsSource) : null),
    [statsSource],
  );
  const draftTooLarge = draftEnabled && input.length > MAX_DRAFT;

  // Opt-in draft: written after a pause, never above the size limit, never when switched off.
  const draftSaver = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveDraft = (text: string) => {
    clearTimeout(draftSaver.current);
    if (!draftEnabled) return;
    if (text.length > MAX_DRAFT) {
      removeDraft(); // an older, shorter draft would otherwise come back on reload and look current
      return;
    }
    draftSaver.current = setTimeout(() => setDraft(text), 500);
  };
  const edit = (text: string) => {
    setTyped(text);
    if (!files.set) saveDraft(text);
  };

  const flashMessage = (message: string) => {
    setFlash(message);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1500);
  };
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const toggleDraft = (enabled: boolean) => {
    clearTimeout(draftSaver.current);
    if (enabled) {
      setDraftEnabled(true);
      if (!files.set && input.length <= MAX_DRAFT) setDraft(input);
    } else {
      setTyped(input); // keep what is on screen, then forget the stored copy
      removeDraft();
      removeDraftEnabled();
    }
  };

  const readDocument = async (file: File) => {
    const size = checkFileSize(file.size);
    if (!size.ok) return size;
    try {
      return decodeMarkdownFile(await file.arrayBuffer());
    } catch {
      return fail<ToolError>({ kind: "validation", message: t("markdown.fileReadFailed") });
    }
  };

  const files = useFileSet({
    extensions: LISTED,
    preferred: "README.md",
    noneMessage: t("files.noneMarkdown"),
    read: readDocument,
    text: input,
    // Not `edit`: while a list is being opened it would still see the closed state and save.
    setText: (text, listed) => {
      setTyped(text);
      if (!listed) saveDraft(text);
    },
    onReplace: setReplaced,
    onShow: (path) => {
      setCleared(null);
      flashMessage(t("files.viewing", { name: path }));
    },
  });

  // Images next to the document are loaded from the opened files and embedded in the preview.
  const assets = files.set?.assets;
  const activePath = files.active;
  const refsKey =
    assets && activePath !== null ? JSON.stringify([activePath, rendered.localRefs]) : "";
  useEffect(() => {
    if (!assets || refsKey === "") return;
    let current = true;
    const [path, refs] = JSON.parse(refsKey) as [string, string[]];
    void loadImages(refs, path, assets)
      .catch(() => ({ images: {}, missing: 0, tooBig: 0, failed: refs.length }))
      .then((loaded) => {
        // No images: keep the option unset, so the document is not rendered a second time.
        const images = Object.keys(loaded.images).length > 0 ? loaded.images : undefined;
        if (current) setLocal({ ...loaded, images, assets });
      });
    return () => {
      current = false;
    };
  }, [assets, refsKey]);
  if (local && !assets) setLocal(null);

  /** A relative link to another opened document switches to it instead of leaving the page. */
  const followLink = (href: string) => {
    if (!files.set || files.active === null) return false;
    const path = resolvePath(files.active, href);
    if (path === null) return false;
    if (files.set.listed.some((item) => item.path === path)) files.select(path);
    else flashMessage(t("files.notInSet"));
    return true;
  };

  const clear = () => {
    if (input === "") return;
    setCleared(input);
    edit("");
  };

  /** Reuses the preview when it is current; otherwise renders off the main thread. Null on failure. */
  const exportHtml = async () => {
    try {
      let result =
        showPreview && !rendered.pending && !rendered.failed
          ? rendered
          : await rendered.renderNow(input, allowExternal);
      // The preview may not have loaded the images yet (or be hidden): the export must still hold them.
      if (files.set && files.active !== null && result.localRefs?.length) {
        const { images } = await loadImages(result.localRefs, files.active, files.set.assets);
        result = await rendered.renderNow(input, allowExternal, images);
      }
      return { body: result.html, title: result.headings[0]?.text ?? t("markdown.htmlTitle") };
    } catch {
      flashMessage(t("markdown.exportFailed"));
      return null;
    }
  };

  const icon = "size-4";
  const viewOptions = [
    {
      value: "edit" as const,
      label: t("markdown.modeEdit"),
      icon: <PenLine aria-hidden className={icon} />,
    },
    ...(narrow
      ? []
      : [
          {
            value: "split" as const,
            label: t("markdown.modeSplit"),
            icon: <Columns2 aria-hidden className={icon} />,
          },
        ]),
    {
      value: "preview" as const,
      label: t("markdown.modePreview"),
      icon: <Eye aria-hidden className={icon} />,
    },
  ];

  const toolbar = client ? (
    <>
      <Segmented<View>
        label={t("markdown.modeLabel")}
        iconOnly
        value={effectiveView}
        onChange={setView}
        options={viewOptions}
      />
      <Checkbox
        label={t("markdown.externalImages")}
        shortLabel={<ImageIcon aria-hidden className={icon} />}
        checked={allowExternal}
        onChange={(event) =>
          event.target.checked ? setConfirmOpen(true) : setAllowExternal(false)
        }
      />
      <Checkbox
        label={t("markdown.docWidth")}
        shortLabel={<StretchHorizontal aria-hidden className={icon} />}
        checked={docWidth}
        onChange={(event) => setDocWidth(event.target.checked)}
      />
      <Checkbox
        label={t("markdown.draft")}
        shortLabel={<Save aria-hidden className={icon} />}
        checked={draftEnabled}
        onChange={(event) => toggleDraft(event.target.checked)}
      />
      {draftEnabled ? (
        <Button
          variant="ghost"
          onClick={() => {
            clearTimeout(draftSaver.current);
            setTyped(input); // keep what is on screen, forget only the stored copy
            removeDraft();
          }}
        >
          {t("markdown.draftClear")}
        </Button>
      ) : null}
      <input
        ref={fileInput}
        type="file"
        accept={FILE_ACCEPT}
        tabIndex={-1}
        className="sr-only"
        aria-label={t("markdown.open")}
        onChange={(event) => {
          files.open(fromFileList(event.target.files));
          event.target.value = ""; // allow opening the same file again
        }}
        multiple
      />
      <input
        ref={folderInput}
        type="file"
        tabIndex={-1}
        className="sr-only"
        aria-label={t("files.openFolder")}
        onChange={(event) => {
          files.open({ ...fromFileList(event.target.files), folder: true });
          event.target.value = "";
        }}
        {...{ webkitdirectory: "" }}
      />
    </>
  ) : null;

  const editorToolbar = (
    <>
      <IconButton
        label={t("markdown.open")}
        icon={<FileUp aria-hidden className={icon} />}
        onClick={() => fileInput.current?.click()}
      />
      <IconButton
        label={t("files.openFolder")}
        icon={<FolderOpen aria-hidden className={icon} />}
        onClick={() => folderInput.current?.click()}
      />
      <IconButton
        label={t("action.sample")}
        icon={<FileText aria-hidden className={icon} />}
        onClick={() => edit(t("markdown.sample"))}
      />
      <IconButton
        label={t("action.clear")}
        icon={<Eraser aria-hidden className={icon} />}
        onClick={clear}
        disabled={input === ""}
      />
      <IconButton
        label={t("pane.undo")}
        icon={<Undo2 aria-hidden className={icon} />}
        onClick={() => editor.current?.undo()}
      />
      <IconButton
        label={t("pane.redo")}
        icon={<Redo2 aria-hidden className={icon} />}
        onClick={() => editor.current?.redo()}
      />
    </>
  );

  const exportMenus = (
    <>
      <MenuButton
        label={t("markdown.copyMenu")}
        disabled={input === ""}
        items={[
          {
            label: t("markdown.copyMarkdown"),
            onSelect: async () =>
              flashMessage((await copyText(input)) ? t("action.copied") : t("action.copyFailed")),
          },
          {
            label: t("markdown.copyHtml"),
            onSelect: async () => {
              const exported = await exportHtml();
              if (!exported) return;
              flashMessage(
                (await copyText(exported.body)) ? t("action.copied") : t("action.copyFailed"),
              );
            },
          },
        ]}
      />
      <MenuButton
        label={t("markdown.downloadMenu")}
        disabled={input === ""}
        items={[
          {
            label: t("markdown.downloadMd"),
            onSelect: () =>
              downloadText(
                files.active ? baseName(files.active) : "document.md",
                input,
                "text/markdown;charset=utf-8",
              ),
          },
          {
            label: t("markdown.downloadHtml"),
            onSelect: async () => {
              const exported = await exportHtml();
              if (!exported) return;
              downloadText(
                "document.html",
                buildHtmlDocument(exported.body, exported.title),
                "text/html;charset=utf-8",
              );
            },
          },
        ]}
      />
    </>
  );

  const notice = client ? (
    <div className="space-y-2">
      {!bannerDismissed || (rendered.droppedHtml && showPreview) ? (
        <Notice tone="info">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              {!bannerDismissed ? <p>{t("markdown.banner")}</p> : null}
              {rendered.droppedHtml && showPreview ? <p>{t("markdown.rawHtmlDropped")}</p> : null}
            </div>
            {!bannerDismissed ? (
              <Button variant="ghost" onClick={() => dismissBanner(true)}>
                {t("markdown.bannerClose")}
              </Button>
            ) : null}
          </div>
        </Notice>
      ) : null}
      {files.error ? <ErrorBanner title={files.error} /> : null}
      <FileSetNotices files={files} />
      {local && local.missing > 0 && showPreview ? (
        <Notice tone="info">{t("files.missing", { count: local.missing })}</Notice>
      ) : null}
      {local && local.failed > 0 && showPreview ? (
        <Notice tone="warning">{t("files.failed", { count: local.failed })}</Notice>
      ) : null}
      {local && local.tooBig > 0 && showPreview ? (
        <Notice tone="warning">{t("files.tooBig", { count: local.tooBig })}</Notice>
      ) : null}
      {replaced !== null ? (
        <UndoBar
          message={t("files.replaced")}
          onUndo={() =>
            files.close(() => {
              setTyped(replaced);
              saveDraft(replaced);
              setReplaced(null);
            })
          }
          onExpire={() => setReplaced(null)}
        />
      ) : null}
      {rendered.failed ? <ErrorBanner title={t("markdown.renderFailed")} /> : null}
      {draftEnabled ? <Notice tone="info">{t("markdown.draftHint")}</Notice> : null}
      {draftTooLarge ? <Notice tone="warning">{t("markdown.draftTooLarge")}</Notice> : null}
      {cleared !== null ? (
        <UndoBar
          message={t("undo.cleared")}
          onUndo={() => {
            edit(cleared);
            setCleared(null);
          }}
          onExpire={() => setCleared(null)}
        />
      ) : null}
    </div>
  ) : null;

  const status = client ? (
    <>
      <span className="tabular-nums">
        {t("common.chars", { count: formatNumber(input.length) })}
      </span>
      {stats ? (
        <>
          <span className="tabular-nums">
            {t("markdown.words", { count: formatNumber(stats.words) })}
          </span>
          {stats.readingMinutes > 0 ? (
            <span className="tabular-nums">
              {t("markdown.minutes", { count: stats.readingMinutes })}
            </span>
          ) : null}
        </>
      ) : null}
      {rendered.pending && input !== "" ? (
        <span className="text-text-muted">{t("markdown.updating")}</span>
      ) : null}
      {files.modified.size > 0 ? <span>{t("files.memoryOnly")}</span> : null}
      <span role="status" className="sr-only">
        {flash}
      </span>
      {flash ? <span aria-hidden>{flash}</span> : null}
    </>
  ) : null;

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={toolbar}
      notice={notice}
      status={status}
      externalRequestsEnabled={allowExternal}
      fill
    >
      <MarkdownWorkspace
        enabled={client}
        dragging={dragging}
        onDragging={setDragging}
        onDropData={(data) => files.openDropped(fromDataTransfer(data))}
      >
        <FileSetLayout files={files}>
          {(() => {
            const editorPanel = (
              <Panel
                title={
                  files.active
                    ? `${t("markdown.input")}: ${baseName(files.active)}`
                    : t("markdown.input")
                }
                toolbar={editorToolbar}
                expandable
              >
                <CodeEditor
                  key={files.editorKey} // one editor per file: undo never crosses files
                  ref={editor}
                  language="markdown"
                  value={input}
                  onChange={edit}
                  ariaLabel={t("markdown.inputLabel")}
                  placeholder={t("markdown.placeholder")}
                />
              </Panel>
            );
            const previewPanel = (
              <Panel
                title={t("markdown.preview")}
                expandable
                actions={
                  <>
                    <MenuButton
                      label={t("markdown.toc")}
                      emptyLabel={t("markdown.tocEmpty")}
                      items={rendered.headings.map((heading) => ({
                        label: heading.text,
                        indent: heading.depth - 1,
                        onSelect: () =>
                          document.getElementById(heading.id)?.scrollIntoView({ block: "start" }),
                      }))}
                    />
                    {exportMenus}
                  </>
                }
              >
                <PreviewPane
                  html={rendered.html}
                  docWidth={docWidth}
                  busy={rendered.pending}
                  onLink={followLink}
                  empty={
                    <div className="space-y-3 text-text-muted">
                      <p>{t("markdown.previewEmpty")}</p>
                      <Button onClick={() => edit(t("markdown.sample"))}>
                        {t("markdown.insertSample")}
                      </Button>
                    </div>
                  }
                />
              </Panel>
            );
            if (effectiveView === "split") {
              return <SplitWorkspace left={editorPanel} right={previewPanel} />;
            }
            return (
              <div className="h-[70dvh] lg:h-full lg:min-h-[24rem] [&>section]:h-full">
                {effectiveView === "edit" ? editorPanel : previewPanel}
              </div>
            );
          })()}
        </FileSetLayout>
      </MarkdownWorkspace>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t("markdown.externalTitle")}
        footer={
          <>
            <Button onClick={() => setConfirmOpen(false)}>{t("action.cancel")}</Button>
            <Button
              variant="primary"
              onClick={() => {
                setAllowExternal(true);
                setConfirmOpen(false);
              }}
            >
              {t("markdown.externalConfirm")}
            </Button>
          </>
        }
      >
        <p>{t("markdown.externalBody")}</p>
      </Dialog>
    </ToolShell>
  );
}

interface WorkspaceProps {
  enabled: boolean;
  dragging: boolean;
  onDragging: (dragging: boolean) => void;
  onDropData: (data: DataTransfer | null) => void;
  children: ReactNode;
}

/** Workspace with file drag-and-drop. Listeners live in an effect so static elements carry no handlers. */
function MarkdownWorkspace({
  enabled,
  dragging,
  onDragging,
  onDropData,
  children,
}: WorkspaceProps) {
  const t = useT();
  const node = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onDragging, onDropData });

  useEffect(() => {
    callbacks.current = { onDragging, onDropData };
  });

  useEffect(() => {
    const element = node.current;
    if (!element) return;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      callbacks.current.onDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return;
      callbacks.current.onDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      callbacks.current.onDragging(false);
      callbacks.current.onDropData(event.dataTransfer);
    };
    element.addEventListener("dragover", over);
    element.addEventListener("dragleave", leave);
    element.addEventListener("drop", drop);
    return () => {
      element.removeEventListener("dragover", over);
      element.removeEventListener("dragleave", leave);
      element.removeEventListener("drop", drop);
    };
  }, [enabled]);

  if (!enabled) return <div className="h-[60dvh] rounded-lg bg-surface-muted" />;

  return (
    <div ref={node} className="relative grid lg:h-full">
      {children}
      {dragging ? (
        <div
          data-testid="md-drop-overlay"
          className="absolute inset-0 z-10 grid place-items-center rounded-lg border-2 border-dashed border-primary bg-surface/90 text-lg font-medium"
        >
          {t("markdown.dropHint")}
        </div>
      ) : null}
    </div>
  );
}
