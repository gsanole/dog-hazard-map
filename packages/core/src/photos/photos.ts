import type { Pin } from '../pins/types';
import { retryDelayMs, type LocalSyncStore } from '../sync/sync';

/** Photos are shrunk on the phone so the long edge is at most this many pixels. */
export const PHOTO_MAX_EDGE = 1600;
/** JPEG quality for saved photos, 0 to 1. */
export const PHOTO_JPEG_QUALITY = 0.7;

/** The size to shrink a photo to, or null if it already fits. Keeps the shape. */
export function resizeToFit(
  size: { width: number; height: number },
  maxEdge: number = PHOTO_MAX_EDGE,
): { width: number; height: number } | null {
  const longest = Math.max(size.width, size.height);
  if (longest <= maxEdge) return null;
  const scale = maxEdge / longest;
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
}

/** Where a pin's photo lives in storage. The first folder is the owner, which the storage rules check. */
export function photoStoragePath(userId: string, pinId: string): string {
  return `${userId}/${pinId}.jpg`;
}

/** The server refused this many times in a row means it's not a network blip: mark the photo stuck. */
export const MAX_PHOTO_REJECTIONS = 3;
/** A stuck photo is still kept and tried again once a day (and whenever the app opens). */
export const STUCK_RETRY_MS = 24 * 60 * 60_000;

/**
 * Why an upload failed. 'network' (no signal, timeout, server down) is worth
 * retrying for as long as it takes. 'rejected' means the server answered and
 * said no, which retrying won't fix on its own.
 */
export class PhotoUploadError extends Error {
  constructor(
    readonly kind: 'network' | 'rejected',
    message: string,
  ) {
    super(message);
    this.name = 'PhotoUploadError';
  }
}

/** What gets reported when a photo becomes stuck, so a real bug is found fast. */
export interface StuckPhotoReport {
  pinId: string;
  error: string;
  rejections: number;
}

/** A photo taken on the phone that hasn't reached the server yet. */
export interface PendingPhoto {
  pinId: string;
  /** The shrunk photo on the phone. */
  localUri: string;
  /** Failed uploads so far. */
  attempts: number;
  /** Don't try again before this time (ms). */
  nextTryAt: number;
  /** Times in a row the server refused it. */
  rejections: number;
  /** Refused too often; retried slowly and shown to the person. Never dropped. */
  stuck: boolean;
  /** The last failure, for the report and for debugging. */
  lastError: string | null;
}

/** Photos waiting to upload. SQLite in the app, in-memory in tests. */
export interface PhotoQueue {
  add(photo: PendingPhoto): Promise<void>;
  list(): Promise<PendingPhoto[]>;
  update(photo: PendingPhoto): Promise<void>;
  remove(pinId: string): Promise<void>;
}

/** Sends photo files to the server. Supabase Storage in the app. */
export interface PhotoUploader {
  /** The signed-in user, whose folder photos go in. */
  userId(): Promise<string>;
  upload(path: string, localUri: string): Promise<void>;
}

/**
 * Uploads every photo that's due, but only once its pin is on the server.
 * A failed upload is kept and retried later with growing gaps; it never
 * throws, so a bad photo can't hold up pins. On success the pin records
 * where its photo went, and that change syncs like any other edit.
 * `nextRetryAt` says when the soonest photo still waiting is due, so the app
 * can wake itself up then, or null if nothing is waiting on a timer.
 */
export async function uploadPendingPhotos({
  queue,
  local,
  uploader,
  savePin,
  now,
  retryStuck = false,
  report = () => {},
  discard = async () => {},
}: {
  queue: PhotoQueue;
  local: LocalSyncStore;
  uploader: PhotoUploader;
  savePin: (pin: Pin) => Promise<void>;
  now: number;
  /** Try stuck photos now instead of waiting a day (the app just opened, or Retry was tapped). */
  retryStuck?: boolean;
  /** Called once when a photo becomes stuck. */
  report?: (problem: StuckPhotoReport) => void;
  /** Deletes an uploaded file nobody wants any more (removed, or its pin deleted, mid-upload). */
  discard?: (path: string) => Promise<void>;
}): Promise<{ uploaded: number; nextRetryAt: number | null; stuck: number }> {
  const due = (await queue.list()).filter((p) => p.nextTryAt <= now || (retryStuck && p.stuck));
  if (due.length === 0) return { uploaded: 0, ...(await waiting(queue, now)) };

  const unsent = new Set((await local.dirtyRows('pins')).map((r) => r.id));
  let uploaded = 0;

  for (const photo of due) {
    const pin = (await local.getRow('pins', photo.pinId)) as Pin | undefined;
    if (!pin || pin.deleted) {
      await queue.remove(photo.pinId);
      continue;
    }
    if (unsent.has(pin.id)) continue;

    try {
      const path = photoStoragePath(await uploader.userId(), pin.id);
      await uploader.upload(path, photo.localUri);
      // The upload takes a while. If the photo was removed, or its pin deleted,
      // in the meantime, the file that just went up isn't wanted: delete it again.
      const stillQueued = (await queue.list()).some((p) => p.pinId === photo.pinId && p.localUri === photo.localUri);
      const latest = (await local.getRow('pins', pin.id)) as Pin | undefined;
      if (!stillQueued || !latest || latest.deleted || latest.state === 'cleared') {
        await discard(path);
        await queue.remove(photo.pinId);
        continue;
      }
      await savePin({ ...latest, photoPath: path, updatedAt: now });
      await queue.remove(photo.pinId);
      uploaded++;
    } catch (e) {
      await queue.update(afterFailure(photo, e, now, report));
    }
  }
  return { uploaded, ...(await waiting(queue, now)) };
}

/** Network trouble retries with growing gaps, forever. Repeated refusals mark the photo stuck. */
function afterFailure(
  photo: PendingPhoto,
  e: unknown,
  now: number,
  report: (problem: StuckPhotoReport) => void,
): PendingPhoto {
  const attempts = photo.attempts + 1;
  const lastError = e instanceof PhotoUploadError ? e.message : String(e);
  if (!(e instanceof PhotoUploadError && e.kind === 'rejected')) {
    return { ...photo, attempts, lastError, nextTryAt: now + retryDelayMs(attempts) };
  }
  const rejections = photo.rejections + 1;
  if (rejections < MAX_PHOTO_REJECTIONS) {
    return { ...photo, attempts, rejections, lastError, nextTryAt: now + retryDelayMs(rejections) };
  }
  if (!photo.stuck) report({ pinId: photo.pinId, error: lastError, rejections });
  return { ...photo, attempts, rejections, lastError, stuck: true, nextTryAt: now + STUCK_RETRY_MS };
}

/** When the soonest waiting photo is due (or null), and how many are stuck. */
async function waiting(queue: PhotoQueue, now: number) {
  const left = await queue.list();
  const later = left.map((p) => p.nextTryAt).filter((t) => t > now);
  return {
    nextRetryAt: later.length > 0 ? Math.min(...later) : null,
    stuck: left.filter((p) => p.stuck).length,
  };
}
