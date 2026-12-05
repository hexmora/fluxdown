import { Box } from 'ink';

import type { HeadingProps } from '../../../../../base';
import type { HeadingThemeTokens, ThemeTokens } from '../../../../../typings';

import { InheritedText, toInkColor, useTheme } from '../../../../../base';

const HEADING_KEYS: (keyof ThemeTokens['heading'])[] = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

export const HeadingRenderer = ({ children, level }: HeadingProps) => {
  const { tokens } = useTheme();

  const safeLevel = Number.isInteger(level) && level >= 1 && level <= 6 ? level : 1;

  const heading: HeadingThemeTokens = tokens.heading[HEADING_KEYS[safeLevel - 1]];

  const color =
    safeLevel <= 2
      ? tokens.colors.accent
      : safeLevel >= 5
        ? tokens.colors.fgMuted
        : tokens.colors.fg;

  const text = (
    <InheritedText
      bold={heading.bold}
      color={color}
      dimColor={heading.dimColor}
      underline={heading.underline}
    >
      {heading.prefix}
      {children}
    </InheritedText>
  );

  if (heading.divider) {
    return (
      <Box
        borderBottom
        borderColor={toInkColor(tokens.colors.border)}
        borderLeft={false}
        borderRight={false}
        borderStyle="single"
        borderTop={false}
        flexDirection="column"
        marginBottom={heading.marginBottom}
        marginTop={heading.marginTop}
      >
        {text}
      </Box>
    );
  }

  return (
    <Box flexDirection="column" marginBottom={heading.marginBottom} marginTop={heading.marginTop}>
      {text}
    </Box>
  );
};
