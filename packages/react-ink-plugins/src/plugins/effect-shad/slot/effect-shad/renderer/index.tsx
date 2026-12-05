import { Text } from 'ink';

import type { ShadProps } from '../../../../../base';

import { toInkColor, useTextStyle, useTheme } from '../../../../../base';
import { countNodeChars, renderShadedNode } from './utils';

export const ShadRenderer = ({ active, isActive, leading }: ShadProps) => {
  const { tokens } = useTheme();

  const { color: inheritedColor } = useTextStyle();

  if (!isActive) {
    return (
      <Text>
        {leading}
        {active}
      </Text>
    );
  }

  const total = countNodeChars(active);

  const fg = toInkColor(inheritedColor) ?? tokens.colors.fg;

  const bg = toInkColor(tokens.colors.bg) ?? '#161821';

  const shaded = total > 0 ? renderShadedNode(active, { total, cursor: 0, fg, bg }) : active;

  return (
    <Text>
      {leading}
      {shaded}
    </Text>
  );
};
