import { afterEach, describe, expect, it, vi } from "vitest";
import { createQueryRunner, mayUseRegex, queryTextAsync } from "./queryRunner";

const spec = (filter: string) => ({ filter, sort: "", project: "" });
const DOC = JSON.stringify([{ name: "ab" }, { name: "cd" }]);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("C8 query runner", () => {
  it("does not create a worker until the first run", () => {
    const created = vi.fn();
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          created();
        }
        postMessage() {}
        terminate() {}
      },
    );
    const runner = createQueryRunner();
    expect(created).not.toHaveBeenCalled();
    void runner.run(DOC, spec("{}"), 2);
    expect(created).toHaveBeenCalledTimes(1);
    runner.dispose();
  });

  it("stops a run that never answers (a catastrophic pattern) and reports a timeout", async () => {
    vi.useFakeTimers();
    const terminate = vi.fn();
    vi.stubGlobal(
      "Worker",
      class {
        onmessage: unknown;
        onerror: unknown;
        postMessage() {} // never answers, like (a|a)+ on a long string
        terminate = terminate;
      },
    );
    const runner = createQueryRunner(500);
    const pending = runner.run(DOC, spec('{ name: { $regex: "(a|a)+$" } }'), 2);
    vi.advanceTimersByTime(600);
    const result = await pending;
    expect(terminate).toHaveBeenCalled();
    expect(result && !result.ok && result.error.message).toContain("quá 0.5 giây");
  });

  it("a newer run replaces an older one (null) and a worker answer resolves the run", async () => {
    let handler: ((event: { data: unknown }) => void) | null = null;
    const posted: Array<{ id: number }> = [];
    vi.stubGlobal(
      "Worker",
      class {
        set onmessage(fn: (event: { data: unknown }) => void) {
          handler = fn;
        }
        onerror: unknown;
        postMessage(message: { id: number }) {
          posted.push(message);
        }
        terminate() {}
      },
    );
    const runner = createQueryRunner();
    const first = runner.run(DOC, spec("{}"), 2);
    const second = runner.run(DOC, spec("{}"), 2);
    expect(await first).toBeNull();
    handler!({
      data: {
        id: posted.at(-1)!.id,
        result: { ok: true, value: { text: "[]", count: 0, total: 2, base: [] } },
      },
    });
    const done = await second;
    expect(done && done.ok && done.value.count).toBe(0);
  });

  it("without Worker support the query runs inline and gives the right answer", async () => {
    vi.stubGlobal("Worker", undefined);
    const result = await createQueryRunner().run(DOC, spec('{ name: { $regex: "^a" } }'), 2);
    expect(result && result.ok && result.value.count).toBe(1);
  });

  it("only queries that may hold a regex need the worker", () => {
    expect(mayUseRegex(spec("{ age: { $gt: 18 } }"))).toBe(false);
    expect(mayUseRegex(spec('{ name: { $regex: "x" } }'))).toBe(true);
    expect(mayUseRegex(spec("{ name: /dev/i }"))).toBe(true);
  });

  it("queryTextAsync gives every call its own worker and aborting terminates only that one", async () => {
    interface FakeWorker {
      terminated: boolean;
      answer: (count: number) => void;
    }
    const workers: FakeWorker[] = [];
    vi.stubGlobal(
      "Worker",
      class implements FakeWorker {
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
        answer(count: number) {
          this.handler?.({
            data: {
              id: this.id,
              result: { ok: true, value: { text: "[]", count, total: 2, base: [] } },
            },
          });
        }
        terminate() {
          this.terminated = true;
        }
      },
    );
    const controller = new AbortController();
    const left = queryTextAsync(DOC, spec('{ name: { $regex: "^a" } }'), 2, controller.signal);
    const right = queryTextAsync(DOC, spec('{ name: { $regex: "^b" } }'), 2);
    expect(workers).toHaveLength(2);
    controller.abort();
    expect(await left).toBeNull();
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.terminated).toBe(false);
    workers[1]!.answer(1);
    const done = await right;
    expect(done && done.ok && done.value.count).toBe(1);
  });
});
