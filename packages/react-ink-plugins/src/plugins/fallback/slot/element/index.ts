import type { IPluggableConfig } from '@fluxdown/types';

import { BaseSlotPlugin } from '../../../../base';
import { ElementRenderer } from './renderer';

export * from './renderer';

declare global {
  interface SlotConfigs {
    'slot-element': IPluggableConfig<void>;
  }
}

export class ElementSlotPlugin extends BaseSlotPlugin<'Element'> {
  static readonly key = 'slot-element';

  readonly Component = ElementRenderer;

  readonly type = 'Element';
}
