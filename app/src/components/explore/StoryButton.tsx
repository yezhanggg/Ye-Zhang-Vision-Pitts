// "Story" beside Export in the Explore place card: the place's figures as a short slide deck (lib/explore/deck),
// played inside the right panel one tall page at a time, with the map still in view. Online only: the place card
// loads this file lazily and the offline single file leaves it out, so its own styles live in story.css (no new
// Tailwind classes; the button reuses the Export button's classes, which are already in the stylesheet).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import type { Level } from '../../lib/store';
import { LEVEL_LABEL, referenceSeries, reference } from '../../lib/explore/catalog';
import { useSeries } from '../../lib/explore/remote';
import { change } from '../../lib/explore/summary';
import { placeDeck, type Slide } from '../../lib/explore/deck';
import type { Estimate } from '../../lib/explore/types';
import { PARTS, SERIES } from '../charts';
import './story.css';

const IDS = ['households', 'pop', 'med_hh_income', 'med_gross_rent', 'med_home_value', 'renter_share', 'rent_burden30_share', 'rent_burden50_share', 'owner_burden30_share', 'sfd_share', 'units_2_4_share', 'units_5_19_share', 'units_20plus_share'];
const TONE = { place: SERIES.place, city: SERIES.city, county: SERIES.county } as const;
const est = (e: Estimate | null | undefined) => (e && typeof e.est === 'number' && Number.isFinite(e.est) ? e.est : null);

/** One slide's face. `card` is the small 16:9 slide in the strip (it scales as one picture); `page` the tall story page. */
function SlideFace({ s }: { s: Slide }) {
  return (
    <div className={`vps-slide vps-page vps-k-${s.kind}`}>
      <p className="vps-kicker">{s.kicker}</p>
      <h3 className="vps-title">{s.title}</h3>
      <div className="vps-body">
        {s.big && (
          <div className="vps-big">
            <span className="vps-big-n">{s.big.text}</span>
            <span className="vps-big-l">{s.big.label}</span>
          </div>
        )}
        {s.stats.length > 0 && (
          <dl className="vps-stats">
            {s.stats.map((t) => (
              <div key={t.label}>
                <dt>{t.label}</dt>
                <dd>
                  {t.text}
                  {t.vs && <small>{t.vs}</small>}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {s.groups.map((g) => (
          <div key={g.label} className="vps-group">
            {s.groups.length > 1 && <p className="vps-glabel">{g.label}</p>}
            {g.bars.map((b) => (
              <div key={b.label} className="vps-bar">
                <span className="vps-bar-l">{b.label}</span>
                <span className="vps-track">
                  <span style={{ width: `${Math.max(0, Math.min(1, b.value ?? 0)) * 100}%`, background: TONE[b.tone] }} />
                </span>
                <span className="vps-bar-v">{b.text}</span>
              </div>
            ))}
          </div>
        ))}
        {s.stacks.map((row) => (
          <div key={row.label} className="vps-stack">
            <span className="vps-bar-l">{row.label}</span>
            <span className="vps-stack-bar">
              {row.parts.map((p, i) => (
                <span key={p.label} title={`${p.label} ${Math.round(p.value * 100)}%`} style={{ flexGrow: p.value, background: p.label === 'Other' ? PARTS[5] : PARTS[i] }} />
              ))}
            </span>
          </div>
        ))}
        {s.stacks.length > 0 && (
          <p className="vps-keys">
            {s.stacks[0].parts.map((p, i) => (
              <span key={p.label}>
                <i style={{ background: p.label === 'Other' ? PARTS[5] : PARTS[i] }} />
                {p.label} {Math.round(p.value * 100)}%
              </span>
            ))}
          </p>
        )}
        {s.trends.map((t) => (
          <div key={t.label} className="vps-trend">
            <span className="vps-trend-l">{t.label}</span>
            <span className="vps-trend-v">{t.text}</span>
            {t.city != null && <span className="vps-trend-c">City {t.city > 0 ? '+' : t.city < 0 ? '−' : ''}{Math.abs(Math.round(t.city * 100))}%</span>}
          </div>
        ))}
        {s.kind === 'limits' ? (
          <ul className="vps-list">
            {s.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : (
          s.lines.map((l) => (
            <p key={l} className="vps-line">
              {l}
            </p>
          ))
        )}
      </div>
      <p className="vps-foot">
        <span>{s.source}</span>
      </p>
    </div>
  );
}

/** The story player: the deck in the right panel, a tall page at a time. Esc or × closes it. */
function Player({ deck, start, host, onClose }: { deck: Slide[]; start: number; host: Element; onClose: () => void }) {
  const [at, setAt] = useState(start);
  const [dir, setDir] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const total = deck.length;
  const go = (step: number) =>
    setAt((p) => {
      const n = Math.max(0, Math.min(total - 1, p + step));
      if (n !== p) setDir(step);
      return n;
    });
  useLayoutEffect(() => box.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const inside = !e.target || e.target === document.body || box.current?.contains(e.target as Node);
      if (!inside) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || (e.key === ' ' && !(e.target as HTMLElement)?.closest?.('button'))) go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  const onPage = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('a, button')) return;
    const r = e.currentTarget.getBoundingClientRect();
    go(e.clientX - r.left < r.width / 2 ? -1 : 1);
  };
  const s = deck[at];
  return createPortal(
    <div ref={box} className="vps-player" tabIndex={-1} role="region" aria-label={`The story: ${s.kicker}`} data-testid="story-player">
      <div className="vps-progress" aria-hidden="true">
        {deck.map((_, i) => (
          <span key={i} className={i <= at ? 'is-on' : undefined} />
        ))}
      </div>
      <div className="vps-player-top">
        <span aria-live="polite" data-testid="story-count">
          Page {at + 1} of {total}
        </span>
        <button type="button" className="vps-icon" onClick={onClose} aria-label="Close the story (Esc)" title="Close the story (Esc)">
          <X size={18} />
        </button>
      </div>
      <div className="vps-player-page" onClick={onPage}>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div
            key={at}
            custom={dir}
            initial={still ? false : { opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={still ? undefined : { opacity: 0, x: dir * -12, transition: { duration: 0.12 } }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <SlideFace s={s} />
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="vps-player-nav">
        <button type="button" className="vps-step" onClick={() => go(-1)} disabled={at === 0} data-testid="story-back">
          <ChevronLeft size={16} />
          Back
        </button>
        <button type="button" className="vps-step" onClick={() => (at === total - 1 ? onClose() : go(1))} data-testid="story-next">
          {at === total - 1 ? 'Done' : 'Next'}
          {at < total - 1 && <ChevronRight size={16} />}
        </button>
      </div>
    </div>,
    host,
  );
}

/** The Story button and its player for one place in Explore. */
export default function StoryButton({ level, geoid, name, unit, inside }: { level: Level; geoid: string; name: string; unit: Record<string, Estimate> | null; inside: number | null }) {
  const incomeS = useSeries(level, geoid, 'med_hh_income');
  const rentS = useSeries(level, geoid, 'med_gross_rent');
  const deck = useMemo(() => {
    const pick = (f: (id: string) => Estimate | null | undefined) => Object.fromEntries(IDS.map((id) => [id, est(f(id))]));
    return placeDeck({
      name,
      kind: LEVEL_LABEL[level].one,
      place: pick((id) => unit?.[id]),
      city: pick((id) => reference(id).city),
      county: pick((id) => reference(id).county),
      income: change(incomeS),
      rent: change(rentS),
      cityIncome: change(referenceSeries('med_hh_income').city),
      cityRent: change(referenceSeries('med_gross_rent').city),
      inside,
    });
  }, [level, name, unit, incomeS, rentS, inside]);
  const btn = useRef<HTMLButtonElement>(null);
  const [playing, setPlaying] = useState(false);
  const host = playing ? btn.current?.closest('[data-tour="summary"]') ?? null : null;
  const close = () => {
    setPlaying(false);
    requestAnimationFrame(() => btn.current?.focus({ preventScroll: true }));
  };
  if (deck.length < 2) return null;
  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={() => setPlaying(true)}
        title={`Present this place as ${deck.length} slides`}
        data-testid="story-button"
        className="inline-flex items-center gap-1.5 rounded-lg bg-white font-semibold text-slate-700 ring-1 ring-stone-300 transition hover:text-slate-900 hover:ring-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 px-2 py-1 text-caption"
      >
        <Play aria-hidden className="h-3.5 w-3.5" strokeWidth={2.2} />
        Story
      </button>
      {playing && host && <Player deck={deck} start={0} host={host} onClose={close} />}
    </>
  );
}
