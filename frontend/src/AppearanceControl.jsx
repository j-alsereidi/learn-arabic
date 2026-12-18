import React, { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Sun, Moon } from 'lucide-react';
import { applyTheme, currentTheme, THEME_EVENT } from './theme';

// Keep appearance state here: changing it must not rerender stateful page editors.
// vertical: stacked, for the narrow side rail (side by side again once the rail widens at xl)
export default function AppearanceControl({ vertical = false }) {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => {  // stay in step with the Profile page's switch
    const sync = () => flushSync(() => setTheme(currentTheme()));  // now: the theme's swipe pictures the page as it renders
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);
  return (
    // one switch: a click anywhere flips the theme; the two halves only show which one is on
    <button type="button" role="switch" aria-checked={theme === 'dark'} aria-label="Dark appearance" title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
      onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')} onKeyDown={event => event.stopPropagation()}
      className={`appearance-control group inline-flex ${vertical ? 'flex-col xl:flex-row' : ''} gap-0.5 p-0.5 rounded-lg bg-ink/[.06] hover:bg-ink/[.1] transition-colors`}>
      {[['light', Sun], ['dark', Moon]].map(([value, Icon]) => (
        <span key={value} className={`grid place-items-center w-10 xl:flex-1 h-10 rounded-md transition-colors ${theme === value ? 'bg-paper text-ink shadow-[0_1px_2px_rgb(var(--shadow)/.12),0_0_0_1px_rgb(var(--line))]' : 'text-muted group-hover:text-ink'}`}>
          <Icon className="w-4 h-4" aria-hidden="true" />
        </span>
      ))}
    </button>
  );
}
