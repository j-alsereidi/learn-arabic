import React, { useEffect, useRef, useState } from 'react';
import DeckCards, { KnownSwitch } from './DeckCards';
import { ArrowLeft, BookPlus, ChevronLeft, ChevronRight, Copy, Loader, X } from 'lucide-react';
import { copyText } from './ui';
import { formatGloss } from './Gloss';

const API = process.env.REACT_APP_API_URL || '';
async function request(path, body) {
  const response = await fetch(API + path, body && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

// A native modal keeps the map/list or the current review in place, including keyboard focus.
export default function WordSheet({ id, initialSelection, onClose, onChange, onMove, onBack, previous, next, exclude, removed }) {
  const dialog = useRef(null);
  const [word, setWord] = useState(null);
  const [selected, select] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const [added, setAdded] = useState(0);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    let active = true;
    setWord(null);
    setError('');
    setNotice('');
    setAdded(0);
    request('/api/atlas/word/' + id).then(data => {
      if (!active) return;
      // Put alternatives first. A removed sentence can still be deliberately restored.
      const sentences = data.sentences.slice().sort((a, b) => Number(a.ar === exclude) - Number(b.ar === exclude));
      setWord({ ...data, sentences });
      select(sentences.find(s => !s.in_deck && s.id === initialSelection)?.id ?? sentences.find(s => !s.in_deck && s.ar !== exclude)?.id ?? null);
    }).catch(() => { if (active) setError('Couldn’t load this word.'); });
    return () => { active = false; };
  }, [id, initialSelection, exclude, retry]);

  const chosen = word?.sentences.find(s => s.id === selected);
  const save = async (known) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (known !== undefined) {
        await request('/api/set-known/' + id, { known });
        setWord({ ...word, known });
        setNotice('');
        onChange();
      } else {
        const result = await request('/api/atlas/add', { items: [{ id: selected, target: id }] });
        const sentences = word.sentences.map(s => s.ar === chosen.ar ? { ...s, in_deck: true } : s);
        const cards = result.added ? [{ id: result.sentence_ids[selected], ar: chosen.ar, en: chosen.en }, ...word.cards] : word.cards;
        setWord({ ...word, sentences, cards });
        // Require a deliberate choice before adding another card.
        select(null);
        setAdded(n => n + result.added);
        setNotice(result.added ? 'Card added' : 'Already in your deck');
        onChange(result.added ? { sentence: chosen, word, sentenceId: result.sentence_ids?.[selected] } : null);
      }
    } catch {
      setError('Couldn’t save. Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <dialog ref={dialog} aria-label="Word and flashcards" className="word-sheet bg-paper text-ink shadow-pop"
            onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
            onClick={e => { if (e.target === dialog.current && !busy) onClose(); }}
            onKeyDown={e => e.stopPropagation()}>
      <div className="flex flex-col min-h-0 h-full">
        <header className="flex gap-2 items-center px-4 py-2 border-b border-line">
          {onBack && <button className="icon-btn" aria-label="Back to previous word" disabled={busy} onClick={onBack}><ArrowLeft size={21}/></button>}
          <span className="text-sm text-muted tabular-nums">#{id}</span>
          <span className={`min-w-0 flex-1 font-arabic text-[32px] text-center leading-relaxed ${word?.known ? 'text-ink' : 'text-miss'}`} lang="ar" dir="rtl">{word?.plaintext}</span>
          <button className="icon-btn" aria-label="Close word" onClick={onClose} disabled={busy}><X size={20} /></button>
        </header>
        <div key={id} className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          {!word && !error && <Loader className="animate-spin mx-auto mt-12" aria-label="Loading word" />}
          {error && !word && <button className="btn-line" onClick={() => setRetry(n => n + 1)}>Try again</button>}
          {word && <>
            <DeckCards cards={word.cards} disabled={busy} onChange={event => { onChange(event); setRetry(n => n + 1); }} />
            <p className="text-body mb-3">{formatGloss(word.translation)}</p>
            {onMove && chosen?.words.some(([, target, , unknown]) => unknown && !target) &&
              <div className="flex items-center flex-wrap gap-2 text-sm text-muted mb-2">Also in this sentence
                {chosen.words.filter(([, target, lid, unknown]) => unknown && lid && !target).map(([text, , lid], i) =>
                  <button key={i} disabled={busy} className="btn-line font-arabic text-xl text-signal px-3" onClick={() => onMove(lid, true, selected)}>{text}</button>)}
              </div>}
            {onMove && <KnownSwitch known={word.known} disabled={busy} onChange={save} />}
            {removed && !added && <p className="text-sm text-body bg-surface p-3 rounded-lg">Card removed. Pick a replacement or continue reviewing.</p>}
            {word.sentences.some(s => !s.in_deck) && <h3 className="mt-4 mb-2 text-sm font-semibold">Choose a sentence</h3>}
            {!word.sentences.length && <p className="text-muted">No matching sentences yet. More will appear as you learn common words.</p>}
            {word.sentences.filter(s => !s.in_deck).map(s => (
              <div key={s.id} className={`flex items-center rounded-lg mb-2 border ${s.id === selected ? 'border-signal bg-signal/5' : 'border-line'}`}>
                <button className="flex-1 min-w-0 text-left p-3" aria-pressed={s.id === selected} disabled={busy || s.in_deck} onClick={() => { select(s.id); setNotice(''); }}>
                  <span className="block font-arabic text-[23px] leading-[1.9] text-right" lang="ar" dir="rtl">
                    {s.words.map(([text, target, lid, unknown], i) => <span key={i} className={target ? 'text-signal underline underline-offset-4' : unknown ? 'text-miss' : ''}>{i ? ' ' : ''}{text}</span>)}
                  </span>
                  <span className="block text-sm text-body">{s.en}</span>
                  {s.ar === exclude && <span className="text-sm text-muted">Previous sentence</span>}
                </button>
                <button className="icon-btn" aria-label="Copy Arabic" onClick={async () => {
                  if (await copyText(s.ar, dialog.current)) setNotice('Copied'); else setError('Couldn’t copy the sentence.');
                }}><Copy size={16} /></button>
              </div>
            ))}
            {!!word.sentences.length && <p className="text-xs text-muted py-2">Tatoeba · CC BY 2.0 FR</p>}
          </>}
        </div>
        <footer className="border-t border-line px-3 py-2">
          <div role="status" className={`text-sm text-center ${error ? 'text-danger' : 'text-signal'}`}>{error || notice}</div>
          <div className="flex gap-2 items-center">
            {onMove && <button aria-label="Previous word" disabled={!previous || busy} className="icon-btn" onClick={() => onMove(previous)}><ChevronLeft /></button>}
            <button disabled={!chosen || busy} className="btn-primary flex-1 px-2 min-h-12" onClick={() => save()}>
              {busy ? <Loader size={18} className="animate-spin" /> : <BookPlus size={18} />}Add card
            </button>
            {onMove && <button aria-label="Next word" disabled={!next || busy} className="icon-btn" onClick={() => onMove(next)}><ChevronRight /></button>}
          </div>
          {!onMove && <button className="btn-ink w-full mt-2 min-h-12" disabled={busy} onClick={onClose}>{added ? 'Review' : 'Continue'}<ChevronRight size={20}/></button>}
        </footer>
      </div>
    </dialog>
  );
}
