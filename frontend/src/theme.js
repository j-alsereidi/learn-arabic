export const THEME_KEY = 'atlas.ui.theme';
export const THEME_EVENT = 'atlas:themechange';

// The matching early initializer in public/index.html runs before the first paint.
export const currentTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

// The new theme swipes down over the old one (index.css, html.theme-wipe). It's a View Transition: the browser
// snapshots the page before and after, and the compositor clips one picture over the other, so nothing on the page
// restyles while it runs (cheap on phones and in the app's WebView). Listeners to THEME_EVENT must update
// synchronously (flushSync) so the "after" picture has them. Instant where View Transitions are missing, or if motion
// is reduced.
let wipes = 0;
export function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  if (next === currentTheme()) return;
  const root = document.documentElement;
  if (!document.startViewTransition || document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setTheme(next);
  const wipe = ++wipes;
  root.classList.add('theme-wipe');
  document.startViewTransition(() => setTheme(next)).finished
    .finally(() => { if (wipe === wipes) root.classList.remove('theme-wipe'); });  // a quick second switch takes over
}

function setTheme(next) {
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#111111' : '#FFFFFF');
  try { window.localStorage.setItem(THEME_KEY, next); } catch (_) { /* Storage may be unavailable. */ }
  window.dispatchEvent(new Event(THEME_EVENT));
}
