import { PRESET_LITE_PLUGINS } from '@fluxdown/react-ink-plugins/lite';
import { forwardRef, memo } from 'react';

import type { FluxdownRef } from '../raw';
import type { FluxdownLiteProps } from './type';

import { useMergePlugins } from '../../hooks';
import { FluxdownRaw, isPropsEqual } from '../raw';

export type {
  BaseBuildConfig,
  EffectItem,
  FluxdownRawProps,
  FluxdownRef,
  InkBoxStyle,
  PartialThemeConfig,
  PresetKeys,
  SmoothConfig,
  StreamingConfig,
  Theme,
  ThemeConfig,
  ThemeTokens,
} from '../raw';

export * from './type';

export const FluxdownLite = /*#__PURE__*/ memo(
  /*#__PURE__*/ forwardRef<FluxdownRef, FluxdownLiteProps>(function FluxdownLite(
    { plugins, ...props },
    ref,
  ) {
    const merged = useMergePlugins(PRESET_LITE_PLUGINS, plugins);

    return <FluxdownRaw {...props} plugins={merged} ref={ref} />;
  }),
  isPropsEqual,
);
