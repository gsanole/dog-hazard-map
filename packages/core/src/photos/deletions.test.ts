import { deletePendingPhotos, type PendingPhotoDeletion, type PhotoDeletionQueue } from './deletions';

function queueOf(items: PendingPhotoDeletion[]) {
  const map = new Map(items.map((d) => [d.path, d]));
  const queue: PhotoDeletionQueue = {
    async add(path) {
      if (!map.has(path)) map.set(path, { path, attempts: 0, nextTryAt: 0 });
    },
    async list() {
      return [...map.values()];
    },
    async update(d) {
      map.set(d.path, d);
    },
    async remove(path) {
      map.delete(path);
    },
  };
  return { queue, map };
}

const item = (path: string, over: Partial<PendingPhotoDeletion> = {}) => ({ path, attempts: 0, nextTryAt: 0, ...over });

describe('deletePendingPhotos', () => {
  it('deletes each queued photo from storage and forgets it', async () => {
    const { queue, map } = queueOf([item('u/a.jpg'), item('u/b.jpg')]);
    const removed: string[] = [];

    const result = await deletePendingPhotos({ queue, remover: { remove: async (p) => void removed.push(p) }, now: 1000 });

    expect(removed).toEqual(['u/a.jpg', 'u/b.jpg']);
    expect(map.size).toBe(0);
    expect(result).toEqual({ deleted: 2, nextRetryAt: null });
  });

  it('keeps a failed delete and tries again later, without throwing', async () => {
    const { queue, map } = queueOf([item('u/a.jpg')]);

    const result = await deletePendingPhotos({
      queue,
      remover: { remove: async () => Promise.reject(new Error('offline')) },
      now: 1000,
    });

    expect(map.get('u/a.jpg')).toEqual({ path: 'u/a.jpg', attempts: 1, nextTryAt: 6000 });
    expect(result).toEqual({ deleted: 0, nextRetryAt: 6000 });
  });

  it('waits until a delete is due', async () => {
    const { queue } = queueOf([item('u/a.jpg', { attempts: 2, nextTryAt: 50_000 })]);
    const remove = jest.fn(async () => {});

    const result = await deletePendingPhotos({ queue, remover: { remove }, now: 1000 });

    expect(remove).not.toHaveBeenCalled();
    expect(result.nextRetryAt).toBe(50_000);
  });

  it('adding the same photo twice queues it once', async () => {
    const { queue, map } = queueOf([]);
    await queue.add('u/a.jpg');
    await queue.add('u/a.jpg');
    expect(map.size).toBe(1);
  });
});
