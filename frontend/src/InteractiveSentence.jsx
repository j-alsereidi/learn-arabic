import React from 'react';
import { Popup, WordCard } from './Gloss';

// A sentence whose words show known (ink) / unknown (red, as in Calibrate); click a word to toggle it, hover for its lemma
export const InteractiveSentence = ({ tokens, known = {}, onToggle, className = "justify-center gap-3 text-[28px] md:text-[40px]" }) => (
  <div className={`flex flex-wrap leading-relaxed font-arabic ${className}`} dir="rtl">
    {tokens.map((t, idx) => {
      // `known` overrides the lemma's loaded state (the tutor's toggles); a missing key means untouched
      const lemmaId = t.lemma?.lemma_id;
      const isKnown = known[lemmaId] ?? t.lemma?.known ?? false;
      return (
        <Popup key={idx} content={t.lemma && <WordCard arabic={t.lemma.plaintext} gloss={t.lemma.translation} rank={lemmaId} />}>
          <span
            role={t.lemma ? 'button' : undefined} tabIndex={t.lemma ? 0 : undefined} aria-pressed={t.lemma ? isKnown : undefined}
            onClick={(e) => { e.stopPropagation(); if (t.lemma) onToggle(lemmaId, isKnown); }}
            onKeyDown={(e) => { if (t.lemma && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); onToggle(lemmaId, isKnown); } }}
            className={`relative inline-block min-w-11 py-1 px-1 text-center cursor-pointer select-none rounded transition-colors duration-200 hover:bg-raised
              ${isKnown ? 'text-ink' : 'text-miss underline decoration-miss/40 decoration-2 underline-offset-8'}
              ${t.lemma ? '' : 'opacity-80'}`}
          >
            {t.text}
          </span>
        </Popup>
      );
    })}
  </div>
);
