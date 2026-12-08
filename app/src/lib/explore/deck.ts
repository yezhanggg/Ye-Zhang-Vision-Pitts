// The story of one place: a short slide deck built from the same figures the Explore place card shows
// (ACS 2020–2024 values, the city and county references, the 2014–2024 history). It describes; nothing is
// scored here, and no number is made that the place card does not already show. Online only: the offline
// single file never imports this module (components/explore/StoryStrip is a lazy chunk).
import { fmtValue } from './bins';
import type { Change } from './summary';

export type Tone = 'place' | 'city' | 'county';
export type SlideKind = 'summary' | 'renters' | 'burden' | 'change' | 'buildings' | 'limits';

export interface DeckBar { label: string; value: number | null; text: string; tone: Tone }
export interface DeckGroup { label: string; bars: DeckBar[] }
export interface DeckStack { label: string; parts: { label: string; value: number }[] }
export interface DeckTrend { label: string; text: string; pct: number | null; city: number | null }
export interface DeckStat { label: string; text: string; vs: string | null }

export interface Slide {
  kind: SlideKind;
  /** The short name in the strip, over the title. */
  tag: string;
  kicker: string;
  title: string;
  big: { text: string; label: string } | null;
  stats: DeckStat[];
  groups: DeckGroup[];
  stacks: DeckStack[];
  trends: DeckTrend[];
  lines: string[];
  source: string;
}

/** What the deck reads: values for this place, the city and the county, and the 2014–2024 changes. */
export interface DeckInput {
  name: string;
  /** "Census tract", "ZIP code", … */
  kind: string;
  place: Record<string, number | null | undefined>;
  city: Record<string, number | null | undefined>;
  county: Record<string, number | null | undefined>;
  income: Change | null;
  rent: Change | null;
  cityIncome: Change | null;
  cityRent: Change | null;
  /** Share of the place inside Pittsburgh, when it crosses the city line. */
  inside: number | null;
}

const ACS = 'ACS 2020–2024 5-year estimates';
const HIST = 'ACS 5-year estimates, 2014–2024';
const STRUCTURE = [
  ['sfd_share', 'Single-family'],
  ['units_2_4_share', '2–4 units'],
  ['units_5_19_share', '5–19 units'],
  ['units_20plus_share', '20+ units'],
] as const;
const BURDEN = [
  ['rent_burden30_share', 'Renters paying 30%+ of income'],
  ['rent_burden50_share', 'Renters paying 50%+'],
  ['owner_burden30_share', 'Owners paying 30%+'],
] as const;

const num = (v: number | null | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** "higher than", "lower than" or "about the same as" (within 2%), as the place card words it. */
export function compareWord(a: number, b: number): string {
  const rel = b === 0 ? (a > 0 ? 1 : 0) : (a - b) / Math.abs(b);
  return rel > 0.02 ? 'higher than' : rel < -0.02 ? 'lower than' : 'about the same as';
}

const signed = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(Math.round(p * 100))}%`;

function slide(kind: SlideKind, tag: string, kicker: string, title: string, rest: Partial<Slide>): Slide {
  return { kind, tag, kicker, title, big: null, stats: [], groups: [], stacks: [], trends: [], lines: [], source: ACS, ...rest };
}

/** The deck for one place, in order; a slide whose main figure is missing is left out (the limits always stay). */
export function placeDeck(d: DeckInput): Slide[] {
  const P = (id: string) => num(d.place[id]);
  const C = (id: string) => num(d.city[id]);
  const K = (id: string) => num(d.county[id]);
  const kicker = `${d.kind} · ${d.name}`;
  const out: Slide[] = [];

  // 1. At a glance
  const hh = P('households') ?? P('pop');
  if (hh != null) {
    const stats: DeckStat[] = [
      ['med_hh_income', 'Median household income', 'usd'],
      ['med_gross_rent', 'Median gross rent', 'usd'],
      ['med_home_value', 'Median home value', 'usd'],
    ].flatMap(([id, label, unit]) => {
      const v = P(id);
      if (v == null) return [];
      const c = C(id);
      return [{ label, text: fmtValue(v, unit as 'usd'), vs: c == null ? null : `City ${fmtValue(c, unit as 'usd')}` }];
    });
    const inc = P('med_hh_income'), cInc = C('med_hh_income');
    out.push(
      slide('summary', 'At a glance', kicker, `${d.name} at a glance`, {
        big: { text: fmtValue(hh, 'count'), label: P('households') != null ? 'households' : 'people' },
        stats,
        lines: inc != null && cInc != null ? [`Median household income is ${fmtValue(inc, 'usd')}, ${compareWord(inc, cInc)} the city's ${fmtValue(cInc, 'usd')}.`] : [],
      }),
    );
  }

  // 2. Renters
  const r = P('renter_share');
  if (r != null) {
    const c = C('renter_share'), k = K('renter_share');
    out.push(
      slide('renters', 'Renters', kicker, `${pct(r)} of households rent`, {
        big: { text: pct(r), label: 'of households rent' },
        groups: [{ label: 'Renter households', bars: [
          { label: 'This place', value: r, text: pct(r), tone: 'place' },
          { label: 'City', value: c, text: c == null ? '—' : pct(c), tone: 'city' },
          { label: 'County', value: k, text: k == null ? '—' : pct(k), tone: 'county' },
        ] }],
        lines: c != null ? [`That is ${compareWord(r, c)} the city, where ${pct(c)} of households rent.`] : [],
      }),
    );
  }

  // 3. Cost burden
  const b30 = P('rent_burden30_share');
  if (b30 != null) {
    out.push(
      slide('burden', 'Cost burden', kicker, `${pct(b30)} of renters pay 30% or more of their income on housing`, {
        groups: BURDEN.map(([id, label]) => {
          const v = P(id), c = C(id);
          return { label, bars: [
            { label: 'This place', value: v, text: v == null ? '—' : pct(v), tone: 'place' as Tone },
            { label: 'City', value: c, text: c == null ? '—' : pct(c), tone: 'city' as Tone },
          ] };
        }),
        lines: ['Households paying more than the share of income shown on rent or owner costs.'],
      }),
    );
  }

  // 4. Change over ten years
  const trends: DeckTrend[] = [];
  for (const [ch, city, label] of [[d.income, d.cityIncome, 'Median household income'], [d.rent, d.cityRent, 'Median gross rent']] as const) {
    if (!ch) continue;
    trends.push({ label, text: `${fmtValue(ch.from.value, 'usd')} → ${fmtValue(ch.to.value, 'usd')}`, pct: ch.pct, city: city?.pct ?? null });
  }
  if (trends.length) {
    const span = d.income ?? d.rent;
    const from = span!.from.year, to = span!.to.year;
    const inc = d.income?.pct, rent = d.rent?.pct;
    const lead = inc != null && rent != null
      ? rent > inc ? 'Rent rose faster than income' : rent < inc ? 'Income rose faster than rent' : 'Rent and income moved together'
      : `Income and rent, ${from}–${to}`;
    out.push(
      slide('change', 'Ten years', kicker, `${lead}, ${from}–${to}`, {
        trends: trends.map((t) => ({ ...t, text: `${t.text}${t.pct != null ? ` (${signed(t.pct)})` : ''}` })),
        lines: ['Dollars as published for each survey, not adjusted for inflation. Each point covers five years.'],
        source: HIST,
      }),
    );
  }

  // 5. The buildings
  // The rest of the units (mobile homes, boats, vans) is "Other", as on the place card.
  const shares = (f: (id: string) => number | null) => {
    const got = STRUCTURE.flatMap(([id, label]): { label: string; value: number }[] => {
      const v = f(id);
      return v == null ? [] : [{ label, value: v }];
    });
    const rest = 1 - got.reduce((t, p) => t + p.value, 0);
    return got.length && rest > 0.005 ? [...got, { label: 'Other', value: rest }] : got;
  };
  const parts = shares(P);
  if (parts.filter((p) => p.label !== 'Other').length >= 2) {
    const top = parts.filter((p) => p.label !== 'Other').sort((a, b) => b.value - a.value)[0];
    const cityParts = shares(C);
    out.push(
      slide('buildings', 'Buildings', kicker, top.label === 'Single-family' ? `Single-family homes are ${pct(top.value)} of all homes` : `Buildings with ${top.label} hold ${pct(top.value)} of homes`, {
        stacks: [{ label: 'This place', parts }, ...(cityParts.length ? [{ label: 'City', parts: cityParts }] : [])],
        lines: ['Share of all housing units by the number of units in the building.'],
      }),
    );
  }

  // 6. Limits
  out.push(
    slide('limits', 'Limits', kicker, 'What these figures cannot tell you', {
      lines: [
        'They are survey estimates with margins of error; small places carry wide ones.',
        'Each figure covers five years (2020–2024), not one year.',
        'They describe the place; they do not score it or say what to build. Analysis > Place does that.',
        ...(d.inside != null && d.inside < 0.995 ? [`Only about ${Math.max(1, Math.round(d.inside * 100))}% of this place is inside Pittsburgh.`] : []),
        'They say nothing about single streets, lots or households.',
      ],
    }),
  );
  return out;
}
