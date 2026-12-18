import React, { useEffect, useRef, useState } from 'react';
import { X, ArrowLeft, ArrowRight, CirclePlay, Pause, Play } from 'lucide-react';
import { createPortal } from 'react-dom';
import logo from './logo.png';

export const Wordmark = ({ className = '' }) => (
  <span className={`flex items-center gap-3 ${className}`}>
    <img src={logo} alt="" className="w-8 h-8 rounded-lg" />
    <span className="font-semibold text-[17px] tracking-[-0.01em] text-ink">ATLAS</span>
  </span>
);

// ---- Pause / play every looping animation (WCAG 2.2.2). Remembered per browser. ----
const MOTION_KEY = 'atlas.ui.motion';
try { if (localStorage.getItem(MOTION_KEY) === 'paused') document.documentElement.dataset.motion = 'paused'; } catch { /* storage blocked */ }
export const MotionToggle = () => {
  const [paused, setPaused] = useState(() => document.documentElement.dataset.motion === 'paused');
  const toggle = () => {
    const next = !paused;
    document.documentElement.dataset.motion = next ? 'paused' : '';
    try { localStorage.setItem(MOTION_KEY, next ? 'paused' : ''); } catch { /* storage blocked: lasts for this page */ }
    setPaused(next);
  };
  const label = paused ? 'Play animations' : 'Pause animations';
  return (
    <button type="button" onClick={toggle} aria-pressed={paused} aria-label={label} title={label} className="icon-btn">
      {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
    </button>
  );
};

// Clipboard API requires HTTPS. The local HTTP preview can still copy from a selection.
export async function copyText(text, parent = document.body) {
  if (navigator.clipboard) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
  }
  const field = document.createElement('textarea');
  field.readOnly = true;
  field.value = text;
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
  parent.appendChild(field);
  field.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { field.remove(); }
}

export const MobileActions = React.createContext(null);
export function usePhone() {
  const query = '(max-width: 767px)';
  const [phone, setPhone] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    const update = () => setPhone(mq.matches);
    mq?.addEventListener('change', update);
    return () => mq?.removeEventListener('change', update);
  }, []);
  return phone;
}

// ---- Toolbar: each tool's top bar, as in a desktop app. The title at the left, the tool's own controls (search,
// New chat) in the middle, the guide and a close X at the right; the calligraphy faint at its right end. ----
export const PageHeader = ({ title, tagline, onGuide, onClose, children }) => {
  const slot = React.useContext(MobileActions);
  if (slot) return <>
    <h1 className="sr-only">{title}</h1>
    {createPortal(<>
      {onGuide && <button type="button" aria-label="Watch the guide" onClick={onGuide} className="icon-btn"><CirclePlay className="w-5 h-5" /></button>}
      {onClose && <button type="button" aria-label="Close" onClick={onClose} className="icon-btn"><X className="w-5 h-5" /></button>}
    </>, slot)}
    {children && <div className="flex items-center gap-2">{children}</div>}
  </>;
  return (
  <header className="relative isolate shrink-0 flex flex-wrap items-center gap-x-6 gap-y-3 min-h-[48px]">
    <div className="min-w-0 flex items-baseline gap-3 anim-rise">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-ink whitespace-nowrap">{title}</h1>
      {tagline && <p className="hidden lg:block text-[15px] text-muted truncate">{tagline}</p>}
    </div>
    {children && <div className="flex-1 min-w-[220px] max-w-[560px] flex items-center gap-2 [&>.relative]:flex-1">{children}</div>}
    {(onGuide || onClose) && (
      <div className="ml-auto flex items-center gap-1">
        {onGuide && <button type="button" onClick={onGuide} className="btn-ghost px-3 text-[14px]"><CirclePlay className="w-4 h-4 text-signal" /><span className="max-sm:sr-only">Watch the guide</span></button>}
        {onClose && <button type="button" onClick={onClose} aria-label="Close" title="Close" className="icon-btn"><X className="w-5 h-5" /></button>}
      </div>
    )}
  </header>
  );
};

// ---- Demos: looping explainers of each tool, shared by the landing page and the guides (keyframes in index.css).
// Drawn on a 4px grid inside a 320×192 frame. ----
const d = (s) => ({ '--d': `${s}s` });
const Cursor = ({ style }) => (
  <svg viewBox="0 0 20 22" className="demo-cursor absolute left-0 top-0 w-5 h-5" style={style} aria-hidden="true">
    <path d="M2 2l15 8-7 1.6L6.8 19z" fill="rgb(var(--ink))" stroke="rgb(var(--paper))" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

// Tiles 88px wide with 12px gaps: centres at 60, 160 and 260px; the cursor sweeps 56 → 256px
const CalibrateDemo = () => (
  <div className="demo w-[320px] h-48 p-4">
    <div className="grid grid-cols-[repeat(3,88px)] gap-3">
      {[['مصطلح', 'term', -0.72], ['ضريبة', 'tax', 0.34], ['سحابة', 'cloud', 1.39], ['في', 'in'], ['كان', 'was'], ['يوم', 'day']].map(([w, g, delay]) => (
        <div key={w} className={`${delay !== undefined ? 'demo-cal-tile' : ''} h-[72px] rounded-md border border-line bg-surface flex flex-col items-center justify-center text-ink`} style={delay !== undefined ? d(delay) : undefined}>
          <span className="font-arabic text-[22px] leading-[1.6]">{w}</span>
          <span className="text-[12px] font-medium text-muted">{g}</span>
        </div>
      ))}
    </div>
    <Cursor style={{ '--x0': '56px', '--x1': '256px' }} />
  </div>
);

// 18 × 7 dots, 12px with 4px gaps. Known dots thin out by rank (deterministic, so the picture is stable).
const MINI = Array.from({ length: 18 * 7 }, (_, i) => ((i * 37) % 100) / 100 < 1.05 - i / 70);
const AtlasDemo = () => (
  <div className="demo w-[320px] h-48 p-4">
    <div className="grid grid-cols-[repeat(18,12px)] gap-1">
      {MINI.map((k, i) => <span key={i} className={`h-3 rounded-full ${k ? 'demo-cell' : ''}`} style={k ? { ...d(i * 0.008), background: 'var(--map-unknown)' } : { background: 'var(--map-unknown)' }} />)}
    </div>
    {/* the focus starts on an unknown dot (row 2, col 9) and hops to another (row 4, col 12) */}
    <span className="demo-focus absolute w-5 h-5 rounded-full border-2 border-signal" style={{ left: 156, top: 44, '--hx': '48px', '--hy': '32px' }} />
    <div className="demo-tip absolute pop px-3 py-1 text-center" style={{ left: 176, top: 104 }}>
      <span className="block font-arabic text-[22px] leading-[1.6] text-ink">مدينة</span>
      <span className="text-[12px] font-medium text-muted">city</span>
    </div>
  </div>
);

const FlashcardsDemo = () => (
  <div className="demo w-[320px] h-48 grid place-items-center" style={{ perspective: 900 }}>
    <div className="demo-card relative grid w-60 h-32">
      <div className="demo-front [grid-area:1/1] rounded-lg bg-surface border border-line grid place-items-center">
        <p className="font-arabic text-[22px] text-ink" dir="rtl" lang="ar">أشرب <span className="text-signal">القهوة</span> كل صباح</p>
      </div>
      <div className="demo-back [grid-area:1/1] rounded-lg bg-surface border border-line grid place-items-center content-center gap-1">
        <p className="font-arabic text-[22px] text-ink" dir="rtl" lang="ar">أشرب <span className="text-signal">القهوة</span> كل صباح</p>
        <p className="text-[14px] text-body">I drink coffee every morning</p>
      </div>
    </div>
    <span className="demo-stamp absolute top-5 right-8 px-2 py-0.5 border-2 border-ink text-ink text-[12px] font-medium">Knew it</span>
  </div>
);

const TutorDemo = () => (
  <div className="demo w-[320px] h-48 p-4 flex flex-col gap-3">
    <div className="demo-msg self-start relative bg-surface border border-line rounded-lg rounded-ss-none px-4 py-3" style={d(0)}>
      <p className="font-arabic text-[22px] text-ink" dir="rtl" lang="ar">ماذا <span className="demo-word relative text-miss">تأكل<span className="demo-tap absolute left-1/2 top-1/2 -ml-4 -mt-4 w-8 h-8 rounded-full border-2 border-signal" /></span> في الصباح؟</p>
    </div>
    <div className="demo-msg self-end bg-slab text-on-slab rounded-lg rounded-se-none px-4 py-2" style={d(0.9)}>
      <p className="text-[16px]">I usually eat bread</p>
    </div>
  </div>
);

const LibraryDemo = () => (
  <div className="demo w-[320px] h-48 p-4 flex flex-col justify-center gap-3">
    <div className="rounded-md border border-line bg-surface px-4 py-3" dir="rtl" lang="ar">
      <span className="demo-type inline-block align-bottom font-arabic text-[22px] text-ink">
        {['قرأت', 'الكتاب', 'في', 'المكتبة'].map((w, i) => <React.Fragment key={w}>{i > 0 && ' '}<span className="demo-under" style={d(i * 0.14)}>{w}</span></React.Fragment>)}
      </span>
    </div>
    <p className="text-[12px] font-medium text-muted">I read the book in the library</p>
  </div>
);

const DEMOS = { calibrate: CalibrateDemo, atlas: AtlasDemo, flashcards: FlashcardsDemo, tutor: TutorDemo, library: LibraryDemo };
export const Demo = ({ kind, className = '' }) => {
  const C = DEMOS[kind];
  return <div className={`grid place-items-center ${className}`} aria-hidden="true"><div><C /></div></div>;
};

// ---- Guides: a short walkthrough per tool. Opens by itself the first time, never takes focus. ----
const seenKey = (id) => `atlas.guide.${id}`;
export function useGuide(id) {
  const [open, setOpen] = useState(() => { try { return !window.matchMedia?.('(max-width: 767px)').matches && !localStorage.getItem(seenKey(id)); } catch { return false; } });
  const close = () => { setOpen(false); try { localStorage.setItem(seenKey(id), '1'); } catch { /* storage blocked: it just shows again */ } };
  return { open, show: () => setOpen(true), close };
}

// Keeps Tab inside an open dialog and gives focus back to where it was when the dialog closes
export function useFocusTrap(ref, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const before = document.activeElement;
    const onKey = (e) => {
      if (e.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])')];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('keydown', onKey, true); if (before && before.focus) before.focus({ preventScroll: true }); };
  }, [ref, active]);
}

// done: the last button, named for what you do next
export const GUIDES = {
  calibrate: { done: 'Start marking words', steps: [
    { demo: 'calibrate', title: 'Tap the words you don’t know', body: 'Each page shows 20 words. Tap or drag across the ones you don’t know. Everything you leave counts as known when you save.' },
    { title: 'Move through the ranges', body: 'The bar at the top splits the lexicon into frequency ranges. Open any range to check it again, or keep saving and ATLAS chooses the next page.',
      keys: [['Enter', 'Save and continue'], ['← →', 'Previous / next page']] },
  ] },
  atlas: { done: 'Open the map', steps: [
    { demo: 'atlas', title: 'Every dot is a word', body: 'Words are ranked by how often they appear in real life, most common at the top left. Filled dots are words you know.' },
    { title: 'Open a word, pick a sentence', body: 'Click or search a word to view it for instant i+1 sentences. Pick sentences to create flashcards.',
      keys: [['← → ↑ ↓', 'Walk the map'], ['Ctrl ← →', 'Next unknown word'], ['1 – 3', 'Choose a sentence'], ['Enter', 'Create flashcard']] },
    { title: 'Fill your deck in one go', body: 'Auto-create adds a sentence for each of the next most common words you don’t know. Use Edit to swap or drop any of them first.' },
  ] },
  flashcards: { done: 'Start reviewing', steps: [
    { demo: 'flashcards', title: 'Read, reveal, grade', body: 'Read the sentence, reveal its translation, then say whether you knew it. On a phone, swipe right if you did and left if you didn’t.' },
    { title: 'Mark the words you missed', body: 'After revealing, tap any word you didn’t know. ATLAS records it as missed, so it comes back sooner.',
      keys: [['Space', 'Reveal'], ['1 or ←', 'Missed'], ['2 or →', 'Correct']] },
  ] },
  tutor: { done: 'Start the conversation', steps: [
    { demo: 'tutor', title: 'A conversation at your level', body: 'The tutor writes in Modern Standard Arabic using words you know, plus one new word per message. Unknown words are highlighted; tap one to mark it known.' },
    { title: 'Keep what you read', body: 'Show the translation, copy a message, or save it as flashcards for its unknown words.' },
  ] },
  library: { done: 'Write a card', steps: [
    { demo: 'library', title: 'Write your own cards', body: 'Type or paste an Arabic sentence, add its translation and create the card. ATLAS links each word to its dictionary entry.' },
    { title: 'Check the analysis', body: 'Click any word to edit it, or use Analyze to add words ATLAS doesn’t know yet. Choose which word the card teaches with ← →.',
      keys: [['↑ ↓', 'Move through the table'], ['← →', 'Target word'], ['Enter', 'Save'], ['Delete', 'Delete card']] },
  ] },
};

export const Guide = ({ id, open, close }) => {
  const phone = usePhone();
  const { steps, done } = GUIDES[id];
  const [i, setI] = useState(0);
  const primary = useRef(null), box = useRef(null), touch = useRef(null);
  const [drag, setDrag] = useState(0);  // phones: the step follows a sideways swipe, then turns over past 50px
  useFocusTrap(box, open);
  useEffect(() => { if (open) setI(0); }, [open]);
  useEffect(() => { if (open) primary.current?.focus({ preventScroll: true }); }, [open, i]);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, close]);
  if (!open) return null;
  const step = steps[i], last = i === steps.length - 1;
  const swipe = {
    onTouchStart: (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, sideways: null }; },
    onTouchMove: (e) => {
      const t = touch.current; if (!t) return;
      const dx = e.touches[0].clientX - t.x, dy = e.touches[0].clientY - t.y;
      if (t.sideways === null && Math.hypot(dx, dy) > 8) t.sideways = Math.abs(dx) > Math.abs(dy);  // a scroll stays a scroll
      if (t.sideways) setDrag((i === 0 && dx > 0) || (last && dx < 0) ? dx / 4 : dx);  // resists past the ends
    },
    onTouchEnd: () => {
      const t = touch.current; touch.current = null;
      if (t?.sideways && Math.abs(drag) > 50) setI(k => Math.min(steps.length - 1, Math.max(0, k + (drag < 0 ? 1 : -1))));
      setDrag(0);
    },
  };
  return createPortal(
    // A centred dialog over the blurred page, rendered into <body> so no parent can hold it under the header. Keys pressed here stay here: the pages listen for Enter and arrows on the window.
    <div className="fixed inset-0 z-[60] grid place-items-center p-4 bg-overlay/40 backdrop-blur-md anim-fade"
         onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <section ref={box} role="dialog" aria-modal="true" aria-label="Guide" {...swipe} onTouchCancel={swipe.onTouchEnd} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}
               className="relative w-full max-w-[640px] max-h-[calc(100dvh-32px)] overflow-y-auto overflow-x-hidden touch-pan-y bg-paper rounded-lg shadow-pop anim-rise">
        <div className="absolute top-2 right-2 z-10 flex">
          <MotionToggle />
          <button type="button" onClick={close} aria-label="Close guide" title="Close" className="icon-btn"><X className="w-5 h-5" /></button>
        </div>
        <div key={i} className="anim-fade" style={{ transform: drag ? `translateX(${drag}px)` : undefined, transition: drag ? 'none' : 'transform .25s var(--ease)' }}>
          {step.demo || (step.keys && !phone) ? <div className="grid place-items-center min-h-[260px] sm:min-h-[340px] bg-raised/60 border-b border-line px-6 pt-14 pb-8">
            {step.demo
              ? <Demo kind={step.demo} className="[&>div]:max-[400px]:[zoom:.85] [&>div]:max-[360px]:[zoom:.72] [&>div]:sm:[zoom:1.6]" />
              : (
                <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-4 m-0 text-[18px]">
                  {step.keys.map(([k, v]) => <React.Fragment key={k}><dt className="text-right"><kbd className="tabular-nums text-[16px] px-3 py-1 rounded-md border border-line border-b-2 bg-surface text-ink">{k}</kbd></dt><dd className="m-0 text-body">{v}</dd></React.Fragment>)}
                </dl>
              )}
          </div> : <div className="h-14" aria-hidden="true" />}
          <div className="px-6 sm:px-8 pt-6">
            <h2 className="t-h3">{step.title}</h2>
            <p className="mt-3 text-[18px] leading-relaxed text-body max-w-[52ch]">{step.body}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 sm:px-8 py-6">
          <span className="flex gap-1 mr-auto max-sm:[&>i]:hidden" aria-hidden="true">{steps.map((_, k) => <i key={k} className={`h-1 transition-all duration-300 ${k === i ? 'w-6 bg-ink' : 'w-2 bg-line'}`} />)}</span>
          {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="btn-ghost"><ArrowLeft className="w-4 h-4" /><span className="max-sm:sr-only">Back</span></button>}
          <button ref={primary} type="button" onClick={() => (last ? close() : setI(i + 1))} className="btn-ink">{last ? (phone ? 'Done' : done) : <>Next<ArrowRight className="w-4 h-4" /></>}</button>
        </div>
      </section>
    </div>,
    document.body,
  );
};
