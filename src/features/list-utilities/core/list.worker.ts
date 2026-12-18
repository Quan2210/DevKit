import { processList, type ListFailure, type ListOptions, type ListResult } from "./list";

export interface ListWorkerRequest {
  id: number;
  input: string;
  options: ListOptions;
}
export interface ListWorkerResponse {
  id: number;
  result: ListResult | ListFailure;
}

/** Runs one list job off the main thread so a regex that never finishes can be cut off by terminating us. */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ListWorkerRequest>) => void) | null;
  postMessage(message: ListWorkerResponse): void;
};

scope.onmessage = (event) => {
  const { id, input, options } = event.data;
  scope.postMessage({ id, result: processList(input, options) });
};
