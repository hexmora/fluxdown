import { Text } from 'ink';

import type { ScaleProps } from '../../../../../base';

import {
  easeOutCubic,
  mixHexColor,
  toInkColor,
  useAppear,
  useTextStyle,
  useTheme,
} from '../../../../../base';

export const ScaleRenderer = ({ children, duration, start }: ScaleProps) => {
  const { tokens } = useTheme();

  const { color: inheritedColor } = useTextStyle();

  const { complete, progress } = useAppear(start, duration);

  if (complete) {
    return <Text>{children}</Text>;
  }

  const targetColor = toInkColor(inheritedColor) ?? tokens.colors.fg;

  const baseColor = toInkColor(tokens.colors.bg) ?? '#161821';

  const eased = easeOutCubic(progress);

  const accentTint = mixHexColor(targetColor, tokens.colors.accent, 0.35);

  const color =
    eased < 0.6
      ? mixHexColor(baseColor, accentTint, 0.2 + (eased / 0.6) * 0.8)
      : mixHexColor(accentTint, targetColor, (eased - 0.6) / 0.4);

  return (
    <Text color={color} dimColor={eased < 0.35}>
      {children}
    </Text>
  );
};
