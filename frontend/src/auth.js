// Sign-in: Firebase Authentication (email and password, or Google in a popup), traded for the server's session
// cookie. Firebase is only used to sign in; from then on the cookie signs every request, for the website and the
// browser extension alike. Without an account you're a guest: data for this browser session only.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword, getAuth, GoogleAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword,
  signInWithPopup, signOut as firebaseSignOut,
} from 'firebase/auth';

// Public by design: Firebase web config identifies the project, it doesn't grant access
const firebaseConfig = {
  apiKey: 'AIzaSyA8ZUuvQy2ykG_HlapN5CFB2WQ66siOsqQ',
  authDomain: 'flashcard-studio-f54c5.firebaseapp.com',
  projectId: 'flashcard-studio-f54c5',
  appId: '1:612298231558:web:e81ab34afd571160b25887',
};

const API_BASE = process.env.REACT_APP_API_URL || '';
const auth = getAuth(initializeApp(firebaseConfig));

const post = (path, body) => fetch(`${API_BASE}${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
});

// {user: the account or null, guest: whether this is a guest session}
export const currentSession = () => fetch(`${API_BASE}/api/auth/me`).then(r => r.json());
export const currentUser = () => currentSession().then(d => d.user);
export const startGuest = () => post('/api/auth/guest').then(r => r.json());

async function toSession(credential) {
  const res = await post('/api/auth/session', { idToken: await credential.user.getIdToken() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Sign-in failed');
  return data.user;
}

export const signInWithGoogle = async () => Capacitor.isNativePlatform() ? appSignIn()
  : toSession(await signInWithPopup(auth, new GoogleAuthProvider()));

// ---- Google in the Android app ----
// Firebase's popup can't work in the app's web view, so the app opens /app-signin (AppSignIn.jsx) in a browser tab
// with a PKCE challenge. That page signs in with Google and returns a one-time code through the app's link,
// dev.jasem.atlas://signin?code=…, which the app redeems with the challenge's verifier (app_package/auth.py).
export const APP_LINK = 'dev.jasem.atlas://signin';
const VERIFIER_KEY = 'atlas.signin.verifier';  // kept in storage in case Android closes the app while the tab is open
const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function appSignIn() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  localStorage.setItem(VERIFIER_KEY, verifier);
  const site = API_BASE || window.location.origin;
  return new Promise((resolve, reject) => {
    // Closing the tab without signing in: like closing the popup (authError says nothing)
    Browser.addListener('browserFinished', () => setTimeout(() => {
      if (localStorage.getItem(VERIFIER_KEY) === verifier) reject(Object.assign(new Error('closed'), { code: 'auth/popup-closed-by-user' }));
    }, 1500)).catch(() => {});
    Browser.open({ url: `${site}/app-signin?challenge=${challenge}` }).catch(reject);
  });  // on success the app link reloads the app (listenForAppSignIn), so this never resolves
}

async function redeem(url) {
  if (!url?.startsWith(APP_LINK)) return;
  const code = new URL(url.replace(/^[^:]+:\/\//, 'https://x/')).searchParams.get('code');
  const verifier = localStorage.getItem(VERIFIER_KEY);
  localStorage.removeItem(VERIFIER_KEY);
  Browser.close().catch(() => {});
  if (!code || !verifier) return;
  const res = await post('/api/auth/app-redeem', { code, verifier });
  if (res.ok) window.location.reload();  // the app starts over with the account's data
}

// Once, at startup in the app: the sign-in page's link, whether it opens the running app or starts it afresh
export function listenForAppSignIn() {
  if (!Capacitor.isNativePlatform()) return;
  App.addListener('appUrlOpen', ({ url }) => redeem(url));
  App.getLaunchUrl().then((launch) => redeem(launch?.url)).catch(() => {});
}
export const signInWithEmail = async (email, password, create) =>
  toSession(await (create ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, email, password));
export const resetPassword = (email) => sendPasswordResetEmail(auth, email);

// Firebase's error codes, said plainly; closing the Google popup isn't an error (null)
const AUTH_ERRORS = {
  'auth/invalid-credential': 'Wrong email or password',
  'auth/wrong-password': 'Wrong email or password',
  'auth/user-not-found': 'Wrong email or password',
  'auth/invalid-email': "That email address isn't valid",
  'auth/missing-email': 'Enter your email address',
  'auth/missing-password': 'Enter a password',
  'auth/email-already-in-use': 'There is already an account with this email',
  'auth/weak-password': 'Use at least 6 characters',
  'auth/too-many-requests': 'Too many tries. Try again later',
  'auth/network-request-failed': "Can't reach the sign-in service",
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
};
export const authError = (e) => (e.code in AUTH_ERRORS ? AUTH_ERRORS[e.code] : e.message || 'Sign-in failed');

export async function signOut() {
  await post('/api/auth/logout');
  await firebaseSignOut(auth).catch(() => {});
}

export const phoneCode = () => post('/api/auth/phone').then(r => r.json());
export const unlinkPhone = () => fetch(`${API_BASE}/api/auth/phone`, { method: 'DELETE' }).then(r => r.json()).then(d => d.user);
