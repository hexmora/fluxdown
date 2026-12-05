import type { BoxProps } from 'ink';

export type BorderStyle = NonNullable<BoxProps['borderStyle']>;

export interface HeadingThemeTokens {
  bold?: boolean;

  underline?: boolean;

  dimColor?: boolean;

  divider?: boolean;

  prefix?: string;

  marginTop: number;

  marginBottom: number;
}

export interface ThemeTokens {
  colors: {
    fg: string;

    fgMuted: string;

    bg: string;

    border: string;

    accent: string;

    accentHover: string;

    surfaceMuted: string;

    surfaceSubtle: string;

    borderEmphasis: string;
  };

  heading: Record<'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', HeadingThemeTokens>;

  paragraph: {
    marginTop: number;

    marginBottom: number;
  };

  code: {
    borderStyle: BorderStyle;

    paddingX: number;

    paddingY: number;
  };

  blockquote: {
    borderStyle: BorderStyle;

    paddingLeft: number;
  };

  table: {
    borderStyle: BorderStyle;

    cellPaddingX: number;
  };

  syntax: {
    comment: string;

    keyword: string;

    string: string;

    number: string;

    function: string;

    variable: string;

    punctuation: string;

    inserted: string;

    deleted: string;
  };

  spacing: {
    xs: number;

    sm: number;

    md: number;

    lg: number;
  };
}

export interface ThemeConfig {
  tokens: ThemeTokens;
}

export type PartialThemeConfig<T = ThemeConfig> = {
  [K in keyof T]?: T[K] extends object ? PartialThemeConfig<T[K]> : T[K];
};

export type PresetKeys = 'light' | 'dark';

export type Theme = PresetKeys | PartialThemeConfig | [PresetKeys, PartialThemeConfig];
