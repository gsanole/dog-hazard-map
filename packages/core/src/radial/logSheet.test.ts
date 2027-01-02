import { LOG_SHEET_CATEGORIES } from './logSheet';

describe('the Log here list', () => {
  it('puts Hazard first, then Found and Dog behavior, with Social greyed out', () => {
    expect(LOG_SHEET_CATEGORIES.map((c) => [c.id, c.enabled])).toEqual([
      ['hazard', true],
      ['found', true],
      ['behavior', true],
      ['social', false],
    ]);
  });

  it('says in a line what each one holds', () => {
    expect(LOG_SHEET_CATEGORIES.map((c) => c.hint)).toEqual([
      'Glass, aggressive animal, chemicals…',
      'Poop, dead animal, wildlife, food scraps',
      'What your dog did · private to you',
      'Coming later',
    ]);
  });

  it('keeps the same options as the hold-and-drag menu', () => {
    expect(LOG_SHEET_CATEGORIES[0].options.map((o) => o.label)).toEqual([
      'Glass',
      'Aggressive or dangerous animal',
      'Unknown substance',
      'Chemicals or road salt',
    ]);
  });
});
