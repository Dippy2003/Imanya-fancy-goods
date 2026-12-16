import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type InterfaceDensity = 'comfortable' | 'compact';
export type InterfaceFontSize = 'small' | 'medium' | 'large';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemePreference) => void;
  density: InterfaceDensity;
  setDensity: (density: InterfaceDensity) => void;
  fontSize: InterfaceFontSize;
  setFontSize: (fontSize: InterfaceFontSize) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  reducedMotion: boolean;
  setReducedMotion: (enabled: boolean) => void;
  seasonalEffects: boolean;
  setSeasonalEffects: (enabled: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const getStoredTheme = (): ThemePreference => {
  try {
    const stored = localStorage.getItem('imanya-theme');
    return stored === 'dark' || stored === 'light' || stored === 'system' ? stored : 'system';
  } catch {
    return 'system';
  }
};

const getSystemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

const applyTheme = (theme: 'light' | 'dark') => {
  const root = document.documentElement;
  if (root.dataset.theme === theme && root.classList.contains('dark') === (theme === 'dark')) return;

  // Every element has its own colour transition (index.css), so without this
  // the page repaints in patches and looks half light, half dark mid-switch.
  root.classList.add('theme-switching');
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.theme = theme;
  root.style.colorScheme = theme;

  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  themeColor?.setAttribute('content', theme === 'dark' ? '#111111' : '#2C6291');

  void root.offsetHeight; // commit the new colours before transitions come back
  requestAnimationFrame(() => {
    requestAnimationFrame(() => root.classList.remove('theme-switching'));
  });
};

const readPreference = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const stored = localStorage.getItem(key);
    return stored && allowed.includes(stored as T) ? (stored as T) : fallback;
  } catch {
    return fallback;
  }
};

const readBooleanPreference = (key: string, fallback = false) => {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === 'true';
  } catch {
    return fallback;
  }
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemePreference>(getStoredTheme);
  const [systemDark, setSystemDark] = useState(getSystemDark);
  const [density, setDensityState] = useState<InterfaceDensity>(() =>
    readPreference('imanya-density', ['comfortable', 'compact'] as const, 'comfortable')
  );
  const [fontSize, setFontSizeState] = useState<InterfaceFontSize>(() =>
    readPreference('imanya-font-size', ['small', 'medium', 'large'] as const, 'medium')
  );
  const [highContrast, setHighContrastState] = useState(() =>
    readBooleanPreference('imanya-high-contrast')
  );
  const [reducedMotion, setReducedMotionState] = useState(() =>
    readBooleanPreference('imanya-reduced-motion')
  );
  const [seasonalEffects, setSeasonalEffectsState] = useState(() =>
    readBooleanPreference('imanya-seasonal-effects', true)
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', handleChange);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'imanya-theme') {
        setThemeState(
          event.newValue === 'dark' || event.newValue === 'light' || event.newValue === 'system'
            ? event.newValue
            : 'system'
        );
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      media.removeEventListener('change', handleChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    applyTheme(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize;
  }, [fontSize]);

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
  }, [highContrast]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reducedMotion);
  }, [reducedMotion]);

  const setTheme = (nextTheme: ThemePreference) => {
    setThemeState(nextTheme);
    try {
      localStorage.setItem('imanya-theme', nextTheme);
    } catch {
      // Theme changes still apply for the current session when storage is unavailable.
    }
    applyTheme(nextTheme === 'system' ? (getSystemDark() ? 'dark' : 'light') : nextTheme);
  };

  const setDensity = (nextDensity: InterfaceDensity) => {
    setDensityState(nextDensity);
    localStorage.setItem('imanya-density', nextDensity);
    document.documentElement.dataset.density = nextDensity;
  };

  const setFontSize = (nextFontSize: InterfaceFontSize) => {
    setFontSizeState(nextFontSize);
    localStorage.setItem('imanya-font-size', nextFontSize);
    document.documentElement.dataset.fontSize = nextFontSize;
  };

  const setHighContrast = (enabled: boolean) => {
    setHighContrastState(enabled);
    localStorage.setItem('imanya-high-contrast', String(enabled));
    document.documentElement.classList.toggle('high-contrast', enabled);
  };

  const setReducedMotion = (enabled: boolean) => {
    setReducedMotionState(enabled);
    localStorage.setItem('imanya-reduced-motion', String(enabled));
    document.documentElement.classList.toggle('reduced-motion', enabled);
  };

  const setSeasonalEffects = (enabled: boolean) => {
    setSeasonalEffectsState(enabled);
    try {
      localStorage.setItem('imanya-seasonal-effects', String(enabled));
    } catch {
      // Still applies for the current session when storage is unavailable.
    }
  };

  const value = useMemo(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      density,
      setDensity,
      fontSize,
      setFontSize,
      highContrast,
      setHighContrast,
      reducedMotion,
      setReducedMotion,
      seasonalEffects,
      setSeasonalEffects,
    }),
    [theme, resolvedTheme, density, fontSize, highContrast, reducedMotion, seasonalEffects]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};
