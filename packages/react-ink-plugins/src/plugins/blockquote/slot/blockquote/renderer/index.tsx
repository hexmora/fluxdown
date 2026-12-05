import { last } from '@fluxdown/utils';
import { Box } from 'ink';

import type { BlockquoteProps } from '../../../../../base';

import { isLastChild, toInkColor, useTheme } from '../../../../../base';

export const BlockquoteRenderer = ({ children, current, parents }: BlockquoteProps) => {
  const { tokens } = useTheme();

  const marginBottom =
    last(parents)?.type !== 'root' && isLastChild(current, parents) ? 0 : tokens.spacing.md;

  return (
    <Box
      borderBottom={false}
      borderColor={toInkColor(tokens.colors.borderEmphasis)}
      borderLeft
      borderRight={false}
      borderStyle={tokens.blockquote.borderStyle}
      borderTop={false}
      flexDirection="column"
      marginBottom={marginBottom}
      paddingLeft={tokens.blockquote.paddingLeft}
    >
      {children}
    </Box>
  );
};
