import { DEFAULT_LOCALE, translate } from "../../../i18n";
import { fail, type Result } from "../../../lib/result";
import { RUN_TIMEOUT_MS, runRegex, type RegexOutput, type RegexRequest } from "./regex";
import type { WorkerResponse } from "./regex.worker";

export type RunOutcome =
  { kind: "done"; result: Result<RegexOutput> } | { kind: "timeout" } | { kind: "cancelled" };

export interface RegexRunner {
  run(request: RegexRequest): Promise<RunOutcome>;
  dispose(): void;
}

/**
 * One worker at a time. A run that does not answer within the timeout, or that a newer run replaces,
 * is stopped by terminating the worker: a running regex cannot be interrupted any other way.
 * Without Worker support (old browsers, tests) the pattern runs inline, without a time limit.
 */
export function createRegexRunner(timeoutMs = RUN_TIMEOUT_MS): RegexRunner {
  let worker: Worker | null = null;
  let nextId = 0;
  let current: { id: number; resolve: (outcome: RunOutcome) => void; timer: number } | null = null;

  const stop = (outcome: RunOutcome) => {
    worker?.terminate();
    worker = null;
    if (current) {
      clearTimeout(current.timer);
      current.resolve(outcome);
      current = null;
    }
  };

  const start = (): Worker => {
    const created = new Worker(new URL("./regex.worker.ts", import.meta.url), { type: "module" });
    created.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (!current || current.id !== event.data.id) return;
      clearTimeout(current.timer);
      const finished = current;
      current = null;
      finished.resolve({ kind: "done", result: event.data.result });
    };
    created.onerror = () => {
      stop({
        kind: "done",
        result: fail({
          kind: "unexpected",
          message: translate(DEFAULT_LOCALE, "regex.errWorker"),
        }),
      });
    };
    return created;
  };

  return {
    run(request) {
      if (current) stop({ kind: "cancelled" });
      if (typeof Worker === "undefined") {
        return Promise.resolve({ kind: "done", result: runRegex(request) });
      }
      try {
        worker ??= start();
      } catch {
        worker = null;
        return Promise.resolve({ kind: "done", result: runRegex(request) });
      }
      const id = (nextId += 1);
      return new Promise<RunOutcome>((resolve) => {
        const timer = window.setTimeout(() => stop({ kind: "timeout" }), timeoutMs);
        current = { id, resolve, timer };
        worker!.postMessage({ id, request });
      });
    },
    dispose() {
      stop({ kind: "cancelled" });
    },
  };
}
