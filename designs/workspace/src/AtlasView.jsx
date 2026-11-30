import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { Search, Plus, Check, Copy, Pencil, X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize2, Loader, ChevronDown, BookPlus, WandSparkles, ListOrdered } from 'lucide-react';
import Gloss, { formatGloss } from './Gloss';
import ProgressHero from './ProgressHero';
import { PageHeader, Guide, useGuide } from './ui';
import { THEME_EVENT } from './theme';

const API_BASE = process.env.REACT_APP_API_URL || '';
const COLS = 200; // lemmas per heatmap row, by rank
const MAX_ADD = 100;
const STATE_COLOR = { k: 'var(--map-known)', u: 'var(--map-unknown)' }; // known, unknown
const post = (path, body) => fetch(`${API_BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const isTyping = (el) => el.closest?.('input, textarea, select, [contenteditable="true"]');

// A sentence's tokens with unknown words in the signal colour (the focused word underlined); with a dictionary, hovering
// or focusing a word shows its lemma. onWord: choosing another unknown word focuses it (learning it makes the sentence readable).
const Marked = ({ words, dictionary, onWord }) => words.map(([w, target, id, unknown], i) => {
  const text = target ? <span className="text-signal border-b-2 border-signal">{w}</span>
    : unknown && onWord ? <span role="button" tabIndex={0} className="inline-block min-w-11 text-center py-2 text-signal cursor-pointer underline-offset-4 hover:underline" onClick={(e) => { e.stopPropagation(); onWord(id); }}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onWord(id); } }}>{w}</span>
    : w;
  const entry = dictionary && id && dictionary[id];
  return (
    <React.Fragment key={i}>{i > 0 && ' '}{entry ? (
      <span tabIndex={unknown && onWord ? undefined : 0} className="relative group/w cursor-help rounded hover:bg-raised focus-within:bg-raised outline-none">
        {text}
        <span className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-1 z-20 hidden group-hover/w:block group-focus-within/w:block pop px-3 py-2 text-xs text-center" dir="ltr">
          <span className="block font-arabic text-[22px] text-ink whitespace-nowrap" dir="rtl">{entry[0]}</span>
          <Gloss text={entry[1]} />
        </span>
      </span>
    ) : text}</React.Fragment>
  );
});

// ---- Heatmap: every lemma by rank, on a canvas with its own pan/zoom camera ----
const Heatmap = ({ states, texts, focus, centerOn, onPick }) => {
  const wrap = useRef(null), canvas = useRef(null);
  const cam = useRef({ s: 0, x: 0, y: 0 }), size = useRef({ w: 0, h: 0 });
  const pointers = useRef(new Map()), gesture = useRef(null), frame = useRef(0);
  const [tip, setTip] = useState(null);
  const n = states.length, rows = Math.ceil(n / COLS);

  const clamp = useCallback(() => {
    const c = cam.current, { w, h } = size.current;
    c.s = Math.min(Math.max(c.s, w / COLS), 48); // fits the width at most zoomed out
    const cw = COLS * c.s, ch = rows * c.s;
    c.x = cw <= w ? (w - cw) / 2 : Math.min(0, Math.max(w - cw, c.x));
    c.y = ch <= h ? 0 : Math.min(0, Math.max(h - ch, c.y));
  }, [rows]);

  const draw = useCallback(() => {
    const cv = canvas.current; if (!cv || !size.current.w) return;
    const { w, h } = size.current, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = cv.getContext('2d');
    const theme = getComputedStyle(document.documentElement);
    const knownColor = theme.getPropertyValue('--map-known').trim();
    const unknownColor = theme.getPropertyValue('--map-unknown').trim();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // Each word is a dot: one path per state, filled once (tens of thousands of arcs stay fast this way)
    const { s, x, y } = cam.current, rad = Math.max(0.7, s * 0.42);
    const c0 = Math.max(0, Math.floor(-x / s)), c1 = Math.min(COLS - 1, Math.floor((w - x) / s));
    const r0 = Math.max(0, Math.floor(-y / s)), r1 = Math.min(rows - 1, Math.floor((h - y) / s));
    const known = new Path2D(), unknown = new Path2D();
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * COLS + c; if (i >= n) break;
        const cx = x + (c + 0.5) * s, cy = y + (r + 0.5) * s, path = states[i] === 'k' ? known : unknown;
        path.moveTo(cx + rad, cy); path.arc(cx, cy, rad, 0, 2 * Math.PI);
      }
    }
    ctx.fillStyle = unknownColor; ctx.fill(unknown);
    ctx.fillStyle = knownColor; ctx.fill(known);
    if (focus) {
      const i = focus - 1, cx = x + (i % COLS + 0.5) * s, cy = y + (Math.floor(i / COLS) + 0.5) * s, r = Math.max(s / 2 + 3, 8);
      const ring = () => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.stroke(); };
      ctx.lineWidth = 5; ctx.strokeStyle = theme.getPropertyValue('--map-outline').trim(); ring();
      ctx.lineWidth = 2.5; ctx.strokeStyle = theme.getPropertyValue('--map-focus').trim(); ring();
    }
  }, [states, focus, n, rows]);
  const redraw = useCallback(() => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(draw); }, [draw]);

  // Size and draw before the first paint, so the map appears at its final zoom instead of settling into it
  useLayoutEffect(() => {
    size.current = { w: wrap.current.clientWidth, h: wrap.current.clientHeight };
    cam.current.s = size.current.w / COLS;
    clamp(); draw();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(redraw, [redraw]);
  useEffect(() => {
    window.addEventListener(THEME_EVENT, redraw);
    return () => window.removeEventListener(THEME_EVENT, redraw);
  }, [redraw]);
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      const w = wrap.current.clientWidth, h = wrap.current.clientHeight;
      if (w === size.current.w && h === size.current.h) return;
      const fitted = cam.current.s <= size.current.w / COLS + 1e-6; // stay fitted if it was
      size.current = { w, h };
      if (fitted) cam.current.s = w / COLS;
      clamp(); redraw();
    });
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [clamp, redraw]);

  // Search and suggestions centre the word (zooming in); arrow keys just keep it in view
  useEffect(() => {
    if (!centerOn) return;
    const c = cam.current, i = centerOn.id - 1, { w, h } = size.current;
    const col = i % COLS, row = Math.floor(i / COLS);
    if (centerOn.follow) {
      const m = 2 * c.s, cx = c.x + col * c.s, cy = c.y + row * c.s;
      if (cx < m) c.x += m - cx; else if (cx + c.s > w - m) c.x -= cx + c.s - (w - m);
      if (cy < m) c.y += m - cy; else if (cy + c.s > h - m) c.y -= cy + c.s - (h - m);
    } else {
      c.s = Math.max(c.s, 14);
      c.x = w / 2 - (col + 0.5) * c.s; c.y = h / 2 - (row + 0.5) * c.s;
    }
    clamp(); redraw();
  }, [centerOn, clamp, redraw]);

  const zoomAt = (px, py, factor) => {
    const c = cam.current, s0 = c.s;
    c.s = s0 * factor; clamp();
    const k = c.s / s0; c.x = px - (px - c.x) * k; c.y = py - (py - c.y) * k;
    clamp(); redraw();
  };
  const at = (e) => { const r = canvas.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const hit = ({ x, y }) => {
    const c = cam.current, col = Math.floor((x - c.x) / c.s), row = Math.floor((y - c.y) / c.s), i = row * COLS + col;
    return col >= 0 && col < COLS && row >= 0 && i < n ? i + 1 : null;
  };

  // The wheel scrolls the page; only Ctrl/⌘ + wheel (also how trackpad pinches arrive) zooms the map
  useEffect(() => {
    const cv = canvas.current;
    const onWheel = (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); const p = at(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.01)); } };
    cv.addEventListener('wheel', onWheel, { passive: false });
    return () => cv.removeEventListener('wheel', onWheel);
  });

  // Pointer events: one finger/mouse pans, two fingers pinch-zoom, a tap without movement picks a word
  const startPan = (p) => { gesture.current = { type: 'pan', p0: p, cam0: { ...cam.current }, moved: false }; };
  const onPointerDown = (e) => {
    try { canvas.current.setPointerCapture(e.pointerId); } catch { /* not a live pointer; the gesture still works without capture */ }
    pointers.current.set(e.pointerId, at(e));
    setTip(null);
    if (pointers.current.size === 1) startPan(at(e));
    else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, cam0: { ...cam.current } };
    }
  };
  const onPointerMove = (e) => {
    const p = at(e);
    if (!pointers.current.has(e.pointerId)) {
      if (e.pointerType === 'mouse') { const id = hit(p); setTip(t => (t?.id === id ? t : id && { id, x: p.x, y: p.y })); }
      return;
    }
    pointers.current.set(e.pointerId, p);
    const g = gesture.current, c = cam.current;
    if (g?.type === 'pan') {
      const dx = p.x - g.p0.x, dy = p.y - g.p0.y;
      if (Math.hypot(dx, dy) > 6) g.moved = true;
      if (g.moved) { c.x = g.cam0.x + dx; c.y = g.cam0.y + dy; clamp(); redraw(); }
    } else if (g?.type === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = Math.min(Math.max(g.cam0.s * Math.hypot(a.x - b.x, a.y - b.y) / g.d0, size.current.w / COLS), 48);
      c.s = s; c.x = m.x - (g.m0.x - g.cam0.x) * (s / g.cam0.s); c.y = m.y - (g.m0.y - g.cam0.y) * (s / g.cam0.s);
      clamp(); redraw();
    }
  };
  const onPointerUp = (e) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (g?.type === 'pan' && !g.moved && pointers.current.size === 0) { const id = hit(at(e)); if (id) onPick(id); }
    if (pointers.current.size === 1) startPan([...pointers.current.values()][0]); // lifting one pinch finger keeps panning
    if (!pointers.current.size) gesture.current = null;
  };

  const zoomButton = (label, Icon, fn) => (
    <button onClick={fn} aria-label={label} title={label} className="w-11 h-11 grid place-items-center rounded-md bg-paper border border-line text-body hover:text-ink hover:border-ink transition-colors">
      <Icon className="w-4 h-4" />
    </button>
  );
  const center = () => ({ x: size.current.w / 2, y: size.current.h / 2 });

  return (
    <div ref={wrap} className="relative h-[55vh] lg:h-[calc(100dvh-170px)] lg:min-h-[420px] rounded-lg overflow-hidden bg-surface border border-line">
      <canvas
        ref={canvas}
        className="block w-full h-full cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onPointerLeave={() => setTip(null)}
      />
      {tip && (
        <div className="absolute pointer-events-none pop px-3 py-2 text-xs"
             style={{ left: Math.min(tip.x + 14, size.current.w - 140), top: Math.min(tip.y + 14, size.current.h - 60) }}>
          {texts && <div className="font-arabic text-lg text-ink" dir="rtl">{texts[tip.id - 1]}</div>}
          <span className="tabular-nums text-muted">#{tip.id.toLocaleString()}</span>
        </div>
      )}
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        {zoomButton('Zoom in', ZoomIn, () => { const p = center(); zoomAt(p.x, p.y, 1.6); })}
        {zoomButton('Zoom out', ZoomOut, () => { const p = center(); zoomAt(p.x, p.y, 1 / 1.6); })}
        {zoomButton('Fit', Maximize2, () => { cam.current = { s: 0, x: 0, y: 0 }; clamp(); redraw(); })}
      </div>
    </div>
  );
};

// ---- After adding flashcards: the deck's totals, rising from the old numbers to the new ----
const TotalsToast = ({ toast, onDone }) => {
  const [shown, setShown] = useState(toast.before);
  useEffect(() => {
    const rise = setTimeout(() => setShown(toast.after), 450), done = setTimeout(onDone, 2900);
    return () => { clearTimeout(rise); clearTimeout(done); };
  }, [toast, onDone]);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center pointer-events-none" role="status">
      <style>{`
        .totals-toast { animation: totals-in .3s var(--ease) both, totals-out .3s ease-in 2.6s forwards; }
        @keyframes totals-in { from { opacity: 0; transform: translateY(8px); } }
        @keyframes totals-out { to { opacity: 0; } }
        .totals-rise { display: inline-block; animation: totals-rise .35s var(--ease); }
        @keyframes totals-rise { from { transform: translateY(.5em); opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .totals-toast, .totals-rise { animation: none; } }
      `}</style>
      <div className="totals-toast bg-slab text-on-slab rounded-lg shadow-pop px-6 py-6 sm:px-10 sm:py-8 flex gap-8 sm:gap-14 text-left max-w-[calc(100vw-32px)]">
        {[[shown.cards, 'flashcards'], [shown.words, 'words']].map(([v, label]) => (
          <div key={label}>
            <div className="text-[clamp(36px,9vw,56px)] leading-none font-semibold tracking-[-0.03em] tabular-nums overflow-hidden"><span key={v} className="totals-rise">{v.toLocaleString('en-US')}</span></div>
            <div className="text-[12px] font-medium opacity-60 mt-2">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---- One Tatoeba sentence: click to select it for the Create flashcard button ----
const SentenceRow = ({ s, selected, onSelect, dictionary, onWord }) => {
  const [copied, setCopied] = useState(false);
  const copy = async (e) => { e.stopPropagation(); await navigator.clipboard.writeText(s.ar); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <div
      role="button" tabIndex={0} data-sentence aria-pressed={selected} onClick={onSelect}
      className={`my-2 p-4 rounded-md border grid grid-cols-[1fr_auto] gap-x-3 items-center cursor-pointer transition-[border-color,box-shadow] duration-200
        ${selected ? 'border-ink shadow-[inset_3px_0_0_rgb(var(--signal))]' : 'border-line hover:border-muted'}`}
    >
      <div>
        <div className="font-arabic text-[22px] leading-[1.9] text-ink" dir="rtl"><Marked words={s.words} dictionary={dictionary} onWord={onWord} /></div>
        <div className="text-sm text-muted">{s.en}</div>
      </div>
      <div className="flex flex-col items-center gap-1">
        <button onClick={copy} aria-label="Copy" title="Copy" className="icon-btn">
          {copied ? <Check className="w-4 h-4 text-ink" /> : <Copy className="w-4 h-4" />}
        </button>
        {s.in_deck && <Check className="w-4 h-4 text-ink" aria-label="In your deck" />}
      </div>
    </div>
  );
};

// ---- Search (ID, Arabic, Buckwalter, English), as in the Library ----
const SearchBox = ({ onPick }) => {
  const [q, setQ] = useState(''), [hits, setHits] = useState([]), [open, setOpen] = useState(false);
  const input = useRef(null);
  useEffect(() => {
    if (!q.trim()) { setHits([]); return; }
    let stale = false;
    const t = setTimeout(async () => {
      const data = await fetch(`${API_BASE}/api/lemmas/search?q=${encodeURIComponent(q)}`).then(r => r.json());
      if (!stale) { setHits(data.slice(0, 8)); setOpen(true); }
    }, 200);
    return () => { stale = true; clearTimeout(t); };
  }, [q]);
  const pick = (id) => { setOpen(false); input.current?.blur(); onPick(id); }; // leaving the box frees the arrow keys for the map
  return (
    <div className="relative">
      <Search className="w-5 h-5 text-muted absolute left-4 top-1/2 -translate-y-1/2" />
      <input
        ref={input} value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) pick(hits[0].lemma_id); if (e.key === 'Escape') setOpen(false); }}
        placeholder="ID, عربي, Buckwalter, English"
        aria-label="Search vocabulary by ID, Arabic, Buckwalter or English"
        className="field min-h-[44px] pl-11 text-[15px] bg-surface border-transparent focus:bg-paper"
      />
      {open && hits.length > 0 && (
        <div className="absolute z-30 mt-2 w-full pop overflow-hidden anim-rise">
          {hits.map(h => (
            <button key={h.lemma_id} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h.lemma_id)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-raised transition-colors">
              <span className="w-3 h-3 rounded-full" style={{ background: h.known ? 'var(--map-known)' : 'var(--map-unknown)' }} />
              <span className="tabular-nums text-xs text-muted w-14">#{h.lemma_id}</span>
              <span className="flex-1 text-sm text-muted truncate">{formatGloss(h.translation)}</span>
              <span className="font-arabic text-[22px] text-ink">{h.plaintext}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// focusWordId: open on that word (e.g. from the Flashcards page), or 'auto': at the auto-create flashcards tool
const AtlasView = ({ onCalibrate, focusWordId }) => {
  const guide = useGuide('atlas');
  const [summary, setSummary] = useState(null); // {states, ready, words}
  const [texts, setTexts] = useState(null);
  const [occ, setOcc] = useState(null); // corpus frequency by rank, for the progress header
  const [focus, setFocus] = useState(null);  // highlighted on the map
  const [detailId, setDetailId] = useState(null);  // whose details load: held arrow keys only move `focus`
  const [centerOn, setCenterOn] = useState(null);
  const [detail, setDetail] = useState(null);
  const [selected, setSelected] = useState(null); // sentence id the Create flashcard button adds
  const [frontier, setFrontier] = useState({ words: [], dictionary: {} });
  const [count, setCount] = useState(10);
  const [choice, setChoice] = useState({}); // lemma_id -> chosen sentence index (Edit)
  const [editing, setEditing] = useState(false); // the auto-create batch is open for editing
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(0);
  const [skip, setSkip] = useState([]); // words removed from auto-create (this visit)
  const [toast, setToast] = useState(null); // deck totals after an auto-create
  const mapRef = useRef(null), heatRef = useRef(null), detailRef = useRef(null), autoRef = useRef(null), latest = useRef(null);
  const skipRef = useRef(skip); skipRef.current = skip;
  const frontierUrl = (skipped) => `${API_BASE}/api/atlas/frontier?n=${MAX_ADD}${skipped.length ? `&skip=${skipped.join(',')}` : ''}`;

  const loadSummary = useCallback(async () => {
    const [s, f] = await Promise.all([
      fetch(`${API_BASE}/api/atlas`).then(r => r.json()),
      fetch(frontierUrl(skipRef.current)).then(r => r.json()),
    ]);
    setSummary(s); setFrontier(f);
    setCount(c => Math.max(1, Math.min(c, f.words.length)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const loadDetail = useCallback(async (id) => {
    latest.current = id;
    const d = id ? await fetch(`${API_BASE}/api/atlas/word/${id}`).then(r => r.json()) : null;
    if (latest.current !== id) return; // another word was asked for meanwhile
    setDetail(d);
    setSelected(sel => (d && d.sentences.some(s => s.id === sel && !s.in_deck) ? sel : d?.sentences.find(s => !s.in_deck)?.id ?? null));
  }, []);

  useEffect(() => {
    loadSummary();
    fetch(`${API_BASE}/api/atlas/lemmas`).then(r => r.text()).then(t => setTexts(t.split('|'))); // tooltips, loaded after first paint
    fetch(`${API_BASE}/api/atlas/occurrences`).then(r => r.text()).then(t => setOcc(t.split(',').map(Number)));
  }, [loadSummary]);
  useEffect(() => { loadDetail(detailId); }, [detailId, loadDetail]);

  const refresh = () => Promise.all([loadSummary(), loadDetail(detailId)]);
  const focusWord = (id, center = true) => { setFocus(id); setDetailId(id); if (center) setCenterOn({ id, at: Date.now() }); };
  const jumpToAuto = () => { autoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setFlash(f => f + 1); };
  // items: [{id: Tatoeba sentence, target: the word it's the flashcard for}]
  const addSentences = async (items, showTotals = false) => {
    setBusy(true);
    try {
      const res = await post('/api/atlas/add', { items }).then(r => r.json());
      if (showTotals && res.after) setToast({ ...res, id: Date.now() });
      setChoice({});
      await refresh();
    } finally { setBusy(false); }
  };
  // Removing a word re-plans the batch: later words may have relied on it for their sentences
  const removeWord = async (id) => {
    const next = [...skip, id];
    setSkip(next);
    setFrontier(await fetch(frontierUrl(next)).then(r => r.json()));
  };
  const openedFor = useRef(null);
  useEffect(() => {  // arriving with a word to show (from Flashcards): focus it and bring the map into view
    if (focusWordId && summary && openedFor.current !== focusWordId) {
      openedFor.current = focusWordId;
      if (focusWordId === 'auto') return void setTimeout(jumpToAuto, 50);  // once it has rendered
      focusWord(focusWordId);
      mapRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [focusWordId, summary]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeToast = useCallback(() => setToast(null), []);
  const setKnown = async (id, known) => { await post(`/api/set-known/${id}`, { known }); await refresh(); };
  const chosen = (w) => w.sentences[Math.min(choice[w.lemma_id] || 0, w.sentences.length - 1)];
  const words = frontier.words, batch = words.slice(0, count);
  const loading = focus && detail?.lemma_id !== focus;
  const selectedSentence = detail?.sentences.find(s => s.id === selected);
  const canCreate = selectedSentence && !selectedSentence.in_deck && !busy;

  // Arrow keys walk the heatmap by rank (→ next, ↓ one row on), Ctrl+←/→ to the previous/next unknown word;
  // the word's details load when the key is released. 1-3 pick a sentence; Enter creates the selected flashcard.
  const keys = useRef(null), keyUp = useRef(null), pending = useRef(null);  // pending: where the held key has got to
  keys.current = (e) => {
    if (!summary || editing || isTyping(e.target)) return;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key];
    if (step) {
      e.preventDefault();
      let id = Math.min(summary.states.length, Math.max(1, (focus || 1 - step) + step));
      if ((e.ctrlKey || e.metaKey) && Math.abs(step) === 1) {
        id = focus;
        for (let j = (focus || 0) + step; j >= 1 && j <= summary.states.length; j += step) if (summary.states[j - 1] === 'u') { id = j; break; }
        if (!id) return;
      }
      pending.current = id;
      setFocus(id); setCenterOn({ id, follow: true, at: Date.now() });
    } else if (['1', '2', '3'].includes(e.key) && detail && !loading) {
      const s = detail.sentences[+e.key - 1];
      if (s) setSelected(s.id);
    } else if (e.key === 'Enter' && canCreate && (!e.target.closest?.('button, a, [role="button"]') || e.target.dataset?.sentence !== undefined)) {
      e.preventDefault();
      addSentences([{ id: selected, target: detail.lemma_id }]);
    }
  };
  keyUp.current = (e) => { if (e.key.startsWith('Arrow') && pending.current != null) { setDetailId(pending.current); pending.current = null; } };
  useEffect(() => {
    const onKey = (e) => keys.current(e), onKeyUp = (e) => keyUp.current(e);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); };
  }, []);

  const maxN = Math.min(words.length, MAX_ADD);
  const glosses = detail ? [...new Set((detail.translation || '').split('#').map(formatGloss).filter(Boolean))] : [];
  const detailKnown = detail && summary?.states[detail.lemma_id - 1] === 'k';

  return (
    <div className="lg:h-dvh lg:flex lg:flex-col">
      <PageHeader title="Atlas" tagline="Every Arabic word, by rank." onGuide={guide.show}>
  <SearchBox onPick={(id) => { focusWord(id); heatRef.current?.focus({ preventScroll: true }); }} />
      </PageHeader>
      <Guide id="atlas" {...guide} />

      {/* the workspace: the map and its lists scroll at the left, the open word (or your progress) holds the right */}
      <div ref={mapRef} className="lg:flex-1 lg:min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_460px] scroll-mt-24">
        <div className="lg:min-h-0 lg:overflow-y-auto custom-scrollbar px-4 md:px-6 py-5 space-y-10">
        <div ref={heatRef} tabIndex={-1} className="relative outline-none">
          {summary
            ? <Heatmap states={summary.states} texts={texts} focus={focus} centerOn={centerOn} onPick={(id) => focusWord(id, false)} />
            : <div className="h-[55vh] lg:h-[calc(100dvh-170px)] lg:min-h-[420px] rounded-lg bg-surface border border-line grid place-items-center text-muted"><Loader className="w-6 h-6 animate-spin" aria-label="Loading" /></div>}
          {/* Phones: the details sit below the map, so name the tapped word and offer a jump to them */}
          {detail && !loading && (
            <button onClick={() => detailRef.current?.scrollIntoView({ behavior: 'smooth' })}
                    className="lg:hidden absolute bottom-3 left-3 flex items-center gap-2 px-3 py-2 pop">
              <span className="font-arabic text-lg text-signal">{detail.plaintext}</span>
              <span className="tabular-nums text-xs text-muted">#{detail.lemma_id}</span>
              <ChevronDown className="w-4 h-4 text-muted" />
            </button>
          )}
          <div className="state-legend mt-3" aria-label="Vocabulary map legend">
            {[['k', 'Known'], ['u', 'Unknown']].map(([s, label]) => (
              <span key={s} className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: STATE_COLOR[s] }} />{label}</span>
            ))}
          </div>
        </div>
          {/* Add N comprehensible sentences, one per top unknown word */}
          <div ref={autoRef} key={flash} className={`bg-slab text-on-slab rounded-lg p-6 md:p-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-6 items-center ${flash ? 'atlas-flash' : ''}`}>
            <style>{`
              .atlas-flash { animation: atlas-flash .4s ease-out 2; }
              @keyframes atlas-flash { 50% { outline: 2px solid rgb(var(--focus)); outline-offset: 4px; } }
              @media (prefers-reduced-motion: reduce) { .atlas-flash { animation: none; outline: 2px solid rgb(var(--focus)); outline-offset: 4px; } }
            `}</style>
            <div>
              <p className="text-[12px] font-medium opacity-80 flex items-center gap-2"><WandSparkles className="w-4 h-4" />Auto-create</p>
              <h3 className="t-h3 !text-on-slab mt-2">Add a card for each of the next <span className="tabular-nums underline decoration-slab-signal decoration-2 underline-offset-4">{count}</span> words</h3>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <input type="range" min={1} max={Math.max(1, maxN)} value={count} disabled={!maxN} onChange={(e) => setCount(+e.target.value)}
                     aria-label="Number of sentences" className="flex-1 min-w-[160px]" />
              <input type="number" min={1} max={maxN} value={count} disabled={!maxN} aria-label="Number of sentences"
                     onChange={(e) => setCount(Math.max(1, Math.min(maxN, +e.target.value || 1)))}
                     className="w-20 min-h-[44px] bg-transparent border border-on-slab/40 rounded-md px-3 text-center tabular-nums text-on-slab outline-none focus:border-on-slab" />
              <button onClick={() => setEditing(true)} disabled={!maxN} aria-label="Edit" title="Edit"
                      className="btn border border-on-slab/40 text-on-slab hover:border-on-slab">
                <Pencil className="w-4 h-4" /><span>Edit</span>
              </button>
              <button onClick={() => addSentences(batch.map(w => ({ id: chosen(w).id, target: w.lemma_id })), true)} disabled={!maxN || busy}
                      className="btn-slab px-5">
                {busy ? <Loader className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add {count}
              </button>
            </div>
          </div>

          {/* Next most common words: click a card to show it on the map and pick its sentence */}
          <div>
          <div className="flex items-baseline justify-between gap-4 mb-4"><h3 className="text-[22px] font-semibold tracking-tight">Next most common words</h3><p className="eyebrow flex items-center gap-2"><ListOrdered className="w-4 h-4" />By rank</p></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 border-t border-l border-line">
            {words.slice(0, 12).map(w => (
              <div key={w.lemma_id} role="button" tabIndex={0}
                   onClick={() => { focusWord(w.lemma_id); mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                   onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); e.currentTarget.click(); } }}
                   className={`border-r border-b border-line p-5 flex items-center gap-3 cursor-pointer transition-colors ${w.lemma_id === focus ? 'bg-surface shadow-[inset_0_-2px_0_rgb(var(--signal))]' : 'hover:bg-surface'}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="tabular-nums text-[14px] text-muted leading-none pt-1">#{w.lemma_id}</span>
                    <span className="font-arabic text-[28px] text-ink leading-relaxed" dir="rtl">{w.plaintext}</span>
                  </div>
                  <div className="text-[16px] text-body break-words">{formatGloss(w.translation)}</div>
                  <div className="text-[12px] font-medium text-muted mt-2"><b className="font-semibold text-ink">{w.count}</b> i+1 {w.count === 1 ? 'card' : 'cards'} found</div>
                </div>
                <button onClick={(e) => { e.stopPropagation(); addSentences([{ id: chosen(w).id, target: w.lemma_id }]); }} aria-label="Add 1st flashcard" title="Add 1st flashcard" className="icon-btn"><BookPlus className="w-5 h-5" /></button>
                <button onClick={(e) => { e.stopPropagation(); setKnown(w.lemma_id, true); }} aria-label="Mark known" title="Mark known" className="icon-btn"><Check className="w-5 h-5" /></button>
              </div>
            ))}
          </div>
          </div>
        </div>

        <aside ref={detailRef} className="bg-paper border-t lg:border-t-0 lg:border-l border-line flex flex-col lg:min-h-0 scroll-mt-24">
          {loading ? (
            <div className="flex-1 grid place-items-center py-16 text-muted"><Loader className="w-6 h-6 animate-spin" aria-label="Loading" /></div>
          ) : !detail ? (
            <div className="lg:overflow-y-auto custom-scrollbar p-6 space-y-4 text-body leading-relaxed">
              <ProgressHero states={summary?.states} occ={occ} onCalibrate={onCalibrate} stacked />
              <hr className="border-line !my-6" />
              <p className="eyebrow">Start here</p>
              <h2 className="text-[28px] leading-[1.1] font-semibold tracking-tight text-ink">Pick any dot to open its word</h2>
              <p>This heatmap updates as your Arabic vocabulary grows. Explore the entire Arabic lexicon, or {/* a span, not a <button>: buttons are always inline-block, so the phrase couldn't wrap like text; the padding makes a 44px target */}<span role="button" tabIndex={0} onClick={jumpToAuto}
                 onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jumpToAuto(); } }}
                 className="py-3 text-ink font-medium cursor-pointer underline decoration-line hover:decoration-ink decoration-2 underline-offset-4">automatically add comprehensible flashcards</span> to your deck.</p>
              <p>There are <b className="tabular-nums font-semibold text-ink">{summary ? summary.ready.toLocaleString() : '…'}</b> comprehensible sentences ready to be added to your deck right now.</p>
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-6 pb-2">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs tabular-nums text-muted mt-3">#{detail.lemma_id.toLocaleString()}</span>
                  <div className="font-arabic text-[40px] leading-[1.6] text-ink text-right" dir="rtl">{detail.plaintext}</div>
                  <button onClick={() => { setFocus(null); setDetailId(null); }} aria-label="Close" className="icon-btn -mr-2"><X className="w-4 h-4" /></button>
                </div>
                <div className="grid grid-cols-2 gap-2 my-4">
                  <button onClick={() => setKnown(detail.lemma_id, true)}
                          className={`min-h-[44px] rounded-md text-sm font-medium border transition-colors ${detailKnown ? 'bg-slab border-slab text-on-slab' : 'border-line text-muted hover:text-ink hover:border-ink'}`}>Known</button>
                  <button onClick={() => setKnown(detail.lemma_id, false)}
                          className={`min-h-[44px] rounded-md text-sm font-medium border transition-colors ${!detailKnown ? 'bg-signal/10 border-signal text-signal' : 'border-line text-muted hover:text-ink hover:border-ink'}`}>Unknown</button>
                </div>
                <ul className="space-y-2 mb-5 text-ink text-[16px] list-[square] pl-5 marker:text-muted">
                  {glosses.map(g => <li key={g}>{g}</li>)}
                </ul>
                {detail.sentences.map(s => (
                  <SentenceRow key={s.id} s={s} selected={s.id === selected} onSelect={() => setSelected(s.id)} dictionary={detail.dictionary} onWord={focusWord} />
                ))}
                {detail.sentences.length === 0 && <p className="py-6 text-muted">Once you know more of the common words, sentences for this word will appear here.</p>}
                {detail.sentences.length > 0 && <p className="py-2 eyebrow">Tatoeba · CC BY 2.0 FR</p>}
              </div>
              {detail.sentences.length > 0 && (
                <div className="p-4 border-t border-line">
                  <button onClick={() => addSentences([{ id: selected, target: detail.lemma_id }])} disabled={!canCreate}
                          className="btn-primary w-full min-h-[48px]">
                    {busy ? <Loader className="w-4 h-4 animate-spin" /> : selectedSentence?.in_deck ? <Check className="w-4 h-4" /> : <BookPlus className="w-4 h-4" />}
                    Create flashcard
                  </button>
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      {/* Edit: the sentence chosen for each word, swappable; hover a word for its dictionary entry */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-overlay/50 flex items-end sm:items-center justify-center p-0 sm:p-4 anim-fade"
             onClick={(e) => e.target === e.currentTarget && setEditing(false)}
             onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}>
          <div className="bg-paper border border-line rounded-t-lg sm:rounded-lg shadow-pop w-full max-w-3xl max-h-[85vh] flex flex-col anim-rise">
            <div className="flex items-center justify-between p-4 border-b border-line">
              <span className="eyebrow flex items-center gap-2"><WandSparkles className="w-4 h-4" />{batch.length} cards to add</span>
              <button onClick={() => setEditing(false)} aria-label="Close" className="p-3 rounded-lg text-muted hover:text-ink hover:bg-raised"><X className="w-5 h-5" /></button>
            </div>
            <div className="overflow-y-auto custom-scrollbar p-4 pb-16 space-y-2">
              {batch.map(w => {
                const k = Math.min(choice[w.lemma_id] || 0, w.sentences.length - 1), s = w.sentences[k], many = w.sentences.length > 1;
                const swap = (d) => setChoice(c => ({ ...c, [w.lemma_id]: (k + d + w.sentences.length) % w.sentences.length }));
                return (
                  <div key={w.lemma_id} className="grid grid-cols-[auto_1fr_auto] sm:grid-cols-[auto_auto_1fr_auto] items-center gap-x-3 gap-y-1 p-3 rounded-md border border-line">
                    <button onClick={() => removeWord(w.lemma_id)} aria-label="Remove from auto-create" title="Remove from auto-create" className="icon-btn hover:!text-danger"><X className="w-4 h-4" /></button>
                    <span className="font-arabic text-[22px] text-signal sm:w-20 sm:text-center" dir="rtl">{w.plaintext}</span>
                    {/* phones: the sentence takes its own full-width row under the word and controls */}
                    <div className="min-w-0 col-span-3 order-last sm:col-span-1 sm:order-none">
                      <div className="font-arabic text-lg leading-relaxed text-ink" dir="rtl"><Marked words={s.words} dictionary={frontier.dictionary} /></div>
                      <div className="text-xs text-muted">{s.en}</div>
                    </div>
                    <div className={`flex items-center gap-1 ${many ? '' : 'invisible max-sm:hidden'}`}>
                      <button onClick={() => swap(-1)} aria-label="Previous option" className="icon-btn"><ChevronLeft className="w-4 h-4" /></button>
                      <span className="text-[12px] text-muted w-8 text-center">{k + 1}/{w.sentences.length}</span>
                      <button onClick={() => swap(1)} aria-label="Next option" className="icon-btn"><ChevronRight className="w-4 h-4" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="p-4 border-t border-line flex items-center gap-4">
              <input type="range" min={1} max={Math.max(1, maxN)} value={count} onChange={(e) => setCount(+e.target.value)}
                     aria-label="Number of words" className="flex-1" />
              <button onClick={() => { addSentences(batch.map(w => ({ id: chosen(w).id, target: w.lemma_id })), true); setEditing(false); }} disabled={busy || !batch.length}
                      className="btn-primary px-5">
                {busy ? <Loader className="w-4 h-4 animate-spin" /> : <BookPlus className="w-4 h-4" />} Add {batch.length}
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && <TotalsToast key={toast.id} toast={toast} onDone={closeToast} />}
    </div>
  );
};

export default AtlasView;
