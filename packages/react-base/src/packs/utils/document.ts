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

// React has no render-abort lifecycle hook when an initial mount or hydration is abandoned
// (for example, a sibling suspends before first commit) or after SSR renderToString finishes.
// This FinalizationRegistry provides a non-blocking GC fallback for uncommitted documents.
// Committed documents call `commit()` to unregister immediately and are deterministically
// disposed by `useDeferredUnmount`.
// IMPORTANT: `dispose` must never close over the returned `document` wrapper object so GC can
// reclaim uncommitted documents cleanly.
const uncommittedDocumentRegistry =
  typeof FinalizationRegistry === 'function'
    ? new FinalizationRegistry<() => void>((dispose) => {
        dispose();
      })
    : null;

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

  const inputStates = [
    build,
    patches,
    rehypes,
    remarks,
    renders,
    repairs,
    mappers,
    text,
    getProps,
    slotInputs,
  ] as const;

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

  // Sync contract with `@fluxdown/react-base-plugins` (`SlotProvider` / `useSlots`):
  // Slot plugins are owned centrally here alongside `core` so React 18/19 StrictMode and
  // concurrent renders keep a single slot plugin owner with deterministic teardown.
  // Keep `PluginBuilder<AnySlotPlugin>` + `SlotPluginContext` wiring in sync with
  // `packages/react-base-plugins/src/base/slot/hooks.ts`.
  const slots = render(
    S([
      PluginBuilder<AnySlotPlugin>,
      {
        plugins: slotInputs,
        context: S([identity<SlotPluginContext>, { plugins: slotInputs }]),
      },
    ]),
  );

  let disposed = false;

  const dispose = () => {
    if (disposed) {
      return;
    }

    disposed = true;

    let firstError: unknown;
    let hasError = false;

    const run = (cleanup: () => void) => {
      try {
        cleanup();
      } catch (error) {
        if (!hasError) {
          firstError = error;
          hasError = true;
        }
      }
    };

    run(() => core.destroy());
    run(() => slots.destroy());

    for (const state of inputStates) {
      run(() => state.destroy());
    }

    if (hasError) {
      throw firstError;
    }
  };

  const document = {
    core,
    slots,
    getProps,
    inputStates,
    get closed() {
      return disposed;
    },
    commit() {
      uncommittedDocumentRegistry?.unregister(document);
    },
    update(inputs: DocumentInputs) {
      if (disposed) {
        return;
      }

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
      uncommittedDocumentRegistry?.unregister(document);
      dispose();
    },
  };

  uncommittedDocumentRegistry?.register(document, dispose, document);

  return document;
};

export type DocumentOwner = ReturnType<typeof createDocument>;
