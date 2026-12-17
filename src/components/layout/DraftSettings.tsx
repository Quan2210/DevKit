import { Trash2 } from "lucide-react";
import { useState } from "react";
import { parseBoolean, useStoredValue } from "../../hooks/useStoredValue";
import { useT } from "../../i18n/useT";
import { clearAllDrafts } from "../../lib/drafts";
import { STORAGE_KEYS } from "../../lib/storage";
import { Button } from "../common/Button";
import { Checkbox } from "../common/Checkbox";

/**
 * Per-device setting, off by default: remember the editor text of allow-listed tools between visits.
 * Turning it off also forgets what was stored; the clear button forgets it while the setting stays on.
 */
export function DraftSettings() {
  const t = useT();
  const [enabled, setEnabled, removeEnabled] = useStoredValue(
    STORAGE_KEYS.draftEnabled,
    parseBoolean,
    false,
  );
  const [cleared, setCleared] = useState(false);

  const toggle = (next: boolean) => {
    setCleared(false);
    if (next) {
      setEnabled(true);
    } else {
      clearAllDrafts();
      removeEnabled();
    }
  };

  return (
    <section aria-labelledby="draft-settings-title" className="space-y-2">
      <h3 id="draft-settings-title" className="sr-only">
        {t("draft.title")}
      </h3>
      <Checkbox
        label={t("draft.enable")}
        checked={enabled}
        aria-describedby="draft-settings-hint"
        onChange={(event) => toggle(event.target.checked)}
      />
      <p id="draft-settings-hint" className="text-sm text-text-muted">
        {t("draft.hint")}
      </p>
      <Button
        icon={<Trash2 aria-hidden className="size-4" />}
        onClick={() => {
          clearAllDrafts();
          setCleared(true);
        }}
      >
        {t("draft.clear")}
      </Button>
      <p role="status" className="min-h-5 text-sm text-text-muted">
        {cleared ? t("draft.cleared") : ""}
      </p>
    </section>
  );
}
