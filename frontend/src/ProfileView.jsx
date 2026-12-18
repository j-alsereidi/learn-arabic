import React, { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowRight, Check, Gauge, Flame, LogIn, LogOut, Moon, Sun, Trophy } from 'lucide-react';
import ProgressHero from './ProgressHero';
import { Popup, WordCard } from './Gloss';
import { PictureTile, usePictureColour } from './ProfilePill';
import { SmsSetting } from './AccountView';
import { signOut } from './auth';
import { streaks, localDay } from './FlashcardsView';
import { applyTheme, currentTheme, THEME_EVENT } from './theme';
import { AR_FONTS, BACKGROUNDS, PREFS_EVENT, UI_FONTS, loadFonts, readPrefs, savePrefs } from './prefs';

const API = process.env.REACT_APP_API_URL || '';
const TZ = new Date().getTimezoneOffset();
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const MILESTONES = [50, 60, 70, 80, 90, 95]; // % of everyday text

// Text coverage from the Atlas data: what you cover now, and how many more words (in rank order) reach a share
const coverageModel = (states, occ) => {
  if (!states || !occ) return null;
  let total = 0, mine = 0;
  const rest = [0];
  for (let i = 0; i < states.length; i++) {
    const o = occ[i] || 0;
    total += o;
    if (states[i] === 'k') mine += o; else rest.push(rest[rest.length - 1] + o);
  }
  const toReach = (share) => {  // the fewest next words whose occurrences lift you to `share` of all text
    const need = share * total - mine;
    if (need <= 0) return 0;
    let lo = 0, hi = rest.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (rest[mid] >= need) hi = mid; else lo = mid + 1; }
    return lo;
  };
  return { cover: total ? mine / total : 0, toReach };
};

// The number rolls up once when the page opens (rests at once under reduced motion)
const useCountUp = (target, ms = 1400) => {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (target == null) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(target); return undefined; }
    let raf, t0;
    const step = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / ms); setV(target * (1 - (1 - p) ** 4)); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
};

const Section = ({ title, children, aside, className = '' }) => (
  <section className={`panel p-6 md:p-8 ${className}`}>
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 mb-6">
      <h2 className="t-h2">{title}</h2>
      {aside}
    </div>
    {children}
  </section>
);

// ---- Hero: who you are and how much of everyday Arabic you can already read ----
const Hero = ({ user, model, known, onGo }) => {
  const { h, s } = usePictureColour(user?.photo, user?.name || user?.email);
  const name = user ? (user.name || user.email.split('@')[0]) : 'Guest';
  const pct = useCountUp(model ? model.cover * 100 : null);

  return (
    <section className="profile-hero on-slab anim-rise" style={{ '--pill-h': h, '--pill-s': `${s}%` }}>
      <div className="callig inset-y-0 right-0 w-full md:w-[62%] -z-10 [--callig-blend:screen] [--callig-filter:brightness(.52)_contrast(25)_invert(1)] [--callig-opacity:.13] [mask-image:linear-gradient(to_left,#000_35%,transparent)]" aria-hidden="true" />
      <div className="profile-hero-glow" aria-hidden="true" />
      <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end p-6 sm:p-10 lg:p-12">
        <div>
          <div className="flex items-center gap-4">
            <PictureTile user={user} className="w-14 h-14 rounded-[14px] ring-1 ring-white/15" />
            <div className="min-w-0">
              <p className="text-[20px] font-semibold text-on-slab truncate">{name}</p>
              {user && <p className="font-mono text-[13px] text-on-slab/60 truncate">{user.email}</p>}
            </div>
          </div>
          {model && known > 0 ? <>
            <p className="mt-10 sm:mt-14 font-medium tracking-[-0.06em] leading-[.85] text-[clamp(88px,13vw,184px)] tabular-nums text-on-slab">
              {pct < 10 ? pct.toFixed(1) : Math.round(pct)}%
            </p>
            <p className="mt-4 text-[clamp(20px,1.6vw,26px)] leading-snug text-on-slab/85 max-w-xl">of the words in everyday Arabic are ones you know.</p>
          </> : <>
            <p className="mt-10 sm:mt-14 t-hero text-on-slab max-w-2xl">Your first words are waiting.</p>
            <p className="mt-4 text-[20px] text-on-slab/80 max-w-xl">Calibrate once and ATLAS maps every Arabic word you already know.</p>
            <button type="button" onClick={() => onGo('calibrate')} className="btn-slab mt-7">Find your level<ArrowRight className="w-4 h-4" /></button>
          </>}
        </div>
      </div>
    </section>
  );
};

// ---- Milestones: shares of everyday text, each with the words still to go ----
const Milestones = ({ model, onGo }) => {
  if (!model) return <Section title="Your next milestones"><div className="h-40" /></Section>;
  const steps = MILESTONES.map(m => ({ m, togo: model.toReach(m / 100) }));
  const next = steps.find(s => s.togo > 0);
  return (
    <Section title={next ? `${fmt(next.togo)} words to ${next.m}%` : 'Every milestone reached'}>
      <p className="-mt-3 mb-8 text-[16px] text-muted max-w-2xl">The words you still need for each share of everyday Arabic, learning the most common first.</p>
      <ol className="milestones list-none p-0 m-0 grid grid-cols-3 sm:grid-cols-6">
        {steps.map(({ m, togo }) => {
          const state = togo === 0 ? 'done' : next?.m === m ? 'next' : 'ahead';
          return (
            <li key={m} className={`milestone is-${state}`}>
              <span className="milestone-dot">{state === 'done' ? <Check className="w-4 h-4" /> : state === 'next' ? <Trophy className="w-4 h-4" /> : null}</span>
              <b className="block mt-4 t-h3 tabular-nums">{m}%</b>
              <span className="block font-mono text-[12px] text-muted tabular-nums">{state === 'done' ? 'Reached' : `+${fmt(togo)}`}</span>
            </li>
          );
        })}
      </ol>
      {next && <button type="button" onClick={() => onGo('atlas')} className="btn-line mt-8">Find the next words on Atlas<ArrowRight className="w-4 h-4" /></button>}
    </Section>
  );
};

// ---- Rhythm: streaks and reviews as a mosaic of big numbers, with this year's reviews day by day under them ----
const PAST = ['var(--past-1)', 'var(--past-2)', 'var(--past-3)', 'var(--past-4)'];
const YEAR = new Date().getFullYear();
const Year = ({ history }) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const jan1 = new Date(YEAR, 0, 1), lead = (jan1.getDay() + 6) % 7;  // Monday-first columns
  const days = Math.round((new Date(YEAR + 1, 0, 1) - jan1) / 864e5), weeks = Math.ceil((lead + days) / 7);
  const values = Object.values(history).filter(Boolean).sort((a, b) => a - b), top = values[Math.floor(values.length * 0.9)] || 1;
  const cells = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(YEAR, 0, 1 + i), k = lead + i, v = history[localDay(d)] || 0;
    cells.push(<i key={i} style={{ gridRow: k % 7 + 1, gridColumn: weeks - Math.floor(k / 7),  // the grid runs right to left (index.css): column 1 is the last week
                                   background: v ? PAST[Math.min(3, Math.floor(4 * v / (top + 1)))] : 'var(--calendar-empty)',
                                   outline: +d === +today ? '1.5px solid var(--calendar-today)' : undefined }} />);
  }
  return <div className="profile-weeks custom-scrollbar" role="img" aria-label={`Reviews in ${YEAR}`}>{cells}</div>;
};

const Rhythm = ({ srs, onGo }) => {
  const st = srs ? streaks(srs.history) : null;
  const week = srs ? Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return srs.history[localDay(d)] || 0; }).reduce((a, b) => a + b, 0) : 0;
  const tile = 'profile-tile';
  const yearTotal = srs ? Object.entries(srs.history).reduce((n, [day, v]) => (day.startsWith(`${YEAR}-`) ? n + v : n), 0) : 0;
  return (
    <Section title={st?.current ? `${st.current}-day streak` : 'Start a streak today'}
             aside={srs?.due?.length > 0 && <button type="button" onClick={() => onGo('flashcards')} className="btn-primary">Review {srs.due.length} {srs.due.length === 1 ? 'card' : 'cards'}<ArrowRight className="w-4 h-4" /></button>}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`${tile} profile-tile-signal`}>
          <Flame className="w-5 h-5" aria-hidden="true" />
          <b className="profile-num">{st ? st.current : '–'}</b><span>{st?.current === 1 ? 'day in a row' : 'days in a row'}</span>
        </div>
        <div className={tile}><b className="profile-num">{st ? st.longest : '–'}</b><span>longest streak, days</span></div>
        <div className={tile}><b className="profile-num">{srs ? fmt(week) : '–'}</b><span>reviews this week</span></div>
        <div className={tile}><b className="profile-num">{srs ? fmt(srs.learning.length) : '–'}</b><span>words in your deck, still learning</span></div>
      </div>
      {srs && <div className="mt-8"><div className="flex items-baseline justify-between mb-3"><p className="eyebrow">{YEAR}</p><p className="eyebrow tabular-nums">{fmt(yearTotal)} {yearTotal === 1 ? 'review' : 'reviews'}</p></div><Year history={srs.history} /></div>}
    </Section>
  );
};

// ---- Make it yours: theme, background photograph and fonts, applied as you pick them ----
// "This is a short sentence for trying out the script you choose": [word, rank, lemma, gloss], from the lexicon
const SAMPLE = [
  ['هٰذِهِ', 8, 'هٰذا', 'this/these#this_[masc.sg.]#these'],
  ['جُمْلَةٌ', 614, 'جُمْلَة', 'sentence;clause#sentences;clauses'],
  ['قَصِيرَةٌ', 826, 'قَصِير', 'short;small'],
  ['لِتَجْرِبَةِ', 1970, 'تَجْرِبَة', 'experience;experiment#experiences;experiments'],
  ['الخَطِّ', 508, 'خَطّ', 'lines#handwriting;script;calligraphy'],
  ['الَّذِي', 9, 'الَّذِي', 'which;who;whom_[masc.sg.]'],
  ['تَخْتارُهُ', 634, 'ٱِخْتار', 'choose;pick;select#be_chosen;be_picked;be_selected'],
];
const Choice = ({ selected, onClick, label, title = label, children, className = '' }) => (
  <button type="button" onClick={onClick} aria-pressed={selected} aria-label={label} title={title}
          className={`choice lift ${selected ? 'is-selected' : ''} ${className}`}>
    {children}
    {selected && <span className="choice-check"><Check className="w-3.5 h-3.5" /></span>}
  </button>
);

const MiniApp = ({ dark }) => (  // a small sketch of the app in each theme
  <span className={`mini-app ${dark ? 'is-dark' : ''}`} aria-hidden="true">
    <i className="mini-rail" /><span className="mini-main"><i className="mini-title" /><span className="mini-panels"><i /><i /></span></span>
  </span>
);

const Personalise = () => {
  const [theme, setTheme] = useState(currentTheme);
  const [prefs, setPrefs] = useState(readPrefs);
  useEffect(() => { loadFonts([...UI_FONTS, ...AR_FONTS]); }, []);  // the specimens below show each font
  useEffect(() => {
    const t = () => flushSync(() => setTheme(currentTheme())), p = () => setPrefs(readPrefs());  // t: in time for the theme's swipe (theme.js)
    window.addEventListener(THEME_EVENT, t); window.addEventListener(PREFS_EVENT, p);
    return () => { window.removeEventListener(THEME_EVENT, t); window.removeEventListener(PREFS_EVENT, p); };
  }, []);
  const pick = (change) => setPrefs(savePrefs(change));
  return (
    <Section title="Look and feel">
      <div className="grid gap-10">
        <div>
          <h3 className="field-label">Appearance</h3>
          <div className="grid grid-cols-2 gap-3 max-w-md">
            {[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([id, label, Icon]) => (
              <Choice key={id} selected={theme === id} label={`${label} appearance`} onClick={() => applyTheme(id)}>
                <MiniApp dark={id === 'dark'} />
                <span className="choice-label"><Icon className="w-4 h-4" />{label}</span>
              </Choice>
            ))}
          </div>
        </div>
        <div>
          <h3 className="field-label">Background</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {BACKGROUNDS.map(b => (
              <Choice key={b.id} selected={prefs.bg === b.id} label={b.name} title={b.by ? `Photo by ${b.by} on Unsplash` : b.name} onClick={() => pick({ bg: b.id })}>
                <span className="choice-photo">{b.thumb ? <img src={b.thumb} alt="" loading="lazy" /> : <span className="choice-paper" />}</span>
              </Choice>
            ))}
          </div>
        </div>
        <div className="grid gap-10 xl:grid-cols-2">
          <div>
            <h3 className="field-label">Interface font</h3>
            <div className="grid grid-cols-2 gap-3">
              {UI_FONTS.map(f => (
                <Choice key={f.id} selected={prefs.ui === f.id} label={f.name} onClick={() => pick({ ui: f.id })} className="text-left">
                  <span className="block px-4 pt-3 text-[40px] leading-none text-ink" style={{ fontFamily: f.css }}>Aa</span>
                  <span className="block px-4 pt-2 text-[14px] text-body truncate" style={{ fontFamily: f.css }}>Conversation at your level.</span>
                  <span className="choice-label">{f.name}</span>
                </Choice>
              ))}
            </div>
          </div>
          <div className="flex flex-col">
            <h3 className="field-label">Arabic font</h3>
            <div className="grid grid-cols-2 gap-3">
              {AR_FONTS.map(f => (
                <Choice key={f.id} selected={prefs.ar === f.id} label={f.name} onClick={() => pick({ ar: f.id })} className="text-left">
                  <span className="block px-4 pt-2 text-[30px] leading-[1.5] text-ink text-right truncate" dir="rtl" lang="ar" style={{ fontFamily: f.css }}>قَرَأْتُ الكِتابَ</span>
                  <span className="choice-label">{f.name}</span>
                </Choice>
              ))}
            </div>
            {/* the chosen Arabic font in a sentence, each word with its dictionary popup */}
            <p className="flex-1 flex items-center justify-center flex-wrap gap-x-1.5 mt-3 font-arabic text-[26px] leading-[1.6] text-ink" dir="rtl" lang="ar">
              {SAMPLE.map(([w, rank, lemma, gloss], i) => (
                <Popup key={i} tabIndex={0} content={<WordCard arabic={lemma} gloss={gloss} rank={rank} />}
                       className="relative inline-block px-0.5 rounded cursor-help transition-colors hover:bg-raised focus-visible:bg-raised">{w}</Popup>
              ))}
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
};

// ---- Account ----
const Account = ({ user, onUser, onSignIn }) => (
  <Section title={user ? 'Your account' : onSignIn ? 'Save your progress' : 'Guest preview'}>
    {user ? (
      <div className="grid gap-4 max-w-xl">
        <div className="flex items-center gap-4">
          <PictureTile user={user} className="w-11 h-11 rounded-[11px]" />
          <div className="min-w-0">{user.name && <p className="font-semibold text-ink truncate">{user.name}</p>}<p className="text-[14px] text-muted truncate">{user.email}</p></div>
          <button type="button" onClick={async () => { await signOut(); window.location.reload(); }} className="btn-ghost ml-auto"><LogOut className="w-4 h-4" />Sign out</button>
        </div>
        {user.twilio_number && <div className="-mx-4 border-b border-line"><SmsSetting user={user} onUser={onUser} /></div>}
      </div>
    ) : !onSignIn ? <p className="text-body">This local preview saves your words for this browser session only.</p> : (
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <p className="text-[16px] text-body max-w-xl">As a guest, your words are saved in this browser session only. Sign in to keep them and use them on other devices.</p>
        <button type="button" onClick={onSignIn} className="btn-primary"><LogIn className="w-4 h-4" />Sign in or create an account</button>
      </div>
    )}
  </Section>
);

// ---- The Profile page ----
const ProfileView = ({ calibrationCue, user, onUser, onGo, onSignIn }) => {
  const [atlas, setAtlas] = useState(null), [occ, setOcc] = useState(null), [srs, setSrs] = useState(null);
  useEffect(() => {
    fetch(`${API}/api/atlas`).then(r => r.json()).then(d => typeof d?.states === 'string' && setAtlas(d)).catch(() => {});
    fetch(`${API}/api/atlas/occurrences`).then(r => r.text()).then(t => t && setOcc(t.split(',').map(Number))).catch(() => {});
    fetch(`${API}/api/srs?tz=${TZ}`).then(r => r.json()).then(d => d?.history && setSrs(d)).catch(() => {});
  }, []);
  const states = atlas?.states;
  const model = useMemo(() => coverageModel(states, occ), [states, occ]);
  const known = useMemo(() => (states ? [...states].filter(c => c === 'k').length : null), [states]);

  return (
    <div className="profile-view px-4 md:px-8 lg:px-10 py-5 lg:py-8 max-w-[1320px] mx-auto w-full grid grid-cols-[minmax(0,1fr)] gap-5">
      <h1 className="sr-only">Your profile</h1>
      <Hero user={user} model={model} known={known} onGo={onGo} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Section title="Your Arabic age" aside={<button onClick={() => onGo('calibrate')} aria-label="Calibrate" className="btn-line px-3"><Gauge size={18}/>{calibrationCue || 'Calibrate'}</button>}>
          <ProgressHero states={states} occ={occ} onCalibrate={() => onGo('calibrate')} stacked />
        </Section>
        <Milestones model={model} onGo={onGo} />
      </div>
      <Rhythm srs={srs} onGo={onGo} />
      <Personalise />
      <Account user={user} onUser={onUser} onSignIn={onSignIn} />
    </div>
  );
};

export default ProfileView;
