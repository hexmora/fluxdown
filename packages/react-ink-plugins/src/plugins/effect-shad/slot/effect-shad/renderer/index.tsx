import { Text } from 'ink';

import type { ShadProps } from '../../../../../base';

import { mixHexColor, toInkColor, useAppear, useTextStyle, useTheme } from '../../../../../base';

// Linear progress over time reads as an even gradient across the tail at a steady pace.
export const ShadRenderer = ({ children, duration, start }: ShadProps) => {
  const { tokens } = useTheme();

  const { color: inheritedColor } = useTextStyle();

  const { complete, progress } = useAppear(start, duration);

  if (complete) {
    return <Text>{children}</Text>;
  }

  const targetColor = toInkColor(inheritedColor) ?? tokens.colors.fg;

  const baseColor = toInkColor(tokens.colors.bg) ?? '#161821';

  const color = mixHexColor(baseColor, targetColor, progress);

  return (
    <Text color={color} dimColor={progress < 0.45}>
      {children}
    </Text>
  );
};
