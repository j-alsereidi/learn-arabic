import React, { useState } from 'react';
import { Loader } from 'lucide-react';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import logo from './logo.png';
import { GoogleLogo } from './AccountView';
import { APP_LINK, authError } from './auth';

// /app-signin: Google sign-in for the Android app, opened by the app in a browser tab (auth.js, appSignIn). Signs in
// here, where Firebase's popup works, trades the ID token for a one-time code bound to the app's challenge, and hands
// the code back through the app's link. The button stays as a way back if the browser won't follow the link by itself.
const challenge = new URLSearchParams(window.location.search).get('challenge') || '';
const valid = /^[A-Za-z0-9_-]{43}$/.test(challenge);

export default function AppSignIn() {
  const [busy, setBusy] = useState(false), [error, setError] = useState(null), [link, setLink] = useState(null);

  const signIn = async () => {
    setBusy(true); setError(null);
    try {
      const credential = await signInWithPopup(getAuth(), new GoogleAuthProvider());
      const res = await fetch('/api/auth/app-code', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: await credential.user.getIdToken(), challenge }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sign-in failed');
      const back = `${APP_LINK}?code=${encodeURIComponent(data.code)}`;
      setLink(back);
      window.location.href = back;
    } catch (e) {
      setError(authError(e));
    }
    setBusy(false);
  };

  return (
    <main className="min-h-screen grid place-items-center p-4">
      <div className="w-full max-w-[420px] bg-paper border border-line rounded-lg shadow-pop p-6 sm:p-9">
        <img src={logo} alt="" className="w-10 h-10 rounded-lg" />
        <h1 className="t-h2 mt-6">Sign in to ATLAS</h1>
        {!valid ? <p role="alert" className="mt-3 text-sm text-danger">Open this page from the ATLAS app</p>
          : link ? <a href={link} className="btn-primary w-full min-h-[48px] mt-7">Return to ATLAS</a>
          : <button onClick={signIn} disabled={busy} className="btn-line w-full min-h-[48px] gap-3 mt-7">
              {busy ? <Loader className="w-5 h-5 animate-spin" /> : <GoogleLogo />}
              Continue with Google
            </button>}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </div>
    </main>
  );
}
