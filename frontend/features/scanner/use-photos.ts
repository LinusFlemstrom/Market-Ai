import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_PHOTOS, PhotoError, preparePhoto } from "./photos";

export interface Photo {
  id: string;
  blob: Blob;
  url: string;
}

const TOO_MANY = `One item can have up to ${MAX_PHOTOS} photos. The extra ones were left out.`;

/** The photos of one item, the whole item first. */
export function usePhotos() {
  // Photos arrive one by one while others are still being prepared, so the ref holds the latest list.
  const latest = useRef<Photo[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [preparing, setPreparing] = useState(0);

  const update = useCallback((next: Photo[]) => {
    latest.current = next;
    setPhotos(next);
  }, []);

  useEffect(() => () => latest.current.forEach((photo) => URL.revokeObjectURL(photo.url)), []);

  /** Returns what went wrong, or null. The photos that can be used are added either way. */
  const add = useCallback(
    async (files: Blob[]): Promise<string | null> => {
      const room = MAX_PHOTOS - latest.current.length;
      setPreparing((count) => count + 1);
      const results = await Promise.allSettled(files.slice(0, room).map(preparePhoto));
      setPreparing((count) => count - 1);

      const ready = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
      const added = ready.slice(0, MAX_PHOTOS - latest.current.length);
      const items = added.map((blob) => {
        const url = URL.createObjectURL(blob);
        return { id: url, blob, url };
      });
      if (items.length > 0) update([...latest.current, ...items]);

      const failed = results.find((result) => result.status === "rejected");
      if (failed) {
        return failed.reason instanceof PhotoError ? failed.reason.message : "The photo could not be opened.";
      }
      return files.length > added.length ? TOO_MANY : null;
    },
    [update],
  );

  const remove = useCallback(
    (id: string) => {
      const photo = latest.current.find((item) => item.id === id);
      if (photo) URL.revokeObjectURL(photo.url);
      update(latest.current.filter((item) => item.id !== id));
    },
    [update],
  );

  return { photos, preparing: preparing > 0, add, remove };
}
