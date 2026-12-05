import { isArray, isString, merge } from '@fluxdown/utils';
import { createContext, useContext, useMemo } from 'react';

import type { Theme, ThemeConfig } from '../../typings/theme';

import { DARK_THEME, LIGHT_THEME } from './presets';

export * from './presets';

const ThemeContext = /*#__PURE__*/ createContext<ThemeConfig>(DARK_THEME);

export const ThemeProvider = ThemeContext.Provider;

export const useTheme = () => {
  return useContext(ThemeContext);
};

export const useThemeConfig = (theme: Theme = 'dark'): ThemeConfig => {
  return useMemo(() => {
    const [preset, overrides] = isArray(theme)
      ? theme
      : isString(theme)
        ? [theme, undefined]
        : ['dark', theme];

    const base = preset === 'light' ? LIGHT_THEME : DARK_THEME;

    return overrides ? merge({}, base, overrides) : base;
  }, [theme]);
};
