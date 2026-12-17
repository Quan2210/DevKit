/**
 * How a bot walks: not at one steady speed, but like a person. Speed drifts between a stroll, a
 * walk, a brisk walk and now and then a jog, and after a while the bot stops to rest.
 */
export type Gait = "stroll" | "walk" | "brisk" | "jog";

/** Pixels per second, and the odds of choosing it next. */
export const GAITS: Record<Gait, { speed: number; weight: number }> = {
  stroll: { speed: 34, weight: 0.3 },
  walk: { speed: 60, weight: 0.4 },
  brisk: { speed: 100, weight: 0.2 },
  jog: { speed: 160, weight: 0.1 },
};

/** Seconds a gait lasts before the next pick. */
export const GAIT_SECONDS: readonly [number, number] = [2.5, 6];
/** Seconds of walking before the bot is tired. */
export const TIRED_AFTER: readonly [number, number] = [45, 80];
/** Seconds the bot stands and rests. */
export const REST_SECONDS = 7;
/** How quickly the speed follows the gait (per second). */
export const EASE = 2.2;

export const between = (range: readonly [number, number]): number =>
  range[0] + Math.random() * (range[1] - range[0]);

export function pickGait(random: number = Math.random()): Gait {
  let rest = random;
  for (const gait of Object.keys(GAITS) as Gait[]) {
    rest -= GAITS[gait].weight;
    if (rest <= 0) return gait;
  }
  return "walk";
}

/**
 * How a bot turns to face the way it goes. The art is drawn looking right (a side view for the dog,
 * a three-quarter or front view for the others). `mirror` flips it when going left; `turn` adds a
 * turn of the whole body in degrees, so a front-facing bot still shows which way it is heading.
 */
export interface Look {
  mirror: boolean;
  turn: number;
}

export const LOOK: Record<string, Look> = {
  dog: { mirror: true, turn: 0 },
  pig: { mirror: true, turn: 24 },
  pup: { mirror: true, turn: 24 },
  // T1 Con carries logos and text, so it is never mirrored: it only turns.
  mochi: { mirror: false, turn: 28 },
};

/** CSS transform for a bot going `dir` (1 right, -1 left). Same function list every time, so it animates. */
export function facing(look: Look, dir: 1 | -1): string {
  const flip = look.mirror ? dir : 1;
  const angle = look.mirror ? look.turn : look.turn * dir;
  return `scaleX(${flip}) perspective(500px) rotateY(${angle}deg)`;
}
