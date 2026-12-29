import {
  Eraser,
  Eye,
  FileText,
  FileUp,
  FolderOpen,
  Globe,
  Monitor,
  PenLine,
  Columns2,
  Redo2,
  RefreshCw,
  Rows2,
  Smartphone,
  Tablet,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { Dialog } from "../../components/common/Dialog";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { IconButton } from "../../components/common/IconButton";
import { MenuButton } from "../../components/common/MenuButton";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { UndoBar } from "../../components/common/UndoBar";
import { CodeEditor, type CodeEditorHandle } from "../../components/editors/CodeEditor";
import { SplitWorkspace } from "../../components/layout/SplitWorkspace";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useDraft } from "../../hooks/useDraft";
import { useIsClient } from "../../hooks/useIsClient";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { parseBoolean, useStoredValue } from "../../hooks/useStoredValue";
import { getGuide } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { copyText } from "../../lib/io/clipboard";
import { downloadText } from "../../lib/io/download";
import { readTextFile } from "../../lib/io/readText";
import { STORAGE_KEYS } from "../../lib/storage";
import { getTool } from "../../registry/tools.meta";
import { countExternalResources, hasScript } from "./core/frame";
import { inlineHtmlAssets, type InlinedPage } from "../file-set/assets";
import { FileSetLayout, FileSetNotices } from "../file-set/FileList";
import { useFileSet } from "../file-set/useFileSet";
import { baseName, fromDataTransfer, fromFileList } from "../../lib/io/fileSet";
import { DEVICE_WIDTH, HtmlFrame, type Device } from "./HtmlFrame";

type View = "edit" | "split" | "preview";

const parseView = (raw: unknown): View | undefined =>
  raw === "edit" || raw === "split" || raw === "preview" ? raw : undefined;
const parseDevice = (raw: unknown): Device | undefined =>
  raw === "mobile" || raw === "tablet" || raw === "desktop" ? raw : undefined;

const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** Above this the preview updates on demand: re-rendering a huge document on every pause would freeze typing. */
const LIVE_LIMIT = 1_000_000;
// Stylesheets and images can be picked along with the pages that use them.
const FILE_ACCEPT = ".html,.htm,.txt,.css,text/html,text/plain,text/css,image/*";
const LISTED = [".html", ".htm", ".txt"] as const;
const readPage = (file: File) => readTextFile(file, MAX_FILE_BYTES);

export function HtmlPreview() {
  const t = useT();
  const tool = getTool("html-preview");
  const client = useIsClient();
  const narrow = useMediaQuery("(max-width: 639px)");
  const wide = useMediaQuery("(min-width: 1024px)");

  const [view, setView] = useStoredValue(STORAGE_KEYS.htmlView, parseView, "split");
  const [device, setDevice] = useStoredValue(STORAGE_KEYS.htmlDevice, parseDevice, "desktop");
  const [stacked, setStacked] = useStoredValue(STORAGE_KEYS.htmlStacked, parseBoolean, false);

  const [input, setInput] = useState("");
  const [allowExternal, setAllowExternal] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cleared, setCleared] = useState<string | null>(null);
  const [replaced, setReplaced] = useState<string | null>(null);
  // The editor still holds a file of a closed folder that the user has not edited since.
  const [borrowed, setBorrowed] = useState(false);
  const [inlined, setInlined] = useState<(InlinedPage & { assets: object }) | null>(null);
  const [dragging, setDragging] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const editor = useRef<CodeEditorHandle>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const files = useFileSet({
    extensions: LISTED,
    preferred: "index.html",
    noneMessage: t("files.noneHtml"),
    read: readPage,
    text: input,
    setText: (text, listed) => {
      setInput(text);
      setBorrowed(listed);
    },
    onReplace: setReplaced,
    onShow: (path, text) => {
      setManual(text);
      setCleared(null);
      flashMessage(t("files.viewing", { name: path }));
    },
  });
  // Nothing from an opened folder is remembered on the device.
  useDraft(files.set || borrowed ? null : "html-preview", input, setInput);
  /** The user's own change: from here on the text is theirs to remember. */
  const edit = (text: string) => {
    setInput(text);
    if (!files.set) setBorrowed(false);
  };

  const large = input.length > LIVE_LIMIT;
  // The text and the file it belongs to settle together, so paths are never resolved for another file.
  const typed = useMemo(() => ({ text: input, path: files.active }), [input, files.active]);
  const settled = useDebounced(typed, 400);
  const source = large ? manual : settled.text;
  const sourcePath = large ? files.active : settled.path;

  const effectiveView: View = narrow && view === "split" ? "edit" : view;
  const showPreview = effectiveView !== "edit";

  const assets = files.set?.assets;
  useEffect(() => {
    if (!assets || sourcePath === null || !showPreview) return;
    let current = true;
    void inlineHtmlAssets(source, sourcePath, assets)
      .catch(() => ({ html: source, missing: 0, tooBig: 0, failed: 1 }))
      .then((page) => {
        if (current) setInlined({ ...page, assets });
      });
    return () => {
      current = false;
    };
  }, [assets, sourcePath, source, showPreview]);
  const page = assets && inlined?.assets === assets ? inlined : null;

  const showEditor = effectiveView !== "preview";
  const verticalSplit = stacked && wide;
  const lines = input === "" ? 0 : input.split("\n").length;
  // On a phone the pane is the device: the size buttons are hidden and the page fills the screen.
  const frameDevice: Device = narrow ? "mobile" : device;
  // Linked stylesheets are part of the shown page, so their external URLs count too.
  // Memoised: the shown page may carry megabytes of embedded files, and typing re-renders.
  const shownPage = page?.html ?? source;
  const externalCount = useMemo(() => countExternalResources(shownPage), [shownPage]);
  const blockedExternal = allowExternal ? 0 : externalCount;

  const flashMessage = (message: string) => {
    setFlash(message);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1500);
  };
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const clear = () => {
    if (input === "") return;
    setCleared(input);
    setInput("");
  };

  const icon = "size-4";
  const viewOptions = [
    {
      value: "edit" as const,
      label: t("html.modeEdit"),
      icon: <PenLine aria-hidden className={icon} />,
    },
    ...(narrow
      ? []
      : [
          {
            value: "split" as const,
            label: t("html.modeSplit"),
            icon: <Columns2 aria-hidden className={icon} />,
          },
        ]),
    {
      value: "preview" as const,
      label: t("html.modePreview"),
      icon: <Eye aria-hidden className={icon} />,
    },
  ];
  const deviceOptions = [
    {
      value: "mobile" as const,
      label: t("html.deviceMobile"),
      icon: <Smartphone aria-hidden className={icon} />,
    },
    {
      value: "tablet" as const,
      label: t("html.deviceTablet"),
      icon: <Tablet aria-hidden className={icon} />,
    },
    {
      value: "desktop" as const,
      label: t("html.deviceDesktop"),
      icon: <Monitor aria-hidden className={icon} />,
    },
  ];

  const toolbar = client ? (
    <>
      <Segmented<View>
        label={t("html.modeLabel")}
        iconOnly
        value={effectiveView}
        onChange={setView}
        options={viewOptions}
      />
      {narrow ? null : (
        <Segmented<Device>
          label={t("html.deviceLabel")}
          iconOnly
          value={device}
          onChange={(next) => {
            setDevice(next);
            const px = DEVICE_WIDTH[next];
            flashMessage(px ? t("html.width", { px }) : t("html.widthDesktop"));
          }}
          options={deviceOptions}
        />
      )}
      {wide ? (
        <Checkbox
          label={t("html.stacked")}
          shortLabel={<Rows2 aria-hidden className={icon} />}
          checked={stacked}
          onChange={(event) => setStacked(event.target.checked)}
        />
      ) : null}
      <Checkbox
        label={t("html.external")}
        shortLabel={<Globe aria-hidden className={icon} />}
        checked={allowExternal}
        onChange={(event) =>
          event.target.checked ? setConfirmOpen(true) : setAllowExternal(false)
        }
      />
      <input
        ref={fileInput}
        type="file"
        accept={FILE_ACCEPT}
        tabIndex={-1}
        className="sr-only"
        aria-label={t("html.open")}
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

  const notice = client ? (
    <div className="space-y-2">
      {files.error ? <ErrorBanner title={files.error} /> : null}
      <FileSetNotices files={files} />
      {page && page.missing > 0 && showPreview ? (
        <Notice tone="info">{t("files.missing", { count: page.missing })}</Notice>
      ) : null}
      {page && page.failed > 0 && showPreview ? (
        <Notice tone="warning">{t("files.failed", { count: page.failed })}</Notice>
      ) : null}
      {page && page.tooBig > 0 && showPreview ? (
        <Notice tone="warning">{t("files.tooBig", { count: page.tooBig })}</Notice>
      ) : null}
      {replaced !== null ? (
        <UndoBar
          message={t("files.replaced")}
          onUndo={() =>
            files.close(() => {
              setInput(replaced);
              setManual(replaced);
              setBorrowed(false);
              setReplaced(null);
            })
          }
          onExpire={() => setReplaced(null)}
        />
      ) : null}
      {hasScript(input) && showPreview ? (
        <Notice tone="info">{t("html.scriptNotice")}</Notice>
      ) : null}
      {blockedExternal > 0 && showPreview ? (
        <Notice tone="info">{t("html.externalBlocked", { count: blockedExternal })}</Notice>
      ) : null}
      {large ? (
        <Notice tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t("html.large")}</span>
            <Button onClick={() => setManual(input)}>
              <RefreshCw aria-hidden className={icon} /> {t("html.refresh")}
            </Button>
          </div>
        </Notice>
      ) : null}
      {cleared !== null ? (
        <UndoBar
          message={t("undo.cleared")}
          onUndo={() => {
            setInput(cleared);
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
      <span className="tabular-nums">{t("html.lines", { count: formatNumber(lines) })}</span>
      {files.modified.size > 0 ? <span>{t("files.memoryOnly")}</span> : null}
      <span role="status" className="sr-only">
        {flash}
      </span>
      {flash ? <span aria-hidden>{flash}</span> : null}
    </>
  ) : null;

  const editorToolbar = (
    <>
      <IconButton
        label={t("html.open")}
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
        onClick={() => edit(t("html.sample"))}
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

  const editorPanel = (
    <Panel
      title={files.active ? `${t("html.input")}: ${baseName(files.active)}` : t("html.input")}
      toolbar={editorToolbar}
      expandable
    >
      <CodeEditor
        // One editor per file: undo must never bring back another file's text.
        key={files.editorKey}
        ref={editor}
        language="html"
        value={input}
        onChange={edit}
        ariaLabel={t("html.inputLabel")}
        placeholder={t("html.placeholder")}
      />
    </Panel>
  );

  const previewPanel = (
    <Panel
      title={t("html.preview")}
      expandable
      actions={
        <>
          <MenuButton
            label={t("html.copyMenu")}
            disabled={input === ""}
            items={[
              {
                label: t("html.copyHtml"),
                onSelect: async () =>
                  flashMessage(
                    (await copyText(input)) ? t("action.copied") : t("action.copyFailed"),
                  ),
              },
            ]}
          />
          <MenuButton
            label={t("html.downloadMenu")}
            disabled={input === ""}
            items={[
              {
                label: t("html.downloadHtml"),
                onSelect: () =>
                  downloadText(
                    files.active ? baseName(files.active) : "page.html",
                    input,
                    "text/html;charset=utf-8",
                  ),
              },
            ]}
          />
        </>
      }
    >
      <HtmlFrame
        // With a folder open, only the page with its files embedded is ever shown: swapping the raw
        // one for it right after can leave the frame on the raw document.
        html={assets ? (page?.html ?? "") : source}
        device={frameDevice}
        allowExternal={allowExternal}
        busy={!large && source !== input}
        empty={
          <div className="space-y-3 text-text-muted">
            <p>{t("html.previewEmpty")}</p>
            <Button onClick={() => edit(t("html.sample"))}>{t("html.insertSample")}</Button>
          </div>
        }
      />
    </Panel>
  );

  const workspace = () => {
    if (showEditor && showPreview) {
      if (verticalSplit) {
        return (
          <div className="grid h-full grid-rows-2 gap-2 [&>section]:min-h-0">
            {editorPanel}
            {previewPanel}
          </div>
        );
      }
      return <SplitWorkspace left={editorPanel} right={previewPanel} />;
    }
    return (
      <div className="h-[70dvh] min-w-0 lg:h-full lg:min-h-[24rem] [&>section]:h-full">
        {showEditor ? editorPanel : previewPanel}
      </div>
    );
  };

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
      <HtmlWorkspace
        enabled={client}
        dragging={dragging}
        onDragging={setDragging}
        onDropData={(data) => files.openDropped(fromDataTransfer(data))}
      >
        <FileSetLayout files={files}>{workspace()}</FileSetLayout>
      </HtmlWorkspace>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t("html.externalTitle")}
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
              {t("html.externalConfirm")}
            </Button>
          </>
        }
      >
        <p>{t("html.externalBody")}</p>
      </Dialog>
    </ToolShell>
  );
}

interface WorkspaceProps {
  enabled: boolean;
  dragging: boolean;
  onDragging: (dragging: boolean) => void;
  onDropData: (data: DataTransfer | null) => void;
  children: React.ReactNode;
}

/** Workspace with file drag-and-drop. Listeners live in an effect so static elements carry no handlers. */
function HtmlWorkspace({ enabled, dragging, onDragging, onDropData, children }: WorkspaceProps) {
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
          data-testid="html-drop-overlay"
          className="absolute inset-0 z-10 grid place-items-center rounded-lg border-2 border-dashed border-primary bg-surface/90 text-lg font-medium"
        >
          {t("html.dropHint")}
        </div>
      ) : null}
    </div>
  );
}
