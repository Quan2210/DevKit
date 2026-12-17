import { X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { isBusy, situationOf } from "./botEnv";
import { clickLine, ordinaryLine, situationLine } from "./botLines";
import { useWalker } from "./useWalker";
import { LOOK } from "./walk";
import { BotPortrait } from "./BotPortrait";
import {
  BOT_PARTICLES,
  CLICK_MOODS,
  SPECIAL_MOVE,
  botKey,
  pickOne,
  type BotId,
  type Mood,
  type SpeakingMood,
} from "./bots";

/** Pokes within this window count towards the special move. */
const COMBO_MS = 6000;
const COMBO_CLICKS = 5;

interface Spark {
  id: number;
  glyph: string;
  dx: number;
  rot: number;
  left: number;
}

export interface BotViewProps {
  id: BotId;
  /**
   * `walk` crosses the window once and then calls `onDone`; `loop` keeps walking back and forth;
   * `parked` stands in the bottom corner.
   */
  placement: "walk" | "loop" | "parked";
  /** Position among parked bots, from the left. */
  slot?: number;
  /** Seconds to wait before starting to walk. */
  delay?: number;
  /** False: no walking, hopping or sparks (the setting, or the system asks for less motion). */
  animate: boolean;
  /** Say something by itself shortly after appearing (visits), as opposed to only when poked. */
  autoSpeak: boolean;
  /** Say something every minute or so, when nothing is in the way (the always-on bot). */
  chatter?: boolean;
  /** Let `chatter` follow the situation (sad on an error, sleepy after a long idle). */
  context?: boolean;
  /** Face and line for the situation (error on screen, long idle); null for an ordinary line. */
  situation?: SpeakingMood | null;
  onDone?: () => void;
}

/**
 * One bot: a button that reacts to a click with a face, a hop, little pictures and a line, and does
 * its special move on the fifth quick click. While it talks it stops walking.
 */
export function BotView({
  id,
  placement,
  slot = 0,
  delay = 0,
  animate,
  autoSpeak,
  chatter = false,
  context = false,
  situation = null,
  onDone,
}: BotViewProps) {
  const t = useT();
  const [mood, setMood] = useState<Mood>("normal");
  const [move, setMove] = useState<{ key: number; name: string } | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [shift, setShift] = useState(0);
  const [sparks, setSparks] = useState<Spark[]>([]);
  const clicks = useRef<number[]>([]);
  const timer = useRef(0);
  const counter = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const flip = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLDivElement>(null);

  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setText(null);
    setMood("normal");
    setMove(null);
  }, []);

  const speak = useCallback(
    (line: string, ms = 3800) => {
      setText(line);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(hide, ms);
    },
    [hide],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Keep the bubble inside the window when the bot is near the right edge.
  useLayoutEffect(() => {
    if (text === null || !root.current || !bubble.current) return;
    const right = root.current.getBoundingClientRect().left + bubble.current.offsetWidth;
    setShift(Math.min(0, window.innerWidth - 8 - right));
  }, [text]);

  // Esc closes the line from anywhere while it is showing.
  const talking = text !== null;
  useEffect(() => {
    if (!talking) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [talking, hide]);

  const talkingRef = useRef(false);
  useEffect(() => {
    talkingRef.current = talking;
  }, [talking]);

  useWalker({
    root,
    flip,
    look: LOOK[id]!,
    enabled: animate && placement !== "parked",
    loop: placement === "loop",
    delay,
    slot,
    talking: talkingRef,
    onDone,
    onTired: () => {
      if (talkingRef.current || isBusy(false)) return false;
      setMood("sleepy");
      speak(t("bot.pool.tired.1"), 6500);
      return true;
    },
  });

  useEffect(() => {
    if (!chatter) return undefined;
    let timer = 0;
    const plan = (first: boolean) => {
      const wait = first ? 6000 + Math.random() * 6000 : 60_000 + Math.random() * 40_000;
      timer = window.setTimeout(() => {
        const now = context ? situationOf() : null;
        if (!talkingRef.current && !isBusy(now === "sad")) {
          if (now) {
            setMood(now);
            speak(t(situationLine(id, now)), 5000);
          } else {
            speak(t(ordinaryLine(id, window.location.pathname)), 4500);
          }
        }
        plan(false);
      }, wait);
    };
    plan(true);
    return () => window.clearTimeout(timer);
  }, [chatter, context, id, speak, t]);

  useEffect(() => {
    if (!autoSpeak) return undefined;
    const id0 = window.setTimeout(() => {
      if (situation) {
        setMood(situation);
        speak(t(situationLine(id, situation)), 5000);
      } else {
        speak(t(ordinaryLine(id, window.location.pathname)), 4500);
      }
    }, 2500);
    return () => window.clearTimeout(id0);
  }, [autoSpeak, situation, id, speak, t]);

  const perform = (name: string) => {
    counter.current += 1;
    setMove({ key: counter.current, name });
  };

  const burst = (count: number) => {
    const glyphs = BOT_PARTICLES[id];
    const made: Spark[] = Array.from({ length: count }, (_, index) => {
      counter.current += 1;
      return {
        id: counter.current,
        glyph: glyphs[index % glyphs.length]!,
        dx: Math.round(Math.random() * 70 - 35),
        rot: Math.round(Math.random() * 60 - 30),
        left: Math.round(15 + Math.random() * 50),
      };
    });
    setSparks((current) => [...current, ...made]);
    window.setTimeout(
      () => setSparks((current) => current.filter((spark) => !made.includes(spark))),
      1000,
    );
  };

  const poke = () => {
    const now = Date.now();
    clicks.current = clicks.current.filter((at) => now - at < COMBO_MS);
    clicks.current.push(now);
    if (clicks.current.length >= COMBO_CLICKS) {
      clicks.current = [];
      setMood("special");
      if (animate) {
        perform(SPECIAL_MOVE[id]);
        burst(8);
      }
      speak(t(botKey(id, "special")), id === "pup" ? 5200 : 3800);
      return;
    }
    const next = pickOne(CLICK_MOODS) as SpeakingMood;
    setMood(next);
    if (animate) {
      perform("react");
      burst(4);
    }
    speak(t(clickLine(id, next, window.location.pathname)));
  };

  const name = t(botKey(id, "name"));
  const style = {
    "--kb-slot": slot,
  } as CSSProperties;

  return (
    <div
      ref={root}
      data-bot={id}
      className={cn(
        "kb-bot",
        placement === "parked" && "kb-parked",
        placement === "loop" && "kb-loop",
        text !== null && "kb-talk",
        !animate && "kb-still",
      )}
      style={style}
    >
      <button type="button" className="kb-hit" aria-label={t("bot.label", { name })} onClick={poke}>
        <span key={move?.key ?? 0} className={cn("kb-fx block", move && `kb-fx-${move.name}`)}>
          <span ref={flip} className="kb-flip">
            <BotPortrait id={id} mood={mood} />
          </span>
        </span>
      </button>
      {sparks.map((spark) => (
        <span
          key={spark.id}
          aria-hidden
          className="kb-pt"
          style={
            {
              left: spark.left,
              "--kb-dx": `${spark.dx}px`,
              "--kb-rot": `${spark.rot}deg`,
            } as CSSProperties
          }
        >
          {spark.glyph}
        </span>
      ))}
      <span role="status" className="sr-only">
        {text ? `${name}: ${text}` : ""}
      </span>
      {text !== null ? (
        <div ref={bubble} className="kb-say" style={{ marginLeft: shift }}>
          {/* Announced by the live region above; hidden here so it is not read twice. */}
          <span aria-hidden>
            <span className="kb-who">{name}</span>
            {text}
          </span>
          <button type="button" className="kb-x" aria-label={t("bot.close")} onClick={hide}>
            <X aria-hidden className="size-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
