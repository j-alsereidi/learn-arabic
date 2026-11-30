/** @type {import('tailwindcss').Config} */
// Tokens live in src/index.css (light + dark); see docs/redesign/STYLE_SPEC.md.
// `colors` replaces Tailwind's palette (not `extend`), so only the design tokens exist.
const color = name => `rgb(var(--${name}) / <alpha-value>)`;
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    colors: {
      transparent: 'transparent', current: 'currentColor',
      paper: color('paper'), surface: color('surface'), raised: color('raised'),
      ink: color('ink'), body: color('body'), muted: color('muted'), line: color('line'),
      signal: color('signal'), 'on-signal': color('on-signal'), danger: color('danger'), overlay: color('overlay'),
      slab: color('slab'), 'on-slab': color('on-slab'), 'slab-signal': color('slab-signal'),
    },
    extend: {
      fontFamily: {
        sans: ['"Schibsted Grotesk"', '"Schibsted Fallback"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        arabic: ['"Noto Naskh Arabic"', '"Naskh Fallback"', 'Tahoma', 'serif'],
      },
      borderRadius: { DEFAULT: '4px', md: '8px', lg: '12px', xl: '12px', '2xl': '16px' },
      boxShadow: { pop: '0 12px 32px -12px rgb(var(--shadow) / .35), 0 0 0 1px rgb(var(--line))' },
      transitionTimingFunction: { out: 'cubic-bezier(.2,.7,.2,1)' },
    },
  },
  plugins: [],
};
