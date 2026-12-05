import { FluxdownBase } from '@fluxdown/react-base';
import { getInkProps, ThemeProvider, useThemeConfig } from '@fluxdown/react-ink-plugins/base';
import { Box } from 'ink';
import { forwardRef, memo } from 'react';

import type { FluxdownRawProps, FluxdownRef } from './type';

import { isPropsEqual } from './utils';

export * from './type';
export { isPropsEqual } from './utils';

export const FluxdownRaw = /*#__PURE__*/ memo(
  /*#__PURE__*/ forwardRef<FluxdownRef, FluxdownRawProps>(function FluxdownRaw(
    { style, theme = 'dark', plugins, ...props },
    ref,
  ) {
    const config = useThemeConfig(theme);

    return (
      <ThemeProvider value={config}>
        <Box flexDirection="column" {...style}>
          <FluxdownBase {...props} getProps={getInkProps} plugins={plugins} ref={ref} />
        </Box>
      </ThemeProvider>
    );
  }),
  isPropsEqual,
);
