import {
  AppWindow,
  Binary,
  Blend,
  Braces,
  Calculator,
  CalendarClock,
  CaseSensitive,
  Clock,
  Code,
  Contrast,
  Database,
  Diff,
  FileText,
  Fingerprint,
  Hash,
  KeyRound,
  Link,
  LockKeyhole,
  Palette,
  Pipette,
  Regex,
  ArrowLeftRight,
  type LucideIcon,
} from "lucide-react";
import type { ToolIconName } from "../../registry/tools.meta";

const icons: Record<ToolIconName, LucideIcon> = {
  braces: Braces,
  code: Code,
  key: KeyRound,
  binary: Binary,
  fingerprint: Fingerprint,
  "file-text": FileText,
  pipette: Pipette,
  palette: Palette,
  contrast: Contrast,
  blend: Blend,
  database: Database,
  diff: Diff,
  "app-window": AppWindow,
  clock: Clock,
  link: Link,
  hash: Hash,
  regex: Regex,
  "arrow-left-right": ArrowLeftRight,
  "calendar-clock": CalendarClock,
  "case-sensitive": CaseSensitive,
  calculator: Calculator,
  "lock-keyhole": LockKeyhole,
};

export function ToolIcon({
  name,
  className = "size-4",
}: {
  name: ToolIconName;
  className?: string;
}) {
  const Icon = icons[name];
  return <Icon aria-hidden className={className} />;
}
