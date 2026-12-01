/** @type {import('tailwindcss').Config} */
// "Biro and ink" tokens live in src/index.css (light + dark); see DESIGN.md.
const color = name => `rgb(var(--${name}) / <alpha-value>)`;
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    colors: {
      transparent: 'transparent', current: 'currentColor',
      paper: color('paper'), surface: color('surface'), raised: color('raised'),
      ink: color('ink'), body: color('body'), muted: color('muted'), line: color('line'),
      signal: color('signal'), 'on-signal': color('on-signal'), danger: color('danger'), miss: color('miss'), overlay: color('overlay'),
      slab: color('slab'), 'on-slab': color('on-slab'), 'slab-signal': color('slab-signal'),
    },
    extend: {
      fontFamily: {
        // --font-ui / --font-ar: the fonts chosen on the Profile page (src/prefs.js)
        sans: ['var(--font-ui)', '"Manrope Fallback"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Menlo', 'monospace'],
        arabic: ['var(--font-ar)', 'Amiri', 'Tahoma', 'serif'],
        ruqaa: ['"Aref Ruqaa"', 'Amiri', 'serif'],
      },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '12px', xl: '20px', '2xl': '20px' },
      boxShadow: {
        pop: '0 1px 2px rgb(var(--shadow) / .06), 0 12px 32px -8px rgb(var(--shadow) / .18), 0 0 0 1px rgb(var(--line))',
        lift: '0 1px 2px rgb(var(--shadow) / .05), 0 8px 24px -10px rgb(var(--shadow) / .16)',
        window: '0 1px 1px rgb(var(--shadow) / .04), 0 24px 64px -24px rgb(var(--shadow) / .28), 0 0 0 1px rgb(var(--line))',
      },
      transitionTimingFunction: { out: 'cubic-bezier(.2,.7,.2,1)' },
    },
  },
  plugins: [],
};
