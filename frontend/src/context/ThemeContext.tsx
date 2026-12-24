import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';

type Theme = 'light' | 'dark';

export type TextSize = 'small' | 'medium' | 'large';

export const TEXT_SIZES: { id: TextSize; label: string }[] = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
];

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  textSize: TextSize;
  setTextSize: (size: TextSize) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const THEME_KEY = 'sova-theme';
const TEXT_SIZE_KEY = 'sova-text-size';

// Some browsers (private mode, strict privacy settings) refuse to touch storage. A saved setting
// is a nicety, so a blocked read or write must never stop the app from loading.
function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore: the setting just will not be remembered.
  }
}

// Dark is the default. Only an explicit choice (the toggle) switches a visitor to light.
function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  return readSetting(THEME_KEY) === 'light' ? 'light' : 'dark';
}

function getInitialTextSize(): TextSize {
  if (typeof window === 'undefined') return 'medium';
  const stored = readSetting(TEXT_SIZE_KEY);
  return TEXT_SIZES.some((item) => item.id === stored) ? (stored as TextSize) : 'medium';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [textSize, setTextSizeState] = useState<TextSize>(getInitialTextSize);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    writeSetting(THEME_KEY, theme);

    // Colors the browser toolbar on phones to match the app.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#0b0b0d' : '#f5f5f5');
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
    writeSetting(TEXT_SIZE_KEY, textSize);
  }, [textSize]);

  const toggleTheme = useCallback(() => {
    // A short-lived class makes every surface cross-fade instead of snapping to the new theme.
    const root = document.documentElement;
    root.classList.add('theme-switching');
    window.setTimeout(() => root.classList.remove('theme-switching'), 400);
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setTextSize = useCallback((size: TextSize) => {
    setTextSizeState(size);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, textSize, setTextSize }}>
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
