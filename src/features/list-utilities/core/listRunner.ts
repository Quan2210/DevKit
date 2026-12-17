import { DEFAULT_LOCALE, translate } from "../../../i18n";
import { processList, type ListFailure, type ListOptions, type ListResult } from "./list";
import type { ListWorkerResponse } from "./list.worker";

type Outcome = ListResult | ListFailure;

/** A regex job may run this long before the worker is stopped. */
export const REGEX_TIMEOUT_MS = 2000;
/** From this many characters the list is processed off the page's thread even without a regex. */
export const LARGE_INPUT_CHARS = 200_000;

export interface ListRunner {
  /** Resolves to null when a newer run (or dispose) replaced this one. `timeoutMs` null: no limit. */
  run(input: string, options: ListOptions, timeoutMs: number | null): Promise<Outcome | null>;
  dispose(): void;
}

/** True when the filter runs a regular expression (the only step that can hang the page). */
export function usesRegex(options: ListOptions): boolean {
  return options.filter && options.filterRegex && options.filterText !== "";
}

/** True when the job should leave the page's thread: a regex filter, or a big input. */
export function needsWorker(input: string, options: ListOptions): boolean {
  return input !== "" && (usesRegex(options) || input.length >= LARGE_INPUT_CHARS);
}

/**
 * Same design as the JSON formatter's query runner: the worker is created on the first run (never on
 * page load), is terminated when the timeout passes or the run is replaced, and without Worker support
 * (old browsers, jsdom) the job runs inline.
 */
export function createListRunner(): ListRunner {
  let worker: Worker | null = null;
  let nextId = 0;
  let current: {
    id: number;
    resolve: (value: Outcome | null) => void;
    timer: number | null;
  } | null = null;

  const stop = (outcome: Outcome | null) => {
    worker?.terminate();
    worker = null;
    if (current) {
      if (current.timer !== null) clearTimeout(current.timer);
      current.resolve(outcome);
      current = null;
    }
  };

  const start = (): Worker => {
    const created = new Worker(new URL("./list.worker.ts", import.meta.url), { type: "module" });
    created.onmessage = (event: MessageEvent<ListWorkerResponse>) => {
      if (!current || current.id !== event.data.id) return;
      if (current.timer !== null) clearTimeout(current.timer);
      const finished = current;
      current = null;
      finished.resolve(event.data.result);
    };
    created.onerror = () => {
      stop({ ok: false, error: translate(DEFAULT_LOCALE, "list.errWorker") });
    };
    return created;
  };

  return {
    run(input, options, timeoutMs) {
      if (current) stop(null);
      if (typeof Worker === "undefined") return Promise.resolve(processList(input, options));
      try {
        worker ??= start();
      } catch {
        worker = null;
        return Promise.resolve(processList(input, options));
      }
      const id = (nextId += 1);
      return new Promise((resolve) => {
        const timer =
          timeoutMs === null
            ? null
            : window.setTimeout(
                () => stop({ ok: false, error: translate(DEFAULT_LOCALE, "list.errRegexTimeout") }),
                timeoutMs,
              );
        current = { id, resolve, timer };
        worker!.postMessage({ id, input, options });
      });
    },
    dispose() {
      stop(null);
    },
  };
}

/**
 * One runner per call, thrown away afterwards, so two runs at once never cancel each other. An abort
 * (a newer run or unmount) terminates the worker at once and the promise gives null.
 */
export function processListAsync(
  input: string,
  options: ListOptions,
  signal?: AbortSignal,
): Promise<Outcome | null> {
  if (signal?.aborted) return Promise.resolve(null);
  const runner = createListRunner();
  const abort = () => runner.dispose();
  signal?.addEventListener("abort", abort, { once: true });
  return runner.run(input, options, usesRegex(options) ? REGEX_TIMEOUT_MS : null).finally(() => {
    signal?.removeEventListener("abort", abort);
    runner.dispose();
  });
}
