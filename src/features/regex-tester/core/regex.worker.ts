import { runRegex, type RegexOutput, type RegexRequest } from "./regex";
import type { Result } from "../../../lib/result";

export interface WorkerRequest {
  id: number;
  request: RegexRequest;
}
export interface WorkerResponse {
  id: number;
  result: Result<RegexOutput>;
}

/** Runs one pattern off the main thread so the page can stop it if the pattern never finishes. */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
};

scope.onmessage = (event) => {
  scope.postMessage({ id: event.data.id, result: runRegex(event.data.request) });
};
