import type { Pin } from '../pins/types';
import type { LocalSyncStore, SyncRow, SyncTable } from '../sync/sync';
import {
  PHOTO_MAX_EDGE,
  photoStoragePath,
  resizeToFit,
  uploadPendingPhotos,
  MAX_PHOTO_REJECTIONS,
  PhotoUploadError,
  STUCK_RETRY_MS,
  type PendingPhoto,
  type PhotoQueue,
  type PhotoUploader,
} from './photos';

describe('resizeToFit', () => {
  it('shrinks a big landscape photo so its long edge is the max', () => {
    expect(resizeToFit({ width: 4032, height: 3024 })).toEqual({ width: PHOTO_MAX_EDGE, height: 1200 });
  });

  it('shrinks a big portrait photo by its height', () => {
    expect(resizeToFit({ width: 3024, height: 4032 })).toEqual({ width: 1200, height: PHOTO_MAX_EDGE });
  });

  it('leaves a photo that already fits alone', () => {
    expect(resizeToFit({ width: 1200, height: 900 })).toBeNull();
  });
});

describe('photoStoragePath', () => {
  it('puts each photo in its owner’s folder, named by the pin', () => {
    expect(photoStoragePath('user-1', 'pin-9')).toBe('user-1/pin-9.jpg');
  });
});

// ---- upload queue ----

const pin = (id: string, over: Partial<Pin> = {}): Pin => ({
  id,
  categoryId: 'hazard',
  optionId: 'glass',
  latitude: 40,
  longitude: -80,
  accuracyMeters: 5,
  approximate: false,
  createdAt: 0,
  updatedAt: 0,
  expiresAt: null,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
  deleted: false,
  ...over,
});

function setup({
  pins,
  dirty = [] as string[],
  failUploads = false as false | 'network' | 'rejected',
}: {
  pins: Pin[];
  dirty?: string[];
  failUploads?: false | 'network' | 'rejected' | true;
}) {
  const rows = new Map(pins.map((p) => [p.id, p]));
  const dirtySet = new Set(dirty);
  const local: LocalSyncStore = {
    async dirtyRows(table: SyncTable) {
      return table === 'pins' ? [...rows.values()].filter((p) => dirtySet.has(p.id)) : [];
    },
    async markClean() {},
    async getRow(_t: SyncTable, id: string) {
      return rows.get(id) as SyncRow | undefined;
    },
    async putFromRemote() {},
    async getCursor() {
      return 0;
    },
    async setCursor() {},
  };
  const saved: Pin[] = [];
  const savePin = async (p: Pin) => {
    saved.push(p);
    rows.set(p.id, p);
  };
  const items = new Map<string, PendingPhoto>();
  const queue: PhotoQueue = {
    async add(p) {
      items.set(p.pinId, p);
    },
    async list() {
      return [...items.values()];
    },
    async update(p) {
      items.set(p.pinId, p);
    },
    async remove(pinId) {
      items.delete(pinId);
    },
  };
  const uploads: { path: string; localUri: string }[] = [];
  const uploader: PhotoUploader = {
    async userId() {
      return 'user-1';
    },
    async upload(path, localUri) {
      if (failUploads === 'rejected') throw new PhotoUploadError('rejected', '400: unsupported format');
      if (failUploads) throw new Error('offline');
      uploads.push({ path, localUri });
    },
  };
  return { local, savePin, saved, queue, items, uploader, uploads };
}

const pending = (pinId: string, over: Partial<PendingPhoto> = {}): PendingPhoto => ({
  pinId,
  localUri: `file:///cache/${pinId}.jpg`,
  attempts: 0,
  nextTryAt: 0,
  rejections: 0,
  stuck: false,
  lastError: null,
  ...over,
});

describe('uploadPendingPhotos', () => {
  it('uploads a photo once its pin is on the server, then records where it went', async () => {
    const s = setup({ pins: [pin('a')] });
    await s.queue.add(pending('a'));

    const result = await uploadPendingPhotos({ ...s, now: 1000 });

    expect(s.uploads).toEqual([{ path: 'user-1/a.jpg', localUri: 'file:///cache/a.jpg' }]);
    expect(s.saved).toEqual([pin('a', { photoPath: 'user-1/a.jpg', updatedAt: 1000 })]);
    expect(s.items.size).toBe(0);
    expect(result).toEqual({ uploaded: 1, nextRetryAt: null, stuck: 0 });
  });

  it('waits while the pin itself has not synced yet', async () => {
    const s = setup({ pins: [pin('a')], dirty: ['a'] });
    await s.queue.add(pending('a'));

    const result = await uploadPendingPhotos({ ...s, now: 1000 });

    expect(s.uploads).toEqual([]);
    expect(s.items.get('a')).toEqual(pending('a'));
    expect(result).toEqual({ uploaded: 0, nextRetryAt: null, stuck: 0 });
  });

  it('drops the photo when its pin was undone or deleted', async () => {
    const s = setup({ pins: [pin('b', { deleted: true })] });
    await s.queue.add(pending('a'));
    await s.queue.add(pending('b'));

    await uploadPendingPhotos({ ...s, now: 1000 });

    expect(s.uploads).toEqual([]);
    expect(s.items.size).toBe(0);
  });

  it('keeps a failed upload and backs off, without throwing', async () => {
    const s = setup({ pins: [pin('a')], failUploads: true });
    await s.queue.add(pending('a'));

    await expect(uploadPendingPhotos({ ...s, now: 1000 })).resolves.toEqual({ uploaded: 0, nextRetryAt: 6000, stuck: 0 });

    expect(s.items.get('a')).toEqual(pending('a', { attempts: 1, nextTryAt: 1000 + 5000, lastError: 'Error: offline' }));
    expect(s.saved).toEqual([]);
  });

  it('skips a photo until its retry time comes', async () => {
    const s = setup({ pins: [pin('a')] });
    await s.queue.add(pending('a', { attempts: 2, nextTryAt: 20_000 }));

    const waiting = await uploadPendingPhotos({ ...s, now: 10_000 });
    expect(s.uploads).toEqual([]);
    // Says when to come back, so the app can wake itself up then.
    expect(waiting.nextRetryAt).toBe(20_000);

    await uploadPendingPhotos({ ...s, now: 20_000 });
    expect(s.uploads).toHaveLength(1);
  });

  it('one failed photo does not stop the others', async () => {
    const s = setup({ pins: [pin('a'), pin('b')] });
    let calls = 0;
    const flaky: PhotoUploader = {
      userId: s.uploader.userId,
      async upload(path, localUri) {
        calls++;
        if (calls === 1) throw new Error('timeout');
        s.uploads.push({ path, localUri });
      },
    };
    await s.queue.add(pending('a'));
    await s.queue.add(pending('b'));

    const result = await uploadPendingPhotos({ ...s, uploader: flaky, now: 1000 });

    expect(result).toEqual({ uploaded: 1, nextRetryAt: 6000, stuck: 0 });
    expect(s.items.size).toBe(1);
  });

  it('a network problem keeps retrying, however many times it fails', async () => {
    const s = setup({ pins: [pin('a')], failUploads: 'network' });
    await s.queue.add(pending('a', { attempts: 40, nextTryAt: 0 }));

    await uploadPendingPhotos({ ...s, now: 1000 });

    expect(s.items.get('a')).toMatchObject({ attempts: 41, stuck: false, nextTryAt: 1000 + 5 * 60_000 });
  });

  it('the server refusing a photo counts as a rejection, not a network blip', async () => {
    const s = setup({ pins: [pin('a')], failUploads: 'rejected' });
    await s.queue.add(pending('a'));

    await uploadPendingPhotos({ ...s, now: 1000 });

    expect(s.items.get('a')).toMatchObject({ rejections: 1, stuck: false, lastError: '400: unsupported format' });
  });

  it(`after ${MAX_PHOTO_REJECTIONS} rejections the photo is stuck: kept, reported once, retried daily`, async () => {
    const s = setup({ pins: [pin('a')], failUploads: 'rejected' });
    const report = jest.fn();
    await s.queue.add(pending('a', { rejections: MAX_PHOTO_REJECTIONS - 1 }));

    const result = await uploadPendingPhotos({ ...s, report, now: 1000 });

    expect(s.items.get('a')).toMatchObject({ stuck: true, nextTryAt: 1000 + STUCK_RETRY_MS });
    expect(report).toHaveBeenCalledWith({ pinId: 'a', error: '400: unsupported format', rejections: MAX_PHOTO_REJECTIONS });
    expect(result).toMatchObject({ stuck: 1, nextRetryAt: 1000 + STUCK_RETRY_MS });

    // Still stuck next time: no second report.
    await uploadPendingPhotos({ ...s, report, now: 1000 + STUCK_RETRY_MS });
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('retries stuck photos straight away when asked (app opened, or Retry tapped)', async () => {
    const s = setup({ pins: [pin('a')] });
    await s.queue.add(pending('a', { stuck: true, rejections: 3, nextTryAt: 999_999_999 }));

    const result = await uploadPendingPhotos({ ...s, now: 1000, retryStuck: true });

    expect(s.uploads).toHaveLength(1);
    expect(s.items.size).toBe(0);
    expect(result).toMatchObject({ uploaded: 1, stuck: 0 });
  });

  it('does not retry stuck photos early unless asked', async () => {
    const s = setup({ pins: [pin('a')] });
    await s.queue.add(pending('a', { stuck: true, rejections: 3, nextTryAt: 50_000 }));

    const result = await uploadPendingPhotos({ ...s, now: 1000 });

    expect(s.uploads).toEqual([]);
    expect(result.stuck).toBe(1);
  });

  it('a photo removed while it was uploading is deleted again, and not put back on the pin', async () => {
    const s = setup({ pins: [pin('a')] });
    await s.queue.add(pending('a'));
    const discard = jest.fn(async (_path: string) => {});
    const racing: PhotoUploader = {
      userId: s.uploader.userId,
      async upload(path, localUri) {
        s.uploads.push({ path, localUri });
        // The person taps Remove photo while this upload is still going.
        await s.queue.remove('a');
      },
    };

    const result = await uploadPendingPhotos({ ...s, uploader: racing, discard, now: 1000 });

    expect(discard).toHaveBeenCalledWith('user-1/a.jpg');
    expect(s.saved).toEqual([]);
    expect(result.uploaded).toBe(0);
  });

  it('a pin deleted while its photo was uploading gets the photo deleted too', async () => {
    const s = setup({ pins: [pin('a')] });
    await s.queue.add(pending('a'));
    const discard = jest.fn(async (_path: string) => {});
    const racing: PhotoUploader = {
      userId: s.uploader.userId,
      async upload() {
        await s.savePin(pin('a', { deleted: true }));
        s.saved.length = 0;
      },
    };

    await uploadPendingPhotos({ ...s, uploader: racing, discard, now: 1000 });

    expect(discard).toHaveBeenCalledWith('user-1/a.jpg');
    expect(s.saved).toEqual([]);
  });
});
