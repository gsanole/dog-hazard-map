import { retryDelayMs } from '../sync/sync';

/** A photo to delete from storage: its pin was erased or cleared, or the photo was removed. */
export interface PendingPhotoDeletion {
  path: string;
  attempts: number;
  nextTryAt: number;
}

/** Photos waiting to be deleted from storage. SQLite in the app. */
export interface PhotoDeletionQueue {
  /** Queues a path once; adding it again does nothing. */
  add(path: string): Promise<void>;
  list(): Promise<PendingPhotoDeletion[]>;
  update(item: PendingPhotoDeletion): Promise<void>;
  remove(path: string): Promise<void>;
}

/** Deletes a photo file. Resolves when it's gone (or was already gone); throws to retry later. */
export interface PhotoRemover {
  remove(path: string): Promise<void>;
}

/**
 * Deletes every photo that's due. A failure is kept and retried with growing
 * gaps, and never throws, so it can't hold up the rest of the sync.
 */
export async function deletePendingPhotos({
  queue,
  remover,
  now,
}: {
  queue: PhotoDeletionQueue;
  remover: PhotoRemover;
  now: number;
}): Promise<{ deleted: number; nextRetryAt: number | null }> {
  let deleted = 0;
  for (const item of await queue.list()) {
    if (item.nextTryAt > now) continue;
    try {
      await remover.remove(item.path);
      await queue.remove(item.path);
      deleted++;
    } catch {
      const attempts = item.attempts + 1;
      await queue.update({ ...item, attempts, nextTryAt: now + retryDelayMs(attempts) });
    }
  }
  const later = (await queue.list()).map((d) => d.nextTryAt).filter((t) => t > now);
  return { deleted, nextRetryAt: later.length > 0 ? Math.min(...later) : null };
}
