import { FileUp } from "lucide-react";
import { useMemo, useRef, useState, type DragEvent } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Panel } from "../../components/common/Panel";
import { Textarea } from "../../components/common/Input";
import { downloadText } from "../../lib/io/download";
import { useT } from "../../i18n/useT";
import { formatNumber } from "../../i18n/format";
import {
  MAX_FILE_BYTES,
  decodeToFile,
  encodeFileBytes,
  extensionFor,
  formatMegabytes,
  formatSize,
  previewUri,
  type EncodedFile,
} from "./core/file";
import type { Base64Mode } from "./core/convert";

const SHOWN_CHARS = 4000;

function downloadBytes(filename: string, bytes: Uint8Array, mime: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

interface Props {
  mode: Base64Mode;
  urlSafe: boolean;
}

/** Files and images to and from Base64 or a data URI. Everything happens in this tab; nothing is sent. */
export function Base64File({ mode, urlSafe }: Props) {
  return mode === "encode" ? <EncodeFile urlSafe={urlSafe} /> : <DecodeFile urlSafe={urlSafe} />;
}

function EncodeFile({ urlSafe }: { urlSafe: boolean }) {
  const t = useT();
  const [picked, setPicked] = useState<{ name: string; bytes: Uint8Array; mime: string } | null>(
    null,
  );
  const [dataUri, setDataUri] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  const open = async (file: File | undefined) => {
    if (!file) return;
    const id = ++latest.current;
    if (file.size > MAX_FILE_BYTES) {
      setPicked(null);
      setProblem(t("base64.file.tooBig", { max: formatMegabytes(MAX_FILE_BYTES) }));
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (id !== latest.current) return;
      setProblem(null);
      setPicked({ name: file.name, bytes, mime: file.type });
    } catch {
      if (id === latest.current) {
        setPicked(null);
        setProblem(t("base64.file.readError"));
      }
    }
  };

  const encoded = useMemo(() => {
    if (!picked) return null;
    return encodeFileBytes(picked.bytes, picked.mime, { urlSafe, dataUri });
  }, [picked, urlSafe, dataUri]);
  const result: EncodedFile | null = encoded?.ok ? encoded.value : null;
  const error = problem ?? (encoded && !encoded.ok ? encoded.error.message : null);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void open(event.dataTransfer.files[0]);
  };
  const image =
    picked && result
      ? previewUri({ bytes: picked.bytes, mime: result.mime, declared: false })
      : null;

  return (
    <div className="space-y-4">
      <div
        role="presentation"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-wrap items-center gap-3 rounded-lg border-2 border-dashed p-4 ${dragging ? "border-primary bg-surface-muted" : "border-border-strong"}`}
      >
        <input
          ref={input}
          type="file"
          hidden
          aria-label={t("base64.file.pick")}
          onChange={(event) => {
            void open(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Button
          variant="primary"
          icon={<FileUp aria-hidden className="size-4" />}
          onClick={() => input.current?.click()}
        >
          {t("base64.file.pick")}
        </Button>
        <p className="min-w-0 flex-1 text-sm text-text-muted">
          {t("base64.file.drop", { max: formatMegabytes(MAX_FILE_BYTES) })}
        </p>
        <Checkbox
          label={t("base64.file.dataUri")}
          checked={dataUri}
          onChange={(event) => setDataUri(event.target.checked)}
        />
      </div>

      {error ? <ErrorBanner title={error} /> : null}

      {picked && result ? (
        <Panel
          title={t("base64.file.outputLabel")}
          actions={
            <>
              <CopyButton text={() => result.text} />
              <Button
                variant="ghost"
                onClick={() => downloadText(`${picked.name || "file"}.txt`, result.text)}
              >
                {t("base64.file.downloadTxt")}
              </Button>
            </>
          }
        >
          <div className="space-y-2 p-3 text-sm">
            <p className="break-all text-text-muted">
              {t("base64.file.info", {
                name: picked.name || "?",
                size: formatSize(result.bytes),
                type: result.mime || "?",
              })}
            </p>
            {image ? (
              <img
                src={image}
                alt={t("base64.file.previewAlt")}
                className="max-h-48 max-w-full rounded-md border border-border object-contain"
              />
            ) : null}
            <Textarea
              label={t("base64.file.outputLabel")}
              readOnly
              rows={6}
              spellCheck={false}
              value={result.text.slice(0, SHOWN_CHARS)}
            />
            {result.text.length > SHOWN_CHARS ? (
              <p className="text-text-muted">
                {t("base64.file.truncated", {
                  shown: formatNumber(SHOWN_CHARS),
                  total: formatNumber(result.text.length),
                })}
              </p>
            ) : null}
          </div>
        </Panel>
      ) : (
        <p className="text-sm text-text-muted">{t("base64.file.empty")}</p>
      )}
    </div>
  );
}

function DecodeFile({ urlSafe }: { urlSafe: boolean }) {
  const t = useT();
  const [text, setText] = useState("");
  const decoded = useMemo(
    () => (text.trim() === "" ? null : decodeToFile(text, urlSafe)),
    [text, urlSafe],
  );
  const file = decoded?.ok ? decoded.value : null;
  const image = file ? previewUri(file) : null;

  return (
    <div className="space-y-4">
      <Textarea
        label={t("base64.file.decodeInput")}
        placeholder={t("base64.file.decodePlaceholder")}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={6}
        spellCheck={false}
        autoComplete="off"
      />
      {decoded && !decoded.ok ? <ErrorBanner title={decoded.error.message} /> : null}
      {file ? (
        <Panel
          title={t("base64.file.preview")}
          actions={
            <Button
              variant="ghost"
              onClick={() =>
                downloadBytes(`file.${extensionFor(file.mime)}`, file.bytes, file.mime)
              }
            >
              {t("base64.file.download")}
            </Button>
          }
        >
          <div className="space-y-2 p-3 text-sm">
            <p className="text-text-muted">
              {t("base64.file.result", { type: file.mime, size: formatSize(file.bytes.length) })}
            </p>
            {image ? (
              <img
                src={image}
                alt={t("base64.file.previewAlt")}
                className="max-h-96 max-w-full rounded-md border border-border object-contain"
              />
            ) : (
              <p>{t("base64.file.noPreview")}</p>
            )}
          </div>
        </Panel>
      ) : decoded === null ? (
        <p className="text-sm text-text-muted">{t("base64.file.emptyDecode")}</p>
      ) : null}
    </div>
  );
}
