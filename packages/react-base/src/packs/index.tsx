import { PRESET_MAPPER_PLUGINS } from '@fluxdown/core-plugins/presets/mapper';
import { assert, castArray } from '@fluxdown/utils';
import { forwardRef, memo, useId, useImperativeHandle, useMemo } from 'react';

import type { FluxdownBaseProps, FluxdownRef } from './type';

import { EL, EO } from '../consts';
import { usePlugins } from '../hooks';
import {
  isPropsEqual,
  toBuildConfig,
  toEffectMappers,
  toEffects,
  toSmoothConfig,
  toStreamingConfig,
} from './utils';
import { DocumentContent } from './utils/document-content';
import { CommitDocument, useDocument } from './utils/use-document';

export * from './type';
export { isPropsEqual } from './utils';

export const FluxdownBase = /*#__PURE__*/ memo(
  /*#__PURE__*/ forwardRef<FluxdownRef, FluxdownBaseProps>(function FluxdownBase(
    {
      text: _text,
      build: _build = EO,
      streaming = false,
      patches: _patches = EL,
      plugins: _plugins,
      getProps,
    },
    ref,
  ) {
    const { repairEnding, smooth: _smooth, effect } = toStreamingConfig(streaming);

    const effects = toEffectMappers(toEffects(effect), PRESET_MAPPER_PLUGINS);

    const idPrefix = useId();

    const build = toBuildConfig({ base: _build, repairEnding, idPrefix });
    const smooth = toSmoothConfig(_smooth);
    const plugins = useMemo(() => castArray(_plugins), [_plugins]);

    const remarks = usePlugins(plugins, 'remarks');
    const rehypes = usePlugins(plugins, 'rehypes');
    const repairs = usePlugins(plugins, 'repairs');
    const mappers = usePlugins(plugins, 'mappers');
    const renders = usePlugins(plugins, 'renders');
    const slots = usePlugins(plugins, 'slots');

    const { current, owner, update } = useDocument({
      build,
      patches: _patches,
      text: _text,
      remarks,
      rehypes,
      repairs,
      mappers: [[...mappers, ...effects], { smooth }],
      renders,
      slots,
      getProps,
    });

    useImperativeHandle(ref, () => {
      assert(owner.current, 'Expected the Fluxdown document to be initialized during commit.');

      return owner.current === current ? current.core : owner.current.core;
    }, [current, owner]);

    return (
      <>
        {update && <CommitDocument update={update} />}
        <DocumentContent document={current} />
      </>
    );
  }),
  isPropsEqual,
);
