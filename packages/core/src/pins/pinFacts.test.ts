import type { Pin } from './types';
import { pinFacts } from './pinFacts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2027, 0, 1, 12, 0).getTime();

const base = (over: Partial<Pin> = {}): Pin => ({
  id: 'p',
  categoryId: 'hazard',
  optionId: 'glass',
  latitude: 43,
  longitude: -88,
  accuracyMeters: 5,
  approximate: false,
  createdAt: new Date(2026, 11, 30, 16, 12).getTime(),
  updatedAt: NOW,
  expiresAt: NOW + 12 * DAY,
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

describe('pinFacts', () => {
  it('describes a live pin: what, when logged, when it fades, how exact', () => {
    const facts = pinFacts(base(), NOW, 100);
    expect(facts.title).toBe('Glass');
    expect(facts.subtitle).toBe('Hazard · logged by you');
    expect(facts.rows).toEqual([
      ['Logged', 'Dec 30, 4:12 pm'],
      ['Turns into a ghost', 'in 12 days'],
      ['Spot', 'exact (GPS)'],
    ]);
  });

  it('says "tomorrow" and "today" near the end, and marks approximate spots', () => {
    expect(pinFacts(base({ expiresAt: NOW + 20 * 60 * 60 * 1000 }), NOW, 100).rows[1]).toEqual(['Turns into a ghost', 'within a day']);
    expect(pinFacts(base({ approximate: true }), NOW, 100).rows[2]).toEqual(['Spot', 'approximate']);
  });

  it('describes a ghost with its strength', () => {
    const ghost = base({ state: 'ghost', ghostStrength: 2, categoryId: 'found', optionId: 'poop' });
    const facts = pinFacts(ghost, NOW, 100);
    expect(facts.title).toBe('Poop (faded)');
    expect(facts.subtitle).toBe('Found · something was here');
    expect(facts.rows).toContainEqual(['Strength', '2 of 3']);
    expect(facts.note).toBe('It disappears after 2 more walks past it with nothing logged. Log a behavior near it to bring it back.');
  });

  it('describes an aggressive animal: level, reach and next drop', () => {
    const dog = base({
      optionId: 'aggressive-animal',
      expiresAt: null,
      aggressionLevel: 5,
      lastReportAt: new Date(2026, 11, 29, 9, 0).getTime(),
      aggressionDecayFrom: new Date(2026, 11, 29, 9, 0).getTime(),
    });
    const facts = pinFacts(dog, NOW, 100);
    expect(facts.title).toBe('Aggressive animal');
    expect(facts.subtitle).toBe('Level 5 of 9 · red');
    expect(facts.rows).toEqual([
      ['Last counted report', 'Dec 29'],
      ['Alerts from', '200 ft (2× your dial)'],
      ['Next drop to 4.5', 'Jan 12'],
    ]);
    expect(facts.note).toBe('Drops 0.5 every 2 weeks with no reports. One report a day counts.');
  });

  it('says 1× for orange levels', () => {
    const dog = base({ optionId: 'aggressive-animal', expiresAt: null, aggressionLevel: 2, lastReportAt: NOW, aggressionDecayFrom: NOW });
    expect(pinFacts(dog, NOW, 150).rows[1]).toEqual(['Alerts from', '150 ft (your dial)']);
  });
});
