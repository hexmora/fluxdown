import type { CSSProperties } from 'react';

import { PREFIX } from '@fluxdown/react-plugins/base';
import {
  forOwn,
  isArray,
  isObject,
  isString,
  isUndefined,
  merge,
  replace,
  toLower,
  toString,
} from '@fluxdown/utils';

import type { PartialThemeConfig, PresetKeys, Theme, ThemeConfig, ThemeTokens } from '../types';

import { PRESET_THEME_MAP } from './presets';

interface VisitTokensParams {
  value: object;

  path: string;

  styles: Record<string, string>;
}

export interface MapThemeOverridesParams {
  baseStyles: CSSProperties;

  overrides: PartialThemeConfig;
}

const isThemeTuple = (theme: Theme): theme is [PresetKeys, PartialThemeConfig] => {
  return isArray(theme);
};

const visitTokens = ({ value, path, styles }: VisitTokensParams) => {
  forOwn(value, (token: unknown, key) => {
    if (isUndefined(token)) {
      return;
    }

    const name = `${path}-${replace(key, /[A-Z]/g, (letter) => `-${toLower(letter)}`)}`;

    if (isObject(token)) {
      visitTokens({ value: token, path: name, styles });
    } else {
      styles[name] = toString(token);
    }
  });
};

export const resolveTheme = (theme: Theme = 'light'): ThemeConfig => {
  if (isString(theme)) {
    return PRESET_THEME_MAP[theme];
  }

  const [preset, overrides]: [PresetKeys, PartialThemeConfig] = isThemeTuple(theme)
    ? theme
    : ['light', theme];

  return merge({}, PRESET_THEME_MAP[preset], overrides);
};

export const mapTokensToStyles = (tokens: ThemeTokens): CSSProperties => {
  const styles: Record<string, string> = {};

  visitTokens({ value: tokens, path: `--${PREFIX}`, styles });

  return styles as CSSProperties;
};

export const mapThemeOverridesToStyles = ({
  baseStyles,
  overrides,
}: MapThemeOverridesParams): CSSProperties => {
  if (!overrides.tokens) {
    return baseStyles;
  }

  const styles: Record<string, string> = { ...(baseStyles as Record<string, string>) };

  visitTokens({ value: overrides.tokens, path: `--${PREFIX}`, styles });

  return styles as CSSProperties;
};
