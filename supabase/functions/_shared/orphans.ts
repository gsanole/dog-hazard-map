/**
 * Which stored photos nobody needs any more. Shared by the nightly cleanup
 * function; plain TypeScript so the app's test suite can check it too.
 */

/** A new photo can briefly have no pin pointing at it (the pin's photo_path syncs after the upload). */
export const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

export interface StoredPhoto {
  /** e.g. "<user id>/<pin id>.jpg" */
  path: string;
  /** When the file was uploaded (ms). */
  createdAt: number;
}

export interface PinPhotoRef {
  photo_path: string | null;
  deleted: boolean;
  state: string;
}

/** Photos older than the grace period that no live or ghost pin points at. */
export function findOrphanPhotos(
  photos: StoredPhoto[],
  pins: PinPhotoRef[],
  now: number,
  graceMs: number = ORPHAN_GRACE_MS,
): string[] {
  const wanted = new Set(
    pins.filter((p) => !p.deleted && p.state !== 'cleared' && p.photo_path).map((p) => p.photo_path as string),
  );
  return photos.filter((f) => !wanted.has(f.path) && now - f.createdAt >= graceMs).map((f) => f.path);
}
