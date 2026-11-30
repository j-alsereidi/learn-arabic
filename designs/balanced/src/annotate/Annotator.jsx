// Review notes for the dev server (mounted from index.js in development only; production builds never include it).
// Alt-click anything, or press "Add note" and click, to pin a comment to that spot; Alt+N shows or hides it all. Notes live in
// notes/annotations.json (see setupProxy.js); Claude answers in the same file and the panel picks it up.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

const API = '/__notes';
const Z = 2147483000;
const SKIP = '[data-annotator]';

// ---- where a note points ----
const cssPath = (el) => {
  const parts = [];
  for (let n = el; n && n.nodeType === 1 && n !== document.body; n = n.parentElement) {
    if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
    let i = 1;
    for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === n.tagName) i++;
    parts.unshift(`${n.tagName.toLowerCase()}:nth-of-type(${i})`);
  }
  return parts.join(' > ');
};
const describe = (el) => {
  const text = (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('alt')
    || el.getAttribute('placeholder') || el.textContent || '').replace(/\s+/g, ' ').trim();
  return `${el.tagName.toLowerCase()}${text ? ` "${text.length > 60 ? text.slice(0, 57) + '…' : text}"` : ''}`;
};
const currentPage = () => {
  const view = document.querySelector('nav[aria-label="Main"] [aria-current="page"]')?.getAttribute('aria-label');
  const page = view || (document.querySelector('[aria-label="ATLAS, top of page"]') ? 'Landing' : 'Other');
  const dialog = [...document.querySelectorAll('[role="dialog"]')].find((d) => !d.closest(SKIP));
  return dialog ? `${page} › ${dialog.getAttribute('aria-label') || 'dialog'}` : page;
};
const find = (note) => { try { return document.querySelector(note.selector); } catch { return null; } };
const appTarget = (el) => (el && el.nodeType === 1 && !el.closest(SKIP) && el !== document.documentElement && el !== document.body ? el : null);

// ---- storage: read the file, change it, write it back (so a reply written into the file is never lost) ----
const load = async () => { const r = await fetch(API); return (await r.json()).notes || []; };
const save = async (notes) => {
  const r = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes }) });
  if (!r.ok) throw new Error((await r.json()).error || r.statusText);
};

const STATUS = {
  open: ['Open', 'bg-signal text-on-signal'],
  fixed: ['Fixed, check it', 'bg-ink text-paper'],
  done: ['Done', 'bg-surface text-muted'],
};

function Annotator() {
  const [notes, setNotes] = useState([]);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState(() => { try { return localStorage.getItem('annot:panel') !== '0'; } catch { return true; } });
  const [side, setSide] = useState(() => { try { return localStorage.getItem('annot:side') || 'right'; } catch { return 'right'; } });
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('annot:hidden') === '1'; } catch { return false; } });
  const [tab, setTab] = useState('page');
  const [picking, setPicking] = useState(false);
  const [hover, setHover] = useState(null);       // rect under the pointer while picking
  const [draft, setDraft] = useState(null);       // { target info, rect, text, id? }
  const [reply, setReply] = useState({ id: null, text: '' });
  const [flash, setFlash] = useState(null);
  const [active, setActive] = useState(null);
  const [page, setPage] = useState(currentPage);
  const [, tick] = useState(0);
  const busy = useRef(false);

  useEffect(() => { try { localStorage.setItem('annot:panel', panel ? '1' : '0'); localStorage.setItem('annot:side', side); localStorage.setItem('annot:hidden', hidden ? '1' : '0'); } catch {} }, [panel, side, hidden]);

  // Alt+N shows or hides everything: the panel, the pins and Alt-click, for a clean look at the app
  useEffect(() => {
    const onKey = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyN') return;
      e.preventDefault(); e.stopPropagation();
      setHidden((h) => !h); setPicking(false); setHover(null); setDraft(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    try { setNotes(await load()); setError(''); } catch { setError('Can’t reach the notes file. Is the dev server running?'); }
  }, []);
  const change = useCallback(async (fn) => {
    busy.current = true;
    try { const next = fn(await load()); await save(next); setNotes(next); setError(''); }
    catch (e) { setError(`Not saved: ${e.message}`); }
    finally { busy.current = false; }
  }, []);

  // pick up Claude's replies; keep pins on their elements as the page scrolls and changes
  useEffect(() => { refresh(); const t = setInterval(() => { if (!draft) refresh(); }, 5000); return () => clearInterval(t); }, [refresh, draft]);
  useEffect(() => {
    const t = setInterval(() => { setPage(currentPage()); tick((n) => n + 1); }, 300);
    const on = () => tick((n) => n + 1);
    window.addEventListener('scroll', on, true); window.addEventListener('resize', on);
    return () => { clearInterval(t); window.removeEventListener('scroll', on, true); window.removeEventListener('resize', on); };
  }, []);

  const begin = useCallback((el, e) => {
    const r = el.getBoundingClientRect();
    setDraft({
      selector: cssPath(el), label: describe(el), page: currentPage(),
      point: { x: r.width ? (e.clientX - r.left) / r.width : 0.5, y: r.height ? (e.clientY - r.top) / r.height : 0.5 },
      quote: String(window.getSelection?.() || '').trim().slice(0, 300) || undefined,
      classes: (typeof el.className === 'string' ? el.className : '').slice(0, 300) || undefined,
      html: el.outerHTML.replace(/\s+/g, ' ').slice(0, 300),
      rect: r, text: '',
    });
    setPicking(false); setHover(null);
  }, []);

  // picking: the app gets no clicks until a target is chosen. Alt-click works at any time.
  useEffect(() => {
    if (hidden) return undefined;
    const block = (e) => {
      const el = appTarget(e.target);
      if (!el || !(picking || e.altKey)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.type === 'click') begin(el, e);
    };
    const move = (e) => {
      const el = appTarget(e.target);
      setHover((picking || e.altKey) && el ? el.getBoundingClientRect() : null);
    };
    const key = (e) => { if (e.key === 'Escape' && picking) { setPicking(false); setHover(null); } if (e.key === 'Alt' && !picking) setHover(null); };
    const types = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu', 'auxclick'];
    types.forEach((t) => window.addEventListener(t, block, true));
    window.addEventListener('pointermove', move, true); window.addEventListener('keydown', key, true); window.addEventListener('keyup', key, true);
    return () => {
      types.forEach((t) => window.removeEventListener(t, block, true));
      window.removeEventListener('pointermove', move, true); window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true);
    };
  }, [picking, begin, hidden]);

  const submit = async () => {
    const text = draft.text.trim();
    if (!text) return;
    const now = new Date().toISOString();
    if (draft.id) {
      await change((all) => all.map((n) => n.id === draft.id ? { ...n, updated: now, thread: n.thread.map((m, i) => i === n.thread.length - 1 ? { ...m, text, at: now } : m) } : n));
    } else {
      const { rect, text: _t, ...where } = draft;
      await change((all) => [...all, {
        id: `n${Date.now().toString(36)}`, n: all.reduce((m, x) => Math.max(m, x.n || 0), 0) + 1, ...where,
        path: window.location.pathname + window.location.search, viewport: `${window.innerWidth}x${window.innerHeight}`,
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        status: 'open', thread: [{ by: 'you', text, at: now }], created: now, updated: now,
      }]);
      setPanel(true);
    }
    setDraft(null);
  };
  const setStatus = (id, status) => change((all) => all.map((n) => n.id === id ? { ...n, status, updated: new Date().toISOString() } : n));
  const sendReply = async (id) => {
    const text = reply.text.trim(); if (!text) return;
    const at = new Date().toISOString();
    await change((all) => all.map((n) => n.id === id ? { ...n, status: 'open', updated: at, thread: [...n.thread, { by: 'you', text, at }] } : n));
    setReply({ id: null, text: '' });
  };
  const remove = (note) => { if (window.confirm(`Delete note ${note.n}?`)) change((all) => all.filter((n) => n.id !== note.id)); };
  const locate = (note) => {
    setActive(note.id);
    const el = find(note);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setFlash(note.id); setTimeout(() => setFlash(null), 1600);
  };

  const here = notes.filter((n) => n.page === page);
  const shown = (tab === 'page' ? here : notes).slice().sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.n - a.n);
  const open = notes.filter((n) => n.status === 'open').length;
  const toCheck = notes.filter((n) => n.status === 'fixed').length;
  const flashRect = flash && (() => { const n = notes.find((x) => x.id === flash); const el = n && find(n); return el && el.getBoundingClientRect(); })();
  const dock = side === 'right' ? 'right-4' : 'left-4 md:left-[92px]';
  if (hidden) return null;

  return (
    <div data-annotator="" className="font-sans text-ink" style={{ position: 'relative', zIndex: Z }}>
      {/* the outline under the pointer while picking, and the one a located note flashes */}
      {[hover, flashRect].map((r, i) => r && (
        <div key={i} className={`fixed pointer-events-none rounded-[4px] ${i ? 'outline outline-[3px] outline-signal animate-pulse' : 'outline outline-2 outline-signal bg-signal/10'}`}
             style={{ left: r.left, top: r.top, width: r.width, height: r.height, zIndex: Z }} />
      ))}

      {/* pins: every note on this page that isn't done, where it was made */}
      {!draft && here.filter((n) => n.status !== 'done').map((n) => {
        const el = find(n); const r = el && el.getBoundingClientRect();
        if (!r || (!r.width && !r.height)) return null;
        const x = Math.min(window.innerWidth - 26, Math.max(2, r.left + r.width * (n.point?.x ?? 0.5) - 12));
        const y = Math.min(window.innerHeight - 26, Math.max(2, r.top + r.height * (n.point?.y ?? 0.5) - 12));
        return (
          <button key={n.id} type="button" onClick={() => { setPanel(true); setTab('page'); setActive(n.id); }}
                  title={n.thread[n.thread.length - 1]?.text}
                  className={`fixed grid place-items-center w-6 h-6 rounded-full rounded-bl-none text-[12px] font-semibold shadow-pop ring-2 ring-paper ${STATUS[n.status]?.[1] || STATUS.open[1]}`}
                  style={{ left: x, top: y, zIndex: Z }}>{n.n}</button>
        );
      })}

      {/* the composer, beside what was picked */}
      {draft && (() => {
        const w = Math.min(340, window.innerWidth - 24);
        const left = Math.min(window.innerWidth - w - 12, Math.max(12, draft.rect.left));
        const below = draft.rect.bottom + 8 + 210 < window.innerHeight;
        const top = below ? Math.max(12, draft.rect.bottom + 8) : Math.max(12, draft.rect.top - 218);
        return (
          <>
            <div className="fixed pointer-events-none rounded-[4px] outline outline-2 outline-signal bg-signal/10"
                 style={{ left: draft.rect.left, top: draft.rect.top, width: draft.rect.width, height: draft.rect.height, zIndex: Z }} />
            <form onSubmit={(e) => { e.preventDefault(); submit(); }} onKeyDown={(e) => e.stopPropagation()}
                  className="fixed rounded-xl bg-paper shadow-pop ring-1 ring-line p-3" style={{ left, top, width: w, zIndex: Z }}>
              <p className="text-[12px] text-muted truncate" title={draft.selector}>{draft.page} · {draft.label}</p>
              <textarea autoFocus value={draft.text} rows={4} placeholder="What should change here?"
                        onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Escape') setDraft(null); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); }}
                        className="mt-2 w-full resize-y rounded-lg bg-surface p-2.5 text-[14px] leading-snug outline-none focus:ring-2 focus:ring-signal" />
              <div className="mt-2 flex items-center gap-2">
                <span className="mr-auto text-[12px] text-muted">Ctrl+Enter to save</span>
                <button type="button" onClick={() => setDraft(null)} className="h-8 px-3 rounded-md text-[13px] text-body hover:bg-surface">Cancel</button>
                <button type="submit" disabled={!draft.text.trim()} className="h-8 px-3 rounded-md text-[13px] font-medium bg-signal text-on-signal disabled:opacity-40">{draft.id ? 'Save' : 'Add note'}</button>
              </div>
            </form>
          </>
        );
      })()}

      {/* picking banner */}
      {picking && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 rounded-full bg-ink text-paper text-[13px] px-4 py-2 shadow-pop flex items-center gap-3" style={{ zIndex: Z }}>
          Click the part of the page you want to comment on
          <button type="button" onClick={() => { setPicking(false); setHover(null); }} className="underline">Cancel (Esc)</button>
        </div>
      )}

      {/* the launcher, or the panel */}
      {!panel ? (
        <button type="button" onClick={() => setPanel(true)}
                className={`fixed ${dock} bottom-[calc(6.5rem+env(safe-area-inset-bottom))] md:bottom-4 h-10 px-4 rounded-full bg-ink text-paper text-[14px] font-medium shadow-pop flex items-center gap-2`}
                style={{ zIndex: Z }}>
          Notes{open > 0 && <span className="grid place-items-center min-w-5 h-5 px-1 rounded-full bg-signal text-on-signal text-[12px]">{open}</span>}
          {toCheck > 0 && <span className="text-[12px] opacity-70">{toCheck} to check</span>}
        </button>
      ) : (
        <section aria-label="Review notes" onKeyDown={(e) => e.stopPropagation()}
                 className={`fixed ${dock} bottom-[calc(6.5rem+env(safe-area-inset-bottom))] md:bottom-4 w-[min(380px,calc(100vw-32px))] max-h-[min(70vh,640px)] flex flex-col rounded-2xl bg-paper shadow-pop ring-1 ring-line`}
                 style={{ zIndex: Z }}>
          <header className="flex items-center gap-2 px-4 pt-3 pb-2">
            <h2 className="mr-auto text-[15px] font-semibold">Notes <span className="font-normal text-muted">{open} open{toCheck ? `, ${toCheck} to check` : ''}</span></h2>
            <button type="button" onClick={() => setSide(side === 'right' ? 'left' : 'right')} title="Move to the other side" aria-label="Move to the other side"
                    className="grid place-items-center w-8 h-8 rounded-md text-muted hover:text-ink hover:bg-surface">⇆</button>
            <button type="button" onClick={() => setPanel(false)} title="Minimise" aria-label="Minimise"
                    className="grid place-items-center w-8 h-8 rounded-md text-muted hover:text-ink hover:bg-surface">–</button>
          </header>
          <div className="flex items-center gap-2 px-4 pb-3 border-b border-line">
            <div className="flex rounded-lg bg-surface p-0.5 text-[13px]">
              {[['page', `This page (${here.length})`], ['all', `All (${notes.length})`]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setTab(id)}
                        className={`h-7 px-2.5 rounded-md ${tab === id ? 'bg-paper text-ink shadow-sm font-medium' : 'text-muted hover:text-ink'}`}>{label}</button>
              ))}
            </div>
            <button type="button" onClick={() => { setDraft(null); setPicking(true); }}
                    className="ml-auto h-8 px-3 rounded-md bg-signal text-on-signal text-[13px] font-medium">Add note</button>
          </div>

          {error && <p className="mx-4 mt-3 rounded-md bg-danger/10 text-danger text-[13px] p-2">{error}</p>}

          <ol className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-2 py-2">
            {shown.length === 0 && (
              <li className="px-2 py-6 text-center text-[14px] text-muted">No notes {tab === 'page' ? `on ${page} yet` : 'yet'}.</li>
            )}
            {shown.map((n) => {
              const missing = n.page === page && !find(n);
              return (
                <li key={n.id} className={`rounded-xl px-2 py-2.5 ${active === n.id ? 'bg-surface' : ''} ${n.status === 'done' ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-2">
                    <button type="button" onClick={() => locate(n)} title="Show on the page"
                            className={`shrink-0 grid place-items-center w-6 h-6 rounded-full rounded-bl-none text-[12px] font-semibold ${STATUS[n.status]?.[1]}`}>{n.n}</button>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] text-muted truncate" title={n.selector}>
                        {n.page} · {n.label}{missing && ' · not on screen'}
                      </p>
                      <div className="mt-1 space-y-1.5">
                        {n.thread.map((m, i) => (
                          <p key={i} className={`text-[14px] leading-snug whitespace-pre-wrap ${m.by === 'claude' ? 'pl-2.5 border-l-2 border-signal text-body' : ''}`}>
                            {m.by === 'claude' && <span className="block text-[12px] font-medium text-signal">Claude</span>}{m.text}
                          </p>
                        ))}
                      </div>
                      {reply.id === n.id ? (
                        <div className="mt-2">
                          <textarea autoFocus rows={2} value={reply.text} onChange={(e) => setReply({ id: n.id, text: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === 'Escape') setReply({ id: null, text: '' }); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendReply(n.id); }}
                                    placeholder="Reply" className="w-full rounded-lg bg-surface p-2 text-[14px] outline-none focus:ring-2 focus:ring-signal" />
                          <div className="mt-1 flex justify-end gap-1 text-[13px]">
                            <button type="button" onClick={() => setReply({ id: null, text: '' })} className="h-7 px-2 rounded-md hover:bg-surface">Cancel</button>
                            <button type="button" onClick={() => sendReply(n.id)} disabled={!reply.text.trim()} className="h-7 px-2.5 rounded-md bg-signal text-on-signal disabled:opacity-40">Send</button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                          <span className={`rounded px-1.5 py-px text-[11px] font-medium ${STATUS[n.status]?.[1]}`}>{STATUS[n.status]?.[0]}</span>
                          {n.status === 'fixed' && <button type="button" onClick={() => setStatus(n.id, 'done')} className="font-medium text-signal hover:underline">Looks good</button>}
                          {n.status === 'done'
                            ? <button type="button" onClick={() => setStatus(n.id, 'open')} className="text-body hover:underline">Reopen</button>
                            : <button type="button" onClick={() => setReply({ id: n.id, text: '' })} className="text-body hover:underline">Reply</button>}
                          {n.status === 'open' && n.thread[n.thread.length - 1]?.by === 'you' && (
                            <button type="button" className="text-body hover:underline"
                                    onClick={() => { const el = find(n); setDraft({ ...n, rect: (el || document.body).getBoundingClientRect(), text: n.thread[n.thread.length - 1].text }); }}>Edit</button>
                          )}
                          <button type="button" onClick={() => remove(n)} className="text-muted hover:text-danger hover:underline">Delete</button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="px-4 py-2.5 border-t border-line text-[12px] text-muted">Alt-click anything to add a note · Alt+N hides all notes</p>
        </section>
      )}
    </div>
  );
}

export function mount() {
  const host = document.createElement('div');
  host.setAttribute('data-annotator', '');
  document.body.appendChild(host);
  createRoot(host).render(<Annotator />);
}
