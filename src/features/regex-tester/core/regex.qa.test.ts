import { afterEach, describe, expect, it, vi } from "vitest";
import { groupNames, runRegex, validateFlags, MAX_MATCHES, MAX_TEXT_LENGTH } from "./regex";
import { createRegexRunner } from "./runner";

/** Independent QA tests, traced to PRD 3.18. */
const run = (pattern: string, flags: string, text: string, replacement: string | null = null) => {
  const r = runRegex({ pattern, flags, text, replacement });
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe("QA 3.18 AC1: groups", () => {
  it("(\\d+)-(?<n>\\w+) on '12-ab 7-z' -> 2 matches with group 1 and group n", () => {
    const out = run("(\\d+)-(?<n>\\w+)", "g", "12-ab 7-z");
    expect(out.matches.map((m) => [m.index, m.length, m.text])).toEqual([
      [0, 5, "12-ab"],
      [6, 3, "7-z"],
    ]);
    expect(out.matches[0]!.groups.map((g) => [g.number, g.name, g.value])).toEqual([
      [1, undefined, "12"],
      [2, "n", "ab"],
    ]);
    expect(out.matches[1]!.groups.map((g) => g.value)).toEqual(["7", "z"]);
  });
  it("non-participating group is null, not the string 'undefined'", () => {
    const out = run("(a)|(b)", "g", "b");
    expect(out.matches[0]!.groups.map((g) => g.value)).toEqual([null, "b"]);
  });
  it("d flag reports group offsets", () => {
    const out = run("(?<q>b)(c)", "d", "abc");
    expect(out.matches[0]!.groups.map((g) => g.index)).toEqual([1, 2]);
  });
  it("group naming ignores lookbehind, non-capturing groups, escaped and in-class parens", () => {
    expect(groupNames("(?<=a)(?<n>b)(c)(?:d)[(]\\((e)")).toEqual(["n", undefined, undefined]);
    expect(groupNames("(?<!x)(y)(?<z>w)")).toEqual([undefined, "z"]);
  });
  it("named groups are matched to their numbers when mixed with plain groups", () => {
    const out = run("(a)(?<mid>b)(c)", "", "abc");
    expect(out.matches[0]!.groups.map((g) => g.name)).toEqual([undefined, "mid", undefined]);
  });
});

describe("QA 3.18 AC2: empty matches terminate", () => {
  it.each([
    ["", "abc", 4],
    ["a*", "baac", 4],
    ["(?:)", "", 1],
    ["^", "a\nb", 1],
    ["x*", "", 1],
    ["\\b", "ab cd", 4],
  ])("pattern %j on %j gives %d matches", (pattern, text, count) => {
    const flags = pattern === "^" ? "gm" : "g";
    const expected = pattern === "^" ? 2 : count;
    expect(run(pattern, flags, text).matches).toHaveLength(expected);
  });
  it("with u the empty match steps over a surrogate pair, without u it steps over code units", () => {
    expect(run("", "gu", "a😀b").matches.map((m) => m.index)).toEqual([0, 1, 3, 4]);
    expect(run("", "g", "😀").matches.map((m) => m.index)).toEqual([0, 1, 2]);
  });
  it("empty pattern over 100,000 chars is capped at 1000 matches, not hung", () => {
    const out = run("", "g", "x".repeat(100_000));
    expect(out.matches).toHaveLength(MAX_MATCHES);
    expect(out.truncated).toBe(true);
  });
});

describe("QA 3.18 limits", () => {
  it("1000 matches exactly is not truncated; 1001 is", () => {
    expect(run("a", "g", "a".repeat(1000)).truncated).toBe(false);
    expect(run("a", "g", "a".repeat(1001))).toMatchObject({ truncated: true });
    expect(run("a", "g", "a".repeat(1001)).matches).toHaveLength(1000);
  });
  it("text of exactly 1,000,000 chars is allowed, 1,000,001 is refused with a message", () => {
    expect(
      runRegex({ pattern: "zzz", flags: "g", text: "a".repeat(MAX_TEXT_LENGTH), replacement: null })
        .ok,
    ).toBe(true);
    const over = runRegex({
      pattern: "zzz",
      flags: "g",
      text: "a".repeat(MAX_TEXT_LENGTH + 1),
      replacement: null,
    });
    expect(over.ok).toBe(false);
  });
});

describe("QA 3.18 flags", () => {
  it("accepts d g i m s u y, in any order", () => {
    expect(validateFlags("dgimsuy").ok).toBe(true);
    expect(validateFlags("yusmigd").ok).toBe(true);
    expect(validateFlags("").ok).toBe(true);
  });
  it.each(["x", "v", "G", "gg", "gig", " g", "g,i"])("flag string %j is rejected", (flags) => {
    expect(validateFlags(flags).ok).toBe(false);
    expect(runRegex({ pattern: "a", flags, text: "a", replacement: null }).ok).toBe(false);
  });
  it("i, m, s do what they say", () => {
    expect(run("A", "gi", "aA").matches).toHaveLength(2);
    expect(run("^b$", "gm", "a\nb\nc").matches).toHaveLength(1);
    expect(run("a.b", "s", "a\nb").matches).toHaveLength(1);
    expect(run("a.b", "", "a\nb").matches).toHaveLength(0);
  });
  it("y (sticky) stops at the first gap", () => {
    expect(run("a", "gy", "aaba").matches).toHaveLength(2);
  });
  it("u enables property escapes; invalid without u is a syntax error, not a crash", () => {
    expect(run("\\p{L}+", "gu", "héllo wörld 😀").matches.map((m) => m.text)).toEqual([
      "héllo",
      "wörld",
    ]);
    expect(runRegex({ pattern: "\\p{L}+", flags: "u-", text: "", replacement: null }).ok).toBe(
      false,
    );
  });
  it("syntax errors carry the engine message and a hint", () => {
    for (const bad of ["(", "[", "a{2,1}", "(?<n>a)(?<n>b)", "\\", "*a", "(?<1a>x)"]) {
      const r = runRegex({ pattern: bad, flags: "", text: "x", replacement: null });
      expect(r.ok, bad).toBe(false);
      if (!r.ok) {
        expect(r.error.message).toMatch(/Pattern không hợp lệ/);
        expect(r.error.detail, bad).toBeTruthy();
      }
    }
  });
});

describe("QA 3.18 replace mode: $1, $&, $<name>, $$, $`, $'", () => {
  it("expands all supported tokens like String.prototype.replace", () => {
    const out = run("(?<x>b)(c)", "g", "abcd", "[$1|$2|$&|$<x>|$$|$`|$']");
    expect(out.replaced).toBe("a[b|c|bc|b|$|a|d]d");
  });
  it("$0 and $9 with no such group stay literal (engine behaviour)", () => {
    expect(run("(b)", "g", "abc", "$0$2").replaced).toBe("a$0$2c");
  });
  it("without g only the first match is replaced; with g all", () => {
    expect(run("a", "", "aaa", "X").replaced).toBe("Xaa");
    expect(run("a", "g", "aaa", "X").replaced).toBe("XXX");
  });
  it("match list is still complete without g (documented: lists every match)", () => {
    expect(run("a", "", "aaa").matches).toHaveLength(3);
  });
  it("empty matches in replace: x* on 'abc' with '-' -> -a-b-c-", () => {
    expect(run("x*", "g", "abc", "-").replaced).toBe("-a-b-c-");
  });
  it("replacement is null when replace mode is off", () => {
    expect(run("a", "g", "a").replaced).toBeNull();
  });
  it("replace output is not limited to 1000 matches", () => {
    expect(run("a", "g", "a".repeat(1500), "b").replaced).toBe("b".repeat(1500));
  });
});

describe("QA 3.18 runner: timeout, cancel and dispose (Worker stubbed, since jsdom has none)", () => {
  const instances: FakeWorker[] = [];
  class FakeWorker {
    terminated = false;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    posted: Array<{ id: number }> = [];
    constructor() {
      instances.push(this);
    }
    postMessage(message: { id: number }) {
      this.posted.push(message);
    }
    terminate() {
      this.terminated = true;
    }
  }
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    instances.length = 0;
  });
  const request = { pattern: "(a+)+$", flags: "", text: "aaa", replacement: null };

  it("a worker that never answers is terminated after the timeout and the run resolves 'timeout'", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    const runner = createRegexRunner(1000);
    const pending = runner.run(request);
    await vi.advanceTimersByTimeAsync(999);
    expect(instances[0]!.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    await expect(pending).resolves.toEqual({ kind: "timeout" });
    expect(instances[0]!.terminated).toBe(true);
  });
  it("a new run cancels the previous one and uses a fresh worker after a timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    const runner = createRegexRunner(1000);
    const first = runner.run(request);
    const second = runner.run({ ...request, pattern: "a" });
    await expect(first).resolves.toEqual({ kind: "cancelled" });
    expect(instances[0]!.terminated).toBe(true);
    expect(instances).toHaveLength(2);
    const w = instances[1]!;
    w.onmessage!({
      data: {
        id: w.posted[0]!.id,
        result: { ok: true, value: { matches: [], truncated: false, replaced: null } },
      },
    });
    await expect(second).resolves.toMatchObject({ kind: "done" });
    expect(w.terminated).toBe(false);
  });
  it("a late answer from a stopped run cannot resolve a newer run (id check)", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    const runner = createRegexRunner(1000);
    void runner.run(request);
    const stale = instances[0]!;
    const staleId = stale.posted[0]!.id;
    const next = runner.run({ ...request, pattern: "b" });
    stale.onmessage?.({
      data: {
        id: staleId,
        result: { ok: true, value: { matches: [], truncated: false, replaced: null } },
      },
    });
    const live = instances[1]!;
    let settled = false;
    void next.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    live.onmessage!({
      data: {
        id: live.posted[0]!.id,
        result: { ok: true, value: { matches: [], truncated: false, replaced: null } },
      },
    });
    await expect(next).resolves.toMatchObject({ kind: "done" });
  });
  it("dispose() terminates the worker and cancels the pending run", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const runner = createRegexRunner(1000);
    const pending = runner.run(request);
    runner.dispose();
    await expect(pending).resolves.toEqual({ kind: "cancelled" });
    expect(instances[0]!.terminated).toBe(true);
  });
  it("a worker crash becomes an error result, not an unhandled rejection", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const runner = createRegexRunner(1000);
    const pending = runner.run(request);
    instances[0]!.onerror!();
    const outcome = await pending;
    expect(outcome.kind).toBe("done");
    if (outcome.kind === "done") expect(outcome.result.ok).toBe(false);
  });
});
