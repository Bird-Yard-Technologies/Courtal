"use client";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import { currentMe, setMe } from "@/lib/me";

/** The photos the API takes (`PhotoForm`), for the file picker too: iPhones then convert theirs to JPEG. */
export const PHOTO_TYPES: readonly string[] = ["image/jpeg", "image/png"];
/** The largest photo the API takes. */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
/** A larger one is made smaller here first. The server keeps at most 512 px anyway. */
const SMALLER_SIDE = 1600;

/** A picture's size with its longer side at most `longest`. */
export function fitWithin(width: number, height: number, longest: number): { width: number; height: number } {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The photo as a smaller JPEG, or null when the browser cannot read it. */
async function smaller(file: Blob): Promise<Blob | null> {
  const address = URL.createObjectURL(file);
  try {
    // An image element turns the photo the right way up by itself, in every browser.
    const image = new Image();
    image.src = address;
    await image.decode();
    const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight, SMALLER_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    // A see-through PNG gets white behind it, as JPEG has no transparency.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(address);
  }
}

/**
 * How saving a photo went:
 * - saved;
 * - unusable: not a JPEG or PNG, or one nobody can read;
 * - too-many: too many photos in an hour;
 * - failed: anything else.
 */
export type PhotoResult = "saved" | "unusable" | "too-many" | "failed";

/** Saves a photo in place of the one you have, and shows it everywhere. */
export async function savePhoto(
  file: Blob,
  { api = browserApi(), shrink = smaller }: { api?: ApiClient; shrink?: typeof smaller } = {},
): Promise<PhotoResult> {
  if (!PHOTO_TYPES.includes(file.type) || !file.size) return "unusable";
  const photo = file.size > PHOTO_MAX_BYTES ? await shrink(file) : file;
  if (!photo) return "unusable";
  try {
    const { data, response } = await api.PUT("/api/v1/me/photo", {
      // The type says a string for a file; the serializer below sends the file itself.
      body: { photo: "" },
      bodySerializer: () => {
        const form = new FormData();
        // Under a name of ours: a file's own name can say more than its owner means to.
        form.append("photo", photo, photo.type === "image/png" ? "photo.png" : "photo.jpg");
        return form;
      },
      headers: await csrfHeaders(api),
    });
    if (data) {
      setMe(data);
      return "saved";
    }
    if (response.status === 400) return "unusable";
    return response.status === 429 ? "too-many" : "failed";
  } catch {
    return "failed";
  }
}

/** Removes your photo: everyone sees your initial again. False when it did not work. */
export async function removePhoto(api: ApiClient = browserApi()): Promise<boolean> {
  try {
    const { response } = await api.DELETE("/api/v1/me/photo", { headers: await csrfHeaders(api) });
    if (!response.ok) return false;
    const me = currentMe();
    if (me) setMe({ ...me, avatarUrl: null });
    return true;
  } catch {
    return false;
  }
}
