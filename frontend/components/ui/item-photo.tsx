"use client";

import { ImageOff, Maximize2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

interface PhotoProps {
  src: string | null;
  fullSrc?: string;
  alt: string;
  className: string;
  zoom?: boolean;
}

/** Never substitute another product, a category illustration or a comparable listing. */
export function ItemPhoto({ src, fullSrc, alt, className, zoom = false }: PhotoProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = cn("relative block shrink-0 overflow-hidden rounded-md bg-paper", className);

  if (!src || src === failed) {
    return (
      <span className={cn(frame, "@container flex flex-col items-center justify-center gap-1 text-muted")} role="img" aria-label="Photo unavailable" title="Photo unavailable">
        <ImageOff size={20} aria-hidden />
        <span aria-hidden className="hidden text-xs font-medium @[5rem]:block">No photo</span>
      </span>
    );
  }

  const imageSrc = fullSrc && fullSrc !== failed ? fullSrc : src;
  const image = (
    <img
      key={imageSrc}
      src={imageSrc}
      alt={alt}
      loading={zoom ? "eager" : "lazy"}
      referrerPolicy="no-referrer"
      className="size-full object-contain"
      onError={() => setFailed(imageSrc)}
    />
  );
  if (!zoom) return <span className={frame}>{image}</span>;

  return (
    <>
      <button
        type="button"
        aria-label={`Enlarge ${alt}`}
        aria-haspopup="dialog"
        className={cn(frame, "group")}
        onClick={() => dialog.current?.showModal()}
      >
        {image}
        <span className="absolute right-2 bottom-2 rounded-full bg-white/95 p-2 text-ink shadow-sm transition group-hover:bg-brand group-hover:text-white">
          <Maximize2 size={16} aria-hidden />
        </span>
      </button>
      <dialog ref={dialog} aria-label={alt} className="max-w-[92vw] rounded-2xl bg-white shadow-xl">
        <button type="button" className="absolute top-2 right-2 rounded-full bg-white p-2.5 shadow-md hover:text-brand" onClick={() => dialog.current?.close()} aria-label="Close photo">
          <X size={22} aria-hidden />
        </button>
        <img src={imageSrc} alt={alt} className="max-h-[85dvh] object-contain" referrerPolicy="no-referrer" />
      </dialog>
    </>
  );
}

/** Discover doesn't persist search photos, so keep the submitted File with its result. */
export function SearchPhoto({ file, className, zoom }: { file: File; className: string; zoom?: boolean }) {
  const [preview, setPreview] = useState<{ file: File; src: string } | null>(null);
  useEffect(() => {
    const src = URL.createObjectURL(file);
    setPreview({ file, src });
    return () => URL.revokeObjectURL(src);
  }, [file]);

  if (preview?.file !== file) return <span className={className} aria-hidden />;
  return <ItemPhoto src={preview.src} className={className} alt="search photo" zoom={zoom} />;
}
