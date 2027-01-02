import { ORPHAN_GRACE_MS, findOrphanPhotos } from '../../../../supabase/functions/_shared/orphans';

const NOW = 10 * ORPHAN_GRACE_MS;
const old = (path: string) => ({ path, createdAt: NOW - 2 * ORPHAN_GRACE_MS });

describe('findOrphanPhotos (AC-S10)', () => {
  it('keeps photos that a live or ghost pin points at', () => {
    const pins = [
      { photo_path: 'u/a.jpg', deleted: false, state: 'live' },
      { photo_path: 'u/b.jpg', deleted: false, state: 'ghost' },
    ];
    expect(findOrphanPhotos([old('u/a.jpg'), old('u/b.jpg')], pins, NOW)).toEqual([]);
  });

  it('finds photos whose pin is deleted, cleared or missing', () => {
    const pins = [
      { photo_path: 'u/deleted.jpg', deleted: true, state: 'live' },
      { photo_path: 'u/cleared.jpg', deleted: false, state: 'cleared' },
    ];
    const photos = [old('u/deleted.jpg'), old('u/cleared.jpg'), old('u/no-pin.jpg')];
    expect(findOrphanPhotos(photos, pins, NOW)).toEqual(['u/deleted.jpg', 'u/cleared.jpg', 'u/no-pin.jpg']);
  });

  it('leaves new photos alone for a day, since their pin may not have synced yet', () => {
    const fresh = { path: 'u/new.jpg', createdAt: NOW - 60_000 };
    expect(findOrphanPhotos([fresh], [], NOW)).toEqual([]);
  });
});
