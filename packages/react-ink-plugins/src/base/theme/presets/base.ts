import type { ThemeTokens } from '../../../typings/theme';

export const BASE_TOKENS: Omit<ThemeTokens, 'colors' | 'syntax'> = {
  heading: {
    h1: { bold: true, divider: true, marginTop: 0, marginBottom: 1 },
    h2: { bold: true, marginTop: 0, marginBottom: 1 },
    h3: { bold: true, marginTop: 0, marginBottom: 1 },
    h4: { bold: true, marginTop: 0, marginBottom: 1 },
    h5: { bold: true, dimColor: true, marginTop: 0, marginBottom: 1 },
    h6: { dimColor: true, marginTop: 0, marginBottom: 1 },
  },

  paragraph: {
    marginTop: 0,
    marginBottom: 1,
  },

  code: {
    borderStyle: 'round',
    paddingX: 1,
    paddingY: 0,
  },

  blockquote: {
    borderStyle: 'single',
    paddingLeft: 1,
  },

  table: {
    borderStyle: 'round',
    cellPaddingX: 1,
  },

  spacing: {
    xs: 0,
    sm: 1,
    md: 1,
    lg: 2,
  },
};
