import type { Result, ToolError } from "../../../lib/result";
import type { QuerySpec } from "../../data-tools/types";
import type { JsonIndent } from "./json";
import { queryText, type QueryTextOutput } from "./query";

export interface QueryWorkerRequest {
  id: number;
  text: string;
  spec: QuerySpec;
  indent: JsonIndent;
}
export interface QueryWorkerResponse {
  id: number;
  result: Result<QueryTextOutput, ToolError>;
}

/** Runs one query off the main thread so a pattern that never finishes can be cut off by terminating us. */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<QueryWorkerRequest>) => void) | null;
  postMessage(message: QueryWorkerResponse): void;
};

scope.onmessage = (event) => {
  const { id, text, spec, indent } = event.data;
  scope.postMessage({ id, result: queryText(text, spec, indent) });
};
