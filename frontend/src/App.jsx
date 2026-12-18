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
import { MobileActions, usePhone } from './ui';
import logo from './logo.png';
import { calibrationEntry } from './calibrationEntry';
import { SignInDialog } from './AccountView';
import { currentSession, startGuest } from './auth';
import { BookPlus, Library, MessagesSquare, Layers, Map } from 'lucide-react';

// The three learning tools first; Calibrate and Library sit apart as the secondary ones.
const NAV = [
  { id: 'atlas', label: 'Atlas', icon: Map },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'tutor', label: 'Tutor', icon: MessagesSquare },
  { id: 'library', label: 'Library', icon: Library, apart: true },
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
  const [guestOnly, setGuestOnly] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [entered, setEntered] = useState(false); // past the landing page (any existing session skips it)
  const hasSession = useRef(false); // a guest or signed-in session exists, so the landing page's button only returns to the app
  const [signingIn, setSigningIn] = useState(false); // the sign-in dialog, over the app
  const phone = usePhone();
  const [actions, setActions] = useState(null);
  const main = useRef(null), review = useRef(null);
  const [currentView, setCurrentView] = useState(linkedAtlas || phone ? 'atlas' : 'library');
  useEffect(() => { if (main.current) main.current.scrollTop = 0; }, [currentView]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!phone || !viewport || !entered) return;
    const resize = () => {
      if (viewport.scale !== 1) return;
      const shell = main.current?.parentElement;
      if (!shell) return;
      shell.style.setProperty('--viewport', viewport.height + 'px');
      shell.classList.toggle('keyboard', window.innerHeight - viewport.height > 120);
    };
    resize();
    viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, [phone, entered]);
  const [tutorAlert, setTutorAlert] = useState(false); // a tutor reply arrived while you were on another page
  const cardDraft = useRef({ ar: '', en: '' });
  const [libraryVisit, setLibraryVisit] = useState(0);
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
    if (id === 'flashcards') setShowSchedule(false);
    if (id === 'library') {
      if (phone && currentView === 'library') setLibraryVisit(n => n + 1);
      setLibraryFocus(null);
    } // the tab itself opens the new-flashcard creator
    if (id === 'atlas') setAtlasFocus(null);
    chooseView(id);
  };
  useEffect(() => {  // signed in or a guest already: the app; new here: the landing page
    currentSession().then(async (s) => {
      hasSession.current = !!(s.user || s.guest);
      // the extension's Atlas link skips the landing page, so it needs a guest session of its own
      if (!hasSession.current && linkedAtlas) { await startGuest().catch(() => {}); hasSession.current = true; }
      setGuestOnly(!!s.guestOnly);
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
      <Landing onStart={start} onSignIn={guestOnly ? null : () => setSigningIn(true)} returning={hasSession.current} />
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}
    </>
  );

  // The workspace (md and up): an icon rail at the left and the open tool filling the rest of the window, each tool
  // laying out its own toolbar and panes. Phones keep a single scrolling column and the bottom dock.
  return (
    <div className="min-h-screen md:h-dvh md:grid md:grid-cols-[76px_minmax(0,1fr)] xl:grid-cols-[224px_minmax(0,1fr)] bg-paper text-ink app-ground">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-[80] focus:top-3 focus:left-3 btn-ink">Skip to content</a>

      {calibrationCue && <span className="sr-only">{calibrationCue}</span>}
      {/* the rail: home at the top, the four tools, then your profile pill at the bottom. An icon rail on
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

      <header className="phone-bar md:hidden flex items-center gap-2 px-3">
        <button type="button" onClick={() => { setEntered(false); window.scrollTo(0, 0); }} aria-label="ATLAS home page" className="icon-btn -ml-1">
          <img src={logo} className="w-8 h-8 rounded-md" alt="" />
        </button>
        <span className="text-[21px] font-semibold tracking-tight">{NAV.find(n => n.id === currentView)?.label || (currentView === 'calibrate' ? 'Calibrate' : 'Profile')}</span>
        <div ref={setActions} className="ml-auto flex items-center" />
        {currentView === 'profile' && <AppearanceControl />}
        <ProfilePill user={user} active={currentView === 'profile'} onOpen={() => go('profile')} size="bar" />
      </header>
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}

      <main ref={main} id="main" tabIndex={-1} onPointerDownCapture={() => { entryDecided.current = true; }} onKeyDownCapture={() => { entryDecided.current = true; }}
            className="app-main min-w-0 md:h-dvh md:overflow-y-auto custom-scrollbar md:bg-surface/60 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0 outline-none">
        {/* the Tutor renders below (kept mounted), so this wrapper exists only for the other tools: an empty one
            would still take up space above the chat */}
        <MobileActions.Provider value={phone ? actions : null}>
        {currentView !== 'tutor' && <div key={currentView} className="tool-screen anim-fade">
          {currentView === 'library' && <LibraryView key={libraryVisit} draft={cardDraft} focusSentenceId={libraryFocus} onOpenWord={(id) => { setAtlasFocus(id); chooseView('atlas'); }} />}
          {currentView === 'flashcards' && <FlashcardsView startSchedule={showSchedule} session={review} onTutor={() => go('tutor')} onOpenWord={(id) => { setAtlasFocus(id); chooseView('atlas'); }}
                                                          onAutoCreate={() => { setAtlasFocus('auto'); chooseView('atlas'); }} />}
          {currentView === 'atlas' && <AtlasView session={review} onReview={schedule => { setShowSchedule(schedule); chooseView('flashcards'); }} onCalibrate={() => go('calibrate')} focusWordId={atlasFocus} />}
          {currentView === 'profile' && <ProfileView calibrationCue={calibrationCue} user={user} onUser={setUser} onGo={go} onSignIn={guestOnly ? null : () => setSigningIn(true)} />}
          {currentView === 'calibrate' && <CalibrateView onClose={() => go(beforeCalibrate.current)} initialEntry={initialCalibration} onStatus={onCalibrationStatus} />}
        </div>}
        {/* Kept mounted after the first visit so the chat survives switching views */}
        </MobileActions.Provider>
        {tutorOpened.current && (
          <MobileActions.Provider value={phone && currentView === 'tutor' ? actions : null}>
          <div className={currentView === 'tutor' ? 'md:h-full' : 'hidden'}><TutorView onReply={() => viewRef.current !== 'tutor' && setTutorAlert(true)}
                                                                              onViewSentence={(id) => { setLibraryFocus(id); chooseView('library'); }} /></div>
          </MobileActions.Provider>
        )}
      </main>

      <nav className="phone-tabs md:hidden bg-paper border-t border-line grid grid-cols-4" aria-label="Main">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => go(id)} aria-label={id === 'library' ? 'New card' : label} aria-current={currentView === id ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${currentView === id ? 'text-signal' : 'text-muted'}`}>
            {id === 'library' ? <BookPlus className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
            {id === 'flashcards' ? 'Review' : id === 'library' ? 'New card' : label}
            {alerting(id) && <span className="absolute top-2 right-[calc(50%-16px)] w-2 h-2 rounded-full bg-signal" />}
          </button>
        ))}
      </nav>
    </div>
  );
};

export default App;
