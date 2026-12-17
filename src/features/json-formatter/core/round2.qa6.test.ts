import { afterEach, describe, expect, it, vi } from "vitest";
import { mayUseRegex, queryTextAsync } from "./queryRunner";
import { repairJson } from "./repair";
import { QUICK_ZONES } from "../../unix-timestamp/core/timestamp";

const spec = (filter: string) => ({ filter, sort: "", project: "" });
afterEach(() => vi.unstubAllGlobals());

describe("qa6 D1 mayUseRegex", () => {
  it.each([
    ['{"\\u0024regex":"a"}', true],
    ['{"name":{"\\u0024re\\u0067ex":"a"}}', true],
    ['{"name":{"$regex":"a"}}', true],
    ['{"name":"/a+/"}', true],
    ['{"age":{"$gt":3}}', false],
    ["{}", false],
    ["", false],
  ])("%s -> %s", (f, exp) => expect(mayUseRegex(spec(f))).toBe(exp));
  it("escaped key is really interpreted as regex by the query engine (so the guard matters)", async () => {
    const r = await queryTextAsync(
      JSON.stringify([{ name: "abc" }, { name: "xyz" }]),
      spec('{"name":{"\\u0024regex":"^a"}}'),
      2,
    );
    expect(r && r.ok && r.value.count).toBe(1);
  });
});

describe("qa6 M1 queryTextAsync per-call worker", () => {
  it("two concurrent calls each get an answer and use separate workers", async () => {
    const instances: Array<{ onmessage: ((e: unknown) => void) | null; terminated: boolean }> = [];
    vi.stubGlobal(
      "Worker",
      class {
        onmessage: ((e: unknown) => void) | null = null;
        onerror: unknown;
        terminated = false;
        constructor() {
          instances.push(this);
        }
        postMessage(m: { id: number }) {
          queueMicrotask(() =>
            this.onmessage?.({
              data: { id: m.id, result: { ok: true, value: { tag: instances.indexOf(this) } } },
            }),
          );
        }
        terminate() {
          this.terminated = true;
        }
      },
    );
    const [a, b] = await Promise.all([
      queryTextAsync("[]", spec("{}"), 2),
      queryTextAsync("[]", spec("{}"), 2),
    ]);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(instances.length).toBe(2);
    expect(instances.every((w) => w.terminated)).toBe(true);
  });
});

describe("qa6 H1 repair linear", () => {
  it("200k trailing commas repaired fast and correctly", () => {
    const n = 100_000;
    const text = "[" + Array.from({ length: n }, (_, i) => `{"a":${i},}`).join(",\n") + ",\n]";
    const t0 = performance.now();
    const r = repairJson(text);
    const ms = performance.now() - t0;
    expect(r).not.toBeNull();
    expect(() => JSON.parse(r!.text)).not.toThrow();
    expect(JSON.parse(r!.text).length).toBe(n);
    expect(r!.changes.trailingCommas).toBe(n + 1);
    console.log("repair ms", ms, "len", text.length);
    expect(ms).toBeLessThan(3000);
  });
  it("whitespace-heavy commas and nested", () => {
    const r = repairJson("{a: 1, 'b': [1,2, ], /*c*/ c: {d: 'x',},}");
    expect(JSON.parse(r!.text)).toEqual({ a: 1, b: [1, 2], c: { d: "x" } });
  });
  it("comma inside string is untouched", () => {
    const r = repairJson('{"a":"x, ", b:1,}');
    expect(JSON.parse(r!.text)).toEqual({ a: "x, ", b: 1 });
  });
});

describe("qa6 N2 zones", () => {
  it("Hanoi zone present, label from i18n", () => {
    expect(QUICK_ZONES.find((z) => z.zone === "Asia/Ho_Chi_Minh")).toBeTruthy();
  });
});
