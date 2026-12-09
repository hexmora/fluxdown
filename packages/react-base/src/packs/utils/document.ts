import type { CoreInputs } from '@fluxdown/core';
import type { AnySlotPlugin, ReactRenderExtraParams } from '@fluxdown/react-base-plugins/base';
import type { IPluginItem } from '@fluxdown/react-base-plugins/typings';
import type { SlotPluginContext } from '@fluxdown/types';
import type { ReactNode } from 'react';
import type { StateValues } from 'stative';

import { Core, isPluggablesEqual, isPluginSetEqual, PluginBuilder } from '@fluxdown/core';
import { identity } from '@fluxdown/utils';
import { shallowEqual } from 'shallow-equal';
import { batch, D, MutableState, render, S } from 'stative';

import type { FluxdownBaseProps } from '../type';

import { ReactRenderer } from '../../modules';
import { isPatchesEqual } from './patches';

type PluginChannels = Pick<IPluginItem, 'rehypes' | 'remarks' | 'renders' | 'repairs' | 'slots'>;

type Inputs = Required<
  Pick<CoreInputs<ReactNode, ReactRenderExtraParams>, 'build' | 'patches' | 'text' | 'mappers'>
>;

export type DocumentInputs = {
  [K in keyof Inputs]: StateValues<[Inputs[K]]>[0];
} & Required<PluginChannels> &
  Pick<FluxdownBaseProps, 'getProps'>;

export const createDocument = (initial: DocumentInputs) => {
  const build = new MutableState({ initial: initial.build, distinctor: shallowEqual });
  const patches = new MutableState({ initial: initial.patches, distinctor: isPatchesEqual });
  const rehypes = new MutableState({ initial: initial.rehypes, distinctor: isPluggablesEqual });
  const remarks = new MutableState({ initial: initial.remarks, distinctor: isPluggablesEqual });
  const renders = new MutableState({ initial: initial.renders, distinctor: isPluggablesEqual });
  const repairs = new MutableState({ initial: initial.repairs, distinctor: isPluggablesEqual });
  const mappers = new MutableState({ initial: initial.mappers, distinctor: isPluginSetEqual });
  const text = MutableState.of(initial.text);
  const getProps = MutableState.of(initial.getProps);
  const slotInputs = new MutableState({ initial: initial.slots, distinctor: isPluggablesEqual });

  const core = render(
    S([
      Core<ReactNode, ReactRenderExtraParams>,
      {
        Renderer: D(ReactRenderer),
        build,
        patches,
        rehypes,
        remarks,
        renders,
        repairs,
        mappers,
        text,
      },
    ]),
  );

  const slots = render(
    S([
      PluginBuilder<AnySlotPlugin>,
      {
        plugins: slotInputs,
        context: S([identity<SlotPluginContext>, { plugins: slotInputs }]),
      },
    ]),
  );

  return {
    core,
    slots,
    getProps,
    update(inputs: DocumentInputs) {
      batch(() => {
        build.next(inputs.build);
        patches.next(inputs.patches);
        rehypes.next(inputs.rehypes);
        remarks.next(inputs.remarks);
        renders.next(inputs.renders);
        repairs.next(inputs.repairs);
        mappers.next(inputs.mappers);
        text.next(inputs.text);
        slotInputs.next(inputs.slots);
        getProps.next(inputs.getProps);
      });
    },
    destroy() {
      try {
        core.destroy();
      } finally {
        slots.destroy();
      }
    },
  };
};
