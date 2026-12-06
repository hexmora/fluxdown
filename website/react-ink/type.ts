import type { BoxProps, TextProps } from 'ink';
import type { ReactNode } from 'react';

export interface BorderGlyphSet {
  topLeft: string;

  top: string;

  topRight: string;

  left: string;

  right: string;

  bottomLeft: string;

  bottom: string;

  bottomRight: string;
}

export interface TerminalCellStyle {
  fg?: string;

  bg?: string;

  bold?: boolean;

  italic?: boolean;

  underline?: boolean;

  strikethrough?: boolean;

  dim?: boolean;

  inverse?: boolean;
}

export interface TerminalCell {
  char: string;

  width: 0 | 1 | 2;

  style: TerminalCellStyle;
}

export interface TerminalSpan {
  col: number;

  text: string;

  style: TerminalCellStyle;

  cellWidth?: 1 | 2;
}

export interface TerminalRow {
  y: number;

  spans: TerminalSpan[];
}

export interface TerminalSize {
  cols: number;

  rows: number;
}

export type WrapMode = NonNullable<TextProps['wrap']>;

export interface StyledRun {
  text: string;

  style: TerminalCellStyle;
}

export interface StyledGrapheme {
  char: string;

  width: 1 | 2;

  style: TerminalCellStyle;
}

export interface InkBoxNode {
  kind: 'box';

  props: BoxProps;

  children: InkNode[];
}

export interface InkTextNode {
  kind: 'text';

  runs: StyledRun[];

  wrap: WrapMode;
}

export interface InkSpacerNode {
  kind: 'spacer';
}

export type InkNode = InkBoxNode | InkTextNode | InkSpacerNode;

export interface InkTerminalScreenProps {
  children?: ReactNode;

  columns?: number;

  onResize?: (size: TerminalSize) => void;
}
