import type { BoxProps, NewlineProps, TextProps } from 'ink';
import type { CSSProperties, ReactNode } from 'react';

import { forwardRef } from 'react';

const ANSI_COLORS: Record<string, string> = {
  black: '#1e1e2e',
  red: '#f38ba8',
  green: '#a6e3a1',
  yellow: '#f9e2af',
  blue: '#89b4fa',
  magenta: '#cba6f7',
  cyan: '#94e2d5',
  white: '#cdd6f4',
  gray: '#7f849c',
  grey: '#7f849c',
  blackBright: '#585b70',
  redBright: '#f38ba8',
  greenBright: '#a6e3a1',
  yellowBright: '#f9e2af',
  blueBright: '#89b4fa',
  magentaBright: '#cba6f7',
  cyanBright: '#94e2d5',
  whiteBright: '#ffffff',
};

const ROW_HEIGHT = 1.5;

const toColor = (value: string | undefined): string | undefined => {
  if (!value || value === 'transparent') {
    return undefined;
  }

  return Object.hasOwn(ANSI_COLORS, value) ? ANSI_COLORS[value] : value;
};

const toCols = (value: number | string | undefined): string | undefined => {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'number' ? `${value}ch` : value;
};

const toRows = (value: number | string | undefined): string | undefined => {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'number' ? `${value * ROW_HEIGHT}em` : value;
};

const getBorderCss = (style: BoxProps['borderStyle'], color: string | undefined): string => {
  const resolvedColor = color ?? 'currentColor';

  if (style === 'double') {
    return `3px double ${resolvedColor}`;
  }

  if (style === 'bold') {
    return `2px solid ${resolvedColor}`;
  }

  if (style === 'classic') {
    return `1px dashed ${resolvedColor}`;
  }

  return `1px solid ${resolvedColor}`;
};

type InkWebBoxProps = BoxProps & {
  children?: ReactNode;
};

export const Box = /*#__PURE__*/ forwardRef<HTMLDivElement, InkWebBoxProps>(function Box(
  {
    children,
    position,
    top,
    right,
    bottom,
    left,
    columnGap,
    rowGap,
    gap,
    margin,
    marginX,
    marginY,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    padding,
    paddingX,
    paddingY,
    paddingTop,
    paddingBottom,
    paddingLeft,
    paddingRight,
    flexGrow,
    flexShrink,
    flexDirection = 'row',
    flexBasis,
    flexWrap,
    alignItems,
    alignSelf,
    alignContent,
    justifyContent,
    width,
    height,
    minWidth,
    minHeight,
    maxWidth,
    maxHeight,
    display = 'flex',
    borderStyle,
    borderTop = true,
    borderBottom = true,
    borderLeft = true,
    borderRight = true,
    borderColor,
    borderTopColor,
    borderBottomColor,
    borderLeftColor,
    borderRightColor,
    overflow,
    overflowX,
    overflowY,
    backgroundColor,
    'aria-label': ariaLabel,
    'aria-hidden': ariaHidden,
  },
  ref,
) {
  const resolvedBorderColor = toColor(borderColor);

  const hasBorder = borderStyle !== undefined;

  const isLeftAccentBar = hasBorder && borderLeft && !borderTop && !borderRight && !borderBottom;

  const borderForSide = (sideColor: string | undefined) => {
    const color = toColor(sideColor) ?? resolvedBorderColor;

    if (isLeftAccentBar) {
      return `2px solid ${color ?? 'currentColor'}`;
    }

    return getBorderCss(borderStyle, color);
  };

  const mt = marginTop ?? marginY ?? margin;

  const mb = marginBottom ?? marginY ?? margin;

  const ml = marginLeft ?? marginX ?? margin;

  const mr = marginRight ?? marginX ?? margin;

  const pt = paddingTop ?? paddingY ?? padding;

  const pb = paddingBottom ?? paddingY ?? padding;

  const pl = paddingLeft ?? paddingX ?? padding;

  const pr = paddingRight ?? paddingX ?? padding;

  const isBottomDivider = hasBorder && borderBottom && !borderTop && !borderLeft && !borderRight;

  const isFullRoundBorder =
    borderStyle === 'round' && borderTop && borderBottom && borderLeft && borderRight;

  const hasContent = children !== undefined && children !== null && children !== false;

  const style: CSSProperties = {
    display,
    flexDirection,
    boxSizing: 'border-box',
    minWidth: toCols(minWidth) ?? 0,
    maxWidth: toCols(maxWidth),
    width: toCols(width),
    height: toRows(height),
    minHeight: toRows(minHeight),
    maxHeight: toRows(maxHeight),
    position,
    top: toRows(top),
    bottom: toRows(bottom),
    left: toCols(left),
    right: toCols(right),
    marginTop: toRows(mt),
    marginBottom: toRows(mb),
    marginLeft: toCols(ml),
    marginRight: toCols(mr),
    paddingTop: toRows(pt) ?? (isBottomDivider && hasContent ? '0.3em' : undefined),
    paddingBottom: toRows(pb) ?? (isBottomDivider && hasContent ? '0.3em' : undefined),
    paddingLeft: toCols(pl),
    paddingRight: toCols(pr),
    columnGap: toCols(columnGap ?? gap),
    rowGap: toRows(rowGap ?? gap),
    flexGrow,
    flexShrink,
    flexBasis: typeof flexBasis === 'number' ? (flexBasis === 0 ? 0 : `${flexBasis}ch`) : flexBasis,
    flexWrap,
    alignItems,
    alignSelf,
    alignContent,
    justifyContent,
    overflow: overflow ?? (isFullRoundBorder ? 'hidden' : undefined),
    overflowX,
    overflowY,
    backgroundColor: toColor(backgroundColor),
    borderTop: hasBorder && borderTop ? borderForSide(borderTopColor) : undefined,
    borderBottom: hasBorder && borderBottom ? borderForSide(borderBottomColor) : undefined,
    borderLeft: hasBorder && borderLeft ? borderForSide(borderLeftColor) : undefined,
    borderRight: hasBorder && borderRight ? borderForSide(borderRightColor) : undefined,
    borderRadius: isFullRoundBorder ? 6 : undefined,
  };

  return (
    <div aria-hidden={ariaHidden} aria-label={ariaLabel} ref={ref} style={style}>
      {children}
    </div>
  );
});

export const Text = ({
  color,
  backgroundColor,
  dimColor = false,
  bold = false,
  italic = false,
  underline = false,
  strikethrough = false,
  inverse = false,
  wrap = 'wrap',
  children,
  'aria-label': ariaLabel,
  'aria-hidden': ariaHidden,
}: TextProps) => {
  if (children === undefined || children === null) {
    return null;
  }

  const decorations: string[] = [];

  if (underline) {
    decorations.push('underline');
  }

  if (strikethrough) {
    decorations.push('line-through');
  }

  const resolvedBg = toColor(backgroundColor);

  const isTruncate = typeof wrap === 'string' && wrap.startsWith('truncate');

  const style: CSSProperties = {
    color: toColor(color),
    backgroundColor: resolvedBg,
    borderRadius: resolvedBg ? 3 : undefined,
    padding: resolvedBg ? '0 0.35ch' : undefined,
    fontWeight: bold ? 700 : undefined,
    fontStyle: italic ? 'italic' : undefined,
    textDecorationLine: decorations.length > 0 ? decorations.join(' ') : undefined,
    textUnderlineOffset: underline ? '2px' : undefined,
    opacity: dimColor ? 0.58 : undefined,
    filter: inverse ? 'invert(1)' : undefined,
    whiteSpace: isTruncate ? 'nowrap' : 'pre-wrap',
    wordBreak: isTruncate ? undefined : 'break-word',
    overflow: isTruncate ? 'hidden' : undefined,
    textOverflow: isTruncate ? 'ellipsis' : undefined,
  };

  return (
    <span aria-hidden={ariaHidden} aria-label={ariaLabel} style={style}>
      {children}
    </span>
  );
};

export const Newline = ({ count = 1 }: NewlineProps) => {
  return <>{'\n'.repeat(count)}</>;
};

export const Spacer = () => {
  return <div style={{ flexGrow: 1 }} />;
};
