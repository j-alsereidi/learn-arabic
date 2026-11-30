import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Plus } from 'lucide-react';
import AppearanceControl from './AppearanceControl';
import { Demo, Wordmark, MotionToggle } from './ui';
import { THEME_EVENT } from './theme';
import { ageFor, wordsFor, agePhrase, pos, ageAt, CITATIONS } from './ProgressHero';

// Real lexicon facts (data/static.db) and model constants (app_package/srs.py); see docs/redesign/STYLE_SPEC.md
const LEMMAS = 40687, SENTENCES = 46572;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n) => n.toLocaleString('en-US');
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// The 2,112 most common lemmas, in rank order ([Arabic, first gloss]); loaded after first paint
const useLexicon = () => {
  const [words, setWords] = useState(null);
  useEffect(() => { import('./landingLexicon.json').then(m => setWords(m.default)); }, []);
  return words;
};

// Adds .is-in to each .reveal inside the page as it scrolls into view (once)
const useReveal = (root) => useEffect(() => {
  const els = root.current.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) return els.forEach(el => el.classList.add('is-in'));
  const io = new IntersectionObserver((entries) => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(el => io.observe(el));
  return () => io.disconnect();
}, [root]);

// ---- The hero: an example learner's Atlas. Real words in real rank order; which ones are known is illustrative. ----
const HeroMap = ({ words }) => {
  const wrap = useRef(null), canvas = useRef(null);
  const [tip, setTip] = useState(null);
  useEffect(() => {
    const el = wrap.current, cv = canvas.current, ctx = cv.getContext('2d');
    let g, raf = 0, active = null, progress = reduced() ? 1 : 0;
    const layout = () => {
      const w = el.clientWidth, cols = w < 640 ? 40 : 96, rows = w < 640 ? 20 : 22, cell = w / cols, n = cols * rows, rnd = seeded(11);
      const known = new Uint8Array(n), at = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const r = i / n;
        known[i] = rnd() < 1.08 - 2.1 * r ? 1 : 0;  // dense among the commonest words, thinning out
        at[i] = r * 0.8 + rnd() * 0.2;                // when it fills in: roughly in rank order
      }
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr); cv.height = Math.round(rows * cell * dpr);
      cv.style.height = `${rows * cell}px`;
      g = { cols, rows, cell, n, known, at, dpr };
    };
    const draw = () => {
      const { cols, cell, n, known, at, dpr } = g, gap = cell > 8 ? 2 : 1;
      const on = css('--map-known'), off = css('--map-unknown');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      const lit = new Path2D(), dim = new Path2D(), rad = (cell - gap) / 2;
      for (let i = 0; i < n; i++) {
        const cx = (i % cols + 0.5) * cell, cy = (Math.floor(i / cols) + 0.5) * cell, path = known[i] && at[i] <= progress ? lit : dim;
        path.moveTo(cx + rad, cy); path.arc(cx, cy, rad, 0, 2 * Math.PI);
      }
      ctx.fillStyle = off; ctx.fill(dim);
      ctx.fillStyle = on; ctx.fill(lit);
      if (active != null) {
        ctx.lineWidth = 2; ctx.strokeStyle = css('--map-focus'); ctx.beginPath();
        ctx.arc((active % cols + 0.5) * cell, (Math.floor(active / cols) + 0.5) * cell, rad + 3, 0, 2 * Math.PI); ctx.stroke();
      }
    };
    const show = (i) => {
      active = i; draw();
      setTip(i == null ? null : { i, x: (i % g.cols + 0.5) * g.cell, y: Math.floor(i / g.cols) * g.cell, known: !!g.known[i] });
    };
    const t0 = performance.now() + 200;
    const tick = (t) => {
      const k = Math.max(0, Math.min(1, (t - t0) / 400));
      progress = 1 - (1 - k) ** 2;
      draw();
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    const onMove = (e) => {
      const r = cv.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / g.cell), row = Math.floor((e.clientY - r.top) / g.cell);
      const i = c >= 0 && c < g.cols && row >= 0 && row < g.rows ? row * g.cols + c : null;
      if (i !== active) show(i);
    };
    // Keyboard: arrows walk the dots, as on the real Atlas
    const onKey = (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: g.cols, ArrowUp: -g.cols }[e.key];
      if (step) { e.preventDefault(); show(Math.max(0, Math.min(g.n - 1, (active ?? -step) + step))); }
      if (e.key === 'Escape') show(null);
    };
    const onFocus = () => { if (active == null) show(0); };
    const onLeave = () => show(null);
    layout();
    if (progress < 1) raf = requestAnimationFrame(tick); else draw();
    // next frame: resizing the canvas inside the observer callback would trigger another observation in the same frame
    const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (g && Math.abs(el.clientWidth - g.cols * g.cell) > 1) { active = null; setTip(null); layout(); draw(); } }));
    ro.observe(el);
    cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerleave', onLeave);
    cv.addEventListener('keydown', onKey); cv.addEventListener('focus', onFocus); cv.addEventListener('blur', onLeave);
    window.addEventListener(THEME_EVENT, draw);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerleave', onLeave);
      cv.removeEventListener('keydown', onKey); cv.removeEventListener('focus', onFocus); cv.removeEventListener('blur', onLeave);
      window.removeEventListener(THEME_EVENT, draw);
    };
  }, []);
  const word = tip && words?.[tip.i];
  return (
    <figure className="m-0">
      <div ref={wrap} className="relative">
        <canvas ref={canvas} tabIndex={0} className="block w-full cursor-crosshair" role="img"
                aria-label="An example Atlas: one dot per Arabic word in order of frequency, filled where this example learner knows the word. Use the arrow keys to read the words." />
        {tip && (
          <div className="pop absolute pointer-events-none px-3 py-2 text-center -translate-x-1/2 -translate-y-full"
               style={{ left: Math.max(64, Math.min(tip.x, (wrap.current?.clientWidth || 0) - 64)), top: tip.y - 8 }} aria-live="polite">
            <span className="block font-arabic text-[22px] leading-[1.6] text-ink" dir="rtl">{word ? word[0] : '…'}</span>
            <span className="block text-[14px] text-body">{word ? word[1] : ''}</span>
            <span className="block text-[12px] font-medium uppercase tracking-[.08em] text-muted tabular-nums mt-1">#{fmt(tip.i + 1)} · {tip.known ? 'known' : 'not yet'}</span>
          </div>
        )}
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-4 pt-4 state-legend">
        <span>Fig. 1 — an example learner’s map: the {words ? fmt(words.length) : '2,112'} most common words, one dot each</span>
        <span className="flex gap-4">
          <span className="flex items-center gap-2"><i className="legend-swatch rounded-full" style={{ background: 'var(--map-known)' }} />Known</span>
          <span className="flex items-center gap-2"><i className="legend-swatch rounded-full" style={{ background: 'var(--map-unknown)' }} />Not yet</span>
        </span>
      </figcaption>
    </figure>
  );
};

// ---- Vocabulary by age: the same research and ruler as the app's progress header ----
const AgeRuler = () => {
  const [words, setWords] = useState(5925);
  const x = pos(ageFor(words));
  return (
    <div>
      <p className="t-h1 tabular-nums">{fmt(words)} <span className="text-[22px] font-medium tracking-normal text-body">words</span></p>
      <p className="mt-2 text-[18px] text-body" aria-live="polite">{agePhrase(words)}</p>
      <div className="vocabulary-ruler relative h-16 mt-8" style={{ touchAction: 'none' }}>
        <div className="absolute inset-x-0 top-6 h-1 bg-line" />
        <div className="absolute left-0 top-6 h-1 bg-ink" style={{ width: `${x}%` }} />
        {[2, 4, 6, 8, 10, 13, 18].map(a => (
          <span key={a} className="absolute top-10 -translate-x-1/2 text-[12px] text-muted tabular-nums pointer-events-none" style={{ left: `${pos(a)}%` }}>
            <i className="absolute left-1/2 -top-2 w-px h-2 bg-muted" />{a}{a === 18 ? '+' : ''}
          </span>
        ))}
        <span className="absolute top-4 w-5 h-5 -ml-3 bg-signal pointer-events-none" style={{ left: `${x}%` }} />
        <input type="range" min="0" max="1000" value={Math.round(x * 10)} aria-label="Vocabulary size, by the age a native speaker knows it"
               onChange={(e) => setWords(wordsFor(ageAt(+e.target.value / 10), LEMMAS))}
               className="absolute inset-y-0 -inset-x-3 w-[calc(100%+24px)] !h-full m-0 opacity-0 cursor-ew-resize" />
      </div>
      <p className="eyebrow mt-1">Age of a native speaker</p>
    </div>
  );
};

const FAQ = [
  ['Do I need an account?', 'No. Without one, ATLAS keeps your words for this browser session. Sign in with email or Google to keep them.'],
  ['What happens in calibration?', 'You see pages of 20 words drawn from across the frequency ranks. Tap the ones you don’t know; the rest count as known when you save. You can revisit any range later.'],
  ['Where do the sentences come from?', 'Tatoeba, an open collection of translated sentences (CC BY 2.0 FR). ATLAS offers the ones in which the word you’re learning is the only word you don’t know yet.'],
  ['When does a card come back?', 'Each word keeps an estimate of how likely you are to remember it, updated after every review. A card is due when that estimate drops to 90%.'],
  ['Which Arabic does the tutor use?', 'Modern Standard Arabic. Each message may use words you know plus one new word, and every reply is checked against your vocabulary before you see it.'],
  ['Can I bring a word list I already have?', 'Yes. Import a plain-text list of known words on the Calibrate page, and export yours the same way.'],
  ['What does ATLAS store about me?', 'With an account: your email address (sign-in is handled by Firebase), the words you know, your flashcards and reviews, and a phone number if you link one. Tutor conversations are sent to an AI model to write the replies. As a guest, your data lasts for the browser session.', 'privacy'],
];

const STEPS = [
  ['calibrate', 'Tell it what you know', 'Pages of 20 words, drawn from all 40,687 by frequency. Tap the ones you don’t know; everything else counts as known.'],
  ['atlas', 'See your vocabulary as a map', 'Every word is one dot, most common first. Open any word to see sentences where it’s the only one you don’t know.'],
  ['flashcards', 'Review whole sentences', 'Cards come back when your recall is predicted to fall to 90%. Mark the exact words you missed and they return sooner.'],
  ['tutor', 'Talk at your level', 'The tutor writes with words you know plus exactly one new word, and checks every reply before you see it.'],
];

// returning: a session exists (opened from the app's logo), so the header offers the way back instead of signing in
const Landing = ({ onStart, onSignIn, returning = false }) => {
  const root = useRef(null);
  const words = useLexicon();
  const [starting, setStarting] = useState(false);
  useReveal(root);
  const start = async () => { setStarting(true); await onStart(); };
  const Cta = ({ className = 'btn-primary' }) => (
    <button onClick={start} disabled={starting} className={`${className} min-h-[52px] px-6 group`}>
      Find your level<ArrowRight className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1" />
    </button>
  );
  const ticker = words ? words.slice(0, 40) : [];

  return (
    <div ref={root} className="min-h-screen bg-paper text-ink overflow-x-clip">
      <header className="sticky top-0 z-40 bg-paper border-b border-line">
        <div className="max-w-[1320px] mx-auto h-16 px-4 md:px-10 flex items-center gap-6">
          <Wordmark />
          <nav className="hidden md:flex gap-2 text-[16px] text-muted" aria-label="Sections">
            {[['#how', 'How it works'], ['#tools', 'Tools'], ['#faq', 'FAQ']].map(([href, label]) => (
              <a key={href} href={href} className="inline-flex items-center min-h-[44px] px-2 hover:text-ink transition-colors">{label}</a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden sm:flex items-center gap-2"><MotionToggle /><AppearanceControl /></span>
            {returning
              ? <button onClick={start} className="btn-ink">Back to the app<ArrowRight className="w-4 h-4" /></button>
              : <button onClick={onSignIn} className="btn-ghost">Sign in</button>}
          </div>
        </div>
      </header>

      {/* ---- Hero ---- */}
      <section className="max-w-[1320px] mx-auto px-4 md:px-10 pt-12 md:pt-16">
        <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-x-16 gap-y-8 items-end">
          <div>
            <p className="eyebrow anim-rise">Arabic vocabulary, mapped</p>
            <h1 className="t-hero mt-4 anim-rise" style={{ animationDelay: '60ms' }}>Every Arabic word, ranked by how often you’ll meet it</h1>
          </div>
          <div className="lg:pb-2 anim-rise" style={{ animationDelay: '140ms' }}>
            <p className="text-[18px] leading-relaxed text-body max-w-md">ATLAS finds the words you already know, then builds flashcards from real sentences where only one word is new.</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mt-8">
              <Cta />
              <a href="#how" className="text-link">See how it works</a>
            </div>
            <p className="eyebrow mt-4">No account needed to start</p>
          </div>
        </div>
        <div className="mt-12 anim-fade" style={{ animationDelay: '200ms' }}><HeroMap words={words} /></div>
      </section>

      {/* ---- The commonest words, in rank order ---- */}
      <div className="marquee mt-20 bg-slab text-on-slab py-4 overflow-hidden" aria-label="The 40 most common Arabic words, in order">
        <div className="marquee-track">
          {[...ticker, ...ticker].map(([ar, en], i) => (
            <span key={i} className="flex items-center gap-3 px-6" aria-hidden={i >= ticker.length || undefined}>
              <span className="text-[12px] tabular-nums opacity-70">{(i % ticker.length) + 1}</span>
              <span className="font-arabic text-[28px] leading-[1.6]" dir="rtl">{ar}</span>
              <span className="text-[14px] opacity-80">{en}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ---- How it works ---- */}
      <section id="how" className="max-w-[1320px] mx-auto px-4 md:px-10 py-24 md:py-36 scroll-mt-16">
        <div className="reveal max-w-3xl">
          <p className="eyebrow">How it works</p>
          <h2 className="t-h1 mt-4">From a word list to real sentences, in four steps</h2>
          <p className="mt-6 text-[18px] leading-relaxed text-body max-w-xl">Each step reads and updates the same record of the words you know.</p>
        </div>
        <ol className="mt-16 md:mt-20 list-none p-0 m-0">
          {STEPS.map(([kind, title, body], i) => (
            <li key={kind} className="reveal grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 md:gap-12 py-10 md:py-12 border-t border-line">
              <div className="flex md:flex-col gap-4 md:gap-0 md:justify-between">
                <span className="text-[18px] font-medium tabular-nums text-muted">0{i + 1}</span>
                <div className="md:mt-16">
                  <h3 className="t-h3">{title}</h3>
                  <p className="mt-3 text-[18px] leading-relaxed text-body max-w-md">{body}</p>
                </div>
              </div>
              {/* a dotted plate behind each demo */}
              <div className="rounded-lg border border-line py-8 md:py-12 overflow-hidden"
                   style={{ backgroundImage: 'radial-gradient(rgb(var(--line)) 1px, transparent 1.2px)', backgroundSize: '16px 16px' }}>
                <Demo kind={kind} className="[&>div]:max-[400px]:[zoom:.9] [&>div]:sm:[zoom:1.4]" />
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ---- Numbers ---- */}
      <section className="border-y border-line bg-surface" aria-label="ATLAS in numbers">
        <dl className="max-w-[1320px] mx-auto px-4 md:px-10 grid grid-cols-2 lg:grid-cols-4 m-0">
          {[[fmt(LEMMAS), 'Arabic words, ranked by frequency'], [fmt(SENTENCES), 'example sentences from Tatoeba'], ['1', 'new word per sentence and per tutor message'], ['90%', 'predicted recall when a card comes back']].map(([n, label], i) => (
            <div key={label} className={`reveal flex flex-col-reverse py-10 md:py-12 ${i % 2 ? 'pl-4 md:pl-8 border-l border-line' : ''} ${i === 2 ? 'lg:pl-8 lg:border-l max-lg:border-t' : ''} ${i === 3 ? 'max-lg:border-t' : ''}`} style={{ '--d': `${i * 80}ms` }}>
              <dt className="eyebrow mt-3 max-w-[16rem] leading-relaxed">{label}</dt>
              <dd className="t-h1 m-0">{n}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ---- Vocabulary by age ---- */}
      <section className="max-w-[1320px] mx-auto px-4 md:px-10 py-24 md:py-28 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-12 lg:gap-20 items-start">
        <div className="reveal">
          <p className="eyebrow">Progress</p>
          <h2 className="t-h2 mt-4">Your vocabulary, measured against a native speaker growing up</h2>
          <p className="mt-6 text-[18px] leading-relaxed text-body max-w-md">Drag the marker. ATLAS shows your own count on the same scale, so a number becomes something you can picture.</p>
          <details className="mt-6 group max-w-md">
            <summary className="eyebrow cursor-pointer list-none inline-flex items-center gap-2 min-h-[44px] hover:text-ink [&::-webkit-details-marker]:hidden"><Plus className="w-4 h-4 transition-transform duration-200 group-open:rotate-45" />Sources</summary>
            <ol className="mt-2 pl-5 space-y-2 text-[14px] leading-relaxed text-muted">{CITATIONS.map((c, i) => <li key={i}>{c}</li>)}</ol>
          </details>
        </div>
        <div className="reveal lg:pt-12" style={{ '--d': '100ms' }}><AgeRuler /></div>
      </section>

      {/* ---- Around the app ---- */}
      <section id="tools" className="bg-raised/50 border-y border-line scroll-mt-16">
        <div className="max-w-[1320px] mx-auto px-4 md:px-10 py-24 md:py-32">
          <div className="reveal grid lg:grid-cols-2 gap-6 items-end">
            <div>
              <p className="eyebrow">Tools</p>
              <h2 className="t-h1 mt-4">Turn Arabic you find anywhere into cards</h2>
            </div>
            <p className="text-[18px] leading-relaxed text-body max-w-md lg:justify-self-end">Your own sentences go through the same dictionary and the same review schedule as the built-in ones.</p>
          </div>
          <div className="mt-12 grid md:grid-cols-12 gap-4">
            <article className="reveal md:col-span-7 md:row-span-2 panel p-6 md:p-8 flex flex-col">
              <p className="eyebrow">Library</p>
              <h3 className="text-[22px] leading-[1.1] font-semibold tracking-[-0.02em] mt-3">Write your own flashcards</h3>
              <p className="mt-2 text-[16px] text-body leading-relaxed max-w-md">Paste any Arabic sentence. ATLAS links each word to its dictionary entry and suggests entries for the ones it doesn’t know.</p>
              <div className="mt-auto pt-8"><Demo kind="library" className="rounded-md bg-paper border border-line py-4 [&>div]:sm:[zoom:1.25]" /></div>
            </article>
            <article className="reveal md:col-span-5 panel p-6" style={{ '--d': '80ms' }}>
              <p className="eyebrow">Browser extension</p>
              <h3 className="text-[22px] leading-[1.1] font-semibold tracking-[-0.02em] mt-3">Read the web with your map</h3>
              <p className="mt-2 text-[16px] text-body leading-relaxed">ATLAS Reader marks the Arabic on any page by what you know. Ctrl-drag across a sentence to make it a card.</p>
              <p className="font-arabic text-[22px] leading-[1.9] mt-4 p-4 rounded-md bg-paper border border-line text-ink" dir="rtl">
                ذهبت إلى <span className="text-signal border-b-2 border-signal">السوق</span> صباحا واشتريت <span className="text-signal border-b-2 border-signal">خبزا</span> وماء
              </p>
            </article>
            <article className="reveal md:col-span-5 panel p-6 flex gap-6 items-start" style={{ '--d': '160ms' }}>
              <div className="flex-1">
                <p className="eyebrow">Text message</p>
                <h3 className="text-[22px] leading-[1.1] font-semibold tracking-[-0.02em] mt-3">Text a sentence in</h3>
                <p className="mt-2 text-[16px] text-body leading-relaxed">Link your phone and text Arabic you come across straight to your Library.</p>
              </div>
              <div className="shrink-0 mt-1 bg-slab text-on-slab rounded-lg rounded-se-none px-4 py-2 font-arabic text-[18px]" dir="rtl">البحر جميل اليوم</div>
            </article>
          </div>
        </div>
      </section>

      {/* ---- FAQ ---- */}
      <section id="faq" className="max-w-[1080px] mx-auto px-4 md:px-10 py-24 md:py-32 scroll-mt-16">
        <p className="eyebrow reveal">FAQ</p>
        <h2 className="t-h2 mt-4 reveal max-w-2xl">Questions about accounts, sentences and reviews</h2>
        <div className="reveal mt-10 border-t border-line" style={{ '--d': '80ms' }}>
          {FAQ.map(([q, a, id]) => (
            <details key={q} id={id} className="group border-b border-line scroll-mt-20">
              <summary className="flex items-center justify-between gap-6 py-4 min-h-[60px] cursor-pointer list-none text-[18px] text-ink hover:underline underline-offset-4 decoration-line [&::-webkit-details-marker]:hidden">
                {q}<Plus className="w-5 h-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-45" />
              </summary>
              <p className="pb-6 max-w-[60ch] text-[16px] leading-relaxed text-body">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ---- Closing call to action ---- */}
      <section className="bg-slab text-on-slab">
        <div className="max-w-[1320px] mx-auto px-4 md:px-10 py-24 md:py-32 grid lg:grid-cols-[minmax(0,1.5fr)_auto] gap-10 items-end">
          <div className="reveal">
            <h2 className="t-h1 !text-on-slab">Your first page is twenty words</h2>
            <p className="mt-4 text-[18px] leading-relaxed opacity-80 max-w-md">Tap the ones you don’t know, save, and your map is ready.</p>
          </div>
          <div className="reveal" style={{ '--d': '100ms' }}><Cta className="btn-slab" /></div>
        </div>
      </section>

      <footer className="max-w-[1320px] mx-auto px-4 md:px-10 py-10 grid md:grid-cols-[auto_1fr_auto] gap-6 md:gap-10 items-start text-[14px] text-muted">
        <Wordmark />
        <div className="max-w-[60ch] leading-relaxed">
          <p>Example sentences from Tatoeba, CC BY 2.0 FR. Vocabulary-by-age estimates from Fenson et al. (1994), Segbers &amp; Schroeder (2017) and Brysbaert et al. (2016).</p>
          <p className="flex flex-wrap gap-x-6">
            <a href="https://tatoeba.org" target="_blank" rel="noreferrer" className="text-link">Tatoeba<ArrowUpRight className="w-4 h-4" /></a>
            <a href="#privacy" onClick={() => { const d = document.getElementById('privacy'); if (d) d.open = true; }} className="text-link">What ATLAS stores</a>
          </p>
        </div>
        <span className="flex items-center gap-2 sm:hidden"><MotionToggle /><AppearanceControl /></span>
        <span className="flex items-center gap-2"><span className="font-arabic text-[18px] text-ink">أطلس</span><span className="eyebrow">Arabic Tools</span></span>
      </footer>
    </div>
  );
};

export default Landing;
