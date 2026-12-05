import { Box } from 'ink';

import type { TableProps } from '../../../../../base';

import { toInkColor, useTheme } from '../../../../../base';

export const TableRenderer = ({ children }: TableProps) => {
  const { tokens } = useTheme();

  return (
    <Box
      borderColor={toInkColor(tokens.colors.border)}
      borderStyle={tokens.table.borderStyle}
      flexDirection="column"
      marginBottom={tokens.spacing.md}
    >
      {children}
    </Box>
  );
};
