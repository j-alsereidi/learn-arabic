"""
Atlas: a heatmap of every lemma, word details with Tatoeba i+1 sentences, and filling the deck with them.

A sentence is i+1 for a word when that word is its only unknown lemma. Lemmas count as known when any
lemma with the same spelling is known (homographs are indistinguishable in running text).
"""
from flask import Blueprint, jsonify, request
from .extensions import db
from .models import CUSTOM_LEMMA_BASE, AnyWord, Lemma, Review, Sentence, TatoebaSentence, WordInstance, bare
from .routes import clean_punctuation, lemma_json, save_card

atlas = Blueprint('atlas', __name__)

_sentences = None  # ponytail: per-worker cache of the static Tatoeba table; restart the app after re-importing

def sentences():
    global _sentences
    if _sentences is None:
        _sentences = [(s.tatoeba_id, s.ar, s.en, s.tokens, frozenset(s.lemmas))
                      for s in TatoebaSentence.query.filter_by(unresolved=0)]
    return _sentences

_lexicon = None  # per-worker cache of the shared lexicon's (lemma_id, plaintext) by rank; restart after changing it

def lemma_rows():
    """(lemma_id, plaintext, known, studied) of the lexicon's lemmas by rank (not your own, which have no rank);
    studied = has spaced-repetition state (learning or known)."""
    global _lexicon
    conn = db.session.connection()
    if _lexicon is None:
        _lexicon = conn.exec_driver_sql('SELECT lemma_id, plaintext FROM shared.lemma ORDER BY lemma_id').fetchall()
    state = {i: (bool(k), bool(s)) for i, k, s in conn.exec_driver_sql(
        'SELECT lemma_id, known, p_learned IS NOT NULL FROM lemma_state WHERE lemma_id < ?', (CUSTOM_LEMMA_BASE,))}
    return [(i, p, *state.get(i, (False, False))) for i, p in _lexicon]

def known_ids(rows):
    """Lemmas a sentence can use: known ones, and ones you're learning, so new sentences keep coming while you review."""
    known_text = {p for _, p, k, studied in rows if k or studied}
    return {i for i, p, _, _ in rows if p in known_text}

def comprehensible(known):
    """{lemma_id: [sentence, ...]}: for each lemma, the sentences it is the only unknown in, shortest first."""
    out = {}
    for s in sentences():
        unknown = [l for l in s[4] if l not in known]
        if len(unknown) == 1:
            out.setdefault(unknown[0], []).append(s)
    for v in out.values():
        v.sort(key=lambda s: len(s[1]))
    return out

def in_deck():
    return {t for (t,) in db.session.query(Sentence.plaintext)}

def align(ar, tokens):
    """Lemma id for each whitespace token of `ar`, matched in order to Camelira's tokens on their bare form."""
    out, j = [], 0
    for raw in ar.split():
        word, found = bare(clean_punctuation(raw)), None
        for k in range(j, len(tokens)):
            if word and bare(tokens[k][0]) == word:
                found, j = tokens[k][1], k + 1
                break
        out.append(found)
    return out

def sentence_json(s, target, deck, known=None):
    """Words are [token, is the target, lemma id, unknown]; `unknown` needs `known` (else False)."""
    ids = align(s[1], s[3])
    return {'id': s[0], 'ar': s[1], 'en': s[2], 'in_deck': s[1] in deck,
            'words': [[w, i == target, i, known is not None and i is not None and i not in known] for w, i in zip(s[1].split(), ids)]}

def with_dictionary(payload, sentence_lists):
    """Adds {lemma_id: [lemma, gloss]} for every word in the sentences, for the popup dictionary."""
    ids = {w[2] for ss in sentence_lists for s in ss for w in s['words'] if w[2]}
    payload['dictionary'] = {l.lemma_id: [l.plaintext, l.translation] for l in Lemma.query.filter(Lemma.lemma_id.in_(ids))}
    return payload

_by_lemma = None  # per-worker index of the static Tatoeba table: lemma id -> sentences containing it

def sentences_by_lemma():
    global _by_lemma
    if _by_lemma is None:
        _by_lemma = {}
        for s in sentences():
            for l in s[4]:
                _by_lemma.setdefault(l, []).append(s)
    return _by_lemma

def frontier(n, known, deck, skip=frozenset()):
    """The next n unknown lemmas by rank that have a sentence (not yet in the deck) you'll be able to read when it
    comes up: every other unknown word in it comes earlier in this list, so you'll have learned it first. A word
    with no i+1 sentence can still get an i+2 one this way. Options longest first; `skip`: words left out."""
    index, chosen, out = sentences_by_lemma(), set(), []
    for lemma_id in sorted(index):
        if lemma_id in known or lemma_id in skip:
            continue
        options = [s for s in index[lemma_id]
                   if s[1] not in deck and all(l == lemma_id or l in known or l in chosen for l in s[4])]
        if options:
            options.sort(key=lambda s: -len(s[1]))
            out.append((lemma_id, options))
            chosen.add(lemma_id)
            if len(out) >= n:
                break
    lemmas = {l.lemma_id: l for l in Lemma.query.filter(Lemma.lemma_id.in_([i for i, _ in out]))}
    return [{**lemma_json(lemmas[i]), 'sentences': [sentence_json(s, i, deck) for s in opts[:8]], 'count': len(opts)} for i, opts in out]


@atlas.route('/api/atlas')
def summary():
    """Map states by rank. Browse actual i+1 availability independently of the planned batch."""
    rows = lemma_rows()
    covered = {i for i, in db.session.query(Sentence.target_lemma_id).filter(Sentence.target_lemma_id.isnot(None))}
    ready_cards = {i for i, in (db.session.query(Sentence.target_lemma_id)
                                .join(WordInstance, WordInstance.sentence_id == Sentence.sentence_id)
                                .join(AnyWord, AnyWord.word_id == WordInstance.word_id)
                                .filter(Sentence.complete, AnyWord.lemma_id.isnot(None)).distinct())}
    states = ['u'] * rows[-1][0]
    for i, _, known, studied in rows:
        states[i - 1] = 'k' if known else 'l' if studied else 'r' if i in ready_cards else 'u'
    deck = in_deck()
    by_lemma = comprehensible(known_ids(rows))
    ready = [l for l, ss in by_lemma.items() if any(s[1] not in deck for s in ss)]
    excluded = known_ids(rows) | covered
    ranks = [i for i, *_ in rows if i not in excluded][:100]
    lemmas = {l.lemma_id: l for l in Lemma.query.filter(Lemma.lemma_id.in_(ranks))}
    upcoming = []
    for i in ranks:
        options = [s for s in by_lemma.get(i, ()) if s[1] not in deck]
        upcoming.append({**lemma_json(lemmas[i]), 'count': len(options),
                         'first': options[-1][0] if options else None})
    return jsonify({'upcoming': upcoming, 'states': ''.join(states), 'ready': sum(1 for ss in by_lemma.values() for s in ss if s[1] not in deck), 'words': len(ready)})

@atlas.route('/api/atlas/lemmas')
def all_lemmas():
    """Every lemma's text by rank, '|'-separated, for heatmap tooltips."""
    return '|'.join(p for _, p, _, _ in lemma_rows()), 200, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'max-age=3600'}

MIN_SENTENCES = 3

@atlas.route('/api/atlas/occurrences')
def occurrences():
    """Every lemma's corpus frequency by rank, comma-separated: the progress header works out text coverage from it."""
    rows = db.session.connection().exec_driver_sql('SELECT lemma_id, occurrences FROM shared.lemma ORDER BY lemma_id').fetchall()
    occ = [0] * rows[-1][0]
    for i, o in rows:
        occ[i - 1] = o or 0
    return ','.join(map(str, occ)), 200, {'Content-Type': 'text/plain', 'Cache-Control': 'max-age=3600'}

@atlas.route('/api/atlas/word/<int:lemma_id>')
def word(lemma_id):
    """A lemma with its Tatoeba sentences that are comprehensible given this word (i+1 if it's unknown).
    With fewer than MIN_SENTENCES of those, i+2 sentences (one other unknown word) fill up to it, the ones whose
    other unknown word is most frequent first: learning that word unlocks them."""
    lemma = db.get_or_404(Lemma, lemma_id)
    rows = lemma_rows()
    known = known_ids(rows) - {lemma_id}  # as if this word were the one new word
    deck = in_deck()
    hits, near = [], []
    for s in sentences():
        if lemma_id in s[4]:
            other = s[4] - known - {lemma_id}
            if not other:
                hits.append(s)
            elif len(other) == 1:
                near.append((min(other), len(s[1]), s))
    hits.sort(key=lambda s: len(s[1]))
    near.sort(key=lambda n: n[:2])
    sents = [sentence_json(s, lemma_id, deck, known) for s in hits[:20]]
    sents += [{**sentence_json(s, lemma_id, deck, known), 'plus': 2} for _, _, s in near[:max(0, MIN_SENTENCES - len(hits))]]
    cards = [{'id': c.sentence_id, 'ar': c.plaintext, 'en': c.translation or ''}
             for c in Sentence.query.filter_by(target_lemma_id=lemma_id).order_by(Sentence.sentence_id.desc())]
    return jsonify(with_dictionary({**lemma_json(lemma), 'cards': cards, 'sentences': sents, 'count': len(hits)}, [sents]))

@atlas.route('/api/atlas/frontier')
def frontier_route():
    """?n= next words with a sentence ready (see frontier), for the auto-create slider and the suggestions;
    ?skip=1,2,3: words removed from them."""
    rows = lemma_rows()
    skip = {int(i) for i in request.args.get('skip', '').split(',') if i.isdigit()}
    # words that already have a flashcard are covered: left out, and (learned first) usable by later words' sentences
    assign_targets()
    covered = {t for (t,) in db.session.query(Sentence.target_lemma_id).filter(Sentence.target_lemma_id.isnot(None))}
    words = frontier(min(request.args.get('n', 12, type=int), 200), known_ids(rows) | covered, in_deck(), skip)
    return jsonify(with_dictionary({'words': words}, [w['sentences'] for w in words]))

def assign_targets():
    """Gives flashcards without a target word one (cards made before targets were stored, and Library sentences
    once their words are linked): the word your reviews of it were for, else the rarest word in it you don't know yet."""
    missing = Sentence.query.filter(Sentence.target_lemma_id.is_(None)).all()
    if not missing:
        return
    reviewed = dict(db.session.query(Review.sentence_id, Review.lemma_id)
                    .filter(Review.role.in_(['intro', 'target'])).order_by(Review.review_id).all())  # the latest wins
    linked = {}
    for sid, lid in (db.session.query(WordInstance.sentence_id, AnyWord.lemma_id).join(AnyWord, AnyWord.word_id == WordInstance.word_id)
                     .filter(WordInstance.sentence_id.in_([s.sentence_id for s in missing]), AnyWord.lemma_id.isnot(None))):
        linked.setdefault(sid, set()).add(lid)
    rows = lemma_rows()
    text = {i: p for i, p, _, _ in rows}
    known_text = {p for _, p, k, _ in rows if k}  # known only: words you're still learning are fair targets
    for s in missing:
        target = reviewed.get(s.sentence_id)
        if target is None:
            unknown = [l for l in linked.get(s.sentence_id, ()) if text.get(l) not in known_text]
            target = max(unknown) if unknown else None  # rarest: the one a sentence would have been chosen for
        s.target_lemma_id = target
    db.session.commit()

def deck_totals():
    """Flashcards in the deck, and the words that have one (distinct targets)."""
    assign_targets()
    words = db.session.query(Sentence.target_lemma_id).filter(Sentence.target_lemma_id.isnot(None)).distinct().count()
    return {'cards': Sentence.query.count(), 'words': words}

@atlas.route('/api/atlas/add', methods=['POST'])
def add():
    """Adds Tatoeba sentences {items: [{id, target}]} to the deck as complete flashcards for those target words
    (or {ids: [...]}, without targets); returns the deck totals before and after."""
    data = request.get_json()
    wanted = {it['id']: it.get('target') for it in data.get('items', [])} or {i: None for i in data.get('ids', [])}
    deck = in_deck()
    before = deck_totals()
    try:
        sentence_ids = {}
        for s in sentences():
            if s[0] in wanted and s[1] not in deck:
                sentence = save_card(s[1], s[2], align(s[1], s[3]), target=wanted[s[0]])
                deck.add(s[1])
                sentence_ids[s[0]] = sentence.sentence_id
        db.session.commit()
        return jsonify({'success': True, 'added': len(sentence_ids), 'sentence_ids': sentence_ids, 'before': before, 'after': deck_totals()})
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500
