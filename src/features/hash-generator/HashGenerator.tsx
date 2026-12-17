import { Eraser, FileText, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { IconButton } from "../../components/common/IconButton";
import { Input, Textarea } from "../../components/common/Input";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { UndoBar } from "../../components/common/UndoBar";
import { ValueRow } from "../../components/common/ValueRow";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { createLatestWins } from "../../lib/async/latestWins";
import { flag, oneOf, readParam } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import {
  ALGORITHMS,
  MAX_FILE_BYTES,
  formatDigest,
  hashAll,
  matchHash,
  parseHexKey,
  textBytes,
  type HashFormat,
  type HashResults,
} from "./core/digest";

type SourceKind = "text" | "file";
type KeyFormat = "text" | "hex";
const KEY_FORMATS: ReadonlyArray<KeyFormat> = ["text", "hex"];
const HASH_FORMATS: ReadonlyArray<HashFormat> = ["hex", "hexUpper", "base64"];

const sizeText = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : bytes >= 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${bytes} B`;

export function HashGenerator() {
  const t = useT();
  const tool = getTool("hash");
  const [sourceKind, setSourceKind] = useState<SourceKind>("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [hmac, setHmac] = useState(false);
  const [keyText, setKeyText] = useState("");
  const [keyFormat, setKeyFormat] = useState<KeyFormat>("text");
  const [format, setFormat] = useState<HashFormat>("hex");
  const [compare, setCompare] = useState("");
  const [computed, setComputed] = useState<{ request: object; results: HashResults } | null>(null);
  const [progressState, setProgressState] = useState<{ request: object; fraction: number } | null>(
    null,
  );
  const [cleared, setCleared] = useState<string | null>(null);

  // Share link: HMAC on/off and the formats only; never the text, the file or the key.
  useSharedOptions((params) => {
    const sharedHmac = readParam(params, "hmac", flag);
    if (sharedHmac !== undefined) setHmac(sharedHmac);
    const sharedFormat = readParam(params, "format", oneOf(HASH_FORMATS));
    if (sharedFormat) setFormat(sharedFormat);
    const sharedKeyFormat = readParam(params, "keyFormat", oneOf(KEY_FORMATS));
    if (sharedKeyFormat) setKeyFormat(sharedKeyFormat);
  });
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(createLatestWins());
  // The bytes of the chosen file, read once: a key or format change reuses them instead of copying up to
  // 100 MB again.
  const fileBytes = useRef<{ file: File; bytes: Promise<Uint8Array> } | null>(null);
  const readFile = (target: File): Promise<Uint8Array> => {
    if (fileBytes.current?.file !== target) {
      fileBytes.current = {
        file: target,
        bytes: target.arrayBuffer().then((buffer) => new Uint8Array(buffer)),
      };
    }
    return fileBytes.current.bytes;
  };

  const debouncedText = useDebounced(text, 150);
  const debouncedKey = useDebounced(keyText, 150);

  // The key as bytes, or why it cannot be used yet.
  const key = useMemo(() => {
    if (!hmac) return { bytes: undefined, error: null as string | null };
    // Both texts: while the debounce is catching up the key bytes would still be those of an empty key.
    if (keyText === "" || debouncedKey === "")
      return { bytes: undefined, error: t("hash.keyRequired") };
    if (keyFormat === "hex") {
      const parsed = parseHexKey(debouncedKey);
      return parsed.ok
        ? { bytes: parsed.value, error: null }
        : { bytes: undefined, error: parsed.error.message };
    }
    return { bytes: textBytes(debouncedKey), error: null };
  }, [hmac, keyText, debouncedKey, keyFormat, t]);

  const hasInput = sourceKind === "text" ? text !== "" && debouncedText !== "" : file !== null;
  const blocked = key.error !== null;

  // One object per distinct piece of work: results and progress are matched to it, so nothing has to be
  // reset by hand when the input changes or is cleared.
  const request = useMemo(
    () =>
      hasInput && !blocked
        ? {
            sourceKind,
            // Typing in the (hidden) text box must not restart a run on a file.
            text: sourceKind === "text" ? debouncedText : "",
            file: sourceKind === "file" ? file : null,
            key: key.bytes,
          }
        : null,
    [hasInput, blocked, sourceKind, debouncedText, file, key.bytes],
  );

  useEffect(() => {
    const token = latest.current.begin(); // also cancels an older run when the input was cleared
    if (!request) return;
    void (async () => {
      let data: Uint8Array;
      try {
        data =
          request.sourceKind === "text" ? textBytes(request.text) : await readFile(request.file!);
      } catch {
        if (latest.current.isLatest(token)) setFileError(t("hash.fileReadFailed"));
        return;
      }
      const results = await hashAll(data, {
        key: request.key,
        isCancelled: () => !latest.current.isLatest(token),
        onProgress: (fraction) => {
          if (latest.current.isLatest(token)) setProgressState({ request, fraction });
        },
      });
      if (latest.current.isLatest(token)) setComputed({ request, results });
    })();
  }, [request, t]);

  // A file takes seconds, so the previous file's digests must not stand for the new one (and the match
  // verdict would be wrong); text is fast enough that keeping the last rows avoids a flash.
  const fresh = computed?.request === request;
  const results =
    request && computed && (fresh || request.sourceKind === "text") ? computed.results : null;
  const computing = request !== null && !fresh && fileError === null;
  const progress = progressState?.request === request ? progressState.fraction : 0;

  const pickFile = (candidate: File | undefined) => {
    if (!candidate) return;
    if (candidate.size > MAX_FILE_BYTES) {
      setFileError(t("hash.fileTooLarge", { mb: MAX_FILE_BYTES / (1024 * 1024) }));
      return;
    }
    setFileError(null);
    setFile(candidate);
    setSourceKind("file");
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    pickFile(event.dataTransfer.files[0]);
  };

  const clear = () => {
    if (sourceKind === "text") {
      if (text === "") return;
      setCleared(text);
      setText("");
    } else {
      setFile(null);
      setFileError(null);
      fileBytes.current = null; // free the copy of the file
    }
  };

  const digests = useMemo(() => {
    const out: Partial<Record<(typeof ALGORITHMS)[number]["id"], Uint8Array>> = {};
    if (results) {
      for (const { id } of ALGORITHMS) {
        const entry = results[id];
        if (entry.ok) out[id] = entry.value;
      }
    }
    return out;
  }, [results]);
  // No verdict without digests: neither while a new file is computing nor with nothing to hash.
  const match = useMemo(
    () => (results ? matchHash(compare, digests) : { kind: "empty" as const }),
    [compare, digests, results],
  );
  const textByteCount = useMemo(() => textBytes(text).length, [text]);
  const byteCount = sourceKind === "text" ? textByteCount : (file?.size ?? 0);
  const noSubtle = results
    ? ALGORITHMS.some((a) => a.webCrypto !== null && !results[a.id].ok)
    : false;

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      notice={
        fileError || cleared !== null || noSubtle ? (
          <div className="space-y-2">
            {fileError ? <ErrorBanner title={fileError} /> : null}
            {noSubtle ? <Notice tone="warning">{t("hash.noSubtle")}</Notice> : null}
            {cleared !== null ? (
              <UndoBar
                message={t("undo.cleared")}
                onUndo={() => {
                  setText(cleared);
                  setCleared(null);
                }}
                onExpire={() => setCleared(null)}
              />
            ) : null}
          </div>
        ) : null
      }
      status={
        <>
          <span className="tabular-nums">
            {hasInput ? t("hash.bytes", { count: formatNumber(byteCount) }) : t("hash.empty")}
          </span>
          {computing ? (
            <span role="status" className="tabular-nums text-text-muted">
              {t("hash.computing")}
              {progress > 0 && progress < 1 ? ` ${Math.round(progress * 100)}%` : ""}
            </span>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Panel title={t("hash.source")}>
          <div
            className={`flex flex-col gap-3 p-3 ${dragging ? "bg-surface-muted" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <div className="flex flex-wrap items-center gap-3">
              <Segmented<SourceKind>
                label={t("hash.source")}
                value={sourceKind}
                onChange={(next) => {
                  setSourceKind(next);
                  setFileError(null);
                }}
                options={[
                  { value: "text", label: t("hash.sourceText") },
                  { value: "file", label: t("hash.sourceFile") },
                ]}
              />
              {sourceKind === "text" ? (
                <>
                  <Button
                    variant="secondary"
                    icon={<FileText aria-hidden className="size-4" />}
                    onClick={() => setText(t("hash.sample"))}
                  >
                    {t("action.sample")}
                  </Button>
                  <Button
                    variant="secondary"
                    icon={<Eraser aria-hidden className="size-4" />}
                    onClick={clear}
                    disabled={text === ""}
                  >
                    {t("action.clear")}
                  </Button>
                </>
              ) : null}
            </div>

            {sourceKind === "text" ? (
              <Textarea
                label={t("hash.textLabel")}
                rows={5}
                spellCheck={false}
                placeholder={t("hash.textPlaceholder")}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed border-border-strong p-4">
                <input
                  ref={picker}
                  type="file"
                  className="sr-only"
                  tabIndex={-1}
                  aria-label={t("hash.chooseFile")}
                  onChange={(event) => {
                    pickFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <Button
                  variant="secondary"
                  icon={<Upload aria-hidden className="size-4" />}
                  onClick={() => picker.current?.click()}
                >
                  {t("hash.chooseFile")}
                </Button>
                {file ? (
                  <span className="inline-flex items-center gap-1 text-sm">
                    <span className="break-all">
                      {t("hash.fileInfo", { name: file.name, size: sizeText(file.size) })}
                    </span>
                    <IconButton
                      label={t("hash.fileRemove")}
                      icon={<X aria-hidden className="size-4" />}
                      onClick={clear}
                    />
                  </span>
                ) : (
                  <span className="text-sm text-text-muted">{t("hash.dropFile")}</span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-end gap-3">
              <Checkbox
                label={t("hash.hmac")}
                checked={hmac}
                onChange={(event) => setHmac(event.target.checked)}
              />
              {hmac ? (
                <>
                  <div className="w-72 max-w-full">
                    <Input
                      label={t("hash.key")}
                      className="font-mono"
                      spellCheck={false}
                      autoComplete="off"
                      value={keyText}
                      onChange={(event) => setKeyText(event.target.value)}
                      error={keyText !== "" ? (key.error ?? undefined) : undefined}
                      hint={keyText === "" ? t("hash.keyRequired") : undefined}
                    />
                  </div>
                  <Segmented<KeyFormat>
                    label={t("hash.keyFormat")}
                    value={keyFormat}
                    onChange={setKeyFormat}
                    options={[
                      { value: "text", label: t("hash.keyText") },
                      { value: "hex", label: t("hash.keyHex") },
                    ]}
                  />
                </>
              ) : null}
              <ShareSettingsButton
                params={{
                  hmac: hmac ? "1" : undefined,
                  keyFormat: hmac && keyFormat !== "text" ? keyFormat : undefined,
                  format: format === "hex" ? undefined : format,
                }}
              />
            </div>
          </div>
        </Panel>

        <Panel title={t("hash.compare")}>
          <div className="flex flex-col gap-2 p-3">
            <Input
              label={t("hash.compare")}
              className="font-mono"
              spellCheck={false}
              autoComplete="off"
              placeholder={t("hash.comparePlaceholder")}
              value={compare}
              onChange={(event) => setCompare(event.target.value)}
            />
            <div aria-live="polite">
              {match.kind === "match" ? (
                <StatusBadge tone="success">
                  {t("hash.matchOk", {
                    algorithm: ALGORITHMS.find((a) => a.id === match.algorithm)?.label ?? "",
                  })}
                </StatusBadge>
              ) : match.kind === "length" ? (
                <StatusBadge tone="danger">
                  {t("hash.matchLength", {
                    algorithms: match.algorithms
                      .map((id) => ALGORITHMS.find((a) => a.id === id)?.label ?? id)
                      .join(", "),
                  })}
                </StatusBadge>
              ) : match.kind === "none" ? (
                <StatusBadge tone="danger">{t("hash.matchNone")}</StatusBadge>
              ) : null}
            </div>
          </div>
        </Panel>

        <Panel
          title={t("hash.results")}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {results ? (
                <CopyButton
                  variant="secondary"
                  label={t("hash.copyAll")}
                  text={() =>
                    ALGORITHMS.flatMap(({ id, label }) => {
                      const entry = results[id];
                      return entry.ok ? [`${label}: ${formatDigest(entry.value, format)}`] : [];
                    }).join("\n")
                  }
                />
              ) : null}
              <Segmented<HashFormat>
                label={t("hash.output")}
                value={format}
                onChange={setFormat}
                options={[
                  { value: "hex", label: t("hash.outHex") },
                  { value: "hexUpper", label: t("hash.outHexUpper") },
                  { value: "base64", label: t("hash.outBase64") },
                ]}
              />
            </div>
          }
        >
          {results ? (
            <div className="divide-y divide-border">
              {ALGORITHMS.map((algorithm) => {
                const entry = results[algorithm.id];
                const matched = match.kind === "match" && match.algorithm === algorithm.id;
                return (
                  <div
                    key={algorithm.id}
                    data-match={matched ? "true" : undefined}
                    className={
                      matched
                        ? "bg-[color-mix(in_srgb,var(--color-success)_8%,var(--color-surface))] shadow-[inset_3px_0_0_var(--color-success)]"
                        : undefined
                    }
                  >
                    <ValueRow
                      label={algorithm.label}
                      value={entry.ok ? formatDigest(entry.value, format) : entry.error.message}
                      muted={!entry.ok}
                      noCopy={!entry.ok}
                      badge={
                        matched ? (
                          <StatusBadge tone="success">{t("hash.rowMatch")}</StatusBadge>
                        ) : algorithm.weak ? (
                          <StatusBadge tone="warning">{t("hash.weak")}</StatusBadge>
                        ) : algorithm.checksum ? (
                          <StatusBadge tone="neutral">{t("hash.checksum")}</StatusBadge>
                        ) : undefined
                      }
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="p-4 text-text-muted">
              {blocked ? t("hash.blocked") : computing ? t("hash.computing") : t("hash.empty")}
            </p>
          )}
        </Panel>
      </div>
    </ToolShell>
  );
}
