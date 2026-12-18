"use client";

import { Camera, ImageUp, LoaderCircle, RotateCcw, ScanLine, Sparkles, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchForm } from "@/components/ui/search-form";
import { useTestData } from "@/components/test-data";
import { api, messageOf } from "@/lib/api";
import { cn } from "@/lib/cn";
import { productTitle } from "@/lib/format";
import { useRecent } from "@/lib/storage";
import { Sample, SAMPLE_IMAGE } from "./sample";
import { useCamera } from "./use-camera";
import styles from "./scanner.module.css";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_MB = 10;

export function Scanner() {
  const router = useRouter();
  const camera = useCamera();
  const { add } = useRecent();
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasIdle = useRef(true);
  const synthetic = useTestData();
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sample, setSample] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const live = camera.state !== "off";
  const idle = !photo && !live;
  const message = error ?? camera.error;

  // Keep the new instructions in view when the shorter preview replaces the hero, or vice versa.
  useEffect(() => {
    if (wasIdle.current === idle) return;
    wasIdle.current = idle;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, [idle]);

  useEffect(() => {
    const url = photo?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo]);

  function choose(blob: Blob | null | undefined, example = false) {
    if (!blob || scanning) return;
    if (!TYPES.includes(blob.type)) return setError("Use a JPEG, PNG or WebP photo.");
    if (blob.size > MAX_MB * 1024 * 1024) return setError(`The photo is over ${MAX_MB} MB. Use a smaller one.`);
    camera.stop();
    setError(null);
    setSample(example);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  }

  async function trySample() {
    setLoadingSample(true);
    try {
      const response = await fetch(SAMPLE_IMAGE);
      if (!response.ok) throw new Error();
      choose(await response.blob(), true);
    } catch {
      setError("The sample could not load. Try again or upload your own photo.");
    } finally {
      setLoadingSample(false);
    }
  }

  function reset() {
    camera.stop();
    setError(null);
    setPhoto(null);
    setSample(false);
  }

  async function scan() {
    if (!photo || scanning) return;
    setScanning(true);
    setError(null);
    try {
      const { identification } = await api.identify(photo.blob);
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
        if (!loadingSample) choose(event.dataTransfer.files[0]);
      }}
    >
      <div className={cn("shell", styles.content, !idle && styles.preview)}>
        <div className={styles.intro}>
          <div className={styles.eyebrow}>
            <Sparkles size={16} aria-hidden />
            AI fashion scanner
          </div>
          <h1 className={styles.headline} tabIndex={-1} ref={heading}>
            {idle ? <>One photo.<br /><span>Know its worth.</span></> : photo ? "Check your photo" : "Frame your item"}
          </h1>
          <p className={styles.description}>
            {idle
              ? "Identify clothes and sneakers from a photo. Compare asking prices with what buyers actually paid."
              : photo
                ? sample
                  ? "Try the scanner with this sneaker illustration, or start over to use your own photo."
                  : "Make sure the whole item is visible and in focus for a better match."
                : "Fit the whole item in the frame and make sure it’s well lit."}
          </p>
          {photo && synthetic && (
            <p className="mt-3 text-sm text-muted">Test mode shows your photo with a sample name and prices.</p>
          )}
        </div>

        <div className={styles.controls}>
          {scanning ? (
            <p role="status" className="flex items-center gap-3 font-medium text-brand">
              <LoaderCircle className="shrink-0 animate-spin" aria-hidden />
              Identifying your item. This can take up to a minute.
            </p>
          ) : photo ? (
            <div className={styles.actions}>
              <Button onClick={scan}>
                <ScanLine size={20} aria-hidden />
                {error ? "Try again" : "Identify this item"}
              </Button>
              <Button variant="secondary" onClick={reset}>
                <RotateCcw size={18} aria-hidden />
                Start over
              </Button>
            </div>
          ) : live ? (
            <div className={styles.actions}>
              <Button disabled={camera.state !== "on"} onClick={async () => choose(await camera.capture())}>
                <Camera size={20} aria-hidden />
                Take photo
              </Button>
              <Button variant="secondary" onClick={reset}>Cancel</Button>
            </div>
          ) : (
            <div className={styles.actions}>
              <Button disabled={loadingSample} onClick={() => picker.current?.click()}>
                <Upload size={20} aria-hidden />
                Upload photo
              </Button>
              <Button variant="secondary" disabled={loadingSample} onClick={() => { setError(null); void camera.start(); }}>
                <Camera size={20} aria-hidden />
                Open camera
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
          {message && <p role="alert" className="mt-4 rounded-md bg-white p-3 text-danger">{message}</p>}
          {idle && (
            <>
              <div className={styles.divider}>or</div>
              <SearchForm />
            </>
          )}
        </div>

        <div className={styles.visual}>
          {idle && <Sample onTry={trySample} loading={loadingSample} />}
          <div className={cn(styles.media, idle && "hidden")}>
            <video
              ref={camera.video}
              muted
              playsInline
              aria-label="Camera picture"
              className={cn("absolute inset-0 size-full object-contain", camera.state !== "on" && "invisible")}
            />
            {photo && <img src={photo.url} alt={sample ? "Sample sneaker" : "Your photo"} className="absolute inset-0 size-full object-contain" />}
            {camera.state === "starting" && (
              <p role="status" className="absolute inset-0 flex items-center justify-center gap-3">
                <LoaderCircle className="animate-spin" aria-hidden />
                Waiting for the camera
              </p>
            )}
            {scanning && <div aria-hidden className="scan-line absolute inset-x-0 top-0 h-full border-t-2 border-brand" />}
          </div>
        </div>
      </div>
      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-10 flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-brand bg-white/90 text-lg font-semibold text-brand">
          <ImageUp size={36} aria-hidden />
          Drop your photo to preview
        </div>
      )}
    </section>
  );
}
