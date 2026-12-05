import type { TextProps } from 'ink';

import { has } from '@fluxdown/utils';

import type { ThemeTokens } from '../../../../../typings';

export interface CodeToken {
  content: string;

  types: string[];
}

export interface TokenTextStyle {
  color?: TextProps['color'];

  bold?: boolean;

  italic?: boolean;
}

export const getTokenStyle = (types: string[], { syntax }: ThemeTokens): TokenTextStyle => {
  const colors: Record<string, string> = {
    comment: syntax.comment,
    prolog: syntax.comment,
    doctype: syntax.comment,
    cdata: syntax.comment,
    keyword: syntax.keyword,
    atrule: syntax.keyword,
    string: syntax.string,
    char: syntax.string,
    'attr-value': syntax.string,
    tag: syntax.string,
    number: syntax.number,
    boolean: syntax.number,
    constant: syntax.number,
    function: syntax.function,
    'class-name': syntax.function,
    property: syntax.variable,
    variable: syntax.variable,
    'attr-name': syntax.variable,
    punctuation: syntax.punctuation,
    operator: syntax.punctuation,
    inserted: syntax.inserted,
    deleted: syntax.deleted,
  };

  const style: TokenTextStyle = {};

  for (const type of types) {
    if (has(colors, [type])) {
      style.color = colors[type];
    }

    if (type === 'bold') {
      style.bold = true;
    }

    if (type === 'italic') {
      style.italic = true;
    }
  }

  return style;
};
