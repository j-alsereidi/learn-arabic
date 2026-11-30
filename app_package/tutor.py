"""
AI tutor: i+1 conversation (Krashen's comprehensible input).

Each tutor message may use known lemmas (any inflection or clitic) plus one new lemma from
the most frequent unknown ones. The LLM is asked to obey that, then every reply is checked
by lemmatizing it with Camelira; violations are sent back for a rewrite, and the best
attempt is what reaches the learner.
"""
import json
import os
import random
import re
import urllib.error
import urllib.request
from dotenv import load_dotenv
from flask import Blueprint, jsonify, request
from .extensions import db
from .models import Lemma, dediac, find_lemma
from .routes import lemmatize, clean_punctuation, lemma_json, save_card

load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

tutor = Blueprint('tutor', __name__)

# (chat completions URL, model, key variable); Gemini goes through its OpenAI-compatible endpoint
OPENAI = ('https://api.openai.com/v1/chat/completions', 'gpt-5.4-mini', 'OPENAI_API_KEY')
GEMINI = ('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'gemini-3.6-flash', 'GEMINI_API_KEY')
NEW_WORD_CHOICES = 50
MAX_ATTEMPTS = 3
ARABIC = re.compile(r'[؀-ۿ]')

SYSTEM_PROMPT = """You are an Arabic conversation partner for a learner, following Krashen's comprehensible input hypothesis (i+1).
Speak Modern Standard Arabic without diacritics. Keep each message short: one or two simple sentences. Stay in character for the scenario and keep the conversation moving, e.g. by asking the learner something.

Vocabulary rules, which are strict:
- Use only words whose lemma is in KNOWN. Any inflection is fine (conjugation, gender, number, case), as are attached clitics (و ف ب ل ك س ال and pronoun suffixes).
- In every message also use exactly one lemma from NEW (any inflection), picking whichever fits naturally. Never use more than one NEW lemma in a message.
- No other words: no names, loanwords, or numbers written as words unless their lemma is in KNOWN.
- If the learner writes in English or makes mistakes, carry on in Arabic.

Reply with a JSON object: {"arabic": "<your message>", "english": "<faithful English translation>"}

KNOWN: {known}

NEW (lemma: meaning): {new}"""

OPENING_PROMPT = """Start a new conversation. Invent a short everyday scenario or roleplay for the learner, chosen so one NEW lemma fits naturally, and open it in character.
For variety, set it here unless that makes it awkward: {setting}.
Reply with a JSON object: {"scenario": "<one English sentence setting the scene, addressed to the learner>", "arabic": "<your opening line>", "english": "<translation>"}"""

# A different place each chat: one fixed example made every conversation drift to the same café (and its tea)
SETTINGS = ['a bus stop', 'a library', "a doctor's waiting room", 'a phone call with a relative', 'a market', 'a classroom',
            'an airport', 'a train station', 'a park', 'an office', 'a hotel reception', 'a pharmacy', 'a football match',
            'a kitchen at home', 'a bookshop', 'a walk through the old town', 'a car repair shop', 'a museum', 'a wedding',
            'a beach', 'a job interview', 'a taxi', 'a neighbour at the door', 'a mosque courtyard after prayer']

def local_models():
    """Names of the models on the home PC's llama-server (local-llm.md: its models.ini sections), [] when it's
    off or not set up. Only the names: each entry also holds the PC's file paths."""
    url = os.getenv('LOCAL_LLM_URL')
    if not url:
        return []
    req = urllib.request.Request(url.replace('/chat/completions', '/models'),
                                 headers={'Authorization': f"Bearer {os.getenv('LOCAL_LLM_KEY', '')}"})
    try:
        with urllib.request.urlopen(req, timeout=5) as res:
            return [m['id'] for m in json.load(res)['data']]
    except (OSError, ValueError, KeyError):  # PC off (Cloudflare's 530), unreachable, or an odd reply
        return []

def ask_llm(messages, model=None):
    """model: a name from local_models(), or None for Gemini (OpenAI when there's no Gemini key)."""
    if model:
        url, key_var = os.environ['LOCAL_LLM_URL'], 'LOCAL_LLM_KEY'
    else:
        gemini_key = os.getenv('GEMINI_API_KEY', '')
        url, model, key_var = GEMINI if gemini_key and not gemini_key.startswith('your_') else OPENAI
    body = {'model': model, 'messages': messages}
    if key_var == 'OPENAI_API_KEY':
        body['response_format'] = {'type': 'json_object'}
    if key_var == 'LOCAL_LLM_KEY':
        # ponytail: no thinking. At high effort the 36B took minutes per answer, past gunicorn's 120 s timeout;
        # the Camelira check and rewrites below catch rule breaks instead. Jais reads reasoning_effort, Qwen and
        # Gemma read enable_thinking; a chat template ignores the key it doesn't use.
        body['chat_template_kwargs'] = {'reasoning_effort': 'low', 'enable_thinking': False}
    req = urllib.request.Request(
        url, json.dumps(body).encode(),
        {'Content-Type': 'application/json', 'Authorization': f"Bearer {os.environ[key_var]}"}
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            content = json.load(res)['choices'][0]['message']['content']
    except urllib.error.HTTPError as e:
        try:
            err = json.load(e)
        except ValueError:  # an HTML page, e.g. Cloudflare's 530 while the home PC is off
            raise RuntimeError(f"LLM server returned HTTP {e.code}") from e
        err = err[0] if isinstance(err, list) else err  # Gemini wraps errors in a list
        raise RuntimeError(err['error']['message']) from e  # e.g. "You have no credits remaining..."
    # The JSON object, without any ```json fence around it (Gemini runs without JSON mode)
    return json.loads(re.search(r'\{.*\}', content, re.S).group())

def lemma_for(analysis):
    """Lexicon row for a Camelira analysis, preferring a known row among same-spelled homographs."""
    gloss = re.sub(r'_\[\w+\]', '', analysis.get('stemgloss', ''))
    lemma = find_lemma(analysis.get('lex', ''), gloss)
    if lemma and not lemma.known:
        lemma = Lemma.query.filter_by(plaintext=lemma.plaintext, known=True).first() or lemma
    return lemma

def check(arabic, known, new):
    """Tokens (with lemmas) of a reply, plus the words breaking the i+1 rules."""
    analyses = lemmatize(arabic)
    tokens, violations, new_used = [], [], set()
    for raw in arabic.split():
        word = clean_punctuation(raw)
        lemma = lemma_for(analyses[dediac(word)]) if dediac(word) in analyses else None
        tokens.append({'text': raw, 'lemma': lemma_json(lemma) if lemma else None})
        if not ARABIC.search(word) or (lemma and lemma.plaintext in known):
            continue
        if lemma and lemma.plaintext in new and (not new_used or lemma.plaintext in new_used):
            new_used.add(lemma.plaintext)
            continue
        violations.append(f"{word} (lemma {lemma.plaintext})" if lemma else word)
    return tokens, violations

@tutor.route('/api/tutor/models')
def tutor_models():
    """The model dropdown: Gemini plus whatever the home PC's llama-server has (nothing extra while it's off)."""
    return jsonify(['gemini'] + local_models())

@tutor.route('/api/tutor', methods=['POST'])
def tutor_reply():
    """Next tutor message. Body: {scenario, model, messages: [{role: 'tutor'|'user', arabic|text, english}]}; no messages = new chat."""
    data = request.get_json()
    history = data.get('messages', [])
    model = data.get('model')
    if model == 'gemini':
        model = None
    # Only names llama-server lists: it also answers to its hidden cache entries (with default settings)
    elif model and model not in local_models():
        return jsonify({'error': f"{model} isn't available (is the home PC on?)"}), 400

    # Words you're learning in Flashcards count as known, as in Atlas
    known = {l.plaintext for l in Lemma.query.filter(Lemma.known | Lemma.p_learned.isnot(None))}
    candidates = (Lemma.query.filter(~Lemma.known, Lemma.p_learned.is_(None))
                  .order_by(Lemma.lemma_id).limit(NEW_WORD_CHOICES).all())
    new = {l.plaintext for l in candidates}
    new_list = '; '.join(f"{l.plaintext}: {(l.translation or '').split('#')[0].replace('_', ' ')}" for l in candidates)

    system = SYSTEM_PROMPT.replace('{known}', '، '.join(sorted(known))).replace('{new}', new_list)
    if data.get('scenario'):
        system += f"\n\nSCENARIO: {data['scenario']}"
    messages = [{'role': 'system', 'content': system}]
    for m in history:
        if m['role'] == 'tutor':
            messages.append({'role': 'assistant', 'content': json.dumps({'arabic': m['arabic'], 'english': m['english']}, ensure_ascii=False)})
        else:
            messages.append({'role': 'user', 'content': m['text']})
    if not history:
        messages.append({'role': 'user', 'content': OPENING_PROMPT.replace('{setting}', random.choice(SETTINGS))})

    try:
        best = None
        for attempt in range(MAX_ATTEMPTS):
            try:
                reply = ask_llm(messages, model)
                # The prompt asks for no diacritics, but models copy them from KNOWN/NEW's lemmas (حاجَة → حَاجَةٌ),
                # leaving a reply half marked; sentences are stored bare too (Sentence.diac holds the marked form)
                reply['arabic'] = dediac(reply['arabic'])
                tokens, violations = check(reply['arabic'], known, new)
            except Exception:
                if best:
                    break  # a failed rewrite still leaves an earlier attempt to show
                raise
            print(f"Tutor attempt {attempt + 1}: {reply['arabic']} | violations: {violations}")
            if best is None or len(violations) < len(best[2]):
                best = (reply, tokens, violations)
            if not violations:
                break
            messages += [
                {'role': 'assistant', 'content': json.dumps(reply, ensure_ascii=False)},
                {'role': 'user', 'content': f"Not allowed: {', '.join(violations)}. Rewrite your message with the same intent, "
                                            "using only KNOWN lemmas plus at most one NEW lemma. Same JSON format."},
            ]
        reply, tokens, _ = best
        return jsonify({'scenario': reply.get('scenario') or data.get('scenario'), 'arabic': reply['arabic'],
                        'english': reply['english'], 'tokens': tokens})
    except Exception as e:
        print(f"Tutor Error: {e}")
        return jsonify({'error': str(e)}), 502

@tutor.route('/api/tutor/flashcard', methods=['POST'])
def tutor_flashcard():
    """Saves a tutor message as flashcards, linking each token to the lemma the tutor's analysis found. {targets}:
    the message's unknown words (as the chat shows them), one flashcard each; none: one for its rarest word."""
    data = request.get_json()
    try:
        ids = [(t.get('lemma') or {}).get('lemma_id') for t in data['tokens']]
        targets = [i for i in dict.fromkeys(data.get('targets') or []) if i in ids] or [max((i for i in ids if i), default=None)]
        sentences = [save_card(data['arabic'], data['english'], ids, target=t) for t in targets]
        db.session.commit()
        return jsonify({'success': True, 'sentence_id': sentences[0].sentence_id, 'sentence_ids': [s.sentence_id for s in sentences]})
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500
