import { describe, expect, it } from "vitest";
import { vi } from "../../i18n/locales/vi";
import {
  POOL_SIZES,
  clickLine,
  ordinaryLine,
  poolKeys,
  situationLine,
  type Pool,
} from "./botLines";

describe("trending bot lines", () => {
  it("has text for every line of every pool, 65 lines in all", () => {
    let total = 0;
    for (const pool of Object.keys(POOL_SIZES) as Pool[]) {
      for (const key of poolKeys(pool)) {
        expect(vi[key], key).toBeTruthy();
        total += 1;
      }
    }
    expect(total).toBe(65);
  });

  it("keeps the T1 chants for T1 Con only", () => {
    const t1 = new Set(poolKeys("t1"));
    for (let i = 0; i < 300; i += 1) {
      expect(t1.has(ordinaryLine("dog", "/tools/json-formatter"))).toBe(false);
    }
    const seen = new Set<string>();
    for (let i = 0; i < 600; i += 1) seen.add(ordinaryLine("mochi", "/"));
    expect([...t1].some((key) => seen.has(key))).toBe(true);
  });

  it("says the route line only on the generator pages", () => {
    const [route] = poolKeys("route");
    for (let i = 0; i < 300; i += 1) {
      expect(ordinaryLine("pig", "/tools/json-formatter")).not.toBe(route);
    }
    const seen = new Set<string>();
    for (let i = 0; i < 600; i += 1) seen.add(ordinaryLine("pig", "/tools/uuid-generator"));
    expect(seen.has(route!)).toBe(true);
  });

  it("draws error lines for a sad bot and idle lines for a sleepy one", () => {
    const error = new Set([...poolKeys("error"), "bot.pig.mood.sad"]);
    const idle = new Set([...poolKeys("idle"), "bot.pig.mood.sleepy"]);
    for (let i = 0; i < 100; i += 1) {
      expect(error.has(situationLine("pig", "sad"))).toBe(true);
      expect(idle.has(situationLine("pig", "sleepy"))).toBe(true);
    }
  });

  it("never repeats the line it just said", () => {
    let previous = clickLine("dog", "happy", "/");
    for (let i = 0; i < 200; i += 1) {
      const next = ordinaryLine("dog", "/");
      expect(next).not.toBe(previous);
      previous = next;
    }
  });
});
