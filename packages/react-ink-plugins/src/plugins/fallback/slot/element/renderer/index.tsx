import { Box } from 'ink';

import type { ElementProps } from '../../../../../base';

import { BLOCK_TAG_NAMES, InheritedText, toInkColor, useTheme } from '../../../../../base';

const IGNORED_TAGS = ['script', 'style', 'iframe', 'object', 'embed'];

export type InkElementProps = ElementProps & {
  checked?: boolean;
};

export const ElementRenderer = ({ children, tagName, checked }: InkElementProps) => {
  const { tokens } = useTheme();

  if (IGNORED_TAGS.includes(tagName)) {
    return null;
  }

  if (tagName === 'hr') {
    return (
      <Box
        borderBottom
        borderColor={toInkColor(tokens.colors.border)}
        borderLeft={false}
        borderRight={false}
        borderStyle="single"
        borderTop={false}
        marginBottom={tokens.spacing.md}
      />
    );
  }

  if (tagName === 'input') {
    return (
      <InheritedText color={checked ? tokens.colors.accent : tokens.colors.fgMuted}>
        {checked ? '☑' : '☐'}
      </InheritedText>
    );
  }

  if (tagName === 'thead') {
    return (
      <Box
        borderBottom
        borderColor={toInkColor(tokens.colors.border)}
        borderLeft={false}
        borderRight={false}
        borderStyle="single"
        borderTop={false}
        flexDirection="column"
      >
        {children}
      </Box>
    );
  }

  if (tagName === 'tbody' || tagName === 'tfoot') {
    return <Box flexDirection="column">{children}</Box>;
  }

  if (tagName === 'tr') {
    return <Box flexDirection="row">{children}</Box>;
  }

  if (BLOCK_TAG_NAMES.includes(tagName)) {
    return <Box flexDirection="column">{children}</Box>;
  }

  if (tagName === 'code' || tagName === 'kbd') {
    return (
      <InheritedText backgroundColor={tokens.colors.surfaceMuted} color={tokens.colors.accent}>
        {children}
      </InheritedText>
    );
  }

  if (tagName === 'del' || tagName === 's') {
    return (
      <InheritedText dimColor strikethrough>
        {children}
      </InheritedText>
    );
  }

  if (tagName === 'u') {
    return <InheritedText underline>{children}</InheritedText>;
  }

  if (tagName === 'mark') {
    return <InheritedText inverse>{children}</InheritedText>;
  }

  return <InheritedText>{children}</InheritedText>;
};
