import { isNumber } from '@fluxdown/utils';
import { Box } from 'ink';
import { Fragment } from 'react';

import type { ListProps } from '../../../../../base';

import { InheritedText, isHastElement, useTheme } from '../../../../../base';
import { getListItems, isTaskItem } from './utils';

const BULLETS = ['•', '◦', '▪'];

export const ListRenderer = ({ current, parents, render, type }: ListProps) => {
  const { tokens } = useTheme();

  const items = getListItems(current);

  const start =
    current.type === 'element' && isNumber(current.properties.start) ? current.properties.start : 1;

  const depth = parents.filter((parent) => isHastElement(parent, 'li')).length;

  const bullet = BULLETS[depth % BULLETS.length];

  const markerWidth =
    type === 'ordered' ? Math.max(2, String(start + Math.max(items.length - 1, 0)).length + 1) : 1;

  return (
    <Box flexDirection="column" marginBottom={depth > 0 ? 0 : tokens.spacing.md}>
      {items.map((item, index) => {
        const task = isTaskItem(item);

        const marker = task ? '' : type === 'ordered' ? `${start + index}.` : bullet;

        return (
          <Box flexDirection="row" key={index}>
            {task ? null : (
              <Box flexShrink={0} marginRight={1} width={markerWidth}>
                <InheritedText color={tokens.colors.accent}>{marker}</InheritedText>
              </Box>
            )}
            <Box flexDirection="column" flexGrow={1} flexShrink={1}>
              <Fragment>{render(item)}</Fragment>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};
