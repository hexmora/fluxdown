import type { TextProps } from 'ink';
import type { ReactNode } from 'react';

export interface InheritedTextStyle {
  color?: TextProps['color'];

  backgroundColor?: TextProps['backgroundColor'];

  bold?: boolean;

  italic?: boolean;

  underline?: boolean;

  strikethrough?: boolean;

  dimColor?: boolean;

  inverse?: boolean;

  inText?: boolean;
}

export type InheritedTextProps = Omit<TextProps, 'children'> & {
  children?: ReactNode | ((style: InheritedTextStyle) => ReactNode);
};
