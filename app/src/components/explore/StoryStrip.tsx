// "The story" at the end of the Explore place card: the place's figures as a short slide deck (lib/explore/deck),
// shown as one sideways strip of small 16:9 slides. Pressing a slide (or Present) plays the deck inside the right
// panel, one tall page at a time, with the map still in view. Online only: ExploreView's place card loads this
// file lazily and the offline single file leaves it out, so it uses its own stylesheet (storyStrip.css) and no
// Tailwind classes (new utility classes would grow the offline file).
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
import './storyStrip.css';

const IDS = ['households', 'pop', 'med_hh_income', 'med_gross_rent', 'med_home_value', 'renter_share', 'rent_burden30_share', 'rent_burden50_share', 'owner_burden30_share', 'sfd_share', 'units_2_4_share', 'units_5_19_share', 'units_20plus_share'];
const TONE = { place: SERIES.place, city: SERIES.city, county: SERIES.county } as const;
const est = (e: Estimate | null | undefined) => (e && typeof e.est === 'number' && Number.isFinite(e.est) ? e.est : null);

/** One slide's face. `card` is the small 16:9 slide in the strip (it scales as one picture); `page` the tall story page. */
function SlideFace({ s, index, total, layout }: { s: Slide; index: number; total: number; layout: 'card' | 'page' }) {
  return (
    <div className={`vps-slide vps-${layout} vps-k-${s.kind}`}>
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
        {layout === 'card' && (
          <span>
            {index + 1} / {total}
          </span>
        )}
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
            <SlideFace s={s} index={at} total={total} layout="page" />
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

/** The strip and its player for one place in Explore. */
export default function StoryStrip({ level, geoid, name, unit, inside }: { level: Level; geoid: string; name: string; unit: Record<string, Estimate> | null; inside: number | null }) {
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
  const root = useRef<HTMLElement>(null);
  const reel = useRef<HTMLOListElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [view, setView] = useState({ first: 0, last: 0 });
  const [playing, setPlaying] = useState<number | null>(null);
  const host = playing != null ? root.current?.closest('[data-tour="summary"]') ?? null : null;
  const total = deck.length;

  const measure = () => {
    const el = reel.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    let first = -1, last = -1;
    [...el.children].forEach((item, i) => {
      const r = item.getBoundingClientRect();
      if (r.width > 0 && Math.min(r.right, box.right) - Math.max(r.left, box.left) >= r.width * 0.6) {
        if (first < 0) first = i;
        last = i;
      }
    });
    const next = first < 0 ? { first: 0, last: 0 } : { first, last };
    setView((v) => (v.first === next.first && v.last === next.last ? v : next));
  };
  useLayoutEffect(measure, [total]);
  const step = (d: number) => {
    const el = reel.current;
    const to = el?.children[Math.max(0, Math.min(total - 1, (d > 0 ? view.last : view.first) + d))] as HTMLElement | undefined;
    if (!el || !to) return;
    el.scrollTo({ left: to.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const open = (i: number, from: HTMLElement) => {
    opener.current = from;
    setPlaying(i);
  };
  const close = () => {
    setPlaying(null);
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: false }));
  };

  if (total < 2) return null;
  return (
    <section ref={root} className="vps" aria-labelledby={`vps-h-${geoid}`} data-testid="story-strip">
      <div className="vps-head">
        <div>
          <h3 id={`vps-h-${geoid}`}>The story</h3>
          <p>This place's figures as {total} slides. Press one to present from there.</p>
        </div>
        <button type="button" className="vps-present" onClick={(e) => open(0, e.currentTarget)} data-testid="story-present">
          <Play size={14} />
          Present
        </button>
      </div>
      <ol className="vps-reel" ref={reel} onScroll={() => requestAnimationFrame(measure)} aria-label="The slides of this place">
        {deck.map((s, i) => (
          <li key={s.kind} className="vps-item">
            <div className="vps-frame" aria-hidden="true">
              <SlideFace s={s} index={i} total={total} layout="card" />
              <span className="vps-play">
                <Play size={13} />
              </span>
            </div>
            <p className="vps-cap" aria-hidden="true">
              <b>{i + 1}</b>
              {s.tag}
            </p>
            <p className="vps-cap-t" aria-hidden="true">
              {s.title}
            </p>
            <button type="button" className="vps-hit" aria-label={`Present from slide ${i + 1} of ${total}: ${s.title}`} onClick={(e) => open(i, e.currentTarget)} data-testid="story-slide" />
          </li>
        ))}
      </ol>
      <div className="vps-nav">
        <button type="button" className="vps-arrow" onClick={() => step(-1)} disabled={view.first <= 0} aria-label="Earlier slides" title="Earlier slides">
          <ChevronLeft size={16} />
        </button>
        <div className="vps-bars" aria-hidden="true">
          {deck.map((s, i) => (
            <span key={s.kind} className={i >= view.first && i <= view.last ? 'is-in' : undefined} />
          ))}
        </div>
        <button type="button" className="vps-arrow" onClick={() => step(1)} disabled={view.last >= total - 1} aria-label="Later slides" title="Later slides">
          <ChevronRight size={16} />
        </button>
      </div>
      {playing != null && host && <Player deck={deck} start={playing} host={host} onClose={close} />}
    </section>
  );
}

