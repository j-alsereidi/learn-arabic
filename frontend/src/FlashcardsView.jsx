import React, { useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react';
import { Eye, Check, X, Sparkles, CalendarDays, Layers, Flame, TriangleAlert, RotateCw, Loader, GraduationCap, Trash2, BookPlus, WandSparkles } from 'lucide-react';
import { formatGloss, Popup, WordCard } from './Gloss';
import { PageHeader, Guide, useGuide, usePhone } from './ui';
import { afterRemoval, newLeft, pick, reviewQueue, reviewUrl } from './reviewQueue';
import WordSheet from './WordSheet';

const API_BASE = process.env.REACT_APP_API_URL || '';
const TZ = new Date().getTimezoneOffset();
const plural = (n, word) => `${word}${n === 1 ? '' : 's'}`;
const firstSense = (gloss) => formatGloss(gloss).split('; ')[0];
const days = (d) => d < 1 / 24 ? 'now' : d < 1 ? Math.round(d * 24) + 'h' : d < 60 ? Math.round(d) + 'd' : d < 730 ? Math.round(d / 30) + 'mo' : (d / 365).toFixed(1) + 'y';
export const localDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// ---- forecast: app_package/srs.py's model run forward (keep the two in sync) ----
const T = 0.2, SLIP = 0.05, GUESS = 0.2, KNOWN_AT = 0.95, DEMOTE_AT = 0.8, RETENTION = 0.9;
const recall = (S, d) => Math.pow(0.9, Math.max(0, d) / S);
function update(w, ok, t) {
  const R = recall(w.S, t - w.last), hit = (1 - SLIP) * R;
  const post = ok ? w.L * hit / (w.L * hit + (1 - w.L) * GUESS) : w.L * (1 - hit) / (w.L * (1 - hit) + (1 - w.L) * (1 - GUESS));
  const L = post + (1 - post) * T;
  const status = L >= KNOWN_AT ? 'known' : w.status === 'known' && L >= DEMOTE_AT ? 'known' : 'learning';
  return { L, S: ok ? w.S * (2 + 10 * (1 - R)) : Math.max(0.2, w.S * 0.35), last: t, status };
}
function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Expected reviews per day for the words you've studied so far: each due review is answered at the 90% target
// and reschedules the word, so later re-reviews count too. New words aren't included, so it tapers off as
// words settle. A backlog is spread over a week.
function forecast(states, horizon = 90, runs = 6) {
  const out = new Float64Array(horizon);
  for (let run = 0; run < runs; run++) {
    const r = rng(1000 + run);
    const ws = states.map(([L, S, last, status]) => ({ L, S, last, status, due: last + S < 0 ? r() * 7 : last + S }));
    for (let d = 0; d < horizon; d++) {
      for (const w of ws) {
        if (w.due >= d + 1) continue;
        const t = Math.max(d + 0.5, w.due), ok = r() < RETENTION;
        out[d] += (ok ? 1 : 2) / runs;  // a miss comes back once more in the same session
        Object.assign(w, update(w, ok, t)); w.due = w.last + w.S;
      }
    }
  }
  return out;
}

// ---- the number in the headline: drops in from above whenever it goes down ----
const Tick = ({ value }) => {
  const prev = useRef(value), [n, setN] = useState(0);
  useEffect(() => { if (value < prev.current) setN(k => k + 1); prev.current = value; }, [value]);
  return <span key={n} className={n ? 'fc-tick' : 'inline-block'}>{value}</span>;
};

// ---- calendar heatmap: past reviews in green, the forecast in blue ----
const PAST = ['var(--past-1)', 'var(--past-2)', 'var(--past-3)', 'var(--past-4)'], FUTURE = ['var(--future-1)', 'var(--future-2)', 'var(--future-3)', 'var(--future-4)'];
const Heatmap = ({ past, future }) => {
  const ref = useRef(null), [width, setWidth] = useState(800), [tip, setTip] = useState(null), [sel, setSel] = useState(null);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const cell = 12, gap = 3, step = cell + gap, left = 22, top = 18;
  const fit = Math.max(16, Math.min(40, Math.floor((width - left) / 17)));
  const ahead = Math.min(12, Math.round(fit / 3)), back = fit - ahead - 1, weeks = back + ahead + 1;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7, start = -(back * 7 + dow);  // Monday-first columns
  const dateAt = (off) => { const d = new Date(today); d.setDate(d.getDate() + off); return d; };
  const all = [...Object.values(past), ...future].filter(v => v >= 0.5).sort((a, b) => a - b);
  const top90 = all[Math.floor(all.length * 0.9)] || 1;
  const shade = (v, pal) => pal[Math.min(3, Math.floor(4 * v / (top90 + 1)))];
  const cells = [], months = [], info = {};
  let lastMonth = -1, lastLabel = -9;
  for (let w = 0; w < weeks; w++) {
    const first = dateAt(start + w * 7);
    if (first.getMonth() !== lastMonth) {
      lastMonth = first.getMonth();
      if (w < weeks - 2 && w - lastLabel >= 3) { lastLabel = w; months.push([w, first.toLocaleString('en', { month: 'short' })]); }
    }
    for (let d = 0; d < 7; d++) {
      const off = start + w * 7 + d;
      if (off > ahead * 7 + (6 - dow)) continue;
      const done = off <= 0 ? past[localDay(dateAt(off))] || 0 : 0;
      const reviewed = off < 0 || (off === 0 && done > 0);  // reviews done win over the forecast, today included
      const v = reviewed ? done : future[off] || 0;
      const fill = reviewed ? (v ? shade(v, PAST) : 'var(--calendar-empty)') : (v >= 0.5 ? shade(v, FUTURE) : 'var(--calendar-empty)');
      info[off] = { v, reviewed };
      cells.push(<rect key={off} x={left + w * step} y={top + d * step} width={cell} height={cell} rx={3} fill={fill}
        stroke={off === sel ? 'rgb(var(--focus))' : off === 0 ? 'var(--calendar-today)' : undefined} strokeWidth={off === sel ? 2 : 1.5} data-off={off} />);
    }
  }
  const describe = (o) => {
    const v = Math.round(info[o].v), r = info[o].reviewed;
    const date = dateAt(o).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
    return { date, text: o < 0 ? (v ? `${v} reviews` : 'No reviews') : o === 0 ? (r ? `Today: ${v} reviews` : `Today: ${v} cards`) : `Forecast: ≈ ${v} reviews` };
  };
  // Mouse: hover; keyboard: arrows walk the days (← → a week, ↑ ↓ a day). The line under the calendar gives the
  // headline numbers without either (the squares are too small to be tap targets).
  const onMove = (e) => {
    const off = e.target.dataset?.off;
    if (off === undefined) return setTip(null);
    setTip({ x: e.clientX, y: e.clientY, ...describe(+off) });
  };
  const onKey = (e) => {
    const stepBy = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!stepBy) return;
    e.preventDefault(); e.stopPropagation();
    const next = sel == null ? 0 : sel + stepBy;
    if (!(next in info)) return;
    setSel(next);
    const r = ref.current.querySelector(`[data-off="${next}"]`).getBoundingClientRect();
    setTip({ x: r.right, y: r.bottom, ...describe(next) });
  };
  return (
    <div ref={ref} onMouseMove={onMove} onMouseLeave={() => setTip(null)} tabIndex={0} onKeyDown={onKey}
         onBlur={() => { setSel(null); setTip(null); }} aria-label="Review calendar. Use the arrow keys to read each day." className="rounded outline-offset-4">
      <svg viewBox={`0 0 ${left + weeks * step} ${top + 7 * step}`} className="block w-full h-auto" role="img" aria-label="Review heatmap">
        {months.map(([w, m]) => <text key={w} x={left + w * step} y={11} fill="rgb(var(--muted))" fontSize={10}>{m}</text>)}
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, d) => <text key={d} x={4} y={top + d * step + 10} fill="rgb(var(--muted))" fontSize={10}>{l}</text>)}
        {cells}
      </svg>
      {tip && (
        <div className="fixed z-50 pointer-events-none pop px-3 py-2 text-xs"
             style={{ left: Math.min(tip.x + 12, window.innerWidth - 180), top: tip.y + 14 }}>
          <b className="font-medium text-ink">{tip.date}</b><br /><span className="text-muted">{tip.text}</span>
        </div>
      )}
    </div>
  );
};

export function streaks(history) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const has = (off) => { const d = new Date(today); d.setDate(d.getDate() + off); return !!history[localDay(d)]; };
  let current = 0;
  for (let off = has(0) ? 0 : -1; has(off); off--) current++;
  let longest = 0, run = 0;
  for (let off = -400; off <= 0; off++) { run = has(off) ? run + 1 : 0; longest = Math.max(longest, run); }
  return { current, longest, total: Object.values(history).reduce((a, b) => a + b, 0) };
}

// onTutor: go to the Tutor (offered once today's cards are done); onOpenWord: show a word on Atlas;
// onAutoCreate: Atlas's auto-create flashcards tool
const FlashcardsView = ({ onTutor, onOpenWord, onAutoCreate, session, startSchedule = false }) => {
  const phone = usePhone();
  const [schedule, setSchedule] = useState(startSchedule);
  const [picker, setPicker] = useState(null);
  const [replacement, setReplacement] = useState(null);
  const guide = useGuide('flashcards');
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [s, setS] = useState(null);
  useLayoutEffect(() => {
    if (session && s && !s.practice) session.current = s;
  }, [s, session]);
  const ref = useRef(s); ref.current = s;
  const [swipe, setSwipe] = useState(() => window.matchMedia('(max-width: 767px), (pointer: coarse)').matches);
  const cardRef = useRef(null), drag = useRef(null), saveTimer = useRef(null);
  const [draftNew, setDraftNew] = useState(null);  // the slider while it's held: only the heatmap follows it
  const [diac, setDiac] = useState({});  // card key -> diacritized sentence
  const [diacReady, setDiacReady] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(null); // the card (keyOf) whose Delete was clicked once (a second click deletes)
  useEffect(() => {
    if (!deleteArmed) return;
    const timeout = setTimeout(() => setDeleteArmed(null), 4000);
    return () => clearTimeout(timeout);
  }, [deleteArmed]);
  const [practiceState, setPracticeState] = useState(null); // free practice once you're done: null, 'loading', or 'none' to practise
  const keyOf = (c) => c.tatoeba_id != null ? `t${c.tatoeba_id}` : `s${c.sentence_id}`;
  const diacOf = (c) => c.diac ?? diac[keyOf(c)];
  const fetchDiac = (cards) => cards.length ? fetch(`${API_BASE}/api/srs/diac`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cards: cards.map(c => ({ sentence_id: c.sentence_id, tatoeba_id: c.tatoeba_id })) }),
  }).then(r => r.json()).then(d => setDiac(p => ({ ...p, ...d }))).catch(err => console.error('Diacritics failed:', err)) : Promise.resolve();

  // History, learning words and forecast inputs; doneAtLoad keeps this session's cards from being counted twice
  const refresh = () => fetch(`${API_BASE}/api/srs?tz=${TZ}`).then(r => r.json()).then(d => setData({ ...d, doneAtLoad: ref.current?.done ?? 0 }));

  useEffect(() => {
    fetch(reviewUrl(session)).then(r => r.json()).then(d => {
      const queue = reviewQueue(d, session?.current);
      setData({ ...d, doneAtLoad: queue.done });
      setS(queue);
      // diacritics for today's cards (computed once per sentence, then stored); wait briefly so the first card doesn't change
      const today = [...d.due, ...d.new.slice(0, Math.max(0, d.newPerDay - d.newToday))];
      Promise.race([fetchDiac(today), new Promise(r => setTimeout(r, 3000))]).then(() => setDiacReady(true));
    }).catch(() => setFailed(true));
    const mq = window.matchMedia('(max-width: 767px), (pointer: coarse)');
    const onChange = (e) => setSwipe(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [session]);

  const grade = async (ok) => {
    const st = ref.current;
    if (!st?.cur || st.busy) return;
    const { card, isNew } = st.cur;
    const missedIds = [...st.missed].map(i => card.words[i][1]).filter(Boolean);
    setS(p => ({ ...p, busy: true, flipped: true, error: false }));
    const dir = ok ? 1 : -1, el = cardRef.current;
    const fling = () => {  // right for correct, left for missed (a swipe has already thrown it); the next card slides in from the other side
      if (el && !swipe) {
        el.style.transition = 'transform .15s ease-out, opacity .15s ease-out';
        el.style.transform = `translateX(${dir * 120}%) rotate(${dir * 5}deg)`;
        el.style.opacity = 0;
      }
    };
    if (st.practice) {  // free practice: nothing recorded, nothing comes back
      fling();
      return setTimeout(() => setS(p => pick({ ...p, done: p.done + 1, enter: dir > 0 ? 'l' : 'r' })), 150);
    }
    let res;
    try {
      const r = await fetch(`${API_BASE}/api/srs/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: card.target, lemmas: card.words.map(w => w[1]).filter(Boolean), missed: missedIds, ok, intro: isNew,
                               sentence_id: card.sentence_id, tatoeba_id: card.tatoeba_id }),
      });
      res = await r.json();
      if (!r.ok) throw new Error(res.error);
    } catch (e) {
      console.error('Review not saved:', e);
      if (cardRef.current) cardRef.current.style.transform = '';
      return setS(p => ({ ...p, busy: false, error: true }));
    }
    const targetOk = ok && !missedIds.includes(card.target);
    setS(p => ({ ...p, requeue: targetOk ? null : { ...card, sentence_id: res.sentence_id, tatoeba_id: null, diac: diacOf(card) } }));
    fling();
    setTimeout(() => {
      setS(p => pick({ ...p, done: p.done + 1, enter: dir > 0 ? 'l' : 'r' }));
      refresh().catch(err => console.error('Refresh failed:', err));
    }, 150);
  };

  const flip = () => setS(p => p.busy ? p : { ...p, flipped: !p.flipped });
  const toggleWord = (i) => setS(p => {
    if (p.busy || !p.cur || !p.flipped || !p.cur.card.words[i][1]) return p;
    const missed = new Set(p.missed);
    missed.has(i) ? missed.delete(i) : missed.add(i);
    return { ...p, missed };
  });

  useEffect(() => {
    const onKey = (e) => {
      const st = ref.current;
      if (!st?.cur || st.busy || picker || guide.open || (phone && schedule) || e.target.closest?.('input, textarea, select, button')) return;
      const k = e.key;
      if (k === ' ') { e.preventDefault(); flip(); }
      else if (!st.flipped) { if (k === 'Enter') { e.preventDefault(); flip(); } }
      else if (['1', 'ArrowLeft'].includes(k)) grade(false);
      else if (['2', 'ArrowRight', 'Enter'].includes(k)) { e.preventDefault(); grade(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });  // re-bound each render, so `swipe` and `grade` are current

  // Done for today: free practice over every card, which records nothing (your schedule stays as it is)
  const stopPractice = () => setS(p => ({ ...p, cur: null, reviews: [], practice: false, done: p.practiceFrom }));

  // Delete the card on screen (two clicks), then carry on with the next one. A suggested card (from Tatoeba, not
  // in the deck yet) isn't suggested again, and doesn't count as one of today's new words.
  const deleteCard = async () => {
    const card = ref.current?.cur?.card;
    if (!card || ref.current.busy) return;
    if (deleteArmed !== keyOf(card)) return setDeleteArmed(keyOf(card));
    setDeleteArmed(null);
    setS(p => ({ ...p, busy: true, error: false }));
    const r = await (card.sentence_id != null ? fetch(`${API_BASE}/api/delete-sentence/${card.sentence_id}`, { method: 'DELETE' })
      : fetch(`${API_BASE}/api/srs/skip`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tatoeba_id: card.tatoeba_id }) })).catch(() => null);
    if (!r?.ok) return setS(p => ({ ...p, busy: false, error: true }));
    setPicker({ card, removed: true });
  };

  const cardAdded = (result) => {
    if (!result) return;
    if (result.changedId) {
      if (result.deleted && result.changedId === replacement?.sentence_id) setReplacement(null);
      setPicker(p => ({ ...p, reload: true, removed: p.removed || (result.deleted && result.changedId === p.card.sentence_id) }));
      return;
    }
    const { sentence, sentenceId, word } = result;
    if (picker.removed && !replacement && sentenceId) {
      const card = {
        target: word.lemma_id, ar: sentence.ar, en: sentence.en, sentence_id: sentenceId,
        cards: Math.max(1, picker.card.cards + Number(picker.card.sentence_id == null)),
        words: sentence.words.map(([token, , id]) => [token, id, ...(word.dictionary[id] || [])]),
      };
      setReplacement(card);
      setDiac(d => ({ ...d, [keyOf(card)]: undefined }));
      fetchDiac([card]);
    } else if (replacement) {
      setReplacement(p => ({ ...p, cards: p.cards + 1 }));
    } else {
      setS(p => ({ ...p, cur: { ...p.cur, card: { ...p.cur.card, cards: p.cur.card.cards + 1 } } }));
    }
  };

  const closePicker = () => {
    if (picker.removed) setS(p => afterRemoval(p, replacement));
    setPicker(null);
    setReplacement(null);
    if (picker.reload) {
      fetch(reviewUrl(session)).then(r => r.json()).then(d => {
        const queue = reviewQueue(d, ref.current);
        setS(queue);
        setData({ ...d, doneAtLoad: queue.done });
        if (queue.cur) fetchDiac([queue.cur.card]);
      }).catch(() => setFailed(true));
    } else refresh().catch(err => console.error('Refresh failed:', err));
  };

  // Suggested cards for the next most frequent words, on or off: the new words in the queue follow
  const setAutoNew = async (on) => {
    setData(d => ({ ...d, autoNew: on }));
    try {
      await fetch(`${API_BASE}/api/srs/settings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ autoNew: on }) });
      const d = await fetch(`${API_BASE}/api/srs?tz=${TZ}`).then(r => r.json());
      const fresh = d.new.filter(c => c.target !== ref.current?.cur?.card.target);  // not the card on screen again
      await Promise.race([fetchDiac(fresh.slice(0, Math.max(0, d.newPerDay - d.newToday))), new Promise(r => setTimeout(r, 3000))]);
      setData({ ...d, doneAtLoad: ref.current?.done ?? 0 });
      setS(p => { const q = { ...p, newCards: fresh, newShown: 0, newToday: d.newToday }; return q.cur ? q : pick(q); });
    } catch (err) {
      console.error('Setting not saved:', err);
    }
  };

  const startPractice = async () => {
    setPracticeState('loading');
    try {
      const d = await fetch(`${API_BASE}/api/srs?tz=${TZ}&practice`).then(r => r.json());
      if (!d.due.length) return setPracticeState('none');
      await Promise.race([fetchDiac(d.due), new Promise(r => setTimeout(r, 3000))]);
      setS(p => pick({ ...p, reviews: d.due, practice: true, practiceFrom: p.done }));
      setPracticeState(null);
    } catch (err) {
      console.error('Practice failed:', err);
      setPracticeState(null);
    }
  };

  const commitNew = (n) => {  // on release: the queue, the headline and the saved setting follow the slider
    setDraftNew(null);
    if (n === s.newPerDay) return;
    fetchDiac(s.newCards.slice(0, Math.max(0, n - s.newToday)).filter(c => !diac[keyOf(c)]));
    setS(p => { const q = { ...p, newPerDay: n }; return q.cur ? q : pick(q); });  // raising it after finishing starts the extra words
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => fetch(`${API_BASE}/api/srs/settings`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ newPerDay: n }),
    }).catch(err => console.error('Setting not saved:', err)), 400);
  };

  const sliderNew = draftNew ?? s?.newPerDay;
  const future = useMemo(() => data ? Array.from(forecast(data.states)) : [], [data]);
  const stats = useMemo(() => data ? streaks(data.history) : null, [data]);

  if (failed) return <p className="text-muted mt-20">Couldn't load your flashcards.</p>;
  if (!s) return <div className="flex justify-center py-32 text-muted"><Loader className="w-6 h-6 animate-spin" aria-label="Loading" /></div>;

  const left = newLeft(s), remaining = (s.cur ? 1 : 0) + s.reviews.length + left;
  const todayKey = localDay(new Date());
  const doneSince = (s.practice ? s.practiceFrom : s.done) - data.doneAtLoad;  // reviews this session the loaded history doesn't include yet (practice doesn't count)
  const heatFuture = [...future]; heatFuture[0] = (data.history[todayKey] || 0) + doneSince + (s.practice ? 0 : remaining);
  const cur = s.cur, card = cur?.card, canGrade = cur && s.flipped;
  const diacTokens = card && diacOf(card)?.split(' ');
  const target = card?.words.find(w => w[1] === card.target);

  // ---- swipe (phones): drag the card sideways to grade, tap to flip ----
  const onDown = (e) => {
    if (!swipe || s.busy) return;
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, moved: false, word: e.target.closest('[data-i]') };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const onMove = (e) => {
    const d = drag.current; if (!d) return;
    d.dx = e.clientX - d.x;
    if (Math.abs(d.dx) > 6 || Math.abs(e.clientY - d.y) > 6) d.moved = true;
    const x = canGrade ? d.dx : d.dx * 0.2;
    cardRef.current.style.transition = 'none';
    cardRef.current.style.transform = `translateX(${x}px) rotate(${x / 25}deg)`;
    cardRef.current.style.setProperty('--ok', canGrade ? Math.max(0, d.dx / 100) : 0);
    cardRef.current.style.setProperty('--miss', canGrade ? Math.max(0, -d.dx / 100) : 0);
  };
  const onUp = (e) => {
    const d = drag.current; if (!d) return;
    drag.current = null;
    const el = cardRef.current;
    el.style.transition = '';
    el.style.setProperty('--ok', 0); el.style.setProperty('--miss', 0);
    if (e.type === 'pointerup' && canGrade && Math.abs(d.dx) > 90 && Math.abs(d.dx) > Math.abs(e.clientY - d.y)) {
      el.style.transform = `translateX(${Math.sign(d.dx) * 600}px) rotate(${Math.sign(d.dx) * 20}deg)`;
      return grade(d.dx > 0);
    }
    el.style.transform = '';
    if (!d.moved && e.type === 'pointerup') d.word ? toggleWord(+d.word.dataset.i) : flip();
  };

  // Front: just the sentence (a click anywhere flips it). Back: hover or focus a word for its dictionary entry, click it
  // (or Enter) to mark it missed.
  const words = (back) => card.words.map(([tok, id, lemma, gloss], i) => (
    <span key={i} data-i={back ? i : undefined}
      role={back && id ? 'button' : undefined} tabIndex={back && id && s.flipped ? 0 : undefined} aria-pressed={back && id ? s.missed.has(i) : undefined}
      onClick={back ? (e) => { if (!swipe && id) { e.stopPropagation(); toggleWord(i); } } : undefined}
      onKeyDown={back && id ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggleWord(i); } } : undefined}
      className={`group/w relative inline-block min-w-11 py-1 px-1 text-center rounded transition-colors ${back && id ? 'cursor-pointer hover:bg-raised' : ''}
        ${back && s.missed.has(i) ? 'text-miss line-through decoration-2 bg-miss/10' : id === card.target ? 'text-signal' : 'text-ink'}`}>
      {diacTokens?.[i] ?? tok}
      {back && lemma && !s.busy && !phone && (
        <span dir="ltr" className={`${s.missed.has(i) ? '' : 'hidden group-hover/w:block group-focus/w:block'} absolute top-full left-1/2 -translate-x-1/2 mt-1 z-10 pop px-3 py-2 text-sm text-body whitespace-nowrap font-sans leading-snug no-underline`}>
          <span className="block font-arabic text-lg text-center">{lemma}</span>{firstSense(gloss)}
        </span>
      )}
    </span>
  ));
  const face = 'fc-face bg-surface border border-line rounded-lg flex flex-col justify-center gap-5 px-5 md:px-10 pt-14 pb-10 ' + (swipe ? 'min-h-[420px]' : 'min-h-[380px]');
  const sentenceClass = `font-arabic flex flex-wrap justify-center gap-x-3 gap-y-1 leading-[1.9] ${swipe ? 'text-[28px]' : 'text-[28px] md:text-[40px]'}`;
  const glossLine = target && <div className="text-center text-signal text-lg min-h-[1.75rem]"><span className="font-arabic">{target[2]}</span> · {firstSense(target[3])}</div>;

  const learning = [...data.learning].sort((a, b) => a.lemma_id - b.lemma_id);
  return (
    <div className="review-view lg:h-dvh lg:flex lg:flex-col gap-5 px-4 md:px-8 lg:px-10 py-5 lg:py-6 max-w-[1560px] mx-auto w-full" style={{ overflowX: 'clip' }}>
      <style>{`
        .fc-tick { display: inline-block; animation: fc-tick .35s var(--ease); }
        @keyframes fc-tick { from { transform: translateY(-.45em); opacity: 0; } }
        .fc-flip { display: grid; transition: transform .4s var(--ease); transform-style: preserve-3d; }
        .fc-flip.flipped { transform: rotateY(180deg); }
        .fc-face { grid-area: 1 / 1; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
        .fc-back { transform: rotateY(180deg); }
        .fc-flip:not(.flipped) .fc-back, .fc-flip.flipped .fc-face:not(.fc-back) { pointer-events: none; }  /* a hidden face can still catch clicks */
        .fc-card { --ok: 0; --miss: 0; transition: transform .25s; }
        .fc-enter-l { animation: fc-in-l .15s ease-out; }
        .fc-enter-r { animation: fc-in-r .15s ease-out; }
        @keyframes fc-in-l { from { transform: translateX(-120%); opacity: 0; } }
        @keyframes fc-in-r { from { transform: translateX(120%); opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .fc-tick, .fc-enter-l, .fc-enter-r { animation: none; } .fc-flip, .fc-card { transition: none; } }
        .fc-btn { min-width: 150px; min-height: 48px; }
      `}</style>

      <PageHeader title="Flashcards" tagline={remaining && !s.practice ? 'Get to work!' : 'You’re done for today.'} onGuide={guide.show} />
      <Guide id="flashcards" {...guide} />
      {picker && <WordSheet id={picker.card.target} exclude={picker.card.ar} removed={picker.removed} onClose={closePicker} onChange={cardAdded} />}
      {phone && <div className="flex items-center justify-between gap-2 shrink-0">
        <div aria-live="polite" className="text-sm tabular-nums">
          <b className="font-semibold">{s.practice ? 'Practice' : remaining ? remaining + ' left' : 'Today'}</b>
          <span className="inline-flex items-center gap-1 ml-3 text-muted"><Check size={15}/>{s.done - (s.practice ? s.practiceFrom : 0)}</span>
        </div>
        <button className="btn-line px-3 text-sm" aria-pressed={schedule} onClick={() => setSchedule(!schedule)}>
          {schedule ? <Layers size={16} /> : <CalendarDays size={16} />}{schedule ? 'Review' : 'Schedule'}
        </button>
      </div>}
      {/* the workspace: today's session in the middle, the schedule and the learning list in the right rail */}
      <div className="review-body lg:flex-1 lg:min-h-0 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
      <div hidden={phone && schedule} className="review-session panel lg:min-h-0 lg:overflow-y-auto custom-scrollbar px-4 md:px-8 py-8">
      <header hidden={phone && !!cur} className="mb-8">
        <h2 className="t-h2 tabular-nums">
          {remaining ? <><Tick value={remaining} /> {plural(remaining, 'card')} {s.practice ? 'to review' : 'due today'}</> : s.done ? 'All done for today' : 'No flashcards to review'}
        </h2>
        {left > 0 && <p className="mt-2 text-[18px] leading-relaxed text-muted">You'll learn <b className="font-semibold text-ink"><Tick value={left} /> new {plural(left, 'word')}</b></p>}
        {!remaining && !s.practice && (
          <p className="mt-2 text-[18px] leading-relaxed text-muted">
            {/* a span, not a <button>: buttons are always inline-block, so the phrase couldn't wrap like text */}
            <span role="button" tabIndex={0} onClick={onAutoCreate} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAutoCreate?.(); } }}
                  className="py-3 text-ink font-medium cursor-pointer underline decoration-line hover:decoration-ink decoration-2 underline-offset-4">Automatically add comprehensible flashcards</span> on Atlas
          </p>
        )}
      </header>

      {!cur && diacReady && (
        <div className="flex flex-wrap gap-3 mb-10">
          <button onClick={onTutor} className="fc-btn btn-primary">
            <GraduationCap className="w-5 h-5" />Chat with your tutor
          </button>
          {data.states.length > 0 && practiceState !== 'none' && (
            <button onClick={startPractice} disabled={practiceState === 'loading'} className="fc-btn btn-line">
              {practiceState === 'loading' ? <Loader className="w-5 h-5 animate-spin" /> : <RotateCw className="w-5 h-5" />}Continue reviewing
            </button>
          )}
        </div>
      )}

      {cur && !diacReady && <div className="flex justify-center py-24 text-muted"><Loader className="w-6 h-6 animate-spin" aria-label="Loading" /></div>}
      {cur && diacReady && (
        <section className="review-stage max-w-3xl mx-auto mb-14 select-none">
          <div className="h-0.5 bg-line mb-2 overflow-hidden">
            <div className="h-full bg-ink transition-all duration-300" style={{ width: `${100 * s.done / (s.done + remaining)}%` }} />
          </div>
          <div className="review-tools flex items-center flex-wrap justify-between mb-2 text-muted">
            <span className="inline-flex items-center gap-2 tabular-nums text-[12px] tracking-wider min-w-0" title="Flashcards for this word">
              {target && <button disabled={s.busy} onClick={() => onOpenWord?.(card.target)} title="Show on Atlas" aria-label="Show on Atlas" className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] font-arabic text-[22px] normal-case tracking-normal text-signal leading-none mr-1 hover:underline underline-offset-4" dir="rtl">{target[2]}</button>}
              {card.tatoeba_id != null ? <WandSparkles aria-label="Autopilot" className="text-signal" size={18}/> :
                <><Layers className="w-4 h-4" />{card.cards}<span className="sr-only">{plural(card.cards, 'card')}</span></>}
            </span>
            <div className="flex items-center gap-1">
              {!s.practice && (
                <button disabled={s.busy} onClick={deleteCard} onMouseLeave={() => { if (!swipe) setDeleteArmed(null); }} aria-label={deleteArmed === keyOf(card) ? 'Confirm deletion' : 'Delete this card'} title="Delete this card"
                        className={`inline-flex items-center gap-2 min-h-[44px] min-w-[44px] justify-center rounded-md text-sm transition-colors ${deleteArmed === keyOf(card) ? 'bg-danger text-paper px-3' : 'hover:text-danger hover:bg-raised'}`}>
                  <Trash2 className="w-5 h-5" />{deleteArmed === keyOf(card) && 'Delete?'}
                </button>
              )}
              <button disabled={s.busy} onClick={() => setPicker({ card })} title="More cards for this word" aria-label="More cards for this word" className="icon-btn"><BookPlus className="w-5 h-5" /></button>
              {s.practice && <button onClick={stopPractice} title="Stop reviewing" aria-label="Stop reviewing" className="icon-btn"><X className="w-4 h-4" /></button>}
            </div>
          </div>
          <div className="review-scroll" key={s.done + '-' + keyOf(card)}>
          <div ref={cardRef} className={`fc-card relative ${s.done && s.enter ? 'fc-enter-' + s.enter : ''}`} style={{ perspective: 1400, touchAction: swipe ? 'pan-y' : undefined }}
               onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
               onClick={() => { if (!swipe) flip(); }}>
            <div className={`fc-flip cursor-pointer ${s.flipped ? 'flipped' : ''}`}>
              <div aria-hidden={s.flipped} className={face}>
                {cur.isNew && <span className={`absolute top-4 left-5 chip ${card.tatoeba_id != null ? 'bg-signal text-on-signal' : 'bg-slab text-on-slab'}`}>
                  {card.tatoeba_id != null ? <><WandSparkles size={15}/>Autopilot</> : <><Layers size={14}/>New word</>}
                </span>}
                <div dir="rtl" className={sentenceClass}>{words(false)}</div>
              </div>
              <div aria-hidden={!s.flipped} className={`${face} fc-back`}>
                <div dir="rtl" className={sentenceClass}>{words(true)}</div>
                {glossLine}
                {phone && s.missed.size > 0 && <div className="text-center text-miss text-sm">
                  {[...s.missed].map(i => <div key={i}>{card.words[i][0]} · {firstSense(card.words[i][3])}</div>)}
                </div>}
                <div className="text-center text-muted text-[18px]">{card.en}</div>
              </div>
            </div>
            {swipe && <>
              <span className="absolute top-5 right-5 px-3 py-1 border-2 border-ink text-ink rounded tabular-nums font-medium tracking-widest rotate-[8deg] pointer-events-none" style={{ opacity: 'var(--ok)' }}>Knew it</span>
              <span className="absolute top-5 left-5 px-3 py-1 border-2 border-miss text-miss rounded tabular-nums font-medium tracking-widest -rotate-[8deg] pointer-events-none" style={{ opacity: 'var(--miss)' }}>Missed</span>
            </>}
          </div>

          </div>
          <div className="review-grades flex gap-3 justify-center mt-5 flex-wrap">
              {!s.flipped ? <button disabled={s.busy} onClick={flip} title="Space" className="fc-btn btn-ink"><Eye className="w-5 h-5" />Reveal</button>
                : <>
                  <button disabled={s.busy} onClick={() => grade(false)} title="1 or ←" className="fc-btn btn border border-miss text-miss hover:bg-miss/10"><X className="w-5 h-5" />Missed</button>
                  <button disabled={s.busy} onClick={() => grade(true)} title="2 or →" className="fc-btn btn-ink"><Check className="w-5 h-5" />Correct</button>
                </>}
            </div>
          {s.error && <p role="alert" className="text-center text-danger text-sm mt-3">That review wasn't saved. Try again.</p>}
        </section>
      )}

      </div>
      <aside hidden={phone && !schedule} className="review-schedule panel lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-auto custom-scrollbar px-4 md:px-6 py-6">
      <div className="mb-8 shrink-0">
        <div className="flex justify-between items-end gap-3 flex-wrap mb-5">
          <h2 className="flex items-center gap-2 text-[22px] font-semibold tracking-tight text-ink"><CalendarDays className="w-5 h-5 text-muted" />Reviews</h2>
          <label className="daily-limit flex flex-wrap items-center gap-3 text-muted" title="New words per day">
            <Sparkles className="w-4 h-4 shrink-0" /><span className="eyebrow">New words per day</span>
            <input type="range" min="0" max="50" value={sliderNew} onChange={(e) => setDraftNew(+e.target.value)}
                   onPointerUp={(e) => commitNew(+e.target.value)} onKeyUp={(e) => commitNew(+e.target.value)} onBlur={(e) => commitNew(+e.target.value)}
                   aria-label="New words per day" className="w-24 sm:w-40" />
            <span className="min-w-[2ch] text-right tabular-nums font-medium text-ink ">{sliderNew}</span>
          </label>
        </div>
        <Heatmap past={{ ...data.history, [todayKey]: (data.history[todayKey] || 0) + doneSince }} future={heatFuture} />
        <div className="grid grid-cols-3 mt-6 border-t border-line">
          {[[`${stats.current} ${plural(stats.current, 'day')}`, 'current streak', true], [`${stats.longest} ${plural(stats.longest, 'day')}`, 'longest streak'], [(stats.total + doneSince).toLocaleString('en-US'), 'total reviews']].map(([v, label, flame], i) => (
            <div key={label} className={`pt-4 pr-3 ${i ? 'pl-4 border-l border-line' : ''}`}>
              <b className="flex items-center gap-2 text-[22px] sm:text-[28px] font-semibold tracking-[-0.02em] whitespace-nowrap text-ink tabular-nums">{flame && <Flame className="w-5 h-5 shrink-0 text-muted" />}{v}</b>
              <small className="eyebrow">{label}</small>
            </div>
          ))}
        </div>
      </div>

      <label className="shrink-0 border-y border-line py-5 mb-8 flex items-center justify-between gap-4 cursor-pointer group">
        <span><span className="flex items-center gap-2 text-[18px] font-medium text-ink"><WandSparkles className="w-4 h-4 text-muted" />Flashcard autopilot</span><span className="block text-sm text-muted mt-0.5">Just review cards, and ATLAS will automatically add the next most common words when you’re ready.</span></span>
        <input type="checkbox" checked={!!data.autoNew} onChange={(e) => setAutoNew(e.target.checked)} className="w-5 h-5 flex-none" />
      </label>

      {learning.length > 0 && (
        <div className="lg:flex-1 lg:min-h-0 flex flex-col">
          <h2 className="flex items-center gap-2 text-[22px] font-semibold tracking-tight text-ink mb-4"><Layers className="w-5 h-5 text-muted" />Learning <span className="text-[15px] font-normal text-muted tabular-nums">{learning.length}</span></h2>
          <div className="md:max-h-[420px] lg:max-h-none lg:flex-1 lg:min-h-[200px] md:overflow-y-auto custom-scrollbar md:-mr-2 md:pr-2">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-paper"><tr className="text-left text-[12px] font-medium text-muted shadow-[inset_0_-1px_0_rgb(var(--ink))]">
                <th className="py-2 px-2 font-semibold">Rank</th><th className="py-2 px-2 font-semibold">Word</th>
                <th className="py-2 px-2 font-semibold">Learned</th><th className="py-2 px-2 font-semibold text-right">Due</th><th className="max-md:hidden py-2 px-2 font-semibold text-right">Reviews</th><th className="w-7" />
              </tr></thead>
              <tbody>
                {learning.map(w => (
                  <tr key={w.lemma_id} onClick={() => onOpenWord?.(w.lemma_id)} title="Show on Atlas" tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onOpenWord?.(w.lemma_id); } }}
                      className="border-b border-line cursor-pointer hover:bg-surface focus-visible:bg-surface transition-colors">
                    <td className="py-2 px-2 tabular-nums text-xs text-muted">#{w.lemma_id}</td>
                    {/* the meaning pops up on hover or focus, as in sentences */}
                    <td className="py-2 px-2">
                      <Popup content={<WordCard arabic={w.plaintext} gloss={w.translation} rank={w.lemma_id} />} className="inline-block">
                        <span className="font-arabic text-[22px] rounded px-1 hover:bg-raised" dir="rtl">{w.plaintext}</span>
                      </Popup>
                    </td>
                    <td className="py-2 px-2"><div className="w-14 h-1 bg-line overflow-hidden"><div className="h-full" style={{ width: `${w.L * 100}%`, background: w.L >= KNOWN_AT ? 'rgb(var(--ink))' : 'rgb(var(--signal))' }} /></div></td>
                    <td className={`py-2 px-2 text-right whitespace-nowrap tabular-nums text-[14px]  ${w.due <= 0 ? 'text-ink font-semibold' : 'text-body'}`}>{w.due <= 0 ? 'now' : 'in ' + days(w.due)}</td>
                    <td className="max-md:hidden py-2 px-2 text-right tabular-nums text-muted">{w.reps}</td>
                    <td className="py-2 pl-1">{w.lapses >= 4 && <span className="inline-flex text-muted" title={`Leech: missed ${w.lapses} times`} aria-label="Leech"><TriangleAlert className="w-4 h-4" /></span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </aside>
      </div>
    </div>
  );
};

export default FlashcardsView;
