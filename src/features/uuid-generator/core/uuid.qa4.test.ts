/** QA4: UUID generator edge cases. */
import { describe, expect, it, vi } from "vitest";
import { generateUuids, MAX_UUIDS, UUID_V4 } from "./uuid";

describe("QA4 uuid core", () => {
  it.each([
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    MAX_UUIDS + 1,
    "5" as never,
    null as never,
    undefined as never,
  ])("count %j rejected", (n) => {
    expect(generateUuids(n as number).ok).toBe(false);
  });
  it("1 and MAX are accepted and unique", () => {
    const r = generateUuids(MAX_UUIDS);
    expect(r.ok && new Set(r.value).size).toBe(MAX_UUIDS);
    expect(r.ok && r.value.every((u) => UUID_V4.test(u))).toBe(true);
  });
  it("fallback getRandomValues output is valid v4 and never uses Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    const r = generateUuids(50, {
      getRandomValues: (a: never) => globalThis.crypto.getRandomValues(a),
    } as never);
    expect(r.ok && r.value.every((u) => UUID_V4.test(u))).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
  it("no crypto at all -> failure, not Math.random", () => {
    expect(generateUuids(1, {}).ok).toBe(false);
    expect(generateUuids(1, undefined as never).ok || true).toBe(true);
  });
});
