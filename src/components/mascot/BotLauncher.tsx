import type { KeyboardEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { useBotSettings } from "../../hooks/useBotSettings";
import { parseString, useStoredValue } from "../../hooks/useStoredValue";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { STORAGE_KEYS } from "../../lib/storage";
import { BotPortrait } from "./BotPortrait";
import { parseSelected } from "./bots";

const SIZE = 56;
const STEP = 16;
/** Moves under this many pixels still count as a click. */
const DRAG_SLOP = 5;
/** Default spot: bottom-right, above the corner where parked bots stand. */
const HOME = { right: 12, bottom: 84 };

interface Spot {
  right: number;
  bottom: number;
}

function parseSpot(raw: string): Spot {
  const [right, bottom] = raw.split(",").map(Number);
  return Number.isFinite(right) && Number.isFinite(bottom)
    ? { right: right!, bottom: bottom! }
    : HOME;
}

/** Keep the button inside the window and below the top bar, which would hide it. */
function clamp(spot: Spot): Spot {
  const bar = document.querySelector('[data-region="topnav"]')?.getBoundingClientRect().bottom ?? 0;
  return {
    right: Math.min(Math.max(0, spot.right), Math.max(0, window.innerWidth - SIZE)),
    bottom: Math.min(
      Math.max(0, spot.bottom),
      Math.max(0, window.innerHeight - SIZE - Math.max(0, bar) - 4),
    ),
  };
}

/**
 * The bot in the bottom-right corner: a click opens the bot settings, a drag (or the arrow keys)
 * moves it elsewhere. Its place is kept on this device.
 */
export function BotLauncher({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  const { selected, enabled } = useBotSettings();
  const id = parseSelected(selected.join(","))[0]!;
  const [saved, setSaved] = useStoredValue(
    STORAGE_KEYS.botLauncher,
    parseString,
    `${HOME.right},${HOME.bottom}`,
  );
  const [live, setLive] = useState<Spot | null>(null);
  const drag = useRef<{ x: number; y: number; from: Spot; moved: boolean } | null>(null);
  // The window can shrink after the button was placed: place it again inside.
  const [, resized] = useState(0);
  useEffect(() => {
    const onResize = () => resized((n) => n + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const spot = clamp(live ?? parseSpot(saved));

  const commit = (next: Spot) => {
    const fixed = clamp(next);
    setSaved(`${Math.round(fixed.right)},${Math.round(fixed.bottom)}`);
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    drag.current = { x: event.clientX, y: event.clientY, from: spot, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    d.moved = true;
    setLive({ right: d.from.right - dx, bottom: d.from.bottom - dy });
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && live) commit(live);
    else onOpen();
    setLive(null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const move: Record<string, Spot | undefined> = {
      ArrowLeft: { right: spot.right + STEP, bottom: spot.bottom },
      ArrowRight: { right: spot.right - STEP, bottom: spot.bottom },
      ArrowUp: { right: spot.right, bottom: spot.bottom + STEP },
      ArrowDown: { right: spot.right, bottom: spot.bottom - STEP },
    };
    const next = event.shiftKey ? move[event.key] : undefined;
    if (!next) return;
    event.preventDefault();
    commit(next);
  };

  return (
    <button
      type="button"
      title={t("bot.openSettings")}
      aria-label={t("bot.openSettings")}
      aria-keyshortcuts="Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
        setLive(null);
      }}
      onKeyDown={onKeyDown}
      onClick={(event) => {
        // Pointer clicks are handled on release; a keyboard click has no pointer detail.
        if (event.detail === 0) onOpen();
      }}
      style={{ right: spot.right, bottom: spot.bottom, width: SIZE }}
      className={cn(
        "fixed z-[26] touch-none cursor-grab rounded-xl border border-border bg-surface/90 p-1 shadow-md backdrop-blur hover:bg-surface-muted active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-primary",
        !enabled && "opacity-60",
      )}
    >
      <BotPortrait id={id} still />
    </button>
  );
}
