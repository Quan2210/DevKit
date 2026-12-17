import { afterEach, describe, expect, it, vi } from "vitest";
import { countLines, DEFAULT_OPTIONS, splitLines, type ListOptions } from "./list";
import { createListRunner, needsWorker, processListAsync } from "./listRunner";

const regexOptions = (filterText: string, extra: Partial<ListOptions> = {}): ListOptions => ({
  ...DEFAULT_OPTIONS,
  filter: true,
  filterRegex: true,
  filterText,
  ...extra,
});
const LINE = "a".repeat(28) + "!";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function stubSilentWorker() {
  const terminate = vi.fn();
  const created = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      onmessage: unknown;
      onerror: unknown;
      constructor() {
        created();
      }
      postMessage() {} // never answers, like (a|a)*$ on a long line
      terminate = terminate;
    },
  );
  return { terminate, created };
}

describe("list runner (regex filter in a worker)", () => {
  it.each(["(a|a)*$", "((a+)b?)+$"])(
    "stops %s on a long line within the timeout and terminates the worker",
    async (pattern) => {
      vi.useFakeTimers();
      const { terminate } = stubSilentWorker();
      const pending = processListAsync(LINE, regexOptions(pattern));
      vi.advanceTimersByTime(2100);
      const result = await pending;
      expect(terminate).toHaveBeenCalled();
      expect(result && !result.ok && result.error).toContain("quá lâu");
    },
  );

  it("does not create a worker before the first run", () => {
    const { created } = stubSilentWorker();
    const runner = createListRunner();
    expect(created).not.toHaveBeenCalled();
    void runner.run("a", regexOptions("a"), 1000);
    expect(created).toHaveBeenCalledTimes(1);
    runner.dispose();
  });

  it("a newer run on the same runner replaces the older one (null)", async () => {
    stubSilentWorker();
    const runner = createListRunner();
    const first = runner.run("a", regexOptions("a"), null);
    void runner.run("a", regexOptions("a"), null);
    expect(await first).toBeNull();
    runner.dispose();
  });

  it("two runs at once do not cancel each other and abort stops only its own worker", async () => {
    interface Fake {
      terminated: boolean;
      answer: (text: string) => void;
    }
    const workers: Fake[] = [];
    vi.stubGlobal(
      "Worker",
      class implements Fake {
        onerror: unknown;
        terminated = false;
        private handler: ((event: { data: unknown }) => void) | null = null;
        private id = 0;
        constructor() {
          workers.push(this);
        }
        set onmessage(fn: (event: { data: unknown }) => void) {
          this.handler = fn;
        }
        postMessage(message: { id: number }) {
          this.id = message.id;
        }
        answer(text: string) {
          this.handler?.({
            data: { id: this.id, result: { ok: true, text, lines: 1, stats: {} } },
          });
        }
        terminate() {
          this.terminated = true;
        }
      },
    );
    const controller = new AbortController();
    const left = processListAsync("a", regexOptions("a"), controller.signal);
    const right = processListAsync("b", regexOptions("b"));
    expect(workers).toHaveLength(2);
    controller.abort();
    expect(await left).toBeNull();
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.terminated).toBe(false);
    workers[1]!.answer("done");
    const done = await right;
    expect(done && done.ok && done.text).toBe("done");
  });

  it("an already aborted signal gives null without creating a worker", async () => {
    const { created } = stubSilentWorker();
    const controller = new AbortController();
    controller.abort();
    expect(await processListAsync("a", regexOptions("a"), controller.signal)).toBeNull();
    expect(created).not.toHaveBeenCalled();
  });

  it("without Worker support the job runs inline and gives the right answer", async () => {
    vi.stubGlobal("Worker", undefined);
    const result = await processListAsync("Abc\nxyz", regexOptions("^ab"));
    expect(result && result.ok && result.text).toBe("Abc");
  });

  it("only a regex filter or a big input needs the worker", () => {
    expect(needsWorker("a\nb", DEFAULT_OPTIONS)).toBe(false);
    expect(needsWorker("a", regexOptions("a"))).toBe(true);
    expect(needsWorker("", regexOptions("a"))).toBe(false);
    expect(needsWorker("a", regexOptions(""))).toBe(false);
    expect(needsWorker("a", { ...regexOptions("a"), filterRegex: false })).toBe(false);
    expect(needsWorker("x".repeat(200_000), DEFAULT_OPTIONS)).toBe(true);
  });
});

describe("countLines", () => {
  it.each(["", "a", "a\n", "a\n\n", "\n", "a\r\nb", "a\r\n", "a\rb\r", "\r\n\r\n", "a\nb\r\nc\rd"])(
    "agrees with splitLines for %j",
    (text) => {
      expect(countLines(text)).toBe(splitLines(text).length);
    },
  );
});
