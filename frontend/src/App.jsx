import React, { useState, useRef, useEffect, useCallback } from 'react';
import LibraryView from './LibraryView';
import FlashcardsView from './FlashcardsView';
import TutorView from './TutorView';
import AtlasView from './AtlasView';
import CalibrateView from './CalibrateView';
import Landing from './Landing';
import ProfileView from './ProfileView';
import ProfilePill from './ProfilePill';
import AppearanceControl from './AppearanceControl';
import { Wordmark } from './ui';
import logo from './logo.png';
import { calibrationEntry } from './calibrationEntry';
import { SignInDialog } from './AccountView';
import { currentSession, startGuest } from './auth';
import { Library, MessagesSquare, Layers, Map, Gauge } from 'lucide-react';

// The three learning tools first; Calibrate and Library sit apart as the secondary ones.
const NAV = [
  { id: 'atlas', label: 'Atlas', icon: Map },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'tutor', label: 'Tutor', icon: MessagesSquare },
  { id: 'calibrate', label: 'Calibrate', icon: Gauge, apart: true },
  { id: 'library', label: 'Library', icon: Library },
];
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

  // The workspace (md and up): an icon rail at the left and the open tool filling the rest of the window, each tool
  // laying out its own toolbar and panes. Phones keep a single scrolling column and the bottom dock.
  return (
    <div className="min-h-screen md:h-dvh md:grid md:grid-cols-[76px_minmax(0,1fr)] xl:grid-cols-[224px_minmax(0,1fr)] bg-paper text-ink app-ground">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-[80] focus:top-3 focus:left-3 btn-ink">Skip to content</a>

      {/* the rail: home at the top, the five tools, then your profile pill at the bottom. An icon rail on
          tablets, a wide one with labels from xl (1280px) up; the calligraphy rises from its foot, as behind 3002's page headers. */}
      <aside className="relative isolate hidden md:flex flex-col items-center xl:items-stretch gap-1 py-3 xl:px-4 border-r border-line bg-paper">
        <div className="callig inset-0 -z-10 [--callig-opacity:.13] [mask-image:linear-gradient(to_top,#000_35%,transparent_85%)]" aria-hidden="true" />
        <button type="button" onClick={() => { setEntered(false); window.scrollTo(0, 0); }} aria-label="ATLAS home page" title="Home page"
                className="flex items-center justify-center xl:justify-start gap-3 w-12 xl:w-auto h-12 mb-3 xl:px-1.5 rounded-lg hover:bg-ink/[.06] transition-colors">
          <img src={logo} alt="" className="w-9 h-9 rounded-lg" />
          <span className="hidden xl:inline font-semibold text-[17px] tracking-[-0.01em] text-ink">ATLAS</span>
        </button>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map(({ id, label, icon: Icon, apart }) => (
            <React.Fragment key={id}>{apart && <hr className="my-2 mx-auto w-8 xl:w-full border-line" />}
            <button onClick={() => go(id)} aria-label={label} aria-current={currentView === id ? 'page' : undefined} title={label}
                    className={`relative flex flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 xl:gap-3 w-[64px] xl:w-full h-[60px] xl:h-11 xl:px-3 rounded-lg text-[11px] xl:text-[15px] font-medium transition-colors
                      ${currentView === id ? 'bg-paper text-ink shadow-[0_1px_2px_rgb(var(--shadow)/.08),0_0_0_1px_rgb(var(--line))]' : 'text-muted hover:text-ink hover:bg-ink/[.05]'}`}>
              <Icon className={`w-5 h-5 ${currentView === id ? 'text-signal' : ''}`} aria-hidden="true" />
              <span>{label}</span>
              {alerting(id) && <span className="absolute top-2 right-3 xl:top-1/2 xl:-translate-y-1/2 w-2 h-2 rounded-full bg-signal" aria-label={id === 'tutor' ? 'New reply' : undefined} />}
              {id === 'calibrate' && calibrationCue && <span className="sr-only">{calibrationCue}</span>}
            </button>
            </React.Fragment>
          ))}
        </nav>
        {/* frosted glass over the calligraphy; the Profile page holds the appearance, background, fonts and account */}
        <div className="mt-auto pt-3 flex flex-col items-center xl:items-stretch gap-2">
          <AppearanceControl vertical />
          <span className="xl:hidden"><ProfilePill user={user} active={currentView === 'profile'} onOpen={() => go('profile')} size="rail" /></span>
          <span className="hidden xl:block"><ProfilePill user={user} active={currentView === 'profile'} onOpen={() => go('profile')} /></span>
        </div>
      </aside>

      {/* phones: a top bar with the logo and your profile */}
      <header className="md:hidden sticky top-0 z-40 h-14 px-4 flex items-center gap-3 bg-paper border-b border-line">
        <button type="button" onClick={() => { setEntered(false); window.scrollTo(0, 0); }} aria-label="ATLAS home page" className="-ml-2 px-2 min-h-[44px] rounded-md"><Wordmark /></button>
        <div className="ml-auto flex items-center gap-2"><AppearanceControl /><ProfilePill user={user} active={currentView === 'profile'} onOpen={() => go('profile')} size="bar" /></div>
      </header>
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}

      <main id="main" tabIndex={-1} onPointerDownCapture={() => { entryDecided.current = true; }} onKeyDownCapture={() => { entryDecided.current = true; }}
            className="app-main min-w-0 md:h-dvh md:overflow-y-auto custom-scrollbar md:bg-surface/60 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0 outline-none">
        {/* the Tutor renders below (kept mounted), so this wrapper exists only for the other tools: an empty one
            would still take up space above the chat */}
        {currentView !== 'tutor' && <div key={currentView} className="anim-fade">
          {currentView === 'library' && <LibraryView focusSentenceId={libraryFocus} onOpenWord={(id) => { setAtlasFocus(id); chooseView('atlas'); }} />}
          {currentView === 'flashcards' && <FlashcardsView onTutor={() => go('tutor')} onOpenWord={(id) => { setAtlasFocus(id); chooseView('atlas'); }}
                                                          onAutoCreate={() => { setAtlasFocus('auto'); chooseView('atlas'); }} />}
          {currentView === 'atlas' && <AtlasView onCalibrate={() => go('calibrate')} focusWordId={atlasFocus} />}
          {currentView === 'profile' && <ProfileView user={user} onUser={setUser} onGo={go} onSignIn={() => setSigningIn(true)} />}
          {currentView === 'calibrate' && <CalibrateView onClose={() => go(beforeCalibrate.current)} initialEntry={initialCalibration} onStatus={onCalibrationStatus} />}
        </div>}
        {/* Kept mounted after the first visit so the chat survives switching views */}
        {tutorOpened.current && (
          <div className={currentView === 'tutor' ? 'md:h-full' : 'hidden'}><TutorView onReply={() => viewRef.current !== 'tutor' && setTutorAlert(true)}
                                                                              onViewSentence={(id) => { setLibraryFocus(id); chooseView('library'); }} /></div>
        )}
      </main>

      {/* Phones: a floating dock in place of the rail */}
      <nav className="md:hidden fixed z-40 inset-x-3 bottom-[calc(.75rem+env(safe-area-inset-bottom))] bg-paper rounded-xl shadow-pop grid grid-cols-5 p-1" aria-label="Main">
        {NAV.map(({ id, label, icon: Icon, apart }) => (
          <button key={id} onClick={() => go(id)} aria-label={label} aria-current={currentView === id ? 'page' : undefined}
                  className={`relative flex flex-col items-center gap-1 py-2 rounded-lg ${apart ? 'before:absolute before:-left-0.5 before:inset-y-3 before:w-px before:bg-line' : ''} text-[11px] max-[359px]:text-[0px] font-medium transition-colors ${currentView === id ? 'bg-signal/10 text-signal' : 'text-muted'}`}>
            <Icon className="w-5 h-5" />
            {label}
            {alerting(id) && <span className="absolute top-2 right-[calc(50%-16px)] w-2 h-2 rounded-full bg-signal" />}
            {id === 'calibrate' && calibrationCue && <span className="sr-only">{calibrationCue}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
};

export default App;
