import React from 'react';
import Gloss from './Gloss';

// A sentence whose words show known (ink) / unknown (signal, underlined); click a word to toggle it, hover for its lemma
export const InteractiveSentence = ({ tokens, known = {}, onToggle, className = "justify-center gap-3 text-[28px] md:text-[40px]" }) => (
  <div className={`flex flex-wrap leading-relaxed font-arabic ${className}`} dir="rtl">
    {tokens.map((t, idx) => {
      // `known` overrides the lemma's loaded state (the tutor's toggles); a missing key means untouched
      const lemmaId = t.lemma?.lemma_id;
      const isKnown = known[lemmaId] ?? t.lemma?.known ?? false;
      return (
        <div key={idx} className="relative inline-block group">
          <span
            role={t.lemma ? 'button' : undefined} tabIndex={t.lemma ? 0 : undefined} aria-pressed={t.lemma ? isKnown : undefined}
            onClick={(e) => { e.stopPropagation(); if (t.lemma) onToggle(lemmaId, isKnown); }}
            onKeyDown={(e) => { if (t.lemma && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); onToggle(lemmaId, isKnown); } }}
            className={`relative inline-block min-w-11 py-1 px-1 text-center cursor-pointer select-none rounded transition-colors duration-200 hover:bg-raised
              ${isKnown ? 'text-ink' : 'text-signal underline decoration-signal/40 decoration-2 underline-offset-8'}
              ${t.lemma ? '' : 'opacity-80'}`}
          >
            {t.text}
          </span>
          {t.lemma && (
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition duration-200 pointer-events-none z-20">
              <div className="pop text-xs p-3 min-w-32 text-center">
                <div className="font-arabic text-lg text-ink mb-0.5">{t.lemma.plaintext}</div>
                <Gloss text={t.lemma.translation} />
              </div>
            </div>
          )}
        </div>
      );
    })}
  </div>
);
