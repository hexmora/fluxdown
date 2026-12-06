import type { BorderGlyphSet } from './type.ts';

export const DEFAULT_TERMINAL_COLS = 64;

export const MIN_TERMINAL_COLS = 24;

export const MAX_TERMINAL_COLS = 140;

/**
 * VS Code Dark Modern ANSI palette fallback for named Ink color tokens.
 */
export const ANSI_COLORS: Record<string, string> = {
  black: '#181818',
  red: '#cd3131',
  green: '#0dbc79',
  yellow: '#e5e510',
  blue: '#2472c8',
  magenta: '#bc3fbc',
  cyan: '#11a8cd',
  white: '#e5e5e5',
  gray: '#808080',
  grey: '#808080',
  blackBright: '#666666',
  redBright: '#f14c4c',
  greenBright: '#23d18b',
  yellowBright: '#f5f543',
  blueBright: '#3b8eea',
  magentaBright: '#d670d6',
  cyanBright: '#29b8db',
  whiteBright: '#ffffff',
};

/**
 * Unicode box-drawing glyph sets matching Ink / cli-boxes.
 */
export const BORDER_GLYPHS: Record<string, BorderGlyphSet> = {
  single: {
    topLeft: '┌',
    top: '─',
    topRight: '┐',
    left: '│',
    right: '│',
    bottomLeft: '└',
    bottom: '─',
    bottomRight: '┘',
  },
  double: {
    topLeft: '╔',
    top: '═',
    topRight: '╗',
    left: '║',
    right: '║',
    bottomLeft: '╚',
    bottom: '═',
    bottomRight: '╝',
  },
  round: {
    topLeft: '╭',
    top: '─',
    topRight: '╮',
    left: '│',
    right: '│',
    bottomLeft: '╰',
    bottom: '─',
    bottomRight: '╯',
  },
  bold: {
    topLeft: '┏',
    top: '━',
    topRight: '┓',
    left: '┃',
    right: '┃',
    bottomLeft: '┗',
    bottom: '━',
    bottomRight: '┛',
  },
  singleDouble: {
    topLeft: '╓',
    top: '─',
    topRight: '╖',
    left: '║',
    right: '║',
    bottomLeft: '╙',
    bottom: '─',
    bottomRight: '╜',
  },
  doubleSingle: {
    topLeft: '╒',
    top: '═',
    topRight: '╕',
    left: '│',
    right: '│',
    bottomLeft: '╘',
    bottom: '═',
    bottomRight: '╛',
  },
  classic: {
    topLeft: '+',
    top: '-',
    topRight: '+',
    left: '|',
    right: '|',
    bottomLeft: '+',
    bottom: '-',
    bottomRight: '+',
  },
  arrow: {
    topLeft: '↘',
    top: '↓',
    topRight: '↙',
    left: '→',
    right: '←',
    bottomLeft: '↗',
    bottom: '↑',
    bottomRight: '↖',
  },
};
