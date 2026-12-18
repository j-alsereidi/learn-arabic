const API_BASE = process.env.REACT_APP_API_URL || '';
const TZ = new Date().getTimezoneOffset();

// ---- the review session: a pure step from one state to the next ----
export const newLeft = (s) => Math.max(0, Math.min(s.newPerDay - s.newToday, s.newCards.length) - s.newShown);
// Preview the same interleaving without repeatedly copying the reviews array.
export function upcomingCards(s) {
  const cards = s.cur ? [s.cur.card] : [];
  let review = 0, fresh = s.newShown;
  const limit = fresh + newLeft(s);
  while (review < s.reviews.length || fresh < limit) {
    if (fresh < limit && (review === s.reviews.length || (s.done + cards.length) % 3 === 2)) {
      cards.push(s.newCards[fresh++]);
    } else {
      cards.push(s.reviews[review++]);
    }
  }
  return cards;
}

// Deleting a sentence removes every pending copy. A replacement keeps the current word's daily slot.
export function afterRemoval(s, replacement) {
  const old = s.cur.card;
  const keep = c => old.sentence_id != null ? c.sentence_id !== old.sentence_id : c.tatoeba_id !== old.tatoeba_id;
  const q = { ...s, reviews: s.reviews.filter(keep), newCards: s.newCards.filter(keep),
    newShown: s.newCards.slice(0, s.newShown).filter(keep).length };
  if (!replacement) return pick(q);
  if (s.cur.isNew) {
    q.newCards.splice(q.newShown, 0, replacement);
    q.newShown++;
  }
  return { ...q, cur: { ...s.cur, card: replacement }, flipped: false, missed: new Set(), busy: false };
}

export function pick(s) {  // a new word after every two reviews, or whenever reviews run out
  const fresh = { flipped: false, missed: new Set(), busy: false, error: false };
  if (s.requeue) s = { ...s, requeue: null, reviews: [...s.reviews.slice(0, 2), s.requeue, ...s.reviews.slice(2)] };  // a miss comes back a few cards later
  if (newLeft(s) > 0 && (s.reviews.length === 0 || s.done % 3 === 2))
    return { ...s, ...fresh, cur: { card: s.newCards[s.newShown], isNew: true }, newShown: s.newShown + 1 };
  if (s.reviews.length) return { ...s, ...fresh, cur: { card: s.reviews[0], isNew: false }, reviews: s.reviews.slice(1) };
  return { ...s, ...fresh, cur: null };
}

// Atlas and Review share the same ordering and daily limit. Recheck eligibility after library edits.
export function reviewUrl(session) {
  const card = session?.current?.cur?.card;
  const resume = card?.sentence_id ? `&resume=${card.sentence_id}&target=${card.target}` : '';
  return `${API_BASE}/api/srs?tz=${TZ}${resume}`;
}

export function reviewQueue(data, previous) {
  const base = { reviews: data.due, newCards: data.new, newShown: 0, newPerDay: data.newPerDay, newToday: data.newToday, done: previous?.done || 0 };
  const last = previous?.cur;
  if (!last || previous.busy || previous.practice) return pick(base);
  const list = last.isNew ? data.new : data.due;
  const card = list.find(c => c.target === last.card.target && c.ar === last.card.ar);
  if (!card || (last.isNew && !newLeft(base))) return pick(base);
  return {
    ...base, cur: { card, isNew: last.isNew }, flipped: previous.flipped, missed: previous.missed,
    ...(last.isNew ? { newShown: 1, newCards: [card, ...list.filter(c => c !== card)] }
      : { reviews: list.filter(c => c !== card) }),
  };
}

