import colors from 'tailwindcss/colors';

// The whole product is strictly grey and black. Every color family the app might use is mapped
// to the neutral greys, so a stray class can never introduce a hue.
const neutral = colors.neutral;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        gray: neutral,
        slate: neutral,
        zinc: neutral,
        primary: neutral,
        accent: neutral,
        // Theme-aware ink: near-black in the light theme, near-white in the dark theme.
        // The values come from CSS variables (see index.css).
        brand: {
          1: 'rgb(var(--brand-1) / <alpha-value>)',
          2: 'rgb(var(--brand-2) / <alpha-value>)',
          on: 'rgb(var(--brand-on) / <alpha-value>)',
        },
        // Status colors are greys too: status is shown with icons and weight, not hue.
        success: { 50: neutral[50], 100: neutral[100], 500: neutral[500], 600: neutral[600], 700: neutral[700] },
        warning: { 50: neutral[50], 100: neutral[100], 500: neutral[500], 600: neutral[600], 700: neutral[700] },
        error: { 50: neutral[50], 100: neutral[100], 200: neutral[300], 400: neutral[400], 500: neutral[500], 600: neutral[700], 700: neutral[800] },
      },
    },
  },
  plugins: [],
};
