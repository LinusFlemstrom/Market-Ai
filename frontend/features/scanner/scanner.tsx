"use client";

import { Camera, ImageUp, LoaderCircle, RotateCcw, ScanLine, Sparkles, Tag, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchForm } from "@/components/ui/search-form";
import { useTestData } from "@/components/test-data";
import { api, messageOf } from "@/lib/api";
import { cn } from "@/lib/cn";
import { productTitle } from "@/lib/format";
import { useRecent } from "@/lib/storage";
import { MAX_PHOTOS } from "./photos";
import { Sample, SAMPLE_IMAGE } from "./sample";
import { hasCameraAccess } from "./use-camera";
import { usePhotos } from "./use-photos";
import { Viewfinder } from "./viewfinder";
import styles from "./scanner.module.css";

export function Scanner() {
  const router = useRouter();
  const recent = useRecent();
  const synthetic = useTestData();
  const { photos, preparing, add, remove } = usePhotos();
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasIdle = useRef(true);
  const [cameraOn, setCameraOn] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sample, setSample] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const shown = photos.at(-1);
  const idle = photos.length === 0 && !cameraOn;
  const showingSample = sample && photos.length > 0;
  const busy = preparing || loadingSample;

  async function addFiles(files: Blob[], example = false) {
    if (files.length === 0 || scanning) return;
    setCameraOn(false);
    setSample(example);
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

  // Keep the new instructions in view when the shorter preview replaces the hero, or the other way round.
  useEffect(() => {
    if (wasIdle.current === idle) return;
    wasIdle.current = idle;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, [idle]);

  function openCamera() {
    setError(null);
    if (hasCameraAccess()) setCameraOn(true);
    else setError("This browser gives no camera access on this address. Upload a photo instead.");
  }

  async function trySample() {
    setLoadingSample(true);
    try {
      const response = await fetch(SAMPLE_IMAGE);
      if (!response.ok) throw new Error();
      await addFiles([await response.blob()], true);
    } catch {
      setError("The sample could not load. Try again or upload your own photo.");
    } finally {
      setLoadingSample(false);
    }
  }

  function reset() {
    setCameraOn(false);
    setError(null);
    setSample(false);
    photos.forEach((photo) => remove(photo.id));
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

  return (
    <section
      aria-label="Scan an item"
      className={styles.hero}
      onDragOver={(event) => {
        event.preventDefault();
        if (!scanning && !loadingSample) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!loadingSample) void addFiles([...event.dataTransfer.files]);
      }}
    >
      <div className={cn("shell", styles.content, !idle && styles.preview)}>
        <div className={styles.intro}>
          <div className={styles.eyebrow}>
            <Sparkles size={16} aria-hidden />
            AI fashion scanner
          </div>
          <h1 className={styles.headline} tabIndex={-1} ref={heading}>
            {idle ? (
              <>
                One photo.
                <br />
                <span>Know its worth.</span>
              </>
            ) : shown ? (
              photos.length > 1 ? "Check your photos" : "Check your photo"
            ) : (
              "Frame your item"
            )}
          </h1>
          <p className={styles.description}>
            {idle
              ? "Identify clothes and sneakers from a photo. Compare asking prices with what buyers actually paid."
              : shown
                ? showingSample
                  ? "Try the scanner with this sneaker illustration, or start over to use your own photo."
                  : "Make sure the whole item is visible and in focus. A photo of the label often names the exact model and size."
                : "Fit the whole item in the frame and make sure it’s well lit."}
          </p>
          {shown && synthetic && (
            <p className="mt-3 text-sm text-muted">Test mode shows your photo with a sample name and prices.</p>
          )}
        </div>

        <div className={styles.controls}>
          {scanning ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p role="status" className="flex items-center gap-3 font-medium text-brand">
                  <LoaderCircle className="shrink-0 animate-spin" aria-hidden />
                  Identifying your item. This can take up to a minute.
                </p>
                <p className="tabular text-sm text-muted">{seconds} seconds</p>
              </div>
              <Button variant="secondary" onClick={() => request.current?.abort()}>
                Cancel
              </Button>
            </div>
          ) : shown ? (
            <>
              <ul className="mb-4 flex flex-wrap justify-center gap-4 pt-1 md:justify-start">
                {photos.map((photo, index) => (
                  <li key={photo.id} className="relative">
                    <img
                      src={photo.url}
                      alt={`Photo ${index + 1}`}
                      className="size-16 rounded-md bg-white object-cover ring-1 ring-line"
                    />
                    <button
                      type="button"
                      aria-label={`Remove photo ${index + 1}`}
                      onClick={() => {
                        setError(null);
                        remove(photo.id);
                      }}
                      className="absolute -top-3 -right-3 flex size-11 items-start justify-end p-1"
                    >
                      <span className="flex size-6 items-center justify-center rounded-full bg-ink text-white">
                        <X size={14} aria-hidden />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className={styles.actions}>
                <Button disabled={preparing} onClick={scan}>
                  <ScanLine size={20} aria-hidden />
                  {error ? "Try again" : "Identify this item"}
                </Button>
                <Button variant="secondary" onClick={reset}>
                  <RotateCcw size={18} aria-hidden />
                  Start over
                </Button>
              </div>
              {photos.length < MAX_PHOTOS && (
                <div className="mt-3 flex flex-wrap justify-center gap-2 md:justify-start">
                  <Button variant="quiet" disabled={preparing} onClick={openCamera}>
                    <Tag size={18} aria-hidden />
                    Photograph the label
                  </Button>
                  <Button variant="quiet" disabled={preparing} onClick={() => picker.current?.click()}>
                    <ImageUp size={18} aria-hidden />
                    Upload another
                  </Button>
                </div>
              )}
            </>
          ) : cameraOn ? (
            <p className="text-muted">Take a photo of the whole item first. You can add the label next.</p>
          ) : (
            <>
              <div className={styles.actions}>
                <Button disabled={busy} onClick={() => picker.current?.click()}>
                  <Upload size={20} aria-hidden />
                  Upload photos
                </Button>
                <Button variant="secondary" disabled={busy} onClick={openCamera}>
                  <Camera size={20} aria-hidden />
                  Open camera
                </Button>
              </div>
              {preparing && (
                <p role="status" className="mt-3 text-muted">
                  Opening the photo
                </p>
              )}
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
          {error && (
            <p role="alert" className="mt-4 rounded-md bg-white p-3 text-danger">
              {error}
            </p>
          )}
          {idle && (
            <>
              <div className={styles.divider}>or</div>
              <SearchForm />
            </>
          )}
        </div>

        <div className={styles.visual}>
          {idle && <Sample onTry={trySample} loading={loadingSample} />}
          {cameraOn && (
            <div className="overflow-hidden rounded-3xl border border-line/60 bg-white shadow-card">
              <Viewfinder
                onPhoto={(photo) => void addFiles([photo])}
                onClose={() => setCameraOn(false)}
                onFailure={(message) => {
                  setCameraOn(false);
                  setError(message);
                }}
              />
            </div>
          )}
          {shown && !cameraOn && (
            <div className={styles.media}>
              <img
                src={shown.url}
                alt={showingSample ? "Sample sneaker" : photos.length > 1 ? "The last photo you added" : "Your photo"}
                className="absolute inset-0 size-full object-contain"
              />
              {scanning && (
                <div aria-hidden className="scan-line absolute inset-x-0 top-0 h-full border-t-2 border-brand" />
              )}
            </div>
          )}
        </div>
      </div>
      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-10 flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-brand bg-white/90 text-lg font-semibold text-brand">
          <ImageUp size={36} aria-hidden />
          Drop your photos to preview
        </div>
      )}
    </section>
  );
}
