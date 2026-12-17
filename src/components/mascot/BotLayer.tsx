import { useEffect, useMemo, useRef, useState } from "react";
import { useBotSettings } from "../../hooks/useBotSettings";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { isBusy, situationOf, trackActivity } from "./botEnv";
import { BotDefs } from "./botArt";
import { BotView } from "./BotView";
import {
  FREQ_MS,
  parseSelected,
  pickOne,
  type BotId,
  type BotMode,
  type SpeakingMood,
} from "./bots";

/** At most this many visits per page load (the "visits" ways of showing up). */
const MAX_VISITS = 6;
/** First visit comes sooner than the usual interval. */
const FIRST_DELAY_MS: readonly [number, number] = [10_000, 25_000];
const RETRY_MS = 15_000;
/** Without walking, a visit is the bot standing in the corner for this long. */
const STILL_VISIT_MS = 10_000;
/** Seconds between bots starting out when several walk together. */
const STAGGER_S = 4;

let visitsThisSession = 0;
let rotation = 0;
let lastPick: BotId | null = null;

/** Tests start from a clean slate. */
export function resetBotSession(): void {
  visitsThisSession = 0;
  rotation = 0;
  lastPick = null;
}

function pickBots(selected: ReadonlyArray<BotId>, mode: BotMode): BotId[] {
  if (mode === "all" || selected.length === 1) return [...selected];
  if (mode === "rotate") {
    const next = selected[rotation % selected.length]!;
    rotation += 1;
    return [next];
  }
  const pool = selected.filter((id) => id !== lastPick);
  const next = pickOne(pool.length > 0 ? pool : selected);
  lastPick = next;
  return [next];
}

interface Visit {
  key: number;
  bots: BotId[];
  situation: SpeakingMood | null;
}

/**
 * The Kun bots over the page (docs/design/kun-bots-v2-mockup.html). By default one bot walks all the time
 * and chats now and then; other ways: short visits on a timer, or parked in the corner until clicked.
 * Everything is client-side and never reads what the user types.
 */
export function BotLayer() {
  const settings = useBotSettings();
  const { enabled, mode, freq, context } = settings;
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const animate = settings.animate && !reduced;
  /** The visit interval, or null when the bot stays on screen all the time. */
  const visitFreq = freq === "always" || freq === "click" ? null : freq;
  const resident = visitFreq === null;
  const selectedKey = settings.selected.join(",");
  const selected = useMemo(() => parseSelected(selectedKey), [selectedKey]);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [tick, setTick] = useState(0);
  const finished = useRef(new Set<BotId>());

  useEffect(() => trackActivity(), []);

  // Bots that stay on screen (always walking, or parked).
  const residents = useMemo(
    () => (enabled && resident ? pickBots(selected, mode) : []),
    [enabled, resident, selected, mode],
  );

  // Schedule the next visit.
  useEffect(() => {
    if (!enabled || visitFreq === null) return undefined;
    let timer = 0;
    const attempt = () => {
      if (visitsThisSession >= MAX_VISITS) return;
      const situation = context ? situationOf() : null;
      if (isBusy(situation === "sad")) {
        timer = window.setTimeout(attempt, RETRY_MS);
        return;
      }
      visitsThisSession += 1;
      finished.current = new Set();
      setVisit({ key: visitsThisSession, bots: pickBots(selected, mode), situation });
    };
    const [min, max] = visitsThisSession === 0 ? FIRST_DELAY_MS : FREQ_MS[visitFreq];
    timer = window.setTimeout(attempt, min + Math.random() * (max - min));
    return () => window.clearTimeout(timer);
  }, [enabled, visitFreq, mode, context, selected, tick]);

  const endVisit = () => {
    setVisit(null);
    setTick((value) => value + 1);
  };

  const visitKey = visit?.key;
  useEffect(() => {
    if (visitKey === undefined || animate) return undefined;
    const timer = window.setTimeout(endVisit, STILL_VISIT_MS);
    return () => window.clearTimeout(timer);
  }, [visitKey, animate]);

  const shown = resident ? residents : (visit?.bots ?? []);
  const placement = freq === "click" || !animate ? "parked" : freq === "always" ? "loop" : "walk";
  return (
    <div
      data-testid="bot-layer"
      className="kb-layer pointer-events-none fixed inset-0 z-[25] overflow-hidden"
    >
      <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
        <defs>
          <BotDefs />
        </defs>
      </svg>
      {enabled
        ? shown.map((id, index) => (
            <BotView
              key={`${resident ? "r" : visit?.key}-${id}`}
              id={id}
              placement={placement}
              slot={index}
              delay={placement === "loop" ? index * -STAGGER_S * 2 : index * STAGGER_S}
              animate={animate}
              autoSpeak={!resident}
              chatter={freq === "always"}
              context={context}
              situation={visit?.situation ?? null}
              onDone={() => {
                finished.current.add(id);
                if (visit && finished.current.size >= visit.bots.length) endVisit();
              }}
            />
          ))
        : null}
    </div>
  );
}
