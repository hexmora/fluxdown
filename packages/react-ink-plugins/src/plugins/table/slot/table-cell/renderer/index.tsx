import { Box } from 'ink';

import type { TableCellProps } from '../../../../../base';

import { InheritedText, useTheme } from '../../../../../base';

export const TableCellRenderer = ({ align, children, tagName }: TableCellProps) => {
  const { tokens } = useTheme();

  const justifyContent =
    align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';

  const isHeader = tagName === 'th';

  return (
    <Box
      flexBasis={0}
      flexGrow={1}
      justifyContent={justifyContent}
      paddingX={tokens.table.cellPaddingX}
    >
      <InheritedText bold={isHeader} color={isHeader ? tokens.colors.accent : tokens.colors.fg}>
        {children}
      </InheritedText>
    </Box>
  );
};
