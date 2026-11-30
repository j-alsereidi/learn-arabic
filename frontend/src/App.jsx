import React, { useState, useRef, useEffect, useCallback } from 'react';
import LibraryView from './LibraryView';
import FlashcardsView from './FlashcardsView';
import TutorView from './TutorView';
import AtlasView from './AtlasView';
import CalibrateView from './CalibrateView';
import Landing from './Landing';
import AppearanceControl from './AppearanceControl';
import { Wordmark } from './ui';
import { calibrationEntry } from './calibrationEntry';
import { SignInDialog, SignInButton, AccountMenu } from './AccountView';
import { currentSession, startGuest } from './auth';
import { Library, MessagesSquare, Layers, Grid3x3, SlidersHorizontal } from 'lucide-react';

// Calibration comes first; all learning views remain directly accessible.
const VIEWS = [
  { id: 'atlas', label: 'Atlas', icon: Grid3x3 },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'tutor', label: 'Tutor', icon: MessagesSquare },
  { id: 'library', label: 'Library', icon: Library },
];
const CALIBRATE = { id: 'calibrate', label: 'Calibrate', icon: SlidersHorizontal };
const NAV = [CALIBRATE, ...VIEWS];
const API = process.env.REACT_APP_API_URL || '';
const readJson = path => fetch(`${API}${path}`).then(r => {
  if (!r.ok) throw new Error('Setup status unavailable');
  return r.json();
});

// ?atlas=<lemma id> (the browser extension's Atlas button) opens Atlas on that word; ?atlas alone, Atlas
const params = new URLSearchParams(window.location.search);
const linkedWord = Number(params.get('atlas')) || null, linkedAtlas = params.has('atlas');
if (linkedAtlas) window.history.replaceState(null, '', window.location.pathname);  // a reload opens the app normally

const App = () => {
  const [user, setUser] = useState(undefined); // undefined: checking; null: a guest (data for this browser session only)
  const [entered, setEntered] = useState(false); // past the landing page (any existing session skips it)
  const hasSession = useRef(false); // a guest or signed-in session exists, so the landing page's button only returns to the app
  const [signingIn, setSigningIn] = useState(false); // the sign-in dialog, over the app
  const [currentView, setCurrentView] = useState(linkedAtlas ? 'atlas' : 'library');
  const [tutorAlert, setTutorAlert] = useState(false); // a tutor reply arrived while you were on another page
  const [libraryFocus, setLibraryFocus] = useState(null); // a sentence to open in the Library (the Tutor's "view flashcard")
  const [atlasFocus, setAtlasFocus] = useState(linkedWord); // a word to open Atlas on (from Flashcards or a link), or 'auto': its auto-create tool
  const [setupStatus, setSetupStatus] = useState(null);
  const [initialCalibration, setInitialCalibration] = useState(false);
  const entryDecided = useRef(linkedAtlas);
  const tutorOpened = useRef(false), viewRef = useRef(currentView), beforeCalibrate = useRef('library');
  if (currentView === 'tutor') tutorOpened.current = true;
  viewRef.current = currentView;

  const chooseView = (id) => {
    entryDecided.current = true; // Late setup status must never override explicit navigation.
    setCurrentView(id);
  };

  const go = (id) => {
    if (id === 'calibrate' && currentView !== 'calibrate') {
      beforeCalibrate.current = currentView;
      setInitialCalibration(false);
    }
    if (id === 'tutor') setTutorAlert(false);
    if (id === 'library') setLibraryFocus(null); // the tab itself opens the new-flashcard creator
    if (id === 'atlas') setAtlasFocus(null);
    chooseView(id);
  };
  useEffect(() => {  // signed in or a guest already: the app; new here: the landing page
    currentSession().then(async (s) => {
      hasSession.current = !!(s.user || s.guest);
      // the extension's Atlas link skips the landing page, so it needs a guest session of its own
      if (!hasSession.current && linkedAtlas) { await startGuest().catch(() => {}); hasSession.current = true; }
      setUser(s.user);
      if (hasSession.current) setEntered(true);
    }).catch(() => { setUser(null); setEntered(true); });
  }, []);
  const start = async () => {  // the landing page's "Find your level": a guest session, then the app
    if (!hasSession.current) await startGuest().then(() => { hasSession.current = true; }).catch(() => {});
    setEntered(true);
  };
  useEffect(() => {
    if (user === undefined || !entered) return;
    let cancelled = false;
    Promise.all([readJson('/api/calibrate'), readJson('/api/known-count')]).then(([status, count]) => {
      if (cancelled) return;
      const setup = calibrationEntry(status, count);
      setSetupStatus(setup);
      if (!entryDecided.current && setup === 'fresh') {
        beforeCalibrate.current = 'atlas';
        setInitialCalibration(true);
        setCurrentView('calibrate');
      }
      entryDecided.current = true;
    }).catch(() => { if (!cancelled) entryDecided.current = true; });
    return () => { cancelled = true; };
  }, [user, entered]);
  // Refresh the cue after normal navigation, without making another entry decision.
  useEffect(() => {
    if (user === undefined || !entered || currentView === 'calibrate' || !entryDecided.current) return;
    let cancelled = false;
    Promise.all([readJson('/api/calibrate'), readJson('/api/known-count')]).then(([status, count]) => {
      if (!cancelled) setSetupStatus(calibrationEntry(status, count));
    }).catch(() => { if (!cancelled) setSetupStatus(null); });
    return () => { cancelled = true; };
  }, [currentView, user, entered]);
  const onCalibrationStatus = useCallback(status => {
    readJson('/api/known-count').then(count => setSetupStatus(calibrationEntry(status, count))).catch(() => {});
  }, []);
  const calibrationCue = setupStatus === 'fresh' ? 'Start here' : setupStatus === 'partial' ? 'Continue calibration' : null;
  const alerting = (id) => currentView !== id && ((id === 'tutor' && tutorAlert) || (id === 'calibrate' && calibrationCue));

  if (user === undefined) return <div className="min-h-screen bg-paper" />;
  if (!entered) return (
    <>
      <Landing onStart={start} onSignIn={() => setSigningIn(true)} returning={hasSession.current} />
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}
    </>
  );

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* Masthead: wordmark, numbered tabs, appearance and account */}
      <header className="sticky top-0 z-40 bg-paper border-b border-line">
        <div className="max-w-[1320px] mx-auto h-16 px-4 md:px-8 flex items-center gap-4 lg:gap-6">
          <button type="button" onClick={() => { setEntered(false); window.scrollTo(0, 0); }} aria-label="ATLAS home page" title="Home page"
                  className="-ml-2 px-2 min-h-[44px] rounded-md hover:bg-raised transition-colors"><Wordmark /></button>
          <nav className="hidden md:flex items-stretch self-stretch mx-auto" aria-label="Main">
            {NAV.map(({ id, label }, i) => (
              <button key={id} onClick={() => go(id)} aria-label={label} aria-current={currentView === id ? 'page' : undefined}
                      className={`nav-tab relative flex items-center gap-2 px-2 lg:px-4 whitespace-nowrap text-[16px] transition-colors ${currentView === id ? 'text-ink font-medium' : 'text-muted hover:text-ink'}`}>
                <span className="hidden xl:inline tabular-nums text-[12px] text-muted">0{i + 1}</span>
                <span>{label}</span>
                {id === 'calibrate' && calibrationCue && <><small className="chip bg-signal/10 text-signal hidden xl:inline-flex">{calibrationCue}</small><span className="xl:hidden w-2 h-2 rounded-full bg-signal" title={calibrationCue} /></>}
                {alerting(id) && id === 'tutor' && <span className="w-2 h-2 rounded-full bg-ink" aria-label="New reply" />}
              </button>
            ))}
          </nav>
          <div className="ml-auto md:ml-0 flex items-center gap-2">
            <AppearanceControl />
            {user ? <AccountMenu user={user} onUser={setUser} up={false} /> : <SignInButton onClick={() => setSigningIn(true)} />}
          </div>
        </div>
      </header>
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}

      <main onPointerDownCapture={() => { entryDecided.current = true; }} onKeyDownCapture={() => { entryDecided.current = true; }}
            className="max-w-[1320px] mx-auto px-4 md:px-8 pt-8 md:pt-12 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-16">
        <div key={currentView} className="anim-fade">
          {currentView === 'library' && <LibraryView focusSentenceId={libraryFocus} onOpenWord={(id) => { setAtlasFocus(id); chooseView('atlas'); }} />}
          {currentView === 'flashcards' && <FlashcardsView onTutor={() => go('tutor')} onOpenWord={(id) => { setAtlasFocus(id); chooseView('atlas'); }}
                                                          onAutoCreate={() => { setAtlasFocus('auto'); chooseView('atlas'); }} />}
          {currentView === 'atlas' && <AtlasView onCalibrate={() => go('calibrate')} focusWordId={atlasFocus} />}
          {currentView === 'calibrate' && <CalibrateView onClose={() => go(beforeCalibrate.current)} initialEntry={initialCalibration} onStatus={onCalibrationStatus} />}
        </div>
        {/* Kept mounted after the first visit so the chat survives switching views */}
        {tutorOpened.current && (
          <div className={currentView === 'tutor' ? '' : 'hidden'}><TutorView onReply={() => viewRef.current !== 'tutor' && setTutorAlert(true)}
                                                                              onViewSentence={(id) => { setLibraryFocus(id); chooseView('library'); }} /></div>
        )}
      </main>

      {/* Phones: a floating dock in place of the tabs */}
      <nav className="md:hidden fixed z-40 inset-x-3 bottom-[calc(.75rem+env(safe-area-inset-bottom))] bg-slab text-on-slab rounded-lg grid grid-cols-5 p-1" aria-label="Main">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => go(id)} aria-label={label} aria-current={currentView === id ? 'page' : undefined}
                  className={`relative flex flex-col items-center gap-1 py-2 rounded-md text-[12px] font-medium transition-colors ${currentView === id ? 'bg-paper text-ink' : 'text-on-slab/80'}`}>
            <Icon className="w-5 h-5" />
            {label}
            {alerting(id) && <span className="absolute top-2 right-[calc(50%-16px)] w-2 h-2 rounded-full bg-slab-signal" />}
            {id === 'calibrate' && calibrationCue && <span className="sr-only">{calibrationCue}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
};

export default App;
