import { Camera, CameraOff, ImageUp, SwitchCamera, Trash2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type DragEvent } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { ValueRow } from "../../components/common/ValueRow";
import type { MessageKey } from "../../i18n";
import { useT } from "../../i18n/useT";
import { trackUse } from "../../lib/analytics";
import { cn } from "../../lib/cn";
import type { Decoded } from "./core/decode";
import { decodeAttempts } from "./core/decodeRunner";
import {
  ACCEPTED_TYPES,
  BLACK,
  candidateSides,
  checkFile,
  drawOnWhite,
  grabFrame,
  hasTransparency,
  tooManyPixels,
  WHITE,
  type FileProblem,
} from "./core/imageSource";
import { MASK, parseQrText, type QrContent, type QrKind } from "./core/parse";
import { useCameraScanner, type CameraError } from "./useCameraScanner";

const DECODE_TIMEOUT_MS = 10_000;
const PREVIEW_SIDE = 640;

const KIND_LABEL: Record<QrKind, MessageKey> = {
  text: "qr.typeText",
  url: "qr.typeUrl",
  wifi: "qr.typeWifi",
  email: "qr.typeEmail",
  phone: "qr.typePhone",
  vcard: "qr.typeVcard",
};
const FILE_ERROR: Record<FileProblem, MessageKey> = {
  type: "qr.errFileType",
  size: "qr.errFileSize",
  pixels: "qr.errFilePixels",
};
const CAMERA_ERROR: Record<CameraError, MessageKey> = {
  denied: "qr.errCameraDenied",
  notFound: "qr.errCameraNotFound",
  busy: "qr.errCameraBusy",
  unsupported: "qr.errCameraUnsupported",
  lost: "qr.errCameraLost",
  failed: "qr.errCameraFailed",
};

type Field = { label: MessageKey; value: string };

/** The extracted fields, without the Wi-Fi password (it has its own masked row). */
function fieldsOf(content: QrContent, t: (key: MessageKey) => string): Field[] {
  const many = (label: MessageKey, values: string[]) => values.map((value) => ({ label, value }));
  const fields: Field[] = (() => {
    switch (content.kind) {
      case "wifi":
        return [
          { label: "qr.ssid", value: content.ssid },
          {
            label: "qr.security",
            value: content.security.toLowerCase() === "nopass" ? t("qr.secNone") : content.security,
          },
          { label: "qr.hiddenNetwork", value: content.hidden ? t("qr.yes") : "" },
        ];
      case "email":
        return [
          { label: "qr.emailTo", value: content.to },
          { label: "qr.emailSubject", value: content.subject },
          { label: "qr.emailBody", value: content.body },
        ];
      case "phone":
        return [{ label: "qr.phone", value: content.number }];
      case "vcard":
        return [
          { label: "qr.vName", value: content.name },
          { label: "qr.vOrg", value: content.organization },
          { label: "qr.vTitle", value: content.title },
          ...many("qr.vPhone", content.phones),
          ...many("qr.vEmail", content.emails),
          ...many("qr.vUrl", content.urls),
          { label: "qr.vAddress", value: content.address },
        ];
      default:
        return [];
    }
  })();
  return fields.filter((field) => field.value !== "");
}

/**
 * Reads a QR code from a picture or the camera. Everything stays in this component's state: unmounting
 * it (switching to "Tạo mã", leaving the page) forgets the picture and the text and stops the camera.
 */
export function QrReader() {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  const pickId = useId();
  const [hasPreview, setHasPreview] = useState(false);
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const [found, setFound] = useState<Decoded | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Counts each new result once, however often the camera sees it. The text stays in memory.
  const counted = useRef<string | null>(null);
  useEffect(() => {
    if (!found || counted.current === found.text) return;
    counted.current = found.text;
    trackUse();
  }, [found]);

  const reset = () => {
    job.current?.abort();
    job.current = null;
    setReading(false);
    setFailure(null);
    setFound(null);
    setShowPassword(false);
    setHasPreview(false);
    const canvas = canvasRef.current;
    if (canvas) canvas.width = canvas.height = 0;
  };

  const showPreview = (
    source: CanvasImageSource,
    size: { width: number; height: number },
    background: string = WHITE,
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const side = Math.min(PREVIEW_SIDE, Math.max(size.width, size.height));
    drawOnWhite(canvas, source, size, side, background);
    setHasPreview(true);
  };

  const camera = useCameraScanner(videoRef, (result, frame) => {
    showPreview(frame, frame);
    setFound(result);
  });
  const cameraOn = camera.status !== "idle";

  const readFile = async (file: File) => {
    camera.stop();
    reset();
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setReading(true);
    let bitmap: ImageBitmap | null = null;
    try {
      const problem = await checkFile(file);
      if (signal.aborted) return;
      if (problem) return setFailure(FILE_ERROR[problem]);
      bitmap = await createImageBitmap(file);
      if (signal.aborted) return;
      if (tooManyPixels(bitmap)) return setFailure(FILE_ERROR.pixels);
      showPreview(bitmap, bitmap);
      const source = bitmap;
      const work = document.createElement("canvas");
      const decodeOn = (background: string) =>
        decodeAttempts(
          candidateSides(source),
          (side) => grabFrame(work, source, source, side, background),
          DECODE_TIMEOUT_MS,
          signal,
        );
      let result = await decodeOn(WHITE);
      // A white code on a transparent background only shows on a dark one.
      if (result.status === "none" && hasTransparency(work, source, source)) {
        result = await decodeOn(BLACK);
        if (result.status === "found") showPreview(source, source, BLACK);
      }
      if (signal.aborted) return;
      if (result.status === "found") setFound(result);
      else if (result.status === "none") setFailure("qr.errNoCode");
      else if (result.status === "timeout") setFailure("qr.errDecodeTimeout");
      else setFailure("qr.errDecode");
    } catch {
      if (!signal.aborted) setFailure("qr.errImage");
    } finally {
      bitmap?.close();
      if (!signal.aborted) setReading(false);
    }
  };

  // Paste and unmount handlers are registered once; they reach the current closures through this ref.
  const readRef = useRef(readFile);
  useEffect(() => {
    readRef.current = readFile;
  });
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.files ?? []).find((f) =>
        f.type.startsWith("image/"),
      );
      if (!file) return;
      event.preventDefault();
      void readRef.current(file);
    };
    // A file dropped beside the drop zone would otherwise replace this page with the file. The zone's
    // own handlers run first and have already called preventDefault.
    const onStrayDrag = (event: globalThis.DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    };
    document.addEventListener("paste", onPaste);
    document.addEventListener("dragover", onStrayDrag);
    document.addEventListener("drop", onStrayDrag);
    return () => {
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("dragover", onStrayDrag);
      document.removeEventListener("drop", onStrayDrag);
      job.current?.abort();
    };
  }, []);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void readFile(file);
  };

  const startCamera = () => {
    reset();
    camera.start();
  };

  const clear = () => {
    reset();
    // The clear button goes away with the content: keep focus on the page.
    document.getElementById(pickId)?.focus();
  };

  const text = found?.text ?? null;
  const content = useMemo(() => (text === null ? null : parseQrText(text)), [text]);
  const password = content?.kind === "wifi" ? content.password : "";
  // Anything the parser hid makes the content secret, whether or not a password was made out.
  const secret = content?.kind === "wifi" && content.maskedRaw !== text;
  const masked = secret && !showPassword;
  const problem = camera.error ? CAMERA_ERROR[camera.error] : failure;

  return (
    <>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={t("qr.panelImage")}>
          <div className="flex flex-col gap-3 p-3">
            <div
              data-testid="qr-dropzone"
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                "flex min-h-64 flex-col items-center justify-center gap-2 rounded-md border border-dashed p-3 text-center",
                dragging ? "border-primary bg-surface" : "border-border-strong bg-surface-muted",
              )}
            >
              <video
                ref={videoRef}
                muted
                playsInline
                aria-label={t("qr.cameraView")}
                className={cn("max-h-80 w-full rounded-sm", !cameraOn && "hidden")}
              />
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={t("qr.imagePreview")}
                className={cn("max-h-80 max-w-full", (!hasPreview || cameraOn) && "hidden")}
              />
              {!hasPreview && !cameraOn ? (
                <p className="text-text-muted">{t("qr.dropHint")}</p>
              ) : null}
              <p role="status" className={cn("text-sm text-text-muted", !cameraOn && "sr-only")}>
                {camera.status === "starting"
                  ? t("qr.cameraStarting")
                  : camera.status === "live"
                    ? t("qr.cameraScanning")
                    : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                tabIndex={-1}
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void readFile(file);
                }}
              />
              <Button
                id={pickId}
                variant="primary"
                icon={<ImageUp aria-hidden className="size-4" />}
                onClick={() => fileRef.current?.click()}
              >
                {t("qr.pickImage")}
              </Button>
              <Button
                icon={
                  cameraOn ? (
                    <CameraOff aria-hidden className="size-4" />
                  ) : (
                    <Camera aria-hidden className="size-4" />
                  )
                }
                onClick={cameraOn ? camera.stop : startCamera}
              >
                {t(cameraOn ? "qr.cameraStop" : "qr.cameraStart")}
              </Button>
              {camera.canSwitch ? (
                <Button
                  icon={<SwitchCamera aria-hidden className="size-4" />}
                  aria-disabled={camera.status !== "live" || undefined}
                  onClick={camera.switchCamera}
                >
                  {t("qr.cameraSwitch")}
                </Button>
              ) : null}
              {hasPreview || text !== null || reading ? (
                <Button
                  variant="ghost"
                  icon={<Trash2 aria-hidden className="size-4" />}
                  onClick={clear}
                >
                  {t("action.clear")}
                </Button>
              ) : null}
            </div>
            <p className="text-sm text-text-muted">{t("qr.fileHint")}</p>
            {problem ? <ErrorBanner title={t(problem)} /> : null}
          </div>
        </Panel>

        <Panel title={t("qr.panelResult")}>
          <div className="flex flex-col gap-3 p-3" aria-busy={reading || undefined}>
            <p role="status" className="sr-only">
              {reading ? t("qr.reading") : content ? t("qr.readDone") : ""}
            </p>
            {content && text !== null ? (
              <>
                <div className="divide-y divide-border rounded-md border border-border">
                  <ValueRow label={t("qr.type")} value={t(KIND_LABEL[content.kind])} noCopy />
                  {fieldsOf(content, t).map((field, index) => (
                    <ValueRow
                      key={`${field.label}-${index}`}
                      label={t(field.label)}
                      value={field.value}
                    />
                  ))}
                  {password !== "" ? (
                    <ValueRow
                      label={t("qr.wifiPassword")}
                      value={masked ? MASK : password}
                      copyText={password}
                    />
                  ) : null}
                </div>
                {secret ? (
                  <Checkbox
                    label={t("qr.showPassword")}
                    checked={showPassword}
                    onChange={(event) => setShowPassword(event.target.checked)}
                  />
                ) : null}
                <div className="divide-y divide-border rounded-md border border-border">
                  <ValueRow
                    label={t("qr.rawContent")}
                    value={masked && content.kind === "wifi" ? content.maskedRaw : text}
                    noCopy={masked}
                  />
                </div>
                {content.kind === "wifi" && content.irregular ? (
                  <Notice tone="warning">{t("qr.wifiIrregular")}</Notice>
                ) : null}
                {found?.latin1 ? <Notice tone="warning">{t("qr.notUtf8")}</Notice> : null}
                {content.kind === "url" ? (
                  <Notice tone="warning">{t("qr.urlWarning")}</Notice>
                ) : null}
              </>
            ) : (
              <p className="text-text-muted">{t(reading ? "qr.reading" : "qr.resultEmpty")}</p>
            )}
          </div>
        </Panel>
      </div>
      <div className="mt-3">
        <Notice tone="info">{t("qr.readPrivacy")}</Notice>
      </div>
    </>
  );
}
