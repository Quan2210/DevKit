import type { RefObject } from "react";
import { useEffect, useRef } from "react";
import {
  EASE,
  GAITS,
  GAIT_SECONDS,
  REST_SECONDS,
  TIRED_AFTER,
  between,
  facing,
  pickGait,
  type Look,
} from "./walk";

const EDGE = 8;

interface WalkerOptions {
  root: RefObject<HTMLElement | null>;
  /** The inner element that turns to face the way the bot goes. */
  flip: RefObject<HTMLElement | null>;
  look: Look;
  /** Walk only while true; a still bot is placed by CSS. */
  enabled: boolean;
  /** Keep going back and forth; otherwise cross once, come back and call `onDone`. */
  loop: boolean;
  /** Seconds to wait before a visit starts. */
  delay: number;
  /** Several bots walking together start spread out. */
  slot: number;
  /** True while the bot speaks: it stands still. */
  talking: RefObject<boolean>;
  onDone?: () => void;
  /** The bot got tired; return true if it may stop and say so (false: keep walking). */
  onTired: () => boolean;
}

/** Moves a bot along the bottom edge, one animation frame at a time, without re-rendering. */
export function useWalker(options: WalkerOptions): void {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const { enabled, loop, delay, slot } = options;

  useEffect(() => {
    const root = latest.current.root.current;
    if (!enabled || !root) return undefined;
    const flip = latest.current.flip.current;
    const look = latest.current.look;

    const width = () => root.offsetWidth || 68;
    const max = () => Math.max(EDGE, window.innerWidth - width() - EDGE * 2);
    let x = loop ? Math.min(max(), EDGE + slot * 0.27 * max()) : EDGE;
    let dir: 1 | -1 = 1;
    let speed = 0;
    let gait = pickGait();
    let gaitLeft = between(GAIT_SECONDS);
    let walked = 0;
    let tiredAt = between(TIRED_AFTER);
    let rest = 0;
    let waiting = Math.max(0, delay);
    let wentOut = false;
    let finished = false;
    let last = performance.now();
    let frame = 0;

    const show = (state: string) => {
      if (root.dataset.gait !== state) root.dataset.gait = state;
    };
    const place = () => {
      root.style.transform = `translateX(${x.toFixed(1)}px)`;
      flip?.style.setProperty("transform", facing(look, dir < 0 ? -1 : 1));
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (waiting > 0) {
        waiting -= dt;
        show("rest");
      } else if (rest > 0) {
        rest -= dt;
        speed = 0;
        show("rest");
      } else if (latest.current.talking.current) {
        speed = 0;
        show("rest");
      } else {
        gaitLeft -= dt;
        if (gaitLeft <= 0) {
          gait = pickGait();
          gaitLeft = between(GAIT_SECONDS);
        }
        speed += (GAITS[gait].speed - speed) * Math.min(1, dt * EASE);
        show(gait);
        x += dir * speed * dt;
        walked += dt;
        const right = max();
        if (x >= right) {
          x = right;
          dir = -1;
          wentOut = true;
        } else if (x <= EDGE) {
          x = EDGE;
          dir = 1;
          if (!loop && wentOut) finished = true;
        }
        if (walked >= tiredAt) {
          walked = 0;
          tiredAt = between(TIRED_AFTER);
          if (latest.current.onTired()) rest = REST_SECONDS;
        }
      }
      place();
      if (finished) {
        latest.current.onDone?.();
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };

    place();
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [enabled, loop, delay, slot]);
}
