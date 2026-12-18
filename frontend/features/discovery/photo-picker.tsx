"use client";

import { ImageUp, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchPhoto } from "@/components/ui/item-photo";
import { cn } from "@/lib/cn";
import { checkPhoto, PHOTO_MAX_MB, PHOTO_TYPES } from "./search-params";

interface PhotoPickerProps {
  photo: File | null;
  onChange: (photo: File | null) => void;
}

export function PhotoPicker({ photo, onChange }: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  function choose(file: File | undefined) {
    if (!file) return;
    const problem = checkPhoto(file);
    setError(problem);
    if (!problem) onChange(file);
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium">Photo (optional)</p>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer.files[0]);
        }}
        className={cn(
          "flex min-h-12 flex-wrap items-center gap-3 rounded-md border border-dashed border-line bg-paper p-2",
          dragging && "border-brand bg-tint",
          error && "border-danger",
        )}
      >
        {photo ? (
          <>
            <SearchPhoto file={photo} className="size-16" />
            <span className="min-w-0 flex-1 truncate text-sm">{photo.name}</span>
            <Button
              variant="secondary"
              onClick={() => {
                onChange(null);
                setError(null);
                if (input.current) input.current.value = "";
              }}
            >
              <X size={18} aria-hidden />
              Remove photo
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => input.current?.click()}>
              <ImageUp size={18} aria-hidden />
              Choose a photo
            </Button>
            <span className="flex-1 basis-40 text-sm text-muted">
              or drop a JPEG, PNG or WebP here. Up to {PHOTO_MAX_MB} MB.
            </span>
          </>
        )}
        <input
          ref={input}
          type="file"
          accept={PHOTO_TYPES.join(",")}
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => choose(event.target.files?.[0])}
        />
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
