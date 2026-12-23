import { Bug } from "lucide-react";
import { useTheme } from "../../hooks/useTheme";
import { useT } from "../../i18n/useT";

const PLAY_URL = "https://kunplay.quanman22102000.workers.dev/";

/**
 * Top nav link to the KunPlay mini games. Opens a new tab so whatever is typed into a tool stays.
 * Only the interface theme and language travel with it, never tool input.
 */
export function PlayLink() {
  const t = useT();
  const [theme] = useTheme();
  const label = t("nav.play");
  return (
    <a
      href={`${PLAY_URL}?ref=devkit&lang=vi&theme=${theme === "system" ? "auto" : theme}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-text transition-colors hover:bg-surface-muted sm:size-9"
    >
      <Bug aria-hidden className="size-5" />
    </a>
  );
}
