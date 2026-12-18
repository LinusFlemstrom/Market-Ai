import { useCallback, useEffect, useRef, useState } from "react";

export type CameraState = "off" | "starting" | "on";

function explain(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") {
    return "The browser blocked the camera. Allow it in the address bar, or upload a photo.";
  }
  if (name === "NotFoundError") return "No camera was found. Upload a photo instead.";
  if (name === "NotReadableError") return "Another program is using the camera. Close it, or upload a photo.";
  return "The camera could not start. Upload a photo instead.";
}

export function useCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  // Grows on every start and stop, so a camera that opens after the user has moved on is closed again.
  const attempt = useRef(0);
  const [state, setState] = useState<CameraState>("off");
  const [error, setError] = useState<string | null>(null);

  const release = useCallback(() => {
    attempt.current += 1;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }, []);

  const stop = useCallback(() => {
    release();
    setState("off");
    setError(null);
  }, [release]);

  useEffect(() => release, [release]);

  const start = useCallback(async () => {
    release();
    const current = attempt.current;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser gives no camera access here. Upload a photo instead.");
      return;
    }
    setState("starting");
    try {
      const opened = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1440 } },
      });
      if (current !== attempt.current || !video.current) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = opened;
      video.current.srcObject = opened;
      await video.current.play();
      setState("on");
    } catch (cause) {
      if (current !== attempt.current) return;
      stop();
      setError(explain(cause));
    }
  }, [release, stop]);

  const capture = useCallback(async (): Promise<Blob | null> => {
    const element = video.current;
    if (!element?.videoWidth) return null;
    const canvas = document.createElement("canvas");
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext("2d")?.drawImage(element, 0, 0);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  }, []);

  return { video, state, error, start, stop, capture };
}
