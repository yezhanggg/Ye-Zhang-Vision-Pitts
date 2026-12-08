import { describe, expect, it } from 'vitest';
import { compareWord, placeDeck, type DeckInput } from './deck';

const base: DeckInput = {
  name: 'Bloomfield',
  kind: 'Census tract',
  place: {
    households: 1840, med_hh_income: 52000, med_gross_rent: 1080, med_home_value: 210000, renter_share: 0.62,
    rent_burden30_share: 0.41, rent_burden50_share: 0.2, owner_burden30_share: 0.18,
    sfd_share: 0.31, units_2_4_share: 0.38, units_5_19_share: 0.2, units_20plus_share: 0.11,
  },
  city: { med_hh_income: 60000, med_gross_rent: 1100, med_home_value: 190000, renter_share: 0.52, rent_burden30_share: 0.45, rent_burden50_share: 0.24, owner_burden30_share: 0.2, sfd_share: 0.42, units_2_4_share: 0.2, units_5_19_share: 0.14, units_20plus_share: 0.2 },
  county: { renter_share: 0.35 },
  income: { from: { year: 2014, value: 40000 }, to: { year: 2024, value: 52000 }, pct: 0.3, diff: 12000 },
  rent: { from: { year: 2014, value: 750 }, to: { year: 2024, value: 1080 }, pct: 0.44, diff: 330 },
  cityIncome: { from: { year: 2014, value: 40000 }, to: { year: 2024, value: 60000 }, pct: 0.5, diff: 20000 },
  cityRent: null,
  inside: 1,
};

describe('placeDeck', () => {
  it('builds the six slides in order, from the place card figures', () => {
    const deck = placeDeck(base);
    expect(deck.map((s) => s.kind)).toEqual(['summary', 'renters', 'burden', 'change', 'buildings', 'limits']);
    expect(deck[0].title).toBe('Bloomfield at a glance');
    expect(deck[0].kicker).toBe('Census tract · Bloomfield');
    expect(deck[0].big).toEqual({ text: '1,840', label: 'households' });
    expect(deck[0].stats[0]).toEqual({ label: 'Median household income', text: '$52,000', vs: 'City $60,000' });
    expect(deck[0].lines[0]).toBe("Median household income is $52,000, lower than the city's $60,000.");
    expect(deck[1].title).toBe('62% of households rent');
    expect(deck[1].groups[0].bars.map((b) => b.text)).toEqual(['62%', '52%', '35%']);
    expect(deck[2].title).toBe('41% of renters pay 30% or more of their income on housing');
    expect(deck[3].title).toBe('Rent rose faster than income, 2014–2024');
    expect(deck[3].trends.map((t) => t.text)).toEqual(['$40,000 → $52,000 (+30%)', '$750 → $1,080 (+44%)']);
    expect(deck[3].trends.map((t) => t.city)).toEqual([0.5, null]);
    expect(deck[4].title).toBe('Buildings with 2–4 units hold 38% of homes');
    expect(deck[4].stacks.map((r) => r.label)).toEqual(['This place', 'City']);
  });

  it('leaves out a slide whose main figure is missing, and always keeps the limits', () => {
    const deck = placeDeck({ ...base, place: { households: 900 }, income: null, rent: null });
    expect(deck.map((s) => s.kind)).toEqual(['summary', 'limits']);
    expect(placeDeck({ ...base, place: {}, income: null, rent: null }).map((s) => s.kind)).toEqual(['limits']);
  });

  it('adds the rest of the units as Other, never as the largest kind', () => {
    const deck = placeDeck({ ...base, place: { ...base.place, sfd_share: 0.5, units_2_4_share: 0.1, units_5_19_share: 0.05, units_20plus_share: 0.05 } });
    const b = deck.find((s) => s.kind === 'buildings')!;
    expect(b.title).toBe('Single-family homes are 50% of all homes');
    expect(b.stacks[0].parts.at(-1)!.label).toBe('Other');
    expect(b.stacks[0].parts.at(-1)!.value).toBeCloseTo(0.3);
  });

  it('says when a place crosses the city line', () => {
    const limits = (inside: number | null) => placeDeck({ ...base, inside }).at(-1)!.lines;
    expect(limits(0.4).some((l) => l.includes('about 40% of this place is inside Pittsburgh'))).toBe(true);
    expect(limits(1).some((l) => l.includes('inside Pittsburgh'))).toBe(false);
    expect(limits(null).some((l) => l.includes('inside Pittsburgh'))).toBe(false);
  });
});

describe('compareWord', () => {
  it('uses a 2% band for "about the same"', () => {
    expect(compareWord(101, 100)).toBe('about the same as');
    expect(compareWord(110, 100)).toBe('higher than');
    expect(compareWord(90, 100)).toBe('lower than');
  });
});
