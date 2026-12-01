import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Lexicon glosses use Buckwalter/SAMA notation:
//   #  separates glosses of different forms merged into one lemma (e.g. "books#book")
//   ;  separates synonyms          _  is a space
//   _+_ joins a clitic's gloss to the word's ("with/by_+_it") - a fused form, not the lemma itself
//   [masc.sg.] etc. are grammatical tags
export const formatGloss = (gloss) => {
  const parts = (gloss || '').split('#');
  const plain = parts.filter(p => !p.includes('+'));
  const senses = (plain.length ? plain : parts).map(p => p
    .replace(/\[[^\]]*\]/g, '')
    .replace(/_/g, ' ')
    .replace(/;/g, ', ')
    .replace(/^[\s+]+|[\s+]+$/g, '')
    .replace(/\s+/g, ' '));
  return [...new Set(senses)].filter(Boolean).join('; ');
};

// mx-auto: a w-max block ignores text-align, so centre it explicitly (it otherwise hugs the right inside RTL text)
const Gloss = ({ text }) => (
  <div dir="ltr" className="whitespace-normal w-max max-w-xs mx-auto text-body">
    {formatGloss(text) || <span className="text-muted italic">No translation</span>}
  </div>
);

// ---- The dictionary popup: a dark ink card with the lemma, its gloss and its frequency rank ----
// Lemma ids are frequency ranks (1 = the most common word).
export const WordCard = ({ arabic, gloss, rank }) => {
  const text = formatGloss(gloss);
  return (
    <div className="word-card" dir="ltr">
      <div className="flex items-start justify-between gap-6">
        {rank ? <span className="word-card-rank">#{rank.toLocaleString('en-US')}</span> : <span />}
        <span className="font-arabic text-[30px] leading-[1.35] text-on-slab whitespace-nowrap" dir="rtl" lang="ar">{arabic || '—'}</span>
      </div>
      <p className={`mt-1 pt-2 border-t border-on-slab/15 text-[14px] leading-snug ${text ? 'text-on-slab/80' : 'text-on-slab/50 italic'}`}>{text || 'No translation'}</p>
    </div>
  );
};

// Shows `content` over everything while the pointer or focus is on the children. It renders into <body> at a fixed
// position, so no scrolling panel or table can clip it: above the word, or below when there's no room above.
export const Popup = ({ content, children, className = 'relative inline-block', as: Tag = 'span', ...rest }) => {
  const anchor = useRef(null), box = useRef(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(null);
  useLayoutEffect(() => {
    if (!open) { setAt(null); return undefined; }
    const place = () => {
      const a = anchor.current?.getBoundingClientRect(), b = box.current?.getBoundingClientRect();
      if (!a || !b) return;
      const below = a.top - b.height - 10 < 8;
      const left = Math.min(window.innerWidth - b.width - 8, Math.max(8, a.left + a.width / 2 - b.width / 2));
      setAt({ left, top: below ? a.bottom + 10 : a.top - b.height - 10, below, arrow: a.left + a.width / 2 - left });
    };
    place();
    const close = () => setOpen(false);  // the word moved under the card: put it away rather than chase it
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);
  return (
    <Tag ref={anchor} className={className} {...rest}
         onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      {children}
      {open && content && createPortal(
        <div ref={box} role="tooltip" className={`word-pop ${at ? (at.below ? 'is-below' : 'is-above') : 'invisible'}`}
             style={{ left: at?.left ?? 0, top: at?.top ?? 0, '--arrow': `${at?.arrow ?? 0}px` }}>
          {content}
        </div>, document.body)}
    </Tag>
  );
};

export default Gloss;
