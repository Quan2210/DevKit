import { decodeFrame, type Decoded, type Frame } from "./decode";

export interface DecodeWorkerRequest {
  id: number;
  frame: Frame;
}
export interface DecodeWorkerResponse {
  id: number;
  found: Decoded | null;
  failed?: boolean;
}

/** Reads one image off the main thread, so a slow search never freezes the page. */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<DecodeWorkerRequest>) => void) | null;
  postMessage(message: DecodeWorkerResponse): void;
};

scope.onmessage = (event) => {
  const { id, frame } = event.data;
  try {
    scope.postMessage({ id, found: decodeFrame(frame) });
  } catch {
    scope.postMessage({ id, found: null, failed: true });
  }
};
