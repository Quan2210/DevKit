import type { SpeakingMood } from "./bots";

const IDLE_MS = 120_000;
let lastActivity = 0;

/** Remember when the user last did something (key, pointer, wheel); returns the clean-up. */
export function trackActivity(): () => void {
  lastActivity = Date.now();
  const mark = () => {
    lastActivity = Date.now();
  };
  const events = ["keydown", "pointerdown", "wheel"] as const;
  events.forEach((name) => window.addEventListener(name, mark, { passive: true }));
  return () => events.forEach((name) => window.removeEventListener(name, mark));
}

/** True when a bot would get in the way: typing, a dialog, a hidden tab, or (unless it comforts) an error. */
export function isBusy(comforting: boolean): boolean {
  if (document.hidden) return true;
  if (document.querySelector("dialog[open]")) return true;
  const active = document.activeElement;
  if (active?.matches("input, textarea, select, [contenteditable='true'], [contenteditable='']")) {
    return true;
  }
  return !comforting && document.querySelector('[role="alert"]') !== null;
}

/** The mood the moment calls for: sad when an error is on screen, sleepy after a long idle. */
export function situationOf(): SpeakingMood | null {
  if (document.querySelector('[role="alert"]')) return "sad";
  return Date.now() - lastActivity > IDLE_MS ? "sleepy" : null;
}
