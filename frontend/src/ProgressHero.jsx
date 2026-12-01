import React, { useMemo, useState } from 'react';
import { Loader } from 'lucide-react';

// Vocabulary size by age, (age in years, words known), from the three cited studies; interpolated on log(words)
const AGES = [[1.5, 75], [2, 308], [2.5, 555], [6.6, 5925], [7.3, 6097], [8.0, 11182], [9.0, 14819], [10.0, 18812],
              [11.2, 25694], [12.8, 38029], [20, 42000], [60, 48200]];
export const ADULT = 18; // the ruler's end: knowing the whole lexicon works out to about 17½
export const CITATIONS = [
  <>Fenson, L., et al. (1994). Variability in early communicative development. <i>Monographs of the Society for Research in Child Development</i>, 59(5).</>,
  <>Segbers, J., &amp; Schroeder, S. (2017). How many words do children know? A corpus-based estimation of children's total vocabulary size. <i>Language Testing</i>, 34(3), 297–320.</>,
  <>Brysbaert, M., Stevens, M., Mandera, P., &amp; Keuleers, E. (2016). How many words do we know? <i>Frontiers in Psychology</i>, 7, 1116.</>,
];

export const ageFor = (words) => {
  if (words <= 0) return 1;
  if (words < AGES[0][1]) return 1 + 0.5 * words / AGES[0][1];
  for (let i = 1; i < AGES.length; i++) {
    const [a0, w0] = AGES[i - 1], [a1, w1] = AGES[i];
    if (words <= w1) return a0 + (a1 - a0) * (Math.log(words) - Math.log(w0)) / (Math.log(w1) - Math.log(w0));
  }
  return 60;
};
export const wordsFor = (age, max) => {  // the inverse, for dragging the ruler
  if (age <= 1.5) return Math.round(AGES[0][1] * Math.max(0, age - 1) / 0.5);
  for (let i = 1; i < AGES.length; i++) {
    const [a0, w0] = AGES[i - 1], [a1, w1] = AGES[i];
    if (age <= a1) return Math.min(max, Math.round(Math.exp(Math.log(w0) + (Math.log(w1) - Math.log(w0)) * (age - a0) / (a1 - a0))));
  }
  return max;
};
export const agePhrase = (words) => {
  if (words < AGES[0][1]) return words ? 'Fewer words than an 18-month-old' : 'No words yet';
  const age = ageFor(words), r = age < 6 ? Math.round(age * 2) / 2 : Math.round(age);
  if (r >= ADULT) return 'As many words as an adult';
  const label = r < 2 ? '18-month-old' : `${Math.floor(r)}${r % 1 ? '½' : ''}-year-old`;
  return `As many words as ${/^(8|11|18)/.test(label) ? 'an' : 'a'} ${label}`;
};
// The ruler runs from age 1 to 18 on a square-root scale, so the early years get room
export const pos = (age) => 100 * Math.sqrt(Math.min(1, Math.max(0, age - 1) / (ADULT - 1)));
export const ageAt = (p) => 1 + (ADULT - 1) * (p / 100) ** 2;
const pct = (x) => '~' + (x < 0.1 ? (100 * x).toFixed(1) : Math.round(100 * x)) + '%';
const fmt = (n) => n.toLocaleString('en-US');

// "You know x words!": how far you've come, as an age and as text coverage. Dragging the ruler (or typing a count)
// tries other sizes, as if the next words were learned in frequency order; Reset goes back to yours.
// onCalibrate: with no known words, the subtitle sends you to Calibrate
// stacked: one column, for a side pane
const ProgressHero = ({ states, occ, onCalibrate, stacked = false }) => {
  const [trying, setTrying] = useState(null); // a vocabulary size being tried, or null for yours
  const [typed, setTyped] = useState('');
  const ready = !!(states && occ);

  // Prefix sums of corpus frequency over your known words and over the rest, both in rank order
  const model = useMemo(() => {
    if (!ready) return { mine: 0, n: 1, cover: () => 0 };
    const mineCum = [0], restCum = [0];
    let total = 0;
    for (let i = 0; i < states.length; i++) {
      const o = occ[i] || 0;
      total += o;
      if (states[i] === 'k') mineCum.push(mineCum[mineCum.length - 1] + o);
      else restCum.push(restCum[restCum.length - 1] + o);
    }
    const mine = mineCum.length - 1;
    return { mine, n: states.length, cover: (count) => (count <= mine ? mineCum[count] : mineCum[mine] + restCum[count - mine]) / (total || 1) };
  }, [ready, states, occ]);

  const count = Math.max(0, Math.min(model.n, trying ?? model.mine));
  const x = pos(ageFor(count)), goal = Math.ceil(model.n * 0.2);
  const tryCount = (c) => { setTrying(c); setTyped(String(c)); };
  const reset = () => { setTrying(null); setTyped(''); };

  return (
    <section className="relative" aria-busy={!ready}>
      {/* laid out (invisibly) while loading, so nothing moves when it appears */}
      {!ready && <div className="absolute inset-0 grid place-items-center text-muted"><Loader className="w-6 h-6 animate-spin" aria-label="Loading" /></div>}
      <div className={`grid ${stacked ? '' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-x-14'} gap-y-8 lg:items-end ${ready ? '' : 'invisible'}`} aria-hidden={!ready}>
        <div>
          <p className="eyebrow">{trying === null ? 'You know' : 'If you knew'}</p>
          <p className="t-h1 tabular-nums mt-1">
            {fmt(count)}<span className="text-[22px] font-medium tracking-normal text-body"> {count === 1 ? 'word' : 'words'}</span>
          </p>
          <div className="mt-1 text-[18px] text-body flex items-center gap-3">
            {count === 0 && trying === null
              ? <span><button onClick={onCalibrate} className="text-link">Calibrate</button> to get started.</span>
              : <span>{agePhrase(count)}</span>}
            <span tabIndex={0} aria-label="Sources"
                  className="group relative grid shrink-0 place-items-center w-11 h-11 -m-3 cursor-help text-muted hover:text-ink focus:text-ink outline-none">
              <i className="grid place-items-center w-6 h-6 rounded-full border border-current text-[12px] not-italic font-medium group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2" aria-hidden="true">i</i>
              <span className="hidden group-hover:block group-focus:block absolute top-full mt-2 left-1/2 -translate-x-1/2 w-[min(340px,80vw)] z-30 pop px-4 py-3 text-[14px] leading-relaxed font-sans text-muted space-y-2 text-left">
                {CITATIONS.map((c, i) => <span key={i} className="block">{c}</span>)}
              </span>
            </span>
          </div>
        </div>

        <div>
          {/* The age ruler is also the control: an invisible range input covers it */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-5 gap-y-2">
            <div className="vocabulary-ruler group/ruler relative h-14 flex-1 min-w-[240px] mx-3" style={{ touchAction: 'none' }}>
              <div className="absolute inset-x-0 top-5 h-1 bg-line" />
              <div className={`absolute left-0 top-5 h-1 bg-ink ${trying === null ? 'transition-all duration-300' : ''}`} style={{ width: `${x}%` }} />
              {[2, 4, 6, 8, 10, 13, 18].map(a => (
                <span key={a} className="absolute top-9 -translate-x-1/2 tabular-nums text-[12px] text-muted  pointer-events-none" style={{ left: `${pos(a)}%` }}>
                  <i className="absolute left-1/2 -top-2 w-px h-2 bg-muted" />{a}
                </span>
              ))}
              <div className={`absolute top-3 w-5 h-5 -ml-3 bg-signal pointer-events-none group-hover/ruler:scale-125 ${trying === null ? 'transition-all duration-300' : 'transition-transform'}`} style={{ left: `${x}%` }} />
              <input type="range" min="0" max="1000" step="1" value={Math.round(x * 10)} aria-label="Try another vocabulary size"
                     onChange={(e) => tryCount(wordsFor(ageAt(+e.target.value / 10), model.n))}
                     className="absolute inset-y-0 -inset-x-3 w-[calc(100%+24px)] !h-full m-0 opacity-0 cursor-ew-resize" />
            </div>
            <div className={`vocabulary-reset flex items-center gap-2 ${stacked ? 'is-stacked' : ''} ${trying === null ? 'invisible' : ''}`}>
              <input type="number" min="0" max={model.n} value={typed} aria-label="Words known"
                     onChange={(e) => { setTyped(e.target.value); if (e.target.value !== '') setTrying(Math.max(0, Math.min(model.n, Math.round(+e.target.value)))); }}
                     className="field w-24 py-2 tabular-nums " />
              <button onClick={reset} className="btn-line min-h-[44px]">Reset</button>
            </div>
          </div>
          <p className="eyebrow mt-1">Age of a native speaker with this many words · drag to compare</p>

          <div className="grid grid-cols-2 mt-6 border-t border-line">
            <div className="pt-4 pr-4">
              <b className="block t-h2 tabular-nums">{pct(model.cover(count))}</b>
              <span className="eyebrow">of everyday Arabic text</span>
            </div>
            <div className="pt-4 pl-5 border-l border-line">
              <b className="block t-h2 tabular-nums">{count < goal ? fmt(goal - count) : pct(count / model.n)}</b>
              <span className="eyebrow">{count < goal ? 'words to 20% of the lexicon' : 'of the Arabic lexicon'}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProgressHero;
