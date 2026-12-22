import type { Decoded, Frame } from "./decode";
import type { DecodeWorkerResponse } from "./decode.worker";

export type DecodeOutcome =
  ({ status: "found" } & Decoded) | { status: "none" | "timeout" | "failed" | "cancelled" };

export interface DecodeRunner {
  /** The frame's buffer is handed to the worker: do not read it afterwards. */
  decode(frame: Frame, timeoutMs: number): Promise<DecodeOutcome>;
  dispose(): void;
}

const outcome = (found: Decoded | null): DecodeOutcome =>
  found === null ? { status: "none" } : { status: "found", ...found };

async function decodeInline(frame: Frame): Promise<DecodeOutcome> {
  try {
    const { decodeFrame } = await import("./decode");
    return outcome(decodeFrame(frame));
  } catch {
    return { status: "failed" };
  }
}

/**
 * Same design as the list runner: the worker (with the QR reading library) is created on the first
 * image, never on page load; it is terminated when the timeout passes, a newer image replaces the one
 * in progress or the runner is disposed; without Worker support the image is read inline.
 */
export function createDecodeRunner(): DecodeRunner {
  let worker: Worker | null = null;
  let nextId = 0;
  let current: { id: number; resolve: (value: DecodeOutcome) => void; timer: number } | null = null;

  const settle = (value: DecodeOutcome) => {
    if (!current) return;
    clearTimeout(current.timer);
    current.resolve(value);
    current = null;
  };
  const stop = (value: DecodeOutcome) => {
    worker?.terminate();
    worker = null;
    settle(value);
  };

  const start = (): Worker => {
    const created = new Worker(new URL("./decode.worker.ts", import.meta.url), { type: "module" });
    created.onmessage = (event: MessageEvent<DecodeWorkerResponse>) => {
      if (current?.id !== event.data.id) return;
      settle(event.data.failed ? { status: "failed" } : outcome(event.data.found));
    };
    created.onerror = () => stop({ status: "failed" });
    return created;
  };

  return {
    decode(frame, timeoutMs) {
      if (current) stop({ status: "cancelled" });
      if (typeof Worker === "undefined") return decodeInline(frame);
      try {
        worker ??= start();
      } catch {
        worker = null;
        return decodeInline(frame);
      }
      const id = (nextId += 1);
      return new Promise((resolve) => {
        const timer = window.setTimeout(() => stop({ status: "timeout" }), timeoutMs);
        current = { id, resolve, timer };
        worker!.postMessage({ id, frame }, [frame.data.buffer]);
      });
    },
    dispose() {
      stop({ status: "cancelled" });
    },
  };
}

/** One image at one or more sizes; an abort (newer image, unmount) terminates the worker at once. */
export async function decodeAttempts<T>(
  attempts: ReadonlyArray<T>,
  draw: (attempt: T) => Frame,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<DecodeOutcome> {
  if (signal.aborted) return { status: "cancelled" };
  const runner = createDecodeRunner();
  const abort = () => runner.dispose();
  signal.addEventListener("abort", abort, { once: true });
  try {
    for (const attempt of attempts) {
      const result = await runner.decode(draw(attempt), timeoutMs);
      if (signal.aborted) return { status: "cancelled" };
      if (result.status !== "none") return result;
    }
    return { status: "none" };
  } finally {
    signal.removeEventListener("abort", abort);
    runner.dispose();
  }
}
