import { afterRemoval, newLeft, pick, reviewQueue, upcomingCards } from './reviewQueue';

const card = id => ({ sentence_id: id, target: id, ar: 'word ' + id });
const data = { due: [1, 2, 3, 4, 5, 6].map(card), new: [7, 8, 9].map(card), newPerDay: 3, newToday: 1 };

test('Atlas shows review order, including new words up to the daily limit', () => {
  let queue = reviewQueue(data);
  const preview = upcomingCards(queue);
  expect(preview.map(c => c.target)).toEqual([1, 2, 7, 3, 4, 8, 5, 6]);
  for (const c of preview) {
    expect(queue.cur.card).toEqual(c);
    queue = pick({ ...queue, done: queue.done + 1 });
  }
  expect(queue.cur).toBeNull();
});

test('returning to a revealed word keeps misses and omits a card deleted in the Library', () => {
  const previous = { ...reviewQueue(data), flipped: true, missed: new Set([0]) };
  const restored = reviewQueue({ ...data, due: [card(3), card(1)] }, previous);
  expect(restored.flipped).toBe(true);
  expect(restored.missed.has(0)).toBe(true);
  expect(restored.reviews).toEqual([card(3)]);
  const changed = reviewQueue({ ...data, due: [card(3)] }, previous);
  expect(changed.flipped).toBe(false);
  expect(changed.missed.size).toBe(0);
});

test('removing a shared review sentence also removes later copies', () => {
  const q = reviewQueue({ ...data, due: [card(1), card(2), { ...card(1), target: 11 }] });
  expect(upcomingCards(afterRemoval(q)).map(c => c.target)).toEqual([2, 7, 8]);
});

test.each([card(7), { target: 7, tatoeba_id: 123 }])('replace or skip a new card without consuming another daily slot (%o)', first => {
  const q = reviewQueue({ ...data, due: [], new: [first, card(8), card(9)] });
  const replacement = { ...card(10), target: 7 };
  const replaced = afterRemoval({ ...q, flipped: true, busy: true }, replacement);
  expect(replaced.cur).toEqual({ isNew: true, card: replacement });
  expect(replaced.busy).toBe(false);
  expect(replaced.flipped).toBe(false);
  expect(newLeft(replaced)).toBe(1);
  expect(upcomingCards(replaced)).toEqual([replacement, card(8)]);
  expect(upcomingCards(afterRemoval(q))).toEqual([card(8), card(9)]);
});
