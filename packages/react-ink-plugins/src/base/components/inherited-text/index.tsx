import { useMemoValue } from '@fluxdown/react-hooks';
import { isEqual, isFunction } from '@fluxdown/utils';
import { Text } from 'ink';

import type { InheritedTextProps, InheritedTextStyle } from './type';

import { toInkColor } from '../../animation';
import { TextStyleProvider, useTextStyle } from './hooks';

export * from './hooks';
export * from './type';

export const InheritedText = ({
  children,
  color,
  backgroundColor,
  bold,
  italic,
  underline,
  strikethrough,
  dimColor,
  inverse,
  ...props
}: InheritedTextProps) => {
  const inherited = useTextStyle();

  const resolvedColor = toInkColor(color);

  const resolvedBackgroundColor = toInkColor(backgroundColor);

  const overrides: InheritedTextStyle = {};

  if (resolvedColor !== undefined) {
    overrides.color = resolvedColor;
  }

  if (resolvedBackgroundColor !== undefined) {
    overrides.backgroundColor = resolvedBackgroundColor;
  }

  if (bold !== undefined) {
    overrides.bold = bold;
  }

  if (italic !== undefined) {
    overrides.italic = italic;
  }

  if (underline !== undefined) {
    overrides.underline = underline;
  }

  if (strikethrough !== undefined) {
    overrides.strikethrough = strikethrough;
  }

  if (dimColor !== undefined) {
    overrides.dimColor = dimColor;
  }

  if (inverse !== undefined) {
    overrides.inverse = inverse;
  }

  const value = useMemoValue<InheritedTextStyle>(
    { ...inherited, ...overrides, inText: true },
    isEqual,
  );

  return (
    <TextStyleProvider value={value}>
      <Text
        {...props}
        backgroundColor={resolvedBackgroundColor}
        bold={bold}
        color={resolvedColor}
        dimColor={dimColor}
        inverse={inverse}
        italic={italic}
        strikethrough={strikethrough}
        underline={underline}
      >
        {isFunction(children) ? children(value) : children}
      </Text>
    </TextStyleProvider>
  );
};
