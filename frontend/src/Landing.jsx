import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Plus, Check, X, Search, Eye, FileText, MessageSquare, Puzzle } from 'lucide-react';
import AppearanceControl from './AppearanceControl';
import { Demo, Wordmark, MotionToggle } from './ui';

// "Biro and ink" landing page (DESIGN.md).
const fmt = (n) => n.toLocaleString('en-US');
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// The 2,112 most common lemmas in rank order, [Arabic, first gloss]; loaded after first paint
const useLexicon = () => {
  const [words, setWords] = useState(null);
  useEffect(() => { import('./landingLexicon.json').then(m => setWords(m.default)); }, []);
  return words;
};

// One section per screen (taste-skill layout-v4): h = 1 or 2 screens, the h2 first, 120px from the top (96 on a phone)
const Section = ({ id, h = 1, className = '', children, ...rest }) => (
  <section id={id} className={`relative scroll-mt-16 pt-24 pb-16 md:pt-[120px] md:pb-24 ${className}`} style={{ minHeight: `${h * 100}svh` }} {...rest}>
    <div className="wrap relative z-[1]">{children}</div>
  </section>
);

// An app window: the product shown as live HTML (taste-skill app-frame)
const Window = ({ title, children, className = '' }) => (
  <div className={`rounded-xl bg-paper shadow-window overflow-hidden ${className}`}>
    <div className="flex items-center gap-3 h-11 px-4 border-b border-line">
      <span className="flex gap-1.5" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} className="w-2.5 h-2.5 rounded-full bg-ink/[.12]" />)}</span>
      <span className="text-[13px] font-medium text-body">{title}</span>
    </div>
    {children}
  </div>
);

// ---- Hero art: the Atlas window on the calligraphy, a flashcard over its corner ----
const MAP_COLS = 26, MAP_ROWS = 18;
const MAP = Array.from({ length: MAP_COLS * MAP_ROWS }, (_, i) => ((i * 37) % 100) / 100 < 1.1 - i / 260);
const FOCUS = MAP.findIndex((k, i) => i >= 3 * MAP_COLS + 14 && !k);   // an unknown dot near the edge of what this learner knows
const HeroArt = ({ words }) => {
  const [replay, setReplay] = useState(0);
  return (
    <div className="relative enter-window sm:pb-20" onMouseEnter={() => setReplay(r => r + 1)}>
      {/* the whole window, on the calligraphy that runs behind the hero */}
      <Window title="Atlas" className="relative">
        <div className="flex">
          <div className="flex-1 p-5 min-w-0">
            <div className="flex items-center gap-2 h-9 px-3 rounded-md bg-surface text-[13px] text-muted max-w-[260px]"><Search className="w-3.5 h-3.5" />Search words</div>
            <div className="grid gap-[5px] mt-5" style={{ gridTemplateColumns: `repeat(${MAP_COLS}, minmax(0, 1fr))` }} aria-hidden="true">
              {MAP.map((k, i) => (
                <i key={i} className={`aspect-square rounded-full ${i === FOCUS ? 'ring-2 ring-signal ring-offset-2 ring-offset-paper' : ''}`}
                   style={{ background: k ? 'var(--map-known)' : 'var(--map-unknown)' }} />
              ))}
            </div>
          </div>
          {/* the open word: your next word, and a comprehensible sentence for it, one click from a card */}
          <div className="hidden sm:flex flex-col w-[42%] max-w-[280px] border-l border-line p-5">
            <p className="text-[13px] text-muted">Next word</p>
            <p className="font-ruqaa text-[40px] leading-[1.5] text-ink text-right" dir="rtl" lang="ar">مدينة</p>
            <p className="text-[14px] text-body">city</p>
            <div className="mt-4 rounded-lg bg-surface p-3">
              <p className="font-arabic text-[18px] leading-[1.8] text-ink" dir="rtl" lang="ar">أسكن في <span className="text-miss">مدينة</span> كبيرة</p>
              <p className="text-[13px] text-muted">I live in a big city</p>
            </div>
            <span className="mt-3 grid place-items-center h-9 rounded-md bg-signal text-on-signal text-[13px] font-medium">Add card</span>
          </div>
        </div>
      </Window>
      {/* the result card: shows finished, holds, then its three lines arrive again; replays when the pointer enters */}
      <div key={replay} className="loop absolute -left-8 bottom-0 w-[300px] rounded-lg bg-paper shadow-pop p-4 max-sm:hidden" aria-hidden="true">
        <p className="loop-a font-arabic text-[22px] leading-[1.7] text-ink" dir="rtl" lang="ar">أشرب <span className="text-signal">القهوة</span> كل صباح</p>
        <p className="loop-b text-[14px] text-body">I drink coffee every morning</p>
        <p className="loop-c mt-3 flex items-center gap-2 text-[13px]">
          <span className="chip bg-ink text-paper"><Check className="w-3 h-3" />Knew it</span>
          <span className="font-mono text-muted">next in 6 days</span>
        </p>
      </div>
    </div>
  );
};

// ---- The review window (app-frame): today's queue beside the open card ----
// Each card is a sentence: [before, target word, after, its gloss, the English]
const QUEUE = [
  ['أشرب الشاي', 'قبل', 'النوم', 'before', 'I drink tea before sleeping'],
  ['افتح', 'الباب', 'من فضلك', 'door', 'Open the door, please'],
  ['', 'الناس', 'في السوق كثيرون', 'people', 'There are many people in the market'],
  ['سافرت إلى مصر', 'الشهر', 'الماضي', 'month', 'I travelled to Egypt last month'],
  ['أريد كوب', 'ماء', '', 'water', 'I want a glass of water'],
  ['', 'بيتي', 'قريب من المدرسة', 'house', 'My house is near the school'],
  ['هذا', 'الكتاب', 'جديد', 'book', 'This book is new'],
];
const ReviewWindow = () => {
  const [open, setOpen] = useState(1);
  const [shown, setShown] = useState(false);
  const pick = (i) => { setOpen(i); setShown(false); };
  const cur = QUEUE[open];
  return (
    <Window title="Flashcards · today" className="mt-10 md:mt-12">
      <div className="grid md:grid-cols-[280px_minmax(0,1fr)] min-h-[420px]">
        <ul className="hidden md:block border-r border-line p-2 m-0 list-none">
          {QUEUE.map((card, i) => {
            const wd = [card[1], card[3]];
            return (
              <li key={card[4]}>
                <button onClick={() => pick(i)} aria-current={i === open || undefined}
                        className={`w-full grid grid-cols-[24px_1fr_auto] items-center gap-2 min-h-[48px] px-3 rounded-md text-left transition-colors ${i === open ? 'bg-signal/[.08]' : 'hover:bg-ink/[.04]'}`}>
                  <span className="font-mono text-[12px] text-muted">{i + 1}</span>
                  <span className="text-[14px] text-body truncate">{wd[1]}</span>
                  <span className="font-arabic text-[20px] text-ink" dir="rtl" lang="ar">{wd[0]}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="p-6 md:p-10 flex flex-col">
          <div className="flex items-center justify-between text-[13px] text-muted">
            <span className="font-mono">Card {open + 1} of {QUEUE.length}</span>
            <span className="h-1 w-40 rounded-full bg-ink/[.08] overflow-hidden"><span className="block h-full bg-signal rounded-full transition-[width] duration-300" style={{ width: `${(100 * open) / QUEUE.length}%` }} /></span>
          </div>
          <div className="flex-1 grid place-items-center text-center py-8">
            <div>
              <p className="font-arabic text-[32px] md:text-[44px] leading-[1.8] text-ink" dir="rtl" lang="ar">{cur[0]} <span className="text-signal">{cur[1]}</span> {cur[2]}</p>
              <p className={`mt-2 text-[18px] text-body transition-opacity duration-300 ${shown ? 'opacity-100' : 'opacity-0'}`} aria-hidden={!shown}>{cur[4]}</p>
            </div>
          </div>
          <div className="flex justify-center gap-2">
            {!shown
              ? <button onClick={() => setShown(true)} className="btn-ink min-w-[160px]"><Eye className="w-4 h-4" />Reveal</button>
              : <>
                <button onClick={() => pick((open + 1) % QUEUE.length)} className="btn-line flex-1 max-w-[160px]"><X className="w-4 h-4" />Missed</button>
                <button onClick={() => pick((open + 1) % QUEUE.length)} className="btn-primary flex-1 max-w-[160px]"><Check className="w-4 h-4" />Correct</button>
              </>}
          </div>
        </div>
      </div>
    </Window>
  );
};

// ---- pinned-chapters (taste-skill moment, ported): the stage holds for a screen of scroll, the steps open in turn ----
const CHAPTERS = [
  ['calibrate', 'Find your level', <>The calibration maps your vocabulary level with <b className="font-semibold text-ink">precision</b>.</>],
  ['atlas', 'Learn from comprehensible sentences', 'Each new word arrives in a sentence you can already read.'],
  ['tutor', 'Talk to an i+1 tutor', 'Chat in English and get responses in Arabic, just above your level.'],
];
const usePinned = (ref, n) => {
  const [live, setLive] = useState(false), [step, setStep] = useState(0);
  useEffect(() => {
    const fits = () => !reduced() && window.matchMedia('(min-width: 1024px)').matches && window.innerHeight >= 640;
    const onScroll = () => {
      const r = ref.current.getBoundingClientRect(), span = r.height - window.innerHeight;
      const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
      setStep(Math.min(n - 1, Math.floor(p * n)));
    };
    const sync = () => { const f = fits(); setLive(f); if (f) onScroll(); };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', sync);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', sync); };
  }, [ref, n]);
  return [live, step];
};
const Chapters = () => {
  const ref = useRef(null);
  const [live, step] = usePinned(ref, CHAPTERS.length);
  const plate = (kind) => (
    <div className={`relative rounded-xl overflow-hidden lit-ground grid place-items-center w-full ${live ? 'aspect-[4/3]' : 'max-w-[640px] py-8 sm:py-10'}`}>
      <div className="callig inset-0" aria-hidden="true" />
      <div className="relative rounded-xl bg-paper shadow-window p-2 sm:p-4"><Demo kind={kind} className="[&>div]:max-[400px]:[zoom:.85] [&>div]:sm:[zoom:1.15] [&>div]:xl:[zoom:1.3]" /></div>
    </div>
  );
  return (
    <section id="how" ref={ref} className={`pc relative scroll-mt-16 ${live ? 'is-live' : 'pt-24 pb-16 md:pt-[120px] md:pb-24'}`} style={live ? undefined : { minHeight: '100svh' }}>
      <div className="pc-stage">
        <div className={`wrap grid gap-12 ${live ? 'grid-cols-2 items-center pt-16' : ''}`}>
          <div>
            <h2 className="t-h1 max-w-[16ch]">How ATLAS works</h2>
            <ol className="mt-10 grid gap-6 list-none p-0">
              {CHAPTERS.map(([kind, title, body], i) => (
                <li key={kind} className={`pc-step ${live && i === step ? 'is-on' : ''}`}>
                  <h3 className="t-h3">{title}</h3>
                  <p className="mt-2 text-[16px] text-body max-w-[46ch]"><span>{body}</span></p>
                  {!live && <div className="mt-5">{plate(kind)}</div>}
                </li>
              ))}
            </ol>
          </div>
          {live && (
            <div className="relative aspect-[4/3]">
              {CHAPTERS.map(([kind], i) => <div key={kind} className={`pc-visual ${i === step ? 'is-on' : ''}`}>{plate(kind)}</div>)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

// ---- liquid-type (taste-skill moment, ported): the word ripples under the pointer and settles within a second ----
const useLiquid = (ref) => useEffect(() => {
  const el = ref.current;
  if (!el || reduced() || window.matchMedia('(pointer: coarse)').matches || typeof SVGFEDisplacementMapElement === 'undefined') return undefined;
  const ns = 'http://www.w3.org/2000/svg', id = 'liquid-' + Math.random().toString(36).slice(2);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;pointer-events:none';
  svg.innerHTML = `<filter id="${id}" x="-5%" y="-20%" width="110%" height="140%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.013" numOctaves="1" seed="7"/><feDisplacementMap in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  document.body.append(svg);
  const turb = svg.querySelector('feTurbulence'), disp = svg.querySelector('feDisplacementMap');
  let energy = 0, raf = 0, on = false, last = null, px = 0.5;
  const tick = (t) => {
    raf = 0; energy *= 0.93;
    const sc = Math.min(44, energy);
    if (sc < 0.6) { if (on) { el.style.filter = ''; on = false; } energy = 0; return; }
    disp.setAttribute('scale', sc.toFixed(1));
    turb.setAttribute('baseFrequency', `${(0.006 + (px - 0.5) * 0.002).toFixed(4)} ${(0.013 + Math.sin(t / 700) * 0.003).toFixed(4)}`);
    if (!on) { el.style.filter = `url(#${id})`; on = true; }
    raf = requestAnimationFrame(tick);
  };
  const move = (e) => {
    const r = el.getBoundingClientRect();
    px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    if (last) energy = Math.min(44, energy + Math.min(9, Math.hypot(e.clientX - last[0], e.clientY - last[1]) * 0.3) * 0.8);
    last = [e.clientX, e.clientY];
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const leave = () => { last = null; };
  el.addEventListener('pointermove', move, { passive: true });
  el.addEventListener('pointerleave', leave);
  return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); el.style.filter = ''; svg.remove(); };
}, [ref]);

// Share of the corpus covered by the N most common words, in rank order (data/static.db, lemma.occurrences)
const COVERAGE = [[100, 38.4], [1000, 66.9], [2000, 77.5], [5000, 89.8], [10000, 96.3]];
// On the dark band: what each step through the frequency list buys you in readable text
const Coverage = () => (
  <ul className="mt-8 grid gap-3 list-none p-0 m-0 max-w-[460px]" aria-label="Share of everyday Arabic text you can read">
    {COVERAGE.map(([n, p]) => (
      <li key={n} className="grid grid-cols-[96px_minmax(0,1fr)_48px] items-center gap-4">
        <span className="font-mono text-[13px] opacity-75">{fmt(n)} words</span>
        <span className="h-2 rounded-full bg-on-slab/[.12] overflow-hidden"><span className="block h-full rounded-full bg-slab-signal" style={{ width: `${p}%` }} /></span>
        <span className="font-mono text-[13px] text-right">{Math.round(p)}%</span>
      </li>
    ))}
  </ul>
);

const FAQ = [
  ['Do I need an account?', 'No. Start as a guest and sign in when you want to keep your progress.'],
  ['Which Arabic does ATLAS teach?', 'Modern Standard Arabic.'],
  ['Where do the sentences come from?', 'Tatoeba’s open collection of translated sentences, filtered to the ones you can understand.'],
  ['Is the tutor really i+1?', 'Yes. Every reply is checked against your vocabulary before you see it.'],
  ['What does ATLAS store about me?', 'Your email, your vocabulary and reviews, and a phone number if you link one. Tutor messages go to an AI model to write the replies.', 'privacy'],
];

const TOOLS = [
  [FileText, 'Make cards from any sentence', 'Paste it in and ATLAS does the dictionary work.', 'library'],
  [Puzzle, 'Read the web at your level', 'The ATLAS Reader browser extension converts entire pages into i+1 flashcards with one click.', 'reader'],
  [MessageSquare, 'Save sentences by text', 'Send Arabic from your phone straight to your library.', 'sms'],
  [ArrowUpRight, 'Import your vocabulary', 'Bring a word list from another app and skip ahead.', 'import'],
];
const ToolPicture = ({ kind }) => {
  if (kind === 'library') return <Demo kind="library" className="[&>div]:max-md:[zoom:.8]" />;
  if (kind === 'reader') return (
    <p className="font-arabic text-[22px] leading-[2] text-ink px-6" dir="rtl" lang="ar">ذهبت إلى <span className="text-miss underline decoration-2 underline-offset-8">السوق</span> صباحا واشتريت <span className="text-miss underline decoration-2 underline-offset-8">خبزا</span> وماء</p>
  );
  if (kind === 'sms') return (
    <div className="grid gap-2 px-6 w-full max-w-[280px]">
      <span className="justify-self-end rounded-2xl rounded-br-md bg-signal text-on-signal px-4 py-2 font-arabic text-[20px]" dir="rtl" lang="ar">البحر جميل اليوم</span>
      <span className="justify-self-start rounded-2xl rounded-bl-md bg-paper shadow-lift px-4 py-2 text-[14px] text-body">Saved to your library</span>
    </div>
  );
  return (
    <div className="flex items-center gap-3 rounded-lg bg-paper shadow-lift px-4 py-3">
      <FileText className="w-5 h-5 text-signal" /><span className="font-mono text-[13px] text-ink">knownwords.txt</span>
      <span className="chip bg-signal/10 text-signal"><Check className="w-3 h-3" />Imported</span>
    </div>
  );
};

// returning: a session exists (opened from the app's logo), so the header offers the way back instead of signing in
const Landing = ({ onStart, onSignIn, returning = false }) => {
  const words = useLexicon();
  const liquid = useRef(null);
  useLiquid(liquid);
  const [starting, setStarting] = useState(false);
  const start = async () => { setStarting(true); await onStart(); };
  // B11: a returning visitor goes back into the app, so the button says so
  const cta = (className = 'btn-primary', label = returning ? 'Open the app' : 'Find your level') => (
    <button onClick={start} disabled={starting} className={`${className} group`}>
      {label}<ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
    </button>
  );

  return (
    <div className="min-h-screen bg-paper text-ink overflow-x-clip">
      <a href="#top" className="sr-only focus:not-sr-only focus:fixed focus:z-[80] focus:top-3 focus:left-3 btn-ink">Skip to content</a>
      {/* nav-centre: the wordmark, three section links in the middle, the main action at the right */}
      <header className="sticky top-0 z-40 bg-paper/95 border-b border-line">
        <div className="wrap h-16 grid grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_1fr] items-center gap-4">
          <a href="#top" className="justify-self-start -ml-2 px-2 min-h-[44px] grid items-center rounded-md hover:bg-ink/[.05]" aria-label="ATLAS, top of page"><Wordmark /></a>
          <nav className="nav-track hidden lg:flex" aria-label="Sections">
            {[['#how', 'How it works'], ['#tools', 'Tools'], ['#faq', 'FAQ']].map(([href, label]) => <a key={href} href={href} className="nav-tab">{label}</a>)}
          </nav>
          <div className="justify-self-end flex items-center gap-2">
            <MotionToggle /><span className="hidden sm:flex items-center"><AppearanceControl /></span>
            {returning
              ? cta('btn-ink max-sm:hidden')
              : <>{onSignIn ? <button onClick={onSignIn} className="btn-ghost">Sign in</button> : <span className="text-sm text-muted">Guest preview</span>}{cta('btn-primary max-sm:hidden')}</>}
          </div>
        </div>
      </header>

      <main id="top" tabIndex={-1}>
        {/* ---- Hero: text on 5 columns, the Atlas window on 6; the calligraphy runs full bleed behind both ---- */}
        <section className="relative isolate overflow-hidden lit-ground" style={{ minHeight: 'calc(100svh - 64px)' }}>
          <div className="callig inset-y-0 right-0 w-full lg:w-[62%] -z-10 [--callig-opacity:.13] [mask-image:linear-gradient(to_left,#000_60%,transparent)]" aria-hidden="true" />
          <div className="wrap grid lg:grid-cols-12 lg:items-center gap-x-6 gap-y-10 pt-10 md:pt-14 lg:pt-0 pb-12 lg:min-h-[calc(100svh-64px)]">
            <div className="lg:col-span-5 anim-rise">
              <h1 className="t-hero max-w-[13ch]">Comprehensible input for Arabic learners</h1>
              <p className="mt-6 text-[18px] leading-[1.6] text-body max-w-[42ch]">ATLAS turns your Arabic vocabulary into a map and organizes your language acquisition journey for you. Automatically find i+1 sentences, talk to a comprehensible tutor, or just review flashcards and let ATLAS handle the rest.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                {cta()}
                <a href="#how" className="btn-line">See how it works</a>
              </div>
              <p className="mt-6 text-[14px] text-muted">No account needed to start.</p>
            </div>
            <div className="lg:col-span-6 lg:col-start-7"><HeroArt words={words} /></div>
          </div>
        </section>

        {/* ---- The product, big: the review window ---- */}
        <Section id="review">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <h2 className="t-h1 lg:col-span-6">Sentence cards on a spaced-repetition schedule</h2>
            <p className="lg:col-span-5 lg:col-start-8 text-[18px] leading-[1.6] text-body">The ATLAS spaced repetition system predicts when you’re about to forget a word, and only then shows you that flashcard. A few minutes a day goes a long way.</p>
          </div>
          <ReviewWindow />
        </Section>

        <Chapters />

        {/* ---- Dark band: the name, set large; it ripples under the pointer ---- */}
        <section className="on-slab relative isolate overflow-hidden bg-slab text-on-slab" style={{ minHeight: '100svh' }}>
          <div className="callig inset-y-0 right-0 w-full md:w-[60%] -z-10 [--callig-blend:screen] [--callig-filter:brightness(.52)_contrast(25)_invert(1)] [--callig-opacity:.12] [mask-image:linear-gradient(to_left,#000_30%,transparent)]" aria-hidden="true" />
          <div className="wrap pt-24 pb-16 md:pt-[120px] md:pb-24 grid lg:grid-cols-12 gap-10 items-center min-h-[100svh]">
            <div className="lg:col-span-6">
              <h2 className="t-h1 !text-on-slab max-w-[14ch]"><span lang="ar" className="font-ruqaa tracking-normal">أطلس</span> means atlas</h2>
              <p className="mt-5 text-[18px] leading-[1.6] opacity-80 max-w-[42ch]">Your vocabulary becomes a map of the language, filled in most common words first. A thousand words already cover two thirds of everyday Arabic.</p>
              <Coverage />
            </div>
            <p ref={liquid} className="liquid lg:col-span-6 font-ruqaa text-[clamp(120px,18vw,280px)] leading-none text-center select-none" dir="rtl" lang="ar" aria-hidden="true">أطلس</p>
          </div>
        </section>

        {/* ---- Tools ---- */}
        <Section id="tools">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <h2 className="t-h1 lg:col-span-6">Bring your own Arabic</h2>
            <p className="lg:col-span-5 lg:col-start-8 text-[18px] leading-[1.6] text-body">Automatically find i+1 flashcards, or make them yourself.</p>
          </div>
          <div className="mt-10 md:mt-12 grid sm:grid-cols-2 gap-4">
            {TOOLS.map(([Icon, title, body, kind]) => (
              <article key={kind} className="rounded-xl bg-surface overflow-hidden flex flex-col">
                <div className="p-6 pb-0">
                  <h3 className="t-h3 flex items-center gap-3"><Icon className="w-5 h-5 text-signal shrink-0" />{title}</h3>
                  <p className="mt-2 text-[15px] text-body max-w-[44ch]">{body}</p>
                </div>
                <div className="relative mt-6 flex-1 min-h-[150px] grid place-items-center">{<ToolPicture kind={kind} />}</div>
              </article>
            ))}
          </div>
        </Section>

        {/* ---- Questions ---- */}
        <Section id="faq">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-6">
            <h2 className="t-h1 lg:col-span-4">Questions about ATLAS</h2>
            <div className="lg:col-span-7 lg:col-start-6 border-t border-line">
              {FAQ.map(([q, a, id]) => (
                <details key={q} id={id} className="group border-b border-line scroll-mt-20">
                  <summary className="flex items-center justify-between gap-6 py-4 min-h-[64px] cursor-pointer list-none text-[18px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                    {q}<Plus className="w-5 h-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-45 group-hover:text-signal" />
                  </summary>
                  <p className="pb-6 max-w-[60ch] text-[16px] leading-relaxed text-body">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </Section>

        {/* ---- Close: big type ---- */}
        <section className="relative isolate overflow-hidden lit-ground" style={{ minHeight: '100svh' }}>
          <div className="callig inset-y-0 right-0 w-full md:w-[55%] -z-10 [mask-image:linear-gradient(to_left,#000_35%,transparent)]" aria-hidden="true" />
          <div className="wrap min-h-[100svh] pt-24 pb-16 md:pt-[120px] md:pb-24 flex flex-col justify-center">
            <h2 className="display leading-[1] text-[clamp(44px,6vw,88px)] max-w-[12ch]" style={{ letterSpacing: '-0.045em' }}>See how much Arabic you already know</h2>
            <p className="mt-6 text-[18px] text-body max-w-[40ch]">Calibrate once, then read your way up.</p>
            <div className="mt-8">{cta('btn-primary min-h-[52px] px-6 text-[16px]')}</div>
          </div>
        </section>
      </main>

      {/* ---- Footer: a statement ---- */}
      <footer className="on-slab bg-slab text-on-slab">
        <div className="wrap py-16 md:py-20">
          <p className="display !text-on-slab text-[clamp(32px,4vw,56px)] leading-[1.05] max-w-[24ch]">Comprehensible input for Arabic learners.</p>
          <div className="mt-12 pt-8 border-t border-on-slab/15 flex flex-wrap items-center justify-between gap-6 text-[14px]">
            <span className="flex items-center gap-3"><span className="font-ruqaa text-[28px] leading-none" dir="rtl" lang="ar">أطلس</span><span className="font-semibold">ATLAS</span></span>
            <nav className="flex flex-wrap gap-x-6" aria-label="Footer">
              {[['#how', 'How it works'], ['#tools', 'Tools'], ['#faq', 'FAQ'], ['#privacy', 'What ATLAS stores']].map(([href, label]) => (
                <a key={href} href={href} onClick={href === '#privacy' ? () => { const d = document.getElementById('privacy'); if (d) d.open = true; } : undefined}
                   className="inline-flex items-center min-h-[44px] hover:underline underline-offset-4">{label}</a>
              ))}
            </nav>
          </div>
          <p className="mt-6 text-[13px] opacity-60 max-w-[80ch]">Sentences from Tatoeba, CC BY 2.0 FR. Vocabulary-by-age estimates from Fenson et al. (1994), Segbers &amp; Schroeder (2017) and Brysbaert et al. (2016).</p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
