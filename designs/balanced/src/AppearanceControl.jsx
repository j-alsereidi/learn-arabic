import React, { useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { applyTheme, currentTheme } from './theme';

// Keep appearance state here: changing it must not rerender stateful page editors.
// vertical: stacked, for the narrow side rail (side by side again once the rail widens at xl)
export default function AppearanceControl({ vertical = false }) {
  const [theme, setTheme] = useState(currentTheme);
  return (
    <div className={`appearance-control inline-flex ${vertical ? 'flex-col xl:flex-row' : ''} gap-0.5 p-0.5 rounded-lg bg-ink/[.06]`} role="group" aria-label="Appearance"
      onKeyDown={event => event.stopPropagation()}>
      {[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([value, label, Icon]) => (
        <button key={value} type="button" aria-pressed={theme === value} aria-label={label} title={label}
          onClick={() => { applyTheme(value); setTheme(value); }}
          className={`grid place-items-center w-10 h-10 rounded-md transition-colors ${theme === value ? 'bg-paper text-ink shadow-[0_1px_2px_rgb(var(--shadow)/.12),0_0_0_1px_rgb(var(--line))]' : 'text-muted hover:text-ink'}`}>
          <Icon className="w-4 h-4" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
