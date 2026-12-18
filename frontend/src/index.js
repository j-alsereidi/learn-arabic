import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './mobile.css';
import App from './App.jsx';
import AppSignIn from './AppSignIn';
import { applyPrefs } from './prefs';
import { listenForAppSignIn } from './auth';

applyPrefs(); // the chosen fonts and background, before the first render
listenForAppSignIn();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    {window.location.pathname === '/app-signin' ? <AppSignIn /> : <App />}
  </React.StrictMode>
);
