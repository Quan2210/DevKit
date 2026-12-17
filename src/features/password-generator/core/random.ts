import { DEFAULT_LOCALE, translate } from "../../../i18n";
import { fail, ok, type Result } from "../../../lib/result";

/** Fills the array with random 32-bit values. Injected so tests can feed chosen values. */
export type Fill = (array: Uint32Array<ArrayBuffer>) => void;

export function webCryptoFill(): Result<Fill> {
  const crypto = globalThis.crypto;
  if (!crypto || typeof crypto.getRandomValues !== "function") {
    return fail({ kind: "unexpected", message: translate(DEFAULT_LOCALE, "password.noCrypto") });
  }
  return ok((array) => {
    crypto.getRandomValues(array);
  });
}

const TWO_32 = 0x1_0000_0000;

/**
 * A uniform integer in [0, max). Values from the biased tail of the 32-bit range are thrown away
 * (rejection sampling), so no residue is more likely than another, unlike `value % max`.
 */
export function randomInt(max: number, fill: Fill): number {
  if (!Number.isInteger(max) || max < 1 || max > TWO_32) throw new RangeError("max out of range");
  if (max === 1) return 0;
  const limit = TWO_32 - (TWO_32 % max);
  const buffer = new Uint32Array(1);
  for (;;) {
    fill(buffer);
    if (buffer[0]! < limit) return buffer[0]! % max;
  }
}

/** Fisher-Yates with unbiased indices. */
export function shuffle<T>(items: T[], fill: Fill): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, fill);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}
