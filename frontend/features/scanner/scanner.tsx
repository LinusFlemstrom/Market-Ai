"use client";

import { Camera, ImageUp, RotateCcw, ScanLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api";
import { cn } from "@/lib/cn";
import { productTitle } from "@/lib/format";
import { useRecent } from "@/lib/storage";
import { useCamera } from "./use-camera";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_MB = 10;

export function Scanner() {
  const router = useRouter();
  const camera = useCamera();
  const { add } = useRecent();
  const picker = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = photo?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo]);

  function choose(blob: Blob | null | undefined) {
    if (!blob || scanning) return;
    if (!TYPES.includes(blob.type)) return setError("Use a JPEG, PNG or WEBP photo.");
    if (blob.size > MAX_MB * 1024 * 1024) return setError(`The photo is over ${MAX_MB} MB. Use a smaller one.`);
    camera.stop();
    setError(null);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  }

  async function scan() {
    if (!photo) return;
    setScanning(true);
    setError(null);
    try {
      const { identification } = await api.identify([photo.blob]);
      add({
        id: identification.product_id,
        title: productTitle(identification.product),
        at: new Date().toISOString(),
      });
      router.push(`/product/${identification.product_id}`);
    } catch (cause) {
      setError(messageOf(cause));
      setScanning(false);
    }
  }

  const message = error ?? camera.error;
  const live = camera.state !== "off";

  return (
    <section
      aria-label="Scan an item"
      className={cn("overflow-hidden rounded-md bg-ink text-white", dragging && "outline-4 outline-sold")}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        choose(event.dataTransfer.files[0]);
      }}
    >
      <div className="relative aspect-[4/3]">
        <video
          ref={camera.video}
          muted
          playsInline
          aria-label="Camera picture"
          className={cn("absolute inset-0 size-full object-cover", camera.state !== "on" && "invisible")}
        />
        {photo && <img src={photo.url} alt="Your photo" className="absolute inset-0 size-full object-contain" />}
        {!photo && !live && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <ScanLine size={44} strokeWidth={1.25} aria-hidden />
            <p className="max-w-xs text-lg">Use the camera, or drop a photo here.</p>
          </div>
        )}
        {camera.state === "starting" && (
          <p role="status" className="absolute inset-0 flex items-center justify-center">
            Waiting for the camera
          </p>
        )}
        {scanning && (
          <div aria-hidden className="scan-line absolute inset-x-0 top-0 h-full border-t-2 border-white" />
        )}
      </div>

      <div className="grid gap-3 border-t border-white/20 p-4">
        {message && (
          <p role="alert" className="rounded-md bg-white px-3 py-2 text-danger">
            {message}
          </p>
        )}
        {scanning ? (
          <p role="status" className="flex min-h-11 items-center">
            Identifying the item. This can take up to a minute.
          </p>
        ) : photo ? (
          <div className="flex flex-wrap gap-3">
            <Button variant="light" onClick={scan}>
              <ScanLine size={18} aria-hidden />
              {error ? "Try again" : "Identify this item"}
            </Button>
            <Button
              variant="onDark"
              onClick={() => {
                setPhoto(null);
                setError(null);
              }}
            >
              <RotateCcw size={18} aria-hidden />
              Choose another photo
            </Button>
          </div>
        ) : live ? (
          <div className="flex flex-wrap gap-3">
            <Button
              variant="light"
              disabled={camera.state !== "on"}
              onClick={async () => choose(await camera.capture())}
            >
              <Camera size={18} aria-hidden />
              Take photo
            </Button>
            <Button variant="onDark" onClick={camera.stop}>
              Turn off camera
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button variant="light" onClick={camera.start}>
              <Camera size={18} aria-hidden />
              Open camera
            </Button>
            <Button variant="onDark" onClick={() => picker.current?.click()}>
              <ImageUp size={18} aria-hidden />
              Upload a photo
            </Button>
          </div>
        )}
        <input
          ref={picker}
          type="file"
          accept={TYPES.join(",")}
          aria-label="Photo file"
          className="hidden"
          onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
    </section>
  );
}
