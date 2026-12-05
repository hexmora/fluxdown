import type { ThemeConfig } from '../../../typings/theme';

import { BASE_TOKENS } from './base';

export const LIGHT_THEME: ThemeConfig = {
  tokens: {
    ...BASE_TOKENS,

    colors: {
      fg: '#202123',

      fgMuted: '#64676b',

      bg: '#ffffff',

      border: '#d0d7de',

      accent: '#0969da',

      accentHover: '#0550ae',

      surfaceMuted: '#eaeef2',

      surfaceSubtle: '#f6f8fa',

      borderEmphasis: '#8c959f',
    },

    syntax: {
      comment: '#6e7781',

      keyword: '#cf222e',

      string: '#0a3069',

      number: '#0550ae',

      function: '#8250df',

      variable: '#953800',

      punctuation: '#57606a',

      inserted: '#116329',

      deleted: '#a40e26',
    },
  },
};
