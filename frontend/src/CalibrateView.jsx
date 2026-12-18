import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowRight, ArrowLeft, Check, ListX, CheckCircle2, Loader, Download, Upload, RotateCcw, MoreHorizontal } from 'lucide-react';
import { formatGloss } from './Gloss';
import { PageHeader, Guide, useGuide } from './ui';

const API_BASE = process.env.REACT_APP_API_URL || '';

// Pages of 20 lemmas: tap (or drag across) the unknown ones, then submit; the rest count as known.
// Submitted pages form a history to browse back and forth and re-submit.
// See app_package/calibrate.py.
// Word-list chores, out of the way: export, import, and reset (two clicks)
const MoreMenu = ({ onExport, onImport, onReset, resetArmed, onDisarm }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) { setOpen(false); onDisarm(); } };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open, onDisarm]);
  const item = 'w-full flex items-center gap-3 px-4 min-h-[44px] text-[14px] text-body hover:text-ink hover:bg-raised text-left';
  return (
    <div ref={ref} className="relative" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setOpen(false); }}>
      <button onClick={() => setOpen(o => !o)} aria-label="Word list options" aria-expanded={open} title="Word list options"
              className="grid place-items-center w-12 h-12 rounded-md border border-line text-body hover:text-ink hover:border-ink transition-colors">
        <MoreHorizontal className="w-5 h-5" />
      </button>
      {open && (
        <div className="absolute bottom-full mb-2 left-0 max-md:-left-20 z-30 w-60 pop overflow-hidden anim-rise">
          <button onClick={() => { onExport(); setOpen(false); }} className={item}><Download className="w-4 h-4" />Export known words</button>
          <button onClick={() => { onImport(); setOpen(false); }} className={item}><Upload className="w-4 h-4" />Import known words</button>
          <button onClick={onReset} className={`${item} border-t border-line ${resetArmed ? '!bg-danger !text-paper' : ''}`}>
            <RotateCcw className="w-4 h-4" />{resetArmed ? 'Reset your vocabulary to 0?' : 'Reset all to unknown'}
          </button>
        </div>
      )}
    </div>
  );
};

const CalibrateView = ({ onClose, initialEntry = false, onStatus }) => {
  const guide = useGuide('calibrate');
  const grid = useRef(null);
  const [page, setPage] = useState(null); // {step_id, steps, stratum, mode, manual, unknown, lemmas, strata}
  const [unknown, setUnknown] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [painting, setPainting] = useState(null); // drag-to-mark: true = marking unknown, false = marking known
  const sweeping = useRef(null); // stratum being swept by hand, so the next unsubmitted page continues it

  const request = useCallback(async (path, options) => {
    setBusy(true);
    try {
      const data = await fetch(`${API_BASE}${path}`, options).then(r => r.json());
      if (data.step_id === null) sweeping.current = data.manual ? data.stratum : null;
      setPage(data);
      if (grid.current) grid.current.scrollTop = 0;
      setUnknown(new Set(data.unknown));
    } finally {
      setBusy(false);
    }
  }, []);

  const loadNext = useCallback(() => request(`/api/calibrate${sweeping.current == null ? '' : `?stratum=${sweeping.current}`}`), [request]);
  useEffect(() => { loadNext(); }, [loadNext]);
  // Report only the current automatic flow, never infer completion from a history page.
  useEffect(() => {
    if (page?.step_id === null) onStatus?.(page);
  }, [page, onStatus]);

  // page.step_id is null on the next (unsubmitted) page, which sits after the last submitted one
  const position = page ? (page.step_id === null ? page.steps.length : page.steps.indexOf(page.step_id)) : 0;
  const view = (i) => i < page.steps.length ? request(`/api/calibrate/steps/${page.steps[i]}`) : loadNext();
  const back = () => { if (!busy && position > 0) view(position - 1); };
  const forward = () => { if (!busy && page.step_id !== null) view(position + 1); };

  const submit = async () => {
    if (busy || !page || page.mode === 'done') return;
    const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (page.step_id === null) {
      return request('/api/calibrate', json('POST', {
        stratum: page.stratum, mode: page.mode, manual: page.manual,
        ids: page.lemmas.map(l => l.lemma_id), unknown: [...unknown]
      }));
    }
    setBusy(true);
    await fetch(`${API_BASE}/api/calibrate/steps/${page.step_id}`, json('PUT', { unknown: [...unknown] }));
    setBusy(false);
    view(position + 1);
  };

  // Two clicks: the first arms the button (like the Delete buttons), the second resets
  const [resetArmed, setResetArmed] = useState(false);
  const reset = async () => {
    if (!resetArmed) return setResetArmed(true);
    setResetArmed(false);
    await fetch(`${API_BASE}/api/reset-known`, { method: 'POST' });
    sweeping.current = null;
    loadNext();
  };

  // Fetched rather than a plain link: the dev server answers link clicks with index.html,
  // and browsers ignore `download` on links to another origin (the API in production).
  const exportKnown = async () => {
    const blob = await fetch(`${API_BASE}/api/knownwords.txt`).then(r => r.blob());
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'knownwords.txt' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  };

  const fileInput = useRef(null);
  const [notFound, setNotFound] = useState([]); // imported words matching no lemma; hover the count to see them
  const importKnown = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so picking the same file again still fires onChange
    if (!file) return;
    const res = await fetch(`${API_BASE}/api/import-known`, { method: 'POST', body: await file.text() }).then(r => r.json());
    setNotFound(res.not_found || []);
    sweeping.current = null;
    loadNext();
  };

  const mark = (id, isUnknown) => setUnknown(prev => {
    const nextSet = new Set(prev);
    isUnknown ? nextSet.add(id) : nextSet.delete(id);
    return nextSet;
  });

  useEffect(() => {
    const stop = () => setPainting(null);
    // preventDefault: Enter on a focused tile would otherwise also toggle it
    const onKey = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key === 'ArrowLeft' || e.key === 'Backspace') { e.preventDefault(); back(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); forward(); }
    };
    window.addEventListener('mouseup', stop);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mouseup', stop); window.removeEventListener('keydown', onKey); };
  });

  if (!page) return null;  // the page is quick to load: a spinner swapping for the grid looked like a zoom

  const allUnknown = page.lemmas.length > 0 && unknown.size === page.lemmas.length;
  const iconButton = 'grid place-items-center w-12 h-12 rounded-md border border-line text-body hover:text-ink hover:border-ink transition-colors disabled:opacity-30 disabled:hover:border-line';

  return (
    <div className="calibration-view select-none md:min-h-dvh flex flex-col gap-5 px-4 md:px-8 lg:px-10 py-5 lg:py-6 max-w-[1240px] mx-auto w-full">
      <PageHeader title="Calibrate" tagline="Tap the words you don’t know." onGuide={guide.show} onClose={onClose} />
      <Guide id="calibrate" {...guide} />
      {/* Frequency ranges: one bar from common to rare across the window; each segment fills as its words are judged known */}
      <div>
        <div className="flex gap-1">
          {page.strata.map((s, i) => {
            const current = i === page.stratum && page.mode !== 'done';
            return (
              <button
                key={i}
                // a stratum with words left to judge is swept; a fully swept one opens at its first saved page
                onClick={() => { if (s.open) { sweeping.current = i; loadNext(); } else if (s.step != null) request(`/api/calibrate/steps/${s.step}`); }}
                title={`Words ${s.lo.toLocaleString('en-US')}–${s.hi.toLocaleString('en-US')} by frequency`}
                aria-label={`Ranks ${s.lo} to ${s.hi}`} aria-current={current || undefined}
                className="flex-1 min-w-0 min-h-11 flex items-center group"
              >
                <span className={`block w-full overflow-hidden rounded-full transition-[height,opacity] duration-200 group-hover:opacity-75 ${current ? 'h-3 outline outline-2 outline-offset-2 outline-signal' : 'h-2 opacity-40'}`}
                      style={{ background: 'var(--map-unknown)' }}>
                  <span className="block h-full" style={{ width: `${(100 * s.known) / s.size}%`, background: 'var(--map-known)' }} />
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 eyebrow">
          <span>Common</span>
          <span className="flex-1 h-px" style={{ background: 'linear-gradient(to right, rgb(var(--ink)), rgb(var(--line)))' }} aria-hidden="true" />
          <span>Rare</span>
        </div>
      </div>

      {/* the page of words fills the workspace, under the level it comes from */}
      <div ref={grid} className="calibration-list flex-1">
      {page.mode !== 'done' && <h2 className="mb-4 text-[22px] font-semibold tracking-tight text-ink">Level {page.stratum + 1} <span className="font-normal text-muted">of {page.strata.length}</span>
        <span className="md:hidden block text-sm tracking-normal mt-1 text-muted">Tap words you don’t know · {unknown.size} selected</span>
      </h2>}
      {page.mode === 'done' ? (
        <div className="border-y border-line py-12 sm:py-16 anim-rise">
          <CheckCircle2 className="w-8 h-8 text-ink mb-6" />
          <h2 className="t-h1">Your starting point is ready</h2>
          <p className="mt-3 text-[18px] text-muted leading-relaxed max-w-xl">You can revisit any part of the bar above.</p>
          <button onClick={onClose} className="btn-primary mt-8 min-h-[52px] px-6 text-[16px]">
            {initialEntry ? 'Continue to Atlas' : 'Return to learning'}<ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
        <div className="calibration-grid grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3" dir="rtl">
          {page.lemmas.map(l => {
            const isUnknown = unknown.has(l.lemma_id);
            return (
              <div key={l.lemma_id}>
                <button
                  title={formatGloss(l.translation)}
                  onMouseDown={() => { setPainting(!isUnknown); mark(l.lemma_id, !isUnknown); }}
                  onMouseEnter={() => painting !== null && mark(l.lemma_id, painting)}
                  onClick={(e) => e.detail === 0 && mark(l.lemma_id, !isUnknown)} // keyboard (Space); mouse is handled on press
                  aria-pressed={isUnknown}
                  className={`relative w-full min-h-[7.5rem] py-4 flex flex-col items-center justify-center rounded-md border transition-[background-color,border-color,color,transform] duration-200 active:scale-[.98]
                    ${isUnknown
                      ? 'bg-miss/[.08] border-miss text-miss'
                      : 'bg-surface border-line text-ink hover:border-muted'}`}
                >
                  <span className="font-arabic text-[28px] leading-[1.7]">{l.plaintext}</span>
                  <span dir="ltr" className="mt-1 px-3 max-w-full line-clamp-2 text-[14px] text-muted">{formatGloss(l.translation)}</span>
                </button>
              </div>
            );
          })}
        </div>
        </>
      )}

      </div>
      {/* the action bar stays at the bottom of the window */}
      <div className="calibration-actions md:sticky md:bottom-4 z-10 flex flex-wrap gap-3 justify-between px-3 py-3 rounded-xl bg-paper shadow-pop">
        <div className="flex gap-2">
          <button onClick={back} disabled={position === 0 || busy} title="Previous page" aria-label="Previous page" className={iconButton}>
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button onClick={forward} disabled={page.step_id === null || busy} title="Next page" aria-label="Next page" className={iconButton}>
            <ArrowRight className="w-5 h-5" />
          </button>
          <MoreMenu onExport={exportKnown} onImport={() => fileInput.current.click()} onReset={reset} resetArmed={resetArmed} onDisarm={() => setResetArmed(false)} />
          <input ref={fileInput} type="file" accept=".txt,text/plain" onChange={importKnown} className="hidden" />
          {notFound.length > 0 && <span title={notFound.join(', ')} className="self-center tabular-nums text-xs text-danger whitespace-nowrap">{notFound.length} not found</span>}
          {page.mode !== 'done' && (
            <button
              onClick={() => setUnknown(allUnknown ? new Set() : new Set(page.lemmas.map(l => l.lemma_id)))}
              title="Mark all unknown"
              aria-label="Mark all unknown"
              className={allUnknown ? 'grid place-items-center w-12 h-12 rounded-md border border-miss text-miss bg-miss/10 transition-colors' : iconButton}
            >
              <ListX className="w-5 h-5" />
            </button>
          )}
        </div>
        {page.mode !== 'done' && (
          <button
            onClick={submit}
            disabled={busy}
            title="Save and continue"
            aria-label="Save and continue"
            className="btn-primary min-h-12 px-6"
          >
            {busy ? <Loader className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}<span className="max-md:hidden">Save and continue</span><span className="md:hidden">Save</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default CalibrateView;
