import React, { useState, useRef, useEffect } from 'react';
import { SquarePen, SendHorizontal, Copy, Check, Languages, BookmarkPlus, RotateCw, Loader, SquareArrowOutUpRight } from 'lucide-react';
import { InteractiveSentence } from './InteractiveSentence';
import { PageHeader, Guide, useGuide, copyText } from './ui';
import { formatGloss } from './Gloss';

const API_BASE = process.env.REACT_APP_API_URL || '';
// The model dropdown comes from /api/tutor/models: Gemini, plus the home PC's models.ini names (local-llm.md)
const MODEL_KEY = 'tutorModel';
// Your messages are in the interface font, as in the Tutor guide; Arabic letters fall back to the Arabic font (the
// interface fonts have none), set larger so they read at the same size as the Latin
const ARABIC = /[؀-ۿ]/;
const chatSize = (text) => ARABIC.test(text) ? 'text-[22px] leading-relaxed' : 'text-[16px] leading-relaxed';

const IconButton = ({ label, onClick, disabled, children }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    title={label}
    aria-label={label}
    className="btn-ghost px-3 text-sm text-muted disabled:hover:bg-transparent"
  >
    {children}<span>{label}</span>
  </button>
);

const TutorMessage = ({ message, known, onToggle, onViewSentence }) => {
  const [showEnglish, setShowEnglish] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedId, setSavedId] = useState(null); // the new flashcard's sentence, once saved
  const [armed, setArmed] = useState(false); // several flashcards: clicked once, the next click adds them
  // Unknown words as the chat shows them: each gets a flashcard (none: one for the message's rarest word)
  const unknown = [...new Set(message.tokens.filter(t => t.lemma && !(known[t.lemma.lemma_id] ?? t.lemma.known)).map(t => t.lemma.lemma_id))];

  const copy = async () => {
    if (!await copyText(message.arabic)) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const saveFlashcard = async () => {
    if (unknown.length > 1 && !armed) return setArmed(true);
    setArmed(false);
    const res = await fetch(`${API_BASE}/api/tutor/flashcard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...message, targets: unknown })
    });
    if (res.ok) setSavedId((await res.json()).sentence_id);
  };

  return (
    <div className="flex flex-col items-start max-w-full sm:max-w-[90%]">
      <div className="bg-surface border border-line rounded-lg rounded-ss-none px-5 sm:px-7 py-5 anim-rise">
        <InteractiveSentence
          tokens={message.tokens}
          known={known}
          onToggle={onToggle}
          className="gap-x-2 text-[28px] leading-[1.9]"
        />
        {showEnglish && <p className="mt-3 pt-3 border-t border-line text-[16px] leading-relaxed text-body anim-fade">{message.english}</p>}
      </div>
      <div className="flex flex-wrap gap-1 mt-2">
        <IconButton label="Translation" onClick={() => setShowEnglish(s => !s)}>
          <Languages className={`w-4 h-4 ${showEnglish ? 'text-ink' : ''}`} />
        </IconButton>
        <IconButton label="Copy" onClick={copy}>
          {copied ? <Check className="w-4 h-4 text-ink" /> : <Copy className="w-4 h-4" />}
        </IconButton>
        {savedId
          ? <IconButton label="View flashcard" onClick={() => onViewSentence?.(savedId)}><SquareArrowOutUpRight className="w-4 h-4 text-ink" /></IconButton>
          : <button onClick={saveFlashcard} onMouseLeave={() => setArmed(false)} title={unknown.length > 1 ? `Save as ${unknown.length} flashcards` : 'Save as flashcard'}
                    className={`btn min-w-[12rem] px-3 text-sm ${armed ? 'bg-signal text-on-signal' : 'text-muted hover:text-ink hover:bg-raised/70'}`}>
              <BookmarkPlus className="w-4 h-4" /><span className={armed ? 'hidden' : ''}>Save as flashcard</span>{armed && `Add ${unknown.length} flashcards?`}
            </button>}
      </div>
    </div>
  );
};

// onReply: called whenever a tutor message arrives (the app highlights the Tutor tab if you're elsewhere)
// onViewSentence: open a saved flashcard in the Library
const TutorView = ({ onReply, onViewSentence }) => {
  const guide = useGuide('tutor');
  const [scenario, setScenario] = useState('');
  const [messages, setMessages] = useState([]); // {role: 'tutor', arabic, english, tokens} | {role: 'user', text}
  const [known, setKnown] = useState({}); // lemma_id -> known, for toggles made in this chat
  const [input, setInput] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState(null);
  const [started, setStarted] = useState(false);
  const [model, setModel] = useState(() => {
    try { return localStorage.getItem(MODEL_KEY) || 'gemini'; } catch { return 'gemini'; }
  });
  const [models, setModels] = useState(null); // null until /api/tutor/models answers
  const chatRef = useRef(0); // responses from an abandoned chat are dropped
  const endRef = useRef(null);

  const request = async (history, currentScenario) => {
    const chat = chatRef.current;
    setWaiting(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/tutor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario: currentScenario,
          model,
          messages: history.map(({ role, text, arabic, english }) => ({ role, text, arabic, english }))
        })
      });
      const data = await res.json();
      if (chat !== chatRef.current) return;
      if (!res.ok) throw new Error(data.error);
      setScenario(data.scenario);
      setMessages([...history, { role: 'tutor', arabic: data.arabic, english: data.english, tokens: data.tokens }]);
      onReply?.();
    } catch (err) {
      if (chat === chatRef.current) setError(err.message || 'Error');
    } finally {
      if (chat === chatRef.current) setWaiting(false);
    }
  };

  const startChat = () => {
    setStarted(true);
    chatRef.current += 1;
    setScenario('');
    setMessages([]);
    setKnown({});
    setError(null);
    request([], '');
  };

  useEffect(() => {
    fetch(`${API_BASE}/api/tutor/models`).then(res => res.json()).then(list => {
      setModels(list);
      // the saved choice isn't on offer (home PC off): use Gemini for now, but keep the choice for next time
      setModel(m => list.includes(m) ? m : 'gemini');
    }).catch(() => setModels(['gemini']));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, waiting, error]);

  const send = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || waiting) return;
    const history = [...messages, { role: 'user', text }];
    setMessages(history);
    setInput('');
    request(history, scenario);
  };

  const toggleKnown = (lemmaId, isKnown) => {
    setKnown(k => ({ ...k, [lemmaId]: !isKnown }));
    fetch(`${API_BASE}/api/set-known/${lemmaId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ known: !isKnown })
    }).catch(err => console.error(`Failed to save lemma ${lemmaId}:`, err));
  };

  // The words this conversation has used, for the side panel: the ones you don't know yet first
  const isKnown = (l) => known[l.lemma_id] ?? l.known;
  const chatWords = [];
  const seen = new Set();
  messages.forEach(m => m.role === 'tutor' && m.tokens.forEach(t => { if (t.lemma && !seen.has(t.lemma.lemma_id)) { seen.add(t.lemma.lemma_id); chatWords.push(t.lemma); } }));
  chatWords.sort((a, b) => isKnown(a) - isKnown(b));

  return (
    <div className="tutor-view flex flex-col gap-5 px-4 md:px-8 lg:px-10 py-5 lg:py-6 max-w-[1560px] mx-auto w-full">
      <PageHeader title="Tutor" tagline="Conversation at your level." onGuide={guide.show}>
        <select value={model} aria-label="Model" title="Model" className="field w-auto px-3 text-[14px]"
                onChange={(e) => { setModel(e.target.value); try { localStorage.setItem(MODEL_KEY, e.target.value); } catch {} }}>
          {(models ?? [model]).map(id => <option key={id} value={id}>{id === 'gemini' ? 'Gemini' : id}</option>)}
        </select>
        {started && <button type="button" onClick={startChat} className="btn-ink"><SquarePen className="w-4 h-4" />New chat</button>}
      </PageHeader>
      <Guide id="tutor" {...guide} />
      {/* the workspace: the conversation in a readable column, its scene and words in the right panel */}
      {!started ? <div className="panel flex-1 flex flex-col justify-center items-center gap-7 p-5">
        <span lang="ar" dir="rtl" className="font-arabic text-5xl">أهلاً وسهلاً</span>
        <button className="btn-primary w-full max-w-xs min-h-14" onClick={startChat}><SquarePen size={20}/>Start conversation</button>
      </div> : <div className="tutor-panes flex-1 min-h-0 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="panel min-h-0 flex flex-col px-4 md:px-8 pb-4">
      <div className="w-full max-w-[860px] mx-auto flex-1 min-h-0 flex flex-col">

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-6 pt-6 pb-5 pr-2">
        {scenario && <p className="lg:hidden text-[15px] leading-relaxed text-body flex gap-3"><span className="eyebrow shrink-0 pt-0.5">Scene</span>{scenario}</p>}
        {messages.map((m, i) => m.role === 'tutor'
          ? <TutorMessage key={i} message={m} known={known} onToggle={toggleKnown} onViewSentence={onViewSentence} />
          : (
            <div key={i} dir="auto" className={`self-end max-w-[90%] break-words bg-slab text-on-slab font-chat ${chatSize(m.text)} rounded-lg rounded-se-none px-5 py-3 anim-rise`}>
              {m.text}
            </div>
          )
        )}
        {waiting && messages.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center text-muted">
            <Loader className="w-6 h-6 animate-spin" />
            <p className="whitespace-pre-line leading-relaxed">{'Loading a new conversation.\nThis might take a minute.'}</p>
          </div>
        )}
        {waiting && messages.length > 0 && (
          <div className="flex gap-2 bg-surface border border-line rounded-lg rounded-ss-none px-5 py-4 w-fit" aria-label="The tutor is writing">
            {[0, 150, 300].map(delay => (
              <span key={delay} className="w-2 h-2 bg-muted animate-pulse" style={{ animationDelay: `${delay}ms` }} />
            ))}
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-center gap-2 text-sm text-danger">
            {error}
            <IconButton label="Retry" onClick={() => request(messages, scenario)}>
              <RotateCw className="w-4 h-4" />
            </IconButton>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {!!chatWords.length && <details className="lg:hidden shrink-0">
        <summary className="py-3 text-sm text-signal cursor-pointer">Words in this chat ({chatWords.length})</summary>
        <div className="max-h-[23dvh] overflow-y-auto">
          {chatWords.map(l => <button key={l.lemma_id} onClick={() => toggleKnown(l.lemma_id, isKnown(l))}
            className="w-full min-h-12 flex gap-2 items-center text-sm text-left border-t border-line" aria-pressed={isKnown(l)}>
            <span className="font-arabic text-xl">{l.plaintext}</span>
            <span className="flex-1 truncate">{formatGloss(l.translation)}</span>
            <span className="text-signal">{isKnown(l) ? 'Known' : 'Mark known'}</span>
          </button>)}
        </div>
      </details>}
      <form onSubmit={send} className="flex shrink-0 gap-2 pt-4 border-t border-line">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          dir="auto"
          placeholder="Write in English or Arabic…"
          aria-label="Message your tutor"
          className={`field flex-1 min-w-0 px-4 py-3 font-chat ${chatSize(input)} placeholder:text-[16px]`}
        />
        <button
          type="submit"
          disabled={!input.trim() || waiting}
          aria-label="Send"
          className="btn-primary px-5"
        >
          <SendHorizontal className="w-5 h-5" />
        </button>
      </form>
      </div>
      </div>
      <aside className="tutor-words hidden lg:block panel min-h-0 overflow-y-auto custom-scrollbar p-6">
        <h2 className="text-[13px] font-medium text-muted">Scene</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-body">{scenario || 'Setting the scene…'}</p>
        <h2 className="mt-8 text-[13px] font-medium text-muted">Words in this chat</h2>
        {chatWords.length === 0 && <p className="mt-2 text-[14px] text-muted">The words of each reply collect here.</p>}
        <ul className="mt-3 grid gap-1 list-none p-0 m-0">
          {chatWords.map(l => {
            const k = isKnown(l);
            return (
              <li key={l.lemma_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2 border-b border-line">
                <span className="min-w-0">
                  <span className={`block font-arabic text-[20px] leading-[1.6] ${k ? 'text-ink' : 'text-miss'}`} dir="rtl" lang="ar">{l.plaintext}</span>
                  <span className="block text-[13px] text-muted truncate">{formatGloss(l.translation) || 'No translation'}</span>
                </span>
                <button type="button" onClick={() => toggleKnown(l.lemma_id, k)} aria-pressed={k}
                        className={`btn min-h-[36px] px-3 text-[13px] ${k ? 'bg-ink/[.06] text-body' : 'bg-miss/10 text-miss'}`}>{k ? 'Known' : 'Mark known'}</button>
              </li>
            );
          })}
        </ul>
      </aside>
      </div>}
    </div>
  );
};

export default TutorView;
