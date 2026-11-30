import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App.jsx';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// review notes on the dev server only; the import is dropped from production builds
if (process.env.NODE_ENV === 'development') import('./annotate/Annotator.jsx').then(({ mount }) => mount());
