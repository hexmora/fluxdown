import type { ReactNode } from 'react';

import { Box } from 'ink';

import type { CodeHighlighterProps } from '../../../../../base';

import { InheritedText, useTheme } from '../../../../../base';

export type InkCodeHighlighterProps = CodeHighlighterProps & {
  children?: ReactNode;
};

export const CodeHighlighterRenderer = ({ children, code, suffix }: InkCodeHighlighterProps) => {
  const { tokens } = useTheme();

  return (
    <Box flexDirection="column" paddingX={tokens.code.paddingX} paddingY={tokens.code.paddingY}>
      <InheritedText color={tokens.colors.fg}>
        {children ?? code}
        {suffix}
      </InheritedText>
    </Box>
  );
};
