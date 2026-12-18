/** Checks photos and shrinks them in the browser, because a phone photo is slow to send over busy Wi-Fi. */

export const MAX_PHOTOS = 3;
/** The formats the server reads. Anything else this browser can open, such as HEIC in Safari, becomes JPEG. */
const SENT_AS_IS = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;
const LONGEST_SIDE = 2000;
/** Below this, making the file smaller costs detail and saves no noticeable time. */
const SMALL_BYTES = 1.5 * 1024 * 1024;

export class PhotoError extends Error {}

export function fitWithin(width: number, height: number, longest: number) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** The part of a camera picture that is visible when it fills a view of another shape. */
export function visiblePart(picture: { width: number; height: number }, view: { width: number; height: number }) {
  const scale = Math.max(view.width / picture.width, view.height / picture.height);
  const width = Math.min(picture.width, view.width / scale);
  const height = Math.min(picture.height, view.height / scale);
  return { x: (picture.width - width) / 2, y: (picture.height - height) / 2, width, height };
}

export function toJpeg(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
}

async function open(file: Blob): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    // An image element turns the photo the right way up. Not every browser does that for bitmaps.
    await image.decode();
    return image.naturalWidth > 0 ? image : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function original(file: Blob): Blob {
  if (!SENT_AS_IS.includes(file.type)) {
    throw new PhotoError("This file could not be read as a photo. Use JPEG, PNG or WEBP.");
  }
  if (file.size > MAX_BYTES) throw new PhotoError("The photo is over 10 MB. Use a smaller one.");
  return file;
}

/** Returns a photo that is ready to send, and throws a PhotoError when it can't be used. */
export async function preparePhoto(file: Blob): Promise<Blob> {
  const image = await open(file);
  if (!image) return original(file);
  const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight, LONGEST_SIDE);
  const fits = width === image.naturalWidth && height === image.naturalHeight;
  if (fits && file.size <= SMALL_BYTES && SENT_AS_IS.includes(file.type)) return file;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return original(file);
  // JPEG has no transparency, and a cut-out product would end up on black.
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return (await toJpeg(canvas)) ?? original(file);
}
