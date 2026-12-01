import cartoucheScan from './assets/patterns/cartouche.webp';
// Personal look: the app's background (Plain or a photograph) and its two fonts, kept per browser like the theme.
// applyPrefs sets them on <html>: --font-ui / --font-ar for the fonts (tailwind.config.js reads them), data-bg plus
// --app-bg for a photograph, and --plain-light / --plain-dark for Plain's grounds (index.css lays either behind the open tool).
export const PREFS_KEY = 'atlas.ui.prefs';
export const PREFS_EVENT = 'atlas:prefschange';

const MEDIA = 'https://media.jasem.dev';
// full: the photograph behind the app (2560px); thumb: its 480px swatch on the Profile page; by: the Unsplash
// photographer, credited on the Profile page (the photographs are under the Unsplash licence)
const photo = (id, name, by) => ({ id, name, by, full: `${MEDIA}/atlas/${id}.jpg`, thumb: `${MEDIA}/atlas/${id}-thumb.jpg` });
// Plain: a faint ground behind the open tool (index.css), so the page reads flat at first glance but not bare:
// rough plaster in light mode, a 1905-15 wallpaper in dark. Both draw in mid grey at a low opacity.
// The plaster: SVG noise lit as relief, split into dark and light specks around the flat lit value.
const plaster = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'>
  <filter id='t' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>
  <feTurbulence type='fractalNoise' baseFrequency='.03' numOctaves='5' seed='11' stitchTiles='stitch' result='h'/>
  <feDiffuseLighting in='h' surfaceScale='2.5' lighting-color='#fff' result='n'><feDistantLight azimuth='235' elevation='55'/></feDiffuseLighting>
  <feColorMatrix in='n' values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.11 0 0 0 .09' result='d'/>
  <feColorMatrix in='n' values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .11 0 0 0 -.09' result='l'/>
  <feMerge><feMergeNode in='d'/><feMergeNode in='l'/></feMerge></filter><rect width='100%' height='100%' filter='url(#t)'/></svg>`)}")`;
// The wallpaper: a sidewall from Cooper Hewitt, Smithsonian Design Museum (USA, 1905-15; public domain, via Wikimedia
// Commons), cut to one repeat and kept as grey shape only.
const PLAIN = { light: plaster, dark: `url(${cartoucheScan}) 0 0 / 340px auto` };
export const BACKGROUNDS = [
  { id: 'none', name: 'Plain' },
  { id: 'forest', name: 'Misty pines', full: `${MEDIA}/background.jfif`, thumb: `${MEDIA}/atlas/forest-thumb.jpg` },
  photo('crescent', 'Crescent at dusk', 'Patrick Fore'),
  photo('dunes', 'Golden dunes', 'Zetong Li'),
  photo('amber', 'Amber ridges', 'Konstantin Kleine'),
  photo('ridges', 'Blue ridges', 'Alessio Soggetti'),
  photo('sea', 'Still sea', 'Harli Marten'),
  photo('night-dune', 'Night dune', 'Daniel Olah'),
  photo('stars', 'Desert stars', 'Sergey Pesterev'),
  photo('terracotta', 'Terracotta lane', 'Jaanus Jagomägi'),
];

// css: the family as CSS; google: its Google Fonts parameter. The first of each list is the default.
export const UI_FONTS = [
  { id: 'manrope', name: 'Manrope', css: 'Manrope', google: 'Manrope:wght@400..700' },
  { id: 'plex', name: 'IBM Plex Sans', css: '"IBM Plex Sans"', google: 'IBM+Plex+Sans:wght@400;500;600' },
  { id: 'fraunces', name: 'Fraunces', css: 'Fraunces', google: 'Fraunces:opsz,wght@9..144,400..650' },
  { id: 'instrument', name: 'Instrument Sans', css: '"Instrument Sans"', google: 'Instrument+Sans:wght@400..700' },
];
export const AR_FONTS = [
  { id: 'amiri', name: 'Amiri', css: 'Amiri', google: 'Amiri:wght@400;700' },
  { id: 'naskh', name: 'Noto Naskh Arabic', css: '"Noto Naskh Arabic"', google: 'Noto+Naskh+Arabic:wght@400..700' },
  { id: 'plexar', name: 'IBM Plex Sans Arabic', css: '"IBM Plex Sans Arabic"', google: 'IBM+Plex+Sans+Arabic:wght@400;500;600' },
  { id: 'readex', name: 'Readex Pro', css: '"Readex Pro"', google: 'Readex+Pro:wght@300..600' },
];

const DEFAULTS = { bg: 'none', ui: 'manrope', ar: 'amiri' };
export const readPrefs = () => {
  try {
    const saved = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
    return BACKGROUNDS.some(b => b.id === saved.bg) ? saved : { ...saved, bg: 'none' };  // a background since removed: Plain
  } catch { return { ...DEFAULTS }; }
};

// Google Fonts stylesheets, each added once; the defaults come with public/index.html
const loaded = new Set(['manrope', 'amiri']);
export const loadFonts = (fonts) => fonts.filter(f => !loaded.has(f.id)).forEach(f => {
  loaded.add(f.id);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  document.head.appendChild(link);
});

export function applyPrefs(prefs = readPrefs()) {
  const root = document.documentElement;
  const ui = UI_FONTS.find(f => f.id === prefs.ui) || UI_FONTS[0], ar = AR_FONTS.find(f => f.id === prefs.ar) || AR_FONTS[0];
  loadFonts([ui, ar]);
  root.style.setProperty('--font-ui', ui.css);
  root.style.setProperty('--font-ar', ar.css);
  const bg = BACKGROUNDS.find(b => b.id === prefs.bg);
  if (bg?.full) { root.dataset.bg = bg.id; root.style.setProperty('--app-bg', `url("${bg.full}")`); }
  else { delete root.dataset.bg; root.style.removeProperty('--app-bg'); }
  root.style.setProperty('--plain-light', PLAIN.light);
  root.style.setProperty('--plain-dark', PLAIN.dark);
}

export function savePrefs(change) {
  const next = { ...readPrefs(), ...change };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* storage blocked: this visit only */ }
  applyPrefs(next);
  window.dispatchEvent(new Event(PREFS_EVENT));
  return next;
}
