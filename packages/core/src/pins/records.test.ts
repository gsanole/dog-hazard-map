import { recordFromPick } from './records';

const location = { latitude: 43, longitude: -88, accuracyMeters: 6, approximate: false };
const now = 1_700_000_000_000;

describe('recordFromPick', () => {
  it('turns a Hazard pick into a live pin', () => {
    const record = recordFromPick({ pick: { categoryId: 'hazard', optionId: 'glass' }, location, id: 'p1', now });

    expect(record).toEqual({
      kind: 'pin',
      pin: {
        id: 'p1',
        categoryId: 'hazard',
        optionId: 'glass',
        latitude: 43,
        longitude: -88,
        accuracyMeters: 6,
        approximate: false,
        createdAt: now,
        updatedAt: now,
        expiresAt: now + 14 * 24 * 60 * 60 * 1000,
        state: 'live',
        ghostStrength: null,
        lastGhostPassAt: null,
        aggressionLevel: null,
        lastReportAt: null,
        aggressionDecayFrom: null,
        photoPath: null,
        deleted: false,
      },
    });
  });

  it('turns a Found pick into a live pin that expires on its schedule', () => {
    const record = recordFromPick({ pick: { categoryId: 'found', optionId: 'poop' }, location, id: 'p2', now });
    expect(record.kind).toBe('pin');
    expect(record.kind === 'pin' && record.pin.expiresAt).toBe(now + 3 * 24 * 60 * 60 * 1000);
  });

  it('starts an aggressive animal pin at level 1', () => {
    const record = recordFromPick({
      pick: { categoryId: 'hazard', optionId: 'aggressive-animal' },
      location,
      id: 'p3',
      now,
    });
    expect(record.kind === 'pin' && record.pin.aggressionLevel).toBe(1);
    expect(record.kind === 'pin' && record.pin.expiresAt).toBeNull();
  });

  it('turns a Dog behavior pick into a private behavior log, not a pin', () => {
    const record = recordFromPick({
      pick: { categoryId: 'behavior', optionId: 'sniffed-hard' },
      location,
      id: 'b1',
      now,
    });

    expect(record).toEqual({
      kind: 'behavior',
      log: {
        id: 'b1',
        optionId: 'sniffed-hard',
        latitude: 43,
        longitude: -88,
        accuracyMeters: 6,
        approximate: false,
        createdAt: now,
        updatedAt: now,
        deleted: false,
      },
    });
  });

  it('refuses a Social pick, which has nothing to save yet', () => {
    expect(() =>
      recordFromPick({ pick: { categoryId: 'social', optionId: 'x' }, location, id: 's1', now }),
    ).toThrow();
  });
});
