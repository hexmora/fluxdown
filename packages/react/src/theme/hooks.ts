import type { CSSProperties } from 'react';

import { isArray, isEqual, isObject, isString } from '@fluxdown/utils';
import { useInsertionEffect, useRef } from 'react';

import type { PartialThemeConfig, PresetKeys, Theme } from '../types';

import { PRESET_STYLES } from './consts';
import { mapThemeOverridesToStyles, mapTokensToStyles, resolveTheme } from './utils';

const resolveThemeStyles = (theme: Theme): CSSProperties => {
  if (isString(theme)) {
    return PRESET_STYLES[theme];
  }

  const [preset, overrides]: [PresetKeys, PartialThemeConfig] = isArray(theme)
    ? theme
    : ['light', theme];

  const baseStyles = PRESET_STYLES[preset];

  if (baseStyles && isObject(overrides)) {
    return mapThemeOverridesToStyles({ baseStyles, overrides });
  }

  return mapTokensToStyles(resolveTheme(theme).tokens);
};

export const useThemeStyles = (theme: Theme = 'light'): CSSProperties => {
  const cache = useRef<{ theme: Theme; styles: CSSProperties } | undefined>(undefined);

  const hit =
    cache.current !== undefined &&
    (cache.current.theme === theme || isEqual(cache.current.theme, theme));

  const styles = hit ? cache.current!.styles : resolveThemeStyles(theme);

  useInsertionEffect(() => {
    if (!hit) {
      cache.current = { theme, styles };
    }
  }, [hit, styles, theme]);

  return styles;
};
