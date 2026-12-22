import { afterEach, describe, expect, it, vi } from "vitest";
import type { Frame } from "./decode";
import { createDecodeRunner, decodeAttempts } from "./decodeRunner";

const frame = (): Frame => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Answers each posted frame with the next of `answers`; undefined means never. */
function stubWorker(answers: Array<string | null | undefined> = []) {
  const created = vi.fn();
  const terminate = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror: unknown;
      constructor() {
        created();
      }
      postMessage({ id }: { id: number }) {
        const text = answers.shift();
        if (text !== undefined) {
          const found = text === null ? null : { text };
          queueMicrotask(() => this.onmessage?.({ data: { id, found } }));
        }
      }
      terminate = terminate;
    },
  );
  return { created, terminate };
}

describe("decode runner", () => {
  it("creates the worker on the first image only, and reuses it", async () => {
    const { created } = stubWorker([null, "hi"]);
    const runner = createDecodeRunner();
    expect(created).not.toHaveBeenCalled();
    expect(await runner.decode(frame(), 1000)).toEqual({ status: "none" });
    expect(await runner.decode(frame(), 1000)).toEqual({ status: "found", text: "hi" });
    expect(created).toHaveBeenCalledTimes(1);
    runner.dispose();
  });

  it("times out and terminates the worker", async () => {
    vi.useFakeTimers();
    const { terminate } = stubWorker();
    const pending = createDecodeRunner().decode(frame(), 1000);
    vi.advanceTimersByTime(1001);
    expect(await pending).toEqual({ status: "timeout" });
    expect(terminate).toHaveBeenCalled();
  });

  it("dispose and a newer image cancel the one in progress", async () => {
    const { terminate } = stubWorker();
    const runner = createDecodeRunner();
    const first = runner.decode(frame(), 1000);
    const second = runner.decode(frame(), 1000);
    expect(await first).toEqual({ status: "cancelled" });
    runner.dispose();
    expect(await second).toEqual({ status: "cancelled" });
    expect(terminate).toHaveBeenCalledTimes(2);
  });

  it("tries the sizes in order and stops at the first that reads", async () => {
    stubWorker([null, "found"]);
    const draw = vi.fn(frame);
    const result = await decodeAttempts([1, 2, 3], draw, 1000, new AbortController().signal);
    expect(result).toEqual({ status: "found", text: "found" });
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it("an abort terminates the worker at once", async () => {
    const { terminate } = stubWorker();
    const controller = new AbortController();
    const pending = decodeAttempts([1, 2], frame, 1000, controller.signal);
    controller.abort();
    expect(await pending).toEqual({ status: "cancelled" });
    expect(terminate).toHaveBeenCalled();
  });

  it("an already aborted signal creates nothing", async () => {
    const { created } = stubWorker();
    const controller = new AbortController();
    controller.abort();
    expect(await decodeAttempts([1], frame, 1000, controller.signal)).toEqual({
      status: "cancelled",
    });
    expect(created).not.toHaveBeenCalled();
  });

  it("without Worker support the image is read inline", async () => {
    vi.stubGlobal("Worker", undefined);
    const data = new Uint8ClampedArray(64 * 64 * 4).fill(255);
    const result = await createDecodeRunner().decode({ data, width: 64, height: 64 }, 1000);
    expect(result).toEqual({ status: "none" });
  });
});
