import React, { useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { applyTheme, currentTheme } from './theme';

// Keep appearance state here: changing it must not rerender stateful page editors.
export default function AppearanceControl() {
  const [theme, setTheme] = useState(currentTheme);
  return (
    <div className="appearance-control inline-flex border border-line rounded-md" role="group" aria-label="Appearance"
      onKeyDown={event => event.stopPropagation()}>
      {[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([value, label, Icon]) => (
        <button key={value} type="button" aria-pressed={theme === value} aria-label={label} title={label}
          onClick={() => { applyTheme(value); setTheme(value); }}
          className={`grid place-items-center w-11 h-11 rounded-md transition-colors ${theme === value ? 'bg-slab text-on-slab' : 'text-muted hover:text-ink hover:bg-raised'}`}>
          <Icon className="w-4 h-4" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
