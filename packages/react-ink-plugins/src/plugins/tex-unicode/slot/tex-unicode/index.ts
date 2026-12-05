import type { IPluggableConfig } from '@fluxdown/types';

import { BaseSlotPlugin } from '../../../../base';
import { TexUnicodeRenderer } from './renderer';

export * from './renderer';

declare global {
  interface SlotConfigs {
    'slot-tex': IPluggableConfig<void>;
  }
}

export class TexUnicodeSlotPlugin extends BaseSlotPlugin<'Tex'> {
  static readonly key = 'slot-tex';

  readonly Component = TexUnicodeRenderer;

  readonly type = 'Tex';
}
