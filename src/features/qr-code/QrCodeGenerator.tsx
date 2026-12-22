import { Download, Image as ImageIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Input, Textarea } from "../../components/common/Input";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { ValueRow } from "../../components/common/ValueRow";
import { ToolShell } from "../../components/layout/ToolShell";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { useT } from "../../i18n/useT";
import { intBetween, oneOf, readParam } from "../../lib/share";
import { trackOutput, trackUse } from "../../lib/analytics";
import { getTool } from "../../registry/tools.meta";
import {
  emailPayload,
  lacksScheme,
  phonePayload,
  vcardPayload,
  wifiPayload,
  type WifiSecurity,
} from "./core/payload";
import { ECC_LEVELS, encodeQr, type EccLevel, type QrMode } from "./core/qr";
import {
  DEFAULT_BACKGROUND,
  DEFAULT_FOREGROUND,
  colorWarning,
  svgPath,
  toPngBlob,
  toSvg,
  totalModules,
  type RenderOptions,
} from "./core/render";
import { downloadBlob } from "./download";
import { QrReader } from "./QrReader";

type Kind = "text" | "url" | "wifi" | "email" | "phone" | "vcard";
const KINDS: ReadonlyArray<Kind> = ["text", "url", "wifi", "email", "phone", "vcard"];
const KIND_LABEL: Record<Kind, MessageKey> = {
  text: "qr.typeText",
  url: "qr.typeUrl",
  wifi: "qr.typeWifi",
  email: "qr.typeEmail",
  phone: "qr.typePhone",
  vcard: "qr.typeVcard",
};
const ECC_LABEL: Record<EccLevel, MessageKey> = {
  L: "qr.eclL",
  M: "qr.eclM",
  Q: "qr.eclQ",
  H: "qr.eclH",
};
const MODE_LABEL: Record<QrMode, MessageKey> = {
  numeric: "qr.modeNumeric",
  alphanumeric: "qr.modeAlphanumeric",
  byte: "qr.modeByte",
};
const SECURITY: ReadonlyArray<{ value: WifiSecurity; label: MessageKey }> = [
  { value: "WPA", label: "qr.secWpa" },
  { value: "WEP", label: "qr.secWep" },
  { value: "nopass", label: "qr.secNone" },
];
const PNG_SIZES = [512, 1024, 2048] as const;
const MIN_DISPLAY = 128;
const MAX_DISPLAY = 512;

const field = "flex flex-col gap-1.5";

export function QrCodeGenerator() {
  const t = useT();
  const tool = getTool("qr-code");
  // The inputs below stay in state while reading, so switching back loses nothing.
  const [mode, setMode] = useState<"create" | "read">("create");
  const [kind, setKind] = useState<Kind>("text");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  // Wi-Fi password lives in this component's state only: no draft, no URL, no storage.
  const [ssid, setSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [security, setSecurity] = useState<WifiSecurity>("WPA");
  const [hiddenNetwork, setHiddenNetwork] = useState(false);
  const [mailTo, setMailTo] = useState("");
  const [mailSubject, setMailSubject] = useState("");
  const [mailBody, setMailBody] = useState("");
  const [phone, setPhone] = useState("");
  const [vFirst, setVFirst] = useState("");
  const [vLast, setVLast] = useState("");
  const [vOrg, setVOrg] = useState("");
  const [vTitle, setVTitle] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vEmail, setVEmail] = useState("");
  const [vUrl, setVUrl] = useState("");
  const [ecl, setEcl] = useState<EccLevel>("M");
  const [quietZone, setQuietZone] = useState(true);
  const [displaySize, setDisplaySize] = useState(256);
  const [foreground, setForeground] = useState(DEFAULT_FOREGROUND);
  const [background, setBackground] = useState(DEFAULT_BACKGROUND);
  const [pngSize, setPngSize] = useState<number>(1024);
  const [actionFailure, setActionFailure] = useState<{ key: MessageKey; stamp: string } | null>(
    null,
  );
  const [imageCopied, setImageCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  // Share link: error-correction level and display size only; never any content.
  useSharedOptions((params) => {
    const level = readParam(params, "ecl", oneOf(ECC_LEVELS));
    if (level) setEcl(level);
    const size = readParam(params, "size", intBetween(MIN_DISPLAY, MAX_DISPLAY));
    if (size !== undefined) setDisplaySize(size);
  });

  const payload = useMemo(() => {
    switch (kind) {
      case "text":
        return text;
      case "url":
        return url.trim();
      case "wifi":
        return wifiPayload({ ssid, password: wifiPassword, security, hidden: hiddenNetwork });
      case "email":
        return emailPayload({ to: mailTo, subject: mailSubject, body: mailBody });
      case "phone":
        return phonePayload(phone);
      case "vcard":
        return vcardPayload({
          firstName: vFirst,
          lastName: vLast,
          organization: vOrg,
          title: vTitle,
          phone: vPhone,
          email: vEmail,
          url: vUrl,
        });
    }
  }, [
    kind,
    text,
    url,
    ssid,
    wifiPassword,
    security,
    hiddenNetwork,
    mailTo,
    mailSubject,
    mailBody,
    phone,
    vFirst,
    vLast,
    vOrg,
    vTitle,
    vPhone,
    vEmail,
    vUrl,
  ]);

  // A download/copy error belongs to the content and options it was raised for: it hides once any of them changes.
  const stamp = JSON.stringify([
    payload,
    ecl,
    quietZone,
    foreground,
    background,
    pngSize,
    displaySize,
  ]);
  const actionError = actionFailure?.stamp === stamp ? actionFailure.key : null;
  const setActionError = (key: MessageKey | null) => setActionFailure(key ? { key, stamp } : null);

  const result = useMemo(() => (payload === "" ? null : encodeQr(payload, ecl)), [payload, ecl]);
  const qr = result?.ok ? result.value : null;
  const render: RenderOptions = { quietZone, foreground, background };
  const warning = colorWarning(foreground, background);
  // What the page shows as "encoded content": the Wi-Fi password is never printed.
  const shownPayload =
    kind === "wifi"
      ? wifiPayload({
          ssid,
          password: wifiPassword === "" ? "" : "••••••••",
          security,
          hidden: hiddenNetwork,
        })
      : payload;

  const total = qr ? totalModules(qr, quietZone) : 0;
  const path = useMemo(() => (qr ? svgPath(qr, quietZone) : ""), [qr, quietZone]);

  const flashCopied = () => {
    setImageCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setImageCopied(false), 1500);
  };

  // Typing only redraws the preview; the code counts as generated once it is taken out.
  const recordExport = (action: "copy" | "download_requested") => {
    trackUse();
    trackOutput(action);
  };

  const downloadSvg = () => {
    if (!qr) return;
    downloadBlob(
      "qr-code.svg",
      new Blob([toSvg(qr, render, displaySize)], { type: "image/svg+xml" }),
    );
    recordExport("download_requested");
  };
  const downloadPng = async () => {
    if (!qr) return;
    setActionError(null);
    const blob = await toPngBlob(qr, render, pngSize);
    if (!blob) return setActionError("qr.errPng");
    downloadBlob(`qr-code-${pngSize}.png`, blob);
    recordExport("download_requested");
  };
  const copyImage = async () => {
    if (!qr) return;
    setActionError(null);
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      return setActionError("qr.errCopyImage");
    }
    try {
      // Safari only allows the write inside the click: hand over the promise, do not await it first.
      const blob = toPngBlob(qr, render, pngSize).then((png) => {
        if (!png) throw new Error("png");
        return png;
      });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flashCopied();
      recordExport("copy");
    } catch {
      setActionError("qr.errCopyImage");
    }
  };

  const text2 = (
    label: MessageKey,
    value: string,
    set: (value: string) => void,
    extra: { type?: string; inputMode?: "tel" | "email" | "url"; mono?: boolean } = {},
  ) => (
    <Input
      label={t(label)}
      type={extra.type}
      inputMode={extra.inputMode}
      value={value}
      spellCheck={false}
      autoComplete="off"
      className={extra.mono ? "font-mono" : undefined}
      onChange={(event) => set(event.target.value)}
    />
  );

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <Segmented<"create" | "read">
            label={t("qr.mode")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "create", label: t("qr.modeCreate") },
              { value: "read", label: t("qr.modeRead") },
            ]}
          />
          {mode === "create" ? (
            <>
              <Segmented<Kind>
                label={t("qr.type")}
                value={kind}
                onChange={setKind}
                options={KINDS.map((value) => ({ value, label: t(KIND_LABEL[value]) }))}
              />
              <ShareSettingsButton
                params={{
                  ecl: ecl === "M" ? undefined : ecl,
                  size: displaySize === 256 ? undefined : String(displaySize),
                }}
              />
            </>
          ) : null}
        </>
      }
      notice={
        mode === "read" ? null : result && !result.ok ? (
          <ErrorBanner title={result.error.message} />
        ) : actionError ? (
          <ErrorBanner title={t(actionError)} />
        ) : null
      }
    >
      {mode === "read" ? (
        <QrReader />
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title={t("qr.panelContent")}>
              <div className="flex flex-col gap-4 p-3">
                {kind === "text" ? (
                  <Textarea
                    label={t("qr.text")}
                    rows={6}
                    spellCheck={false}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                  />
                ) : null}
                {kind === "url" ? (
                  <Input
                    label={t("qr.url")}
                    inputMode="url"
                    spellCheck={false}
                    autoComplete="off"
                    className="font-mono"
                    value={url}
                    hint={lacksScheme(url) ? t("qr.urlNoScheme") : undefined}
                    onChange={(event) => setUrl(event.target.value)}
                  />
                ) : null}
                {kind === "wifi" ? (
                  <>
                    {text2("qr.ssid", ssid, setSsid)}
                    <div className={field}>
                      <Segmented<WifiSecurity>
                        label={t("qr.security")}
                        value={security}
                        onChange={setSecurity}
                        options={SECURITY.map((s) => ({ value: s.value, label: t(s.label) }))}
                      />
                    </div>
                    {security !== "nopass" ? (
                      <div className={field}>
                        <Input
                          label={t("qr.wifiPassword")}
                          type={showPassword ? "text" : "password"}
                          autoComplete="off"
                          spellCheck={false}
                          value={wifiPassword}
                          hint={t("qr.wifiPasswordHint")}
                          onChange={(event) => setWifiPassword(event.target.value)}
                        />
                        <Checkbox
                          label={t("qr.showPassword")}
                          checked={showPassword}
                          onChange={(event) => setShowPassword(event.target.checked)}
                        />
                      </div>
                    ) : null}
                    <Checkbox
                      label={t("qr.hiddenNetwork")}
                      checked={hiddenNetwork}
                      onChange={(event) => setHiddenNetwork(event.target.checked)}
                    />
                  </>
                ) : null}
                {kind === "email" ? (
                  <>
                    {text2("qr.emailTo", mailTo, setMailTo, { type: "email", inputMode: "email" })}
                    {text2("qr.emailSubject", mailSubject, setMailSubject)}
                    <Textarea
                      label={t("qr.emailBody")}
                      rows={3}
                      value={mailBody}
                      onChange={(event) => setMailBody(event.target.value)}
                    />
                  </>
                ) : null}
                {kind === "phone"
                  ? text2("qr.phone", phone, setPhone, {
                      type: "tel",
                      inputMode: "tel",
                      mono: true,
                    })
                  : null}
                {kind === "vcard" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {text2("qr.vFirst", vFirst, setVFirst)}
                    {text2("qr.vLast", vLast, setVLast)}
                    {text2("qr.vOrg", vOrg, setVOrg)}
                    {text2("qr.vTitle", vTitle, setVTitle)}
                    {text2("qr.vPhone", vPhone, setVPhone, { type: "tel", inputMode: "tel" })}
                    {text2("qr.vEmail", vEmail, setVEmail, { type: "email", inputMode: "email" })}
                    <div className="sm:col-span-2">
                      {text2("qr.vUrl", vUrl, setVUrl, { inputMode: "url" })}
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col gap-1.5 border-t border-border pt-4">
                  <Segmented<EccLevel>
                    label={t("qr.ecl")}
                    value={ecl}
                    onChange={setEcl}
                    options={ECC_LEVELS.map((value) => ({ value, label: t(ECC_LABEL[value]) }))}
                  />
                  <p className="text-sm text-text-muted">{t("qr.eclHint")}</p>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Checkbox
                    label={t("qr.quiet")}
                    checked={quietZone}
                    onChange={(event) => setQuietZone(event.target.checked)}
                  />
                  <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm font-medium">
                    {t("qr.displaySize", { px: displaySize })}
                    <input
                      type="range"
                      min={MIN_DISPLAY}
                      max={MAX_DISPLAY}
                      step={8}
                      value={displaySize}
                      onChange={(event) => setDisplaySize(Number(event.target.value))}
                      className="h-11 w-full accent-primary sm:h-5"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="color"
                      value={foreground}
                      onChange={(event) => setForeground(event.target.value)}
                      className="h-11 w-12 cursor-pointer rounded-md border border-border-strong bg-surface p-0.5 sm:h-9"
                    />
                    {t("qr.foreground")}
                    <span className="font-mono text-text-muted">{foreground}</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="color"
                      value={background}
                      onChange={(event) => setBackground(event.target.value)}
                      className="h-11 w-12 cursor-pointer rounded-md border border-border-strong bg-surface p-0.5 sm:h-9"
                    />
                    {t("qr.background")}
                    <span className="font-mono text-text-muted">{background}</span>
                  </label>
                  {foreground !== DEFAULT_FOREGROUND || background !== DEFAULT_BACKGROUND ? (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setForeground(DEFAULT_FOREGROUND);
                        setBackground(DEFAULT_BACKGROUND);
                      }}
                    >
                      {t("qr.resetColors")}
                    </Button>
                  ) : null}
                </div>
                {warning ? (
                  <Notice tone="warning">
                    {t(warning === "inverted" ? "qr.warnInverted" : "qr.warnContrast")}
                  </Notice>
                ) : null}
              </div>
            </Panel>

            <Panel title={t("qr.panelPreview")}>
              <div className="flex flex-col gap-4 p-3">
                <div className="flex min-h-64 items-center justify-center overflow-auto rounded-md border border-border bg-surface-muted p-3">
                  {qr ? (
                    <svg
                      role="img"
                      aria-label={t("qr.previewLabel")}
                      data-testid="qr-svg"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox={`0 0 ${total} ${total}`}
                      shapeRendering="crispEdges"
                      style={{
                        width: displaySize,
                        maxWidth: "100%",
                        height: "auto",
                        aspectRatio: "1",
                      }}
                    >
                      <rect width={total} height={total} fill={background} />
                      <path d={path} fill={foreground} />
                    </svg>
                  ) : (
                    <p className="text-text-muted">{t("qr.empty")}</p>
                  )}
                </div>
                <p role="status" className="sr-only">
                  {qr ? t("qr.announce") : ""}
                </p>
                {qr ? (
                  <>
                    <p className="text-sm text-text-muted tabular-nums">
                      {t("qr.info", {
                        version: qr.version,
                        modules: qr.size,
                        mask: qr.mask,
                        mode: t(MODE_LABEL[qr.mode]),
                      })}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="primary"
                        icon={<Download aria-hidden className="size-4" />}
                        onClick={downloadSvg}
                      >
                        {t("qr.downloadSvg")}
                      </Button>
                      <Button
                        variant="secondary"
                        icon={<Download aria-hidden className="size-4" />}
                        onClick={() => void downloadPng()}
                      >
                        {t("qr.downloadPng")}
                      </Button>
                      <CopyButton
                        variant="secondary"
                        label={t("qr.copySvg")}
                        text={() => toSvg(qr, render, displaySize)}
                        // CopyButton counts the output itself.
                        onCopied={(ok) => {
                          if (ok) trackUse();
                        }}
                      />
                      <Button
                        variant="secondary"
                        icon={<ImageIcon aria-hidden className="size-4" />}
                        onClick={() => void copyImage()}
                      >
                        {imageCopied ? t("action.copied") : t("qr.copyImage")}
                      </Button>
                      <span role="status" className="sr-only">
                        {imageCopied ? t("action.copied") : ""}
                      </span>
                    </div>
                    <Segmented<string>
                      label={t("qr.pngSize")}
                      value={String(pngSize)}
                      onChange={(value) => setPngSize(Number(value))}
                      options={PNG_SIZES.map((size) => ({
                        value: String(size),
                        label: `${size}px`,
                      }))}
                    />
                    <div className="divide-y divide-border rounded-md border border-border px-3">
                      <ValueRow
                        label={t("qr.payload")}
                        value={shownPayload}
                        noCopy={kind === "wifi"}
                        muted
                      />
                    </div>
                  </>
                ) : null}
              </div>
            </Panel>
          </div>
          <div className="mt-3">
            <Notice tone="info">{t("qr.privacy")}</Notice>
          </div>
        </>
      )}
    </ToolShell>
  );
}
