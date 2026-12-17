import { DEFAULT_LOCALE, translate } from "../../../i18n";
import { fail, type Result, type ToolError } from "../../../lib/result";
import type { QuerySpec } from "../../data-tools/types";
import type { JsonIndent } from "./json";
import { queryText, type QueryTextOutput } from "./query";
import type { QueryWorkerResponse } from "./query.worker";

/** How long one query may run before the worker is stopped. */
export const QUERY_TIMEOUT_MS = 2000;

export interface QueryRunner {
  /** Resolves to null when a newer run replaced this one. */
  run(
    text: string,
    spec: QuerySpec,
    indent: JsonIndent,
  ): Promise<Result<QueryTextOutput, ToolError> | null>;
  dispose(): void;
}

/**
 * Regular expressions in a query run in a Web Worker. A pattern that backtracks without end (such as
 * (a|a)+ on a long string) cannot be interrupted on the page's own thread, so the worker is terminated
 * when the timeout passes. The worker is created on the first run, never on page load.
 * Without Worker support (old browsers, tests) the query runs inline, without a time limit.
 */
export function createQueryRunner(timeoutMs = QUERY_TIMEOUT_MS): QueryRunner {
  let worker: Worker | null = null;
  let nextId = 0;
  let current: {
    id: number;
    resolve: (value: Result<QueryTextOutput, ToolError> | null) => void;
    timer: number;
  } | null = null;

  const stop = (outcome: Result<QueryTextOutput, ToolError> | null) => {
    worker?.terminate();
    worker = null;
    if (current) {
      clearTimeout(current.timer);
      current.resolve(outcome);
      current = null;
    }
  };

  const start = (): Worker => {
    const created = new Worker(new URL("./query.worker.ts", import.meta.url), { type: "module" });
    created.onmessage = (event: MessageEvent<QueryWorkerResponse>) => {
      if (!current || current.id !== event.data.id) return;
      clearTimeout(current.timer);
      const finished = current;
      current = null;
      finished.resolve(event.data.result);
    };
    created.onerror = () => {
      stop(
        fail({
          kind: "unexpected",
          message: translate(DEFAULT_LOCALE, "query.errUnexpected"),
        }),
      );
    };
    return created;
  };

  return {
    run(text, spec, indent) {
      if (current) stop(null);
      if (typeof Worker === "undefined") return Promise.resolve(queryText(text, spec, indent));
      try {
        worker ??= start();
      } catch {
        worker = null;
        return Promise.resolve(queryText(text, spec, indent));
      }
      const id = (nextId += 1);
      return new Promise((resolve) => {
        const timer = window.setTimeout(
          () =>
            stop(
              fail({
                kind: "processing",
                message: translate(DEFAULT_LOCALE, "query.errTimeout", {
                  seconds: timeoutMs / 1000,
                }),
              }),
            ),
          timeoutMs,
        );
        current = { id, resolve, timer };
        worker!.postMessage({ id, text, spec, indent });
      });
    },
    dispose() {
      stop(null);
    },
  };
}

/**
 * True when the Filter may hold a regular expression: `$regex`, a `/.../` literal, or anything that can
 * spell them differently (a JSON escape such as \u0024regex). A backslash therefore also counts, so no
 * spelling can slip past the worker and its timeout.
 */
export function mayUseRegex(spec: QuerySpec): boolean {
  return /\$regex|[/\\]/.test(spec.filter);
}

/**
 * One runner per call, thrown away afterwards: the two panes of the compare view each run their own
 * query, and a shared worker would cancel one pane's run when the other started.
 */
export function queryTextAsync(
  text: string,
  spec: QuerySpec,
  indent: JsonIndent,
  signal?: AbortSignal,
): Promise<Result<QueryTextOutput, ToolError> | null> {
  const runner = createQueryRunner();
  // A replaced or unmounted caller aborts: the worker is terminated at once and the promise gives null.
  const abort = () => runner.dispose();
  if (signal?.aborted) return Promise.resolve(null);
  signal?.addEventListener("abort", abort, { once: true });
  return runner.run(text, spec, indent).finally(() => {
    signal?.removeEventListener("abort", abort);
    runner.dispose();
  });
}
