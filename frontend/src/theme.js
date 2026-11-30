export const THEME_KEY = 'atlas.ui.theme';
export const THEME_EVENT = 'atlas:themechange';

// The matching early initializer in public/index.html runs before the first paint.
export const currentTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

export function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#111111' : '#FFFFFF');
  try { window.localStorage.setItem(THEME_KEY, next); } catch (_) { /* Storage may be unavailable. */ }
  window.dispatchEvent(new Event(THEME_EVENT));
}
