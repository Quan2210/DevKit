import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Decoded } from "./core/decode";
import { createDecodeRunner, type DecodeRunner } from "./core/decodeRunner";
import { grabFrame } from "./core/imageSource";

export type CameraStatus = "idle" | "starting" | "live";
export type CameraError = "denied" | "notFound" | "busy" | "unsupported" | "lost" | "failed";

/** Pause between the end of one frame's reading and the next grab: readings never overlap. */
const FRAME_PAUSE_MS = 150;
const FRAME_TIMEOUT_MS = 8000;

export function cameraErrorOf(error: unknown): CameraError {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "notFound";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "failed";
}

interface Session {
  stream: MediaStream | null;
  video: HTMLVideoElement | null;
  runner: DecodeRunner | null;
  timer: number | undefined;
}

const stopTracks = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/**
 * Camera scanning. Every exit (found, stop, unmount, hidden tab, error) goes through `release`, which
 * also raises the generation number so that anything still waiting (the permission prompt above all)
 * sees that it is stale and stops what it got.
 */
export function useCameraScanner(
  videoRef: RefObject<HTMLVideoElement | null>,
  onFound: (found: Decoded, frame: HTMLCanvasElement) => void,
) {
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<CameraError | null>(null);
  const [devices, setDevices] = useState<string[]>([]);
  const generation = useRef(0);
  const session = useRef<Session>({ stream: null, video: null, runner: null, timer: undefined });

  const release = useCallback(() => {
    generation.current += 1;
    const open = session.current;
    clearTimeout(open.timer);
    open.runner?.dispose();
    if (open.stream) stopTracks(open.stream);
    if (open.video) open.video.srcObject = null;
    session.current = { stream: null, video: null, runner: null, timer: undefined };
  }, []);

  const stop = useCallback(() => {
    release();
    setStatus("idle");
    setDevices([]);
    setError(null);
  }, [release]);

  const failWith = useCallback(
    (problem: CameraError) => {
      release();
      setStatus("idle");
      setDevices([]);
      setError(problem);
    },
    [release],
  );

  useEffect(() => {
    const onHidden = () => {
      // Stops a pending permission request too.
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", stop);
      release();
    };
  }, [release, stop]);

  const start = async (deviceId?: string) => {
    release();
    const id = generation.current;
    const stale = () => generation.current !== id;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || window.isSecureContext === false) {
      return failWith("unsupported");
    }
    setStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: deviceId
          ? { deviceId: { exact: deviceId } }
          : { facingMode: { ideal: "environment" } },
      });
      const video = videoRef.current;
      if (stale() || !video) return stopTracks(stream);
      session.current = { stream, video, runner: createDecodeRunner(), timer: undefined };
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (!stale()) failWith("lost");
      });
      video.srcObject = stream;
      await video.play();
      if (stale()) return;
      setStatus("live");
      void listCameras().then((found) => {
        if (!stale()) setDevices(found);
      });
      scan(stale, document.createElement("canvas"), 0);
    } catch (problem) {
      if (!stale()) failWith(cameraErrorOf(problem));
    }
  };

  const scan = (stale: () => boolean, canvas: HTMLCanvasElement, count: number) => {
    session.current.timer = window.setTimeout(async () => {
      const { video, runner } = session.current;
      if (stale() || !video || !runner) return;
      try {
        const size = { width: video.videoWidth, height: video.videoHeight };
        if (size.width > 0 && size.height > 0) {
          // Every other frame at more pixels, for dense codes.
          const side = Math.min(Math.max(size.width, size.height), count % 2 ? 1600 : 1024);
          const result = await runner.decode(
            grabFrame(canvas, video, size, side),
            FRAME_TIMEOUT_MS,
          );
          if (stale()) return;
          if (result.status === "found") {
            release();
            setStatus("idle");
            setDevices([]);
            return onFound(result, canvas);
          }
          if (result.status === "failed") return failWith("failed");
        }
        scan(stale, canvas, count + 1);
      } catch {
        if (!stale()) failWith("failed");
      }
    }, FRAME_PAUSE_MS);
  };

  const switchCamera = () => {
    // The button stays (and keeps focus) while the other camera opens; it does nothing until then.
    if (status !== "live") return;
    const used = session.current.stream?.getVideoTracks()[0]?.getSettings().deviceId;
    const next = devices[(devices.indexOf(used ?? "") + 1) % devices.length];
    if (next !== undefined) void start(next);
  };

  return {
    status,
    error,
    canSwitch: status !== "idle" && devices.length > 1,
    start: () => void start(),
    stop,
    switchCamera,
  };
}

async function listCameras(): Promise<string[]> {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === "videoinput" && d.deviceId).map((d) => d.deviceId);
  } catch {
    return [];
  }
}
