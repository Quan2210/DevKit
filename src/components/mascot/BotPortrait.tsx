import type { BotId, Mood } from "./bots";
import { BOT_ART } from "./botArt";
import { cn } from "../../lib/cn";

/** One bot drawn at the size of its box; `still` freezes the moving parts (settings thumbnails). */
export function BotPortrait({
  id,
  mood = "normal",
  still = false,
  className,
}: {
  id: BotId;
  mood?: Mood;
  still?: boolean;
  className?: string;
}) {
  const Art = BOT_ART[id];
  return (
    <svg
      viewBox="0 0 90 80"
      data-mood={mood}
      aria-hidden
      focusable="false"
      className={cn("kb-thumb", still && "kb-still", className)}
    >
      <Art />
    </svg>
  );
}
