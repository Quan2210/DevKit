import { useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { StatusBadge } from "../../components/common/StatusBadge";
import { Input, Textarea } from "../../components/common/Input";
import { UndoBar } from "../../components/common/UndoBar";
import { CodeEditor } from "../../components/editors/CodeEditor";
import { ToolShell } from "../../components/layout/ToolShell";
import { useNow } from "../../hooks/useNow";
import { getGuide } from "../../i18n";
import { formatDateTime, formatRelative } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import type { MessageKey } from "../../i18n";
import { getTool } from "../../registry/tools.meta";
import { decodeJwt, describeTimes, type DecodedJwt, type TimeClaim } from "./core/jwt";
import { SAMPLE_TOKEN } from "./sample";
import { registeredClaims, verifyJwt, type VerifyResult } from "./core/verify";

const CLAIM_LABEL = {
  iat: "jwt.claim.iat",
  nbf: "jwt.claim.nbf",
  exp: "jwt.claim.exp",
} as const satisfies Record<TimeClaim, string>;

const SEGMENTS = [
  { tone: "bg-warning-fg", label: "jwt.segment1" },
  { tone: "bg-primary", label: "jwt.segment2" },
  { tone: "bg-info-fg", label: "jwt.segment3" },
] as const;

const VERDICT_TONE: Record<VerifyResult["status"], "success" | "danger" | "warning" | "neutral"> = {
  valid: "success",
  invalid: "danger",
  none: "danger",
  unsupported: "warning",
  noKey: "neutral",
  badKey: "warning",
  badSignature: "warning",
  noCrypto: "warning",
};

export function JwtDecoder() {
  const t = useT();
  const tool = getTool("jwt");
  const [token, setToken] = useState("");
  const [cleared, setCleared] = useState<string | null>(null);
  const now = useNow();

  const blank = token.trim() === "";
  const decoded = useMemo(() => (blank ? null : decodeJwt(token)), [blank, token]);
  const error = decoded && !decoded.ok ? decoded.error : null;
  const fresh = decoded?.ok ? decoded.value : null;

  // Keep the last good decode while the token is broken (SD-10); it is always labelled "(trước đó)".
  const [lastGood, setLastGood] = useState<DecodedJwt | null>(null);
  if (fresh && fresh !== lastGood) setLastGood(fresh);
  if (blank && lastGood) setLastGood(null);
  const value = fresh ?? lastGood;
  const stale = fresh === null && value !== null;
  const label = (title: string) => (stale ? t("common.previous", { title }) : title);

  const times = useMemo(
    () => (value ? describeTimes(value.payload, Math.floor(now / 1000)) : null),
    [value, now],
  );

  // Signature check. The key lives only in this component's state; the result is tagged with the inputs
  // it was computed for, so a slow answer for an older key is never shown.
  const [secret, setSecret] = useState("");
  const [secretBase64, setSecretBase64] = useState(false);
  const alg = value?.header.alg;
  const algName = typeof alg === "string" ? alg : "";
  const hmac = algName.startsWith("HS");
  const algNone = algName.toLowerCase() === "none";
  const checkId = value
    ? JSON.stringify([value.signingInput, value.signature, algName, secret, secretBase64])
    : "";
  const [checked, setChecked] = useState<{ id: string; result: VerifyResult } | null>(null);
  useEffect(() => {
    if (!value || secret.trim() === "" || algNone) return;
    let live = true;
    void verifyJwt({
      signingInput: value.signingInput,
      signature: value.signature,
      alg: value.header.alg,
      kid: value.header.kid,
      key: secret,
      secretEncoding: secretBase64 && hmac ? "base64" : "text",
    }).then((result) => {
      if (live) setChecked({ id: checkId, result });
    });
    return () => {
      live = false;
    };
  }, [value, secret, secretBase64, hmac, algNone, checkId]);
  const verdict: VerifyResult | null = !value
    ? null
    : algNone
      ? { status: "none", alg: algName }
      : secret.trim() === ""
        ? { status: "noKey", alg: algName }
        : checked?.id === checkId
          ? checked.result
          : null;

  const claims = useMemo(() => (value ? registeredClaims(value.payload) : []), [value]);

  const clear = () => {
    if (token === "") return;
    setCleared(token);
    setToken("");
  };

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <Button variant="ghost" onClick={() => setToken(SAMPLE_TOKEN)}>
            {t("action.sample")}
          </Button>
          <Button variant="ghost" onClick={clear} disabled={token === ""}>
            {t("action.clear")}
          </Button>
        </>
      }
      notice={
        <div className="space-y-2">
          <Notice tone="warning">{t("jwt.warning")}</Notice>
          {error ? <ErrorBanner title={error.message} detail={error.detail} /> : null}
          {cleared !== null ? (
            <UndoBar
              message={t("undo.cleared")}
              onUndo={() => {
                setToken(cleared);
                setCleared(null);
              }}
              onExpire={() => setCleared(null)}
            />
          ) : null}
        </div>
      }
      status={
        value ? (
          <>
            {verdict?.status === "valid" ? (
              <StatusBadge tone="success">{t("jwt.vr.valid", { alg: verdict.alg })}</StatusBadge>
            ) : verdict?.status === "invalid" ? (
              <StatusBadge tone="danger">{t("jwt.vr.invalid")}</StatusBadge>
            ) : (
              <StatusBadge tone="info">{t("jwt.signatureNote")}</StatusBadge>
            )}
            <span>
              {`${t("jwt.signature")}: `}
              <code className="break-all">{value.signature || t("jwt.signatureEmpty")}</code>
            </span>
          </>
        ) : (
          <span className="text-text-muted">{t("jwt.empty")}</span>
        )
      }
    >
      <div className="space-y-4">
        <Textarea
          label={t("jwt.token")}
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder={t("jwt.placeholder")}
          rows={4}
          spellCheck={false}
          autoComplete="off"
          className="break-all"
        />

        {value ? (
          <>
            {algNone ? (
              <div className="rounded-md border border-danger p-3 text-sm text-danger">
                {t("jwt.algNone")}
              </div>
            ) : null}
            <div className="space-y-2">
              <p
                role="group"
                className="break-all font-mono text-sm leading-relaxed"
                aria-label={t("jwt.colored")}
              >
                <span className="text-warning-fg">{value.segments[0]}</span>
                <span className="text-text-muted">{"."}</span>
                <span className="text-primary">{value.segments[1]}</span>
                <span className="text-text-muted">{"."}</span>
                <span className="text-info-fg">{value.segments[2]}</span>
              </p>
              <div className="flex flex-wrap gap-x-2">
                {SEGMENTS.map(({ tone, label }, index) => (
                  <span key={label} className="inline-flex items-center gap-1 text-sm">
                    <span aria-hidden className={`size-2.5 rounded-full ${tone}`} />
                    <span className="text-text-muted">{t(label)}</span>
                    <CopyButton
                      text={value.segments[index]!}
                      label={t("jwt.copySegment", { n: index + 1 })}
                    />
                  </span>
                ))}
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title={label(t("jwt.header"))}
                actions={<CopyButton text={value.headerJson} label={t("jwt.copyHeader")} />}
                className="h-72"
              >
                <CodeEditor
                  language="json"
                  readOnly
                  value={value.headerJson}
                  ariaLabel={t("jwt.headerLabel")}
                />
              </Panel>
              <Panel
                title={label(t("jwt.payload"))}
                actions={<CopyButton text={value.payloadJson} label={t("jwt.copyPayload")} />}
                className="h-72"
              >
                <CodeEditor
                  language="json"
                  readOnly
                  value={value.payloadJson}
                  ariaLabel={t("jwt.payloadLabel")}
                />
              </Panel>
            </div>

            {times ? (
              <Panel title={label(t("jwt.times"))}>
                <div className="space-y-3 p-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    {times.expiry === "none" ? (
                      <StatusBadge tone="neutral">{t("jwt.noExp")}</StatusBadge>
                    ) : times.expiry === "expired" ? (
                      <StatusBadge tone="danger">
                        {t("jwt.expired", {
                          relative: formatRelative(times.expiresInSeconds ?? 0),
                        })}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="success">
                        {t("jwt.valid", { relative: formatRelative(times.expiresInSeconds ?? 0) })}
                      </StatusBadge>
                    )}
                    {times.notYetValid ? (
                      <StatusBadge tone="warning">
                        {t("jwt.notYetValid", {
                          relative: formatRelative(times.validInSeconds ?? 0),
                        })}
                      </StatusBadge>
                    ) : null}
                  </div>
                  {times.invalidClaims.length > 0 ? (
                    <p className="text-warning-fg">
                      {t("jwt.invalidClaims", { claims: times.invalidClaims.join(", ") })}
                    </p>
                  ) : null}
                  {times.claims.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="text-text-muted">
                            <th scope="col" className="py-1 pr-4 font-medium" />
                            <th scope="col" className="py-1 pr-4 font-medium">
                              {t("jwt.local")}
                            </th>
                            <th scope="col" className="py-1 font-medium">
                              {t("jwt.utc")}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {times.claims.map(({ claim, date }) => (
                            <tr key={claim} className="border-t border-border">
                              <th scope="row" className="py-1.5 pr-4 font-medium">
                                {t(CLAIM_LABEL[claim])}
                              </th>
                              <td className="py-1.5 pr-4 tabular-nums">{formatDateTime(date)}</td>
                              <td className="py-1.5 tabular-nums">
                                {formatDateTime(date, {
                                  dateStyle: "medium",
                                  timeStyle: "medium",
                                  timeZone: "UTC",
                                })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              </Panel>
            ) : null}
            <Panel title={t("jwt.verify")}>
              <div className="space-y-3 p-3 text-sm">
                <p className="text-text-muted">{t("jwt.verifyIntro")}</p>
                {algNone ? null : (
                  <>
                    <p>{t("jwt.verifyAlg", { alg: algName || "?" })}</p>
                    {hmac ? (
                      <>
                        <Input
                          label={t("jwt.secret")}
                          value={secret}
                          onChange={(event) => setSecret(event.target.value)}
                          spellCheck={false}
                          autoComplete="off"
                          className="font-mono"
                        />
                        <Checkbox
                          label={t("jwt.secretBase64")}
                          checked={secretBase64}
                          onChange={(event) => setSecretBase64(event.target.checked)}
                        />
                      </>
                    ) : (
                      <Textarea
                        label={t("jwt.publicKey")}
                        hint={t("jwt.publicKeyHint")}
                        value={secret}
                        onChange={(event) => setSecret(event.target.value)}
                        spellCheck={false}
                        autoComplete="off"
                        rows={5}
                      />
                    )}
                  </>
                )}
                <div role="status" aria-live="polite">
                  {verdict === null ? (
                    <span className="text-text-muted">{t("jwt.vr.pending")}</span>
                  ) : (
                    <StatusBadge tone={VERDICT_TONE[verdict.status]}>
                      {t(`jwt.vr.${verdict.status}` as MessageKey, { alg: verdict.alg })}
                    </StatusBadge>
                  )}
                </div>
                <p className="text-text-muted">{t("jwt.verifyScope")}</p>
              </div>
            </Panel>

            {claims.length > 0 ? (
              <Panel title={t("jwt.claims")}>
                <dl className="space-y-2 p-3 text-sm">
                  {claims.map(({ claim, value: claimValue }) => (
                    <div key={claim}>
                      <dt className="font-mono font-medium">{claim}</dt>
                      <dd className="text-text-muted">
                        {t(`jwt.claimDesc.${claim}` as MessageKey)}
                      </dd>
                      <dd className="break-all font-mono">{JSON.stringify(claimValue)}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>
            ) : null}
          </>
        ) : null}
      </div>
    </ToolShell>
  );
}
