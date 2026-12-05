import type { FluxdownBaseProps } from '@fluxdown/react-base';
import type { IPluginItem } from '@fluxdown/react-base-plugins/typings';
import type { Theme } from '@fluxdown/react-ink-plugins/typings';
import type { BoxProps } from 'ink';

export type {
  PartialThemeConfig,
  PresetKeys,
  Theme,
  ThemeConfig,
  ThemeTokens,
} from '@fluxdown/react-ink-plugins/typings';
export type {
  BaseBuildConfig,
  EffectItem,
  FluxdownRef,
  SmoothConfig,
  StreamingConfig,
} from '@fluxdown/react-base';

export type InkBoxStyle = Omit<BoxProps, 'children'>;

export interface FluxdownRawProps extends Omit<FluxdownBaseProps, 'getProps' | 'plugins'> {
  /**
   * Layout and border props applied to the rendered Ink Box container.
   */
  style?: InkBoxStyle;

  /**
   * Preset theme, deep partial overrides of dark, or a preset/overrides tuple.
   * @default 'dark'
   */
  theme?: Theme;

  /**
   * One plugin pack or an ordered list extending the compiler and React renderer.
   */
  plugins: IPluginItem | IPluginItem[];
}
