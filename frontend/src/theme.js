export const THEME_KEY = 'atlas.ui.theme';
export const THEME_EVENT = 'atlas:themechange';

// The matching early initializer in public/index.html runs before the first paint.
export const currentTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

export function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  if (next === currentTheme()) return;
  // Colours fade for the switch only (index.css, html.theme-switching), so hovers keep their own timing; instant if motion is reduced.
  const root = document.documentElement;
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('theme-switching');
    clearTimeout(settling);
    settling = setTimeout(() => root.classList.remove('theme-switching'), 300);
  }
  setTheme(next);
}
let settling;

function setTheme(next) {
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#111111' : '#FFFFFF');
  try { window.localStorage.setItem(THEME_KEY, next); } catch (_) { /* Storage may be unavailable. */ }
  window.dispatchEvent(new Event(THEME_EVENT));
}
