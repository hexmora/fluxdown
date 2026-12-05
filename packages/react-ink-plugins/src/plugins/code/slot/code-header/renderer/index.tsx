import { Box } from 'ink';
import { createElement, isValidElement } from 'react';

import type { CodeHeaderProps } from '../../../../../base';

import { InheritedText, toInkColor, useTheme } from '../../../../../base';

export const CodeHeaderRenderer = ({ actions, language, left }: CodeHeaderProps) => {
  const { tokens } = useTheme();

  const resolvedActions = typeof actions === 'function' ? actions([]) : (actions ?? []);

  return (
    <Box
      borderBottom
      borderColor={toInkColor(tokens.colors.border)}
      borderLeft={false}
      borderRight={false}
      borderStyle="single"
      borderTop={false}
      flexDirection="row"
      justifyContent="space-between"
      paddingX={tokens.code.paddingX}
    >
      <InheritedText bold color={tokens.colors.fgMuted}>
        {left ?? language ?? 'text'}
      </InheritedText>
      {resolvedActions.length > 0 ? (
        <Box flexDirection="row" gap={1}>
          {resolvedActions.map(({ key, target }) => (
            <Box key={key}>
              {typeof target === 'function' ? (
                createElement(target)
              ) : isValidElement(target) ? (
                target
              ) : (
                <InheritedText color={tokens.colors.fgMuted}>{target}</InheritedText>
              )}
            </Box>
          ))}
        </Box>
      ) : null}
    </Box>
  );
};
