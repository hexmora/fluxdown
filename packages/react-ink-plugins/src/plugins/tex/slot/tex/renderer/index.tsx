import { Box } from 'ink';

import type { TexProps } from '../../../../../base';

import { InheritedText, toInkColor, useTextStyle, useTheme } from '../../../../../base';

export const TexRenderer = ({ mode, tex }: TexProps) => {
  const { tokens } = useTheme();

  const { inText } = useTextStyle();

  if (mode === 'display' && !inText) {
    return (
      <Box
        borderColor={toInkColor(tokens.colors.border)}
        borderStyle="round"
        justifyContent="center"
        marginBottom={tokens.spacing.md}
        paddingX={2}
      >
        <InheritedText color={tokens.colors.accent}>{tex}</InheritedText>
      </Box>
    );
  }

  return <InheritedText color={tokens.colors.accent}>{tex}</InheritedText>;
};
