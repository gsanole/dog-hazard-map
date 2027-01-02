import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { DARK, LIGHT, type Palette } from './palette';

const ThemeContext = createContext<Palette>(LIGHT);

/** Follows the iPhone's light/dark setting. `scheme` forces one (tests). */
export function ThemeProvider({ scheme, children }: { scheme?: 'light' | 'dark'; children: ReactNode }) {
  const system = useColorScheme();
  const palette = (scheme ?? system) === 'dark' ? DARK : LIGHT;
  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Palette {
  return useContext(ThemeContext);
}

/** Styles built from the current palette, rebuilt only when light/dark changes. */
export function useThemedStyles<T>(make: (t: Palette) => T): T {
  const t = useTheme();
  return useMemo(() => make(t), [t, make]);
}
