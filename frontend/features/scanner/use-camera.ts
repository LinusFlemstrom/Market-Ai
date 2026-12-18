import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { toJpeg, visiblePart } from "./photos";

/** False on http pages other than localhost, for example when a phone opens the laptop's address. */
export function hasCameraAccess(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia);
}

export function explainCameraError(error: unknown): string {
  const { name, message } = error instanceof Error || error instanceof DOMException ? error : new Error();
  if (name === "NotAllowedError" && /system/i.test(message)) {
    return "The privacy settings of this device block the camera. Change them, or upload a photo.";
  }
  if (name === "NotAllowedError") {
    return "The browser blocked the camera. Allow it next to the page address, or upload a photo.";
  }
  if (name === "NotFoundError") return "No camera was found. Upload a photo instead.";
  if (name === "NotReadableError") return "Another program is using the camera. Close it, or upload a photo.";
  return "The camera could not start. Upload a photo instead.";
}

/** Phones have a front and a back. Other devices may have several cameras without saying where they point. */
function isHandheld(): boolean {
  return matchMedia("(pointer: coarse)").matches;
}

/** The camera is on for as long as the component that uses this hook is on the page. */
export function useCamera(onFailure: (message: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  // Grows on every start and stop, so a camera that opens after the user has moved on is closed again.
  const attempt = useRef(0);
  const wanted = useRef<MediaTrackConstraints>({ facingMode: "environment" });
  const [ready, setReady] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [canSwitch, setCanSwitch] = useState(false);
  const fail = useEffectEvent(onFailure);

  const release = useCallback(() => {
    attempt.current += 1;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setReady(false);
  }, []);

  const open = useCallback(async () => {
    release();
    const current = attempt.current;
    try {
      const opened = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1920 }, height: { ideal: 1440 }, ...wanted.current },
      });
      const element = video.current;
      if (current !== attempt.current || !element) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = opened;
      const [track] = opened.getVideoTracks();
      // Only fires when the camera goes away by itself, not when this page stops it.
      track?.addEventListener("ended", () => {
        if (current === attempt.current) fail("The camera was disconnected. Connect it again, or upload a photo.");
      });
      element.srcObject = opened;
      await element.play();
      if (current !== attempt.current) return;
      const facing = track?.getSettings().facingMode;
      setMirrored(facing ? facing === "user" : !isHandheld());
      setReady(true);
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (current === attempt.current) {
        setCanSwitch(devices.filter((device) => device.kind === "videoinput").length > 1);
      }
    } catch (cause) {
      if (current !== attempt.current) return;
      release();
      fail(explainCameraError(cause));
    }
  }, [release]);

  useEffect(() => {
    // A camera that stays on behind another tab is alarming, and phones stop the picture anyway.
    const onVisibility = () => (document.hidden ? release() : void open());
    void open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, [open, release]);

  const switchCamera = useCallback(async () => {
    const settings = stream.current?.getVideoTracks()[0]?.getSettings();
    if (isHandheld()) {
      wanted.current = { facingMode: settings?.facingMode === "user" ? "environment" : "user" };
    } else {
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter(({ kind }) => kind === "videoinput");
      const index = devices.findIndex((device) => device.deviceId === settings?.deviceId);
      const next = devices[(index + 1) % devices.length];
      if (next) wanted.current = { deviceId: { exact: next.deviceId } };
    }
    await open();
  }, [open]);

  /** Exactly what the viewfinder shows, and never mirrored, so that text on a label can be read. */
  const takePhoto = useCallback(async (): Promise<Blob | null> => {
    const element = video.current;
    if (!element?.videoWidth) return null;
    const part = visiblePart(
      { width: element.videoWidth, height: element.videoHeight },
      { width: element.clientWidth, height: element.clientHeight },
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(part.width);
    canvas.height = Math.round(part.height);
    canvas
      .getContext("2d")
      ?.drawImage(element, part.x, part.y, part.width, part.height, 0, 0, canvas.width, canvas.height);
    return toJpeg(canvas);
  }, []);

  return { video, ready, mirrored, canSwitch, switchCamera, takePhoto };
}
