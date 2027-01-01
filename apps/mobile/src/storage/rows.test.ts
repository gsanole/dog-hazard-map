import type { BehaviorLog, Pin } from '@dog-hazard-map/core';
import { behaviorLogToRow, pinToRow, rowToBehaviorLog, rowToPin } from './rows';

const pin: Pin = {
  id: 'p1',
  categoryId: 'hazard',
  optionId: 'aggressive-animal',
  latitude: 43.0123,
  longitude: -87.9876,
  accuracyMeters: 12.5,
  approximate: true,
  createdAt: 1_767_000_000_000,
  updatedAt: 1_767_000_000_500,
  expiresAt: null,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: 1,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: 'user-1/p1.jpg',
  deleted: false,
};

describe('pin rows', () => {
  it('keeps where the photo went', () => {
    expect(pinToRow(pin).photo_path).toBe('user-1/p1.jpg');
    expect(rowToPin({ ...pinToRow(pin), photo_path: null }).photoPath).toBeNull();
  });

  it('comes back exactly as it went in', () => {
    expect(rowToPin(pinToRow(pin))).toEqual(pin);
  });

  it('stores yes/no fields as 1 and 0, the way SQLite keeps them', () => {
    const row = pinToRow({ ...pin, approximate: true, deleted: true });
    expect(row.approximate).toBe(1);
    expect(row.deleted).toBe(1);
  });

  it('keeps a missing accuracy as null, not 0', () => {
    expect(rowToPin(pinToRow({ ...pin, accuracyMeters: null })).accuracyMeters).toBeNull();
  });
});

describe('behavior log rows', () => {
  it('maps every field to its column', () => {
    const log: BehaviorLog = {
      id: 'b1',
      optionId: 'sniffed-hard',
      latitude: 43,
      longitude: -88,
      accuracyMeters: null,
      approximate: false,
      createdAt: 1,
      updatedAt: 2,
      deleted: false,
    };
    expect(behaviorLogToRow(log)).toEqual({
      id: 'b1',
      option_id: 'sniffed-hard',
      latitude: 43,
      longitude: -88,
      accuracy_m: null,
      approximate: 0,
      created_at: 1,
      updated_at: 2,
      deleted: 0,
    });
  });

  it('comes back exactly as it went in', () => {
    const log: BehaviorLog = {
      id: 'b2',
      optionId: 'reacted',
      latitude: 43.2,
      longitude: -88.1,
      accuracyMeters: 7,
      approximate: true,
      createdAt: 10,
      updatedAt: 20,
      deleted: true,
    };
    expect(rowToBehaviorLog(behaviorLogToRow(log))).toEqual(log);
  });
});
