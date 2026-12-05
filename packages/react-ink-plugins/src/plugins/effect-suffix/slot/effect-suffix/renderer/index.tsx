import { Text } from 'ink';
import { useEffect, useState } from 'react';

import type { SuffixProps } from '../../../../../base';

import { mixHexColor, toInkColor, useTheme } from '../../../../../base';

const BLINK_INTERVAL_MS = 500;

export const SuffixRenderer = ({ children, type }: SuffixProps) => {
  const { tokens } = useTheme();

  const [lit, setLit] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => {
      setLit((current) => !current);
    }, BLINK_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, []);

  const baseColor = toInkColor(tokens.colors.bg) ?? '#161821';

  const activeColor = tokens.colors.accent;

  const color = lit ? activeColor : mixHexColor(baseColor, activeColor, 0.25);

  const marker = children ?? (type === 'dot' ? ' ●' : '▌');

  return (
    <Text aria-hidden color={color} dimColor={!lit}>
      {marker}
    </Text>
  );
};
