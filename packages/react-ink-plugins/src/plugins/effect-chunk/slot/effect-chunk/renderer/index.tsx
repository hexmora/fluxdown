import { Text } from 'ink';

import type { ChunkProps } from '../../../../../base';

import {
  easeOutCubic,
  mixHexColor,
  toInkColor,
  useAppear,
  useTextStyle,
  useTheme,
} from '../../../../../base';

export const ChunkRenderer = ({ children, duration, start }: ChunkProps) => {
  const { tokens } = useTheme();

  const { color: inheritedColor } = useTextStyle();

  const { complete, progress } = useAppear(start, duration);

  if (complete) {
    return <Text>{children}</Text>;
  }

  const targetColor = toInkColor(inheritedColor) ?? tokens.colors.fg;

  const baseColor = toInkColor(tokens.colors.bg) ?? '#161821';

  const eased = easeOutCubic(progress);

  const color = mixHexColor(baseColor, targetColor, 0.15 + eased * 0.85);

  return (
    <Text color={color} dimColor={eased < 0.45}>
      {children}
    </Text>
  );
};
