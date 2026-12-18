"use client";

import { Tag } from "lucide-react";
import { useRef, useState } from "react";
import type { ProductIdentification } from "@contracts/product";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api";
import { PhotoError, preparePhoto } from "./photos";

interface AddTagPhotoProps {
  productId: string;
  /** How many photos this product can still get. Nothing is shown at 0. */
  photosLeft: number;
  onIdentified: (identification: ProductIdentification) => void;
}

/** Adds a photo of the label to an earlier scan, and identifies the item again from all its photos. */
export function AddTagPhoto({ productId, photosLeft, onIdentified }: AddTagPhotoProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (photosLeft < 1) return null;

  async function identify(photo: File | undefined) {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const { identification } = await api.identify([await preparePhoto(photo)], productId);
      onIdentified(identification);
    } catch (cause) {
      setError(cause instanceof PhotoError ? cause.message : messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {error && (
        <p role="alert" className="mb-3 text-danger">
          {error}
        </p>
      )}
      <Button disabled={busy} onClick={() => picker.current?.click()}>
        <Tag size={18} aria-hidden />
        {busy ? "Identifying the item again" : "Add a photo of the label"}
      </Button>
      {busy && (
        <p role="status" className="mt-2 text-sm text-muted">
          This can take up to a minute.
        </p>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Photo of the label"
        onChange={(event) => {
          void identify(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
