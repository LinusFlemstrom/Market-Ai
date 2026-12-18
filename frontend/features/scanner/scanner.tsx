"use client";

import { Camera, ImageUp, ScanLine, Tag, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api";
import { cn } from "@/lib/cn";
import { productTitle } from "@/lib/format";
import { useRecent } from "@/lib/storage";
import { MAX_PHOTOS } from "./photos";
import { hasCameraAccess } from "./use-camera";
import { usePhotos } from "./use-photos";
import { Viewfinder } from "./viewfinder";

export function Scanner() {
  const router = useRouter();
  const recent = useRecent();
  const { photos, preparing, add, remove } = usePhotos();
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addFiles(files: Blob[]) {
    if (files.length === 0 || scanning) return;
    setCameraOn(false);
    setError(await add(files));
  }

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    void addFiles([...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith("image/")));
  });

  useEffect(() => {
    const listener = (event: ClipboardEvent) => onPaste(event);
    window.addEventListener("paste", listener);
    return () => {
      window.removeEventListener("paste", listener);
      request.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!scanning) return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [scanning]);

  function openCamera() {
    setError(null);
    if (hasCameraAccess()) setCameraOn(true);
    else setError("This browser gives no camera access on this address. Upload a photo instead.");
  }

  async function scan() {
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setSeconds(0);
    setScanning(true);
    try {
      const { identification } = await api.identify(
        photos.map((photo) => photo.blob),
        undefined,
        controller.signal,
      );
      const { product_id: id, product } = identification;
      recent.add({ id, title: productTitle(product), at: new Date().toISOString() });
      router.push(`/product/${id}`);
    } catch (cause) {
      if (!controller.signal.aborted) setError(messageOf(cause));
      setScanning(false);
    }
  }

  const shown = photos.at(-1);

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
        void addFiles([...event.dataTransfer.files]);
      }}
    >
      {error && (
        <p role="alert" className="m-4 rounded-md bg-white px-3 py-2 text-danger">
          {error}
        </p>
      )}

      {cameraOn ? (
        <Viewfinder
          onPhoto={(photo) => void addFiles([photo])}
          onClose={() => setCameraOn(false)}
          onFailure={(message) => {
            setCameraOn(false);
            setError(message);
          }}
        />
      ) : (
        <>
          <div className="relative aspect-[4/3]">
            {shown ? (
              <img
                src={shown.url}
                alt={photos.length > 1 ? "The last photo you added" : "Your photo"}
                className="absolute inset-0 size-full object-contain"
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <ScanLine size={44} strokeWidth={1.25} aria-hidden />
                <p className="max-w-xs text-lg">
                  {preparing ? "Opening the photo" : "Take a photo of the item, or upload one."}
                </p>
              </div>
            )}
            {scanning && (
              <div aria-hidden className="scan-line absolute inset-x-0 top-0 h-full border-t-2 border-white" />
            )}
          </div>

          <div className="grid gap-4 border-t border-white/20 p-4">
            {scanning ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p role="status">Identifying the item. This can take up to a minute.</p>
                  <p className="tabular text-sm text-white/75">{seconds} seconds</p>
                </div>
                <Button variant="onDark" onClick={() => request.current?.abort()}>
                  Cancel
                </Button>
              </div>
            ) : shown ? (
              <>
                <ul className="flex flex-wrap gap-4 pt-1">
                  {photos.map((photo, index) => (
                    <li key={photo.id} className="relative">
                      <img src={photo.url} alt={`Photo ${index + 1}`} className="size-16 rounded-sm object-cover" />
                      <button
                        type="button"
                        aria-label={`Remove photo ${index + 1}`}
                        onClick={() => {
                          setError(null);
                          remove(photo.id);
                        }}
                        className="absolute -top-3 -right-3 flex size-11 items-start justify-end p-1"
                      >
                        <span className="flex size-6 items-center justify-center rounded-full bg-white text-ink">
                          <X size={14} aria-hidden />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-3">
                  <Button variant="light" disabled={preparing} onClick={scan}>
                    <ScanLine size={18} aria-hidden />
                    {error ? "Try again" : "Identify this item"}
                  </Button>
                  {photos.length < MAX_PHOTOS && (
                    <>
                      <Button variant="onDark" disabled={preparing} onClick={openCamera}>
                        <Tag size={18} aria-hidden />
                        Photograph the label
                      </Button>
                      <Button variant="onDark" disabled={preparing} onClick={() => picker.current?.click()}>
                        <ImageUp size={18} aria-hidden />
                        Upload another
                      </Button>
                    </>
                  )}
                </div>
                {photos.length === 1 && (
                  <p className="text-sm text-white/75">
                    The label is optional, but it often names the exact model and size.
                  </p>
                )}
              </>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button variant="light" disabled={preparing} onClick={openCamera}>
                  <Camera size={18} aria-hidden />
                  Open camera
                </Button>
                <Button variant="onDark" disabled={preparing} onClick={() => picker.current?.click()}>
                  <ImageUp size={18} aria-hidden />
                  Upload photos
                </Button>
              </div>
            )}
          </div>
        </>
      )}
      <input
        ref={picker}
        type="file"
        multiple
        accept="image/*"
        aria-label="Photo files"
        className="hidden"
        onChange={(event) => {
          void addFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </section>
  );
}
