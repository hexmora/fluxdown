import type { IReactiveState } from 'stative';

import { stubFalse } from '@fluxdown/utils';
import { mapState, ReactiveState } from 'stative';

import type { HastRoot } from '../../../typings';

import { BaseBlockItem } from '../../base';
import { getCommonPrefixLength, getHastProjection, retainHastProjection } from './utils';

export class BlockItem extends BaseBlockItem<HastRoot> {
  private prefixLengthState: IReactiveState<number> | null = null;

  private createRevisionSource() {
    const { source } = this.inputs;

    return this.map(
      this.map(source, (root) => ({
        root,
        sourceText: this.meta.value.sourceText,
      })),
      ({ root, sourceText }, previous): { prefixLength: number } => {
        const previousSource = previous?.[0];

        const replaced = previousSource && !sourceText.startsWith(previousSource.sourceText);

        return {
          prefixLength: replaced ? getCommonPrefixLength(previousSource.root, root) : Infinity,
        };
      },
    );
  }

  get prevPrefixLength() {
    if (this.destroyed && !this.prefixLengthState) {
      // An unopened projection has no previous revision to compare.
      void this.value;

      return (this.prefixLengthState = ReactiveState.of(Infinity));
    }

    // Equal prefix values still identify separate source updates.
    return (this.prefixLengthState ??= this.clearable(
      mapState(this.createRevisionSource(), ({ prefixLength }) => prefixLength, stubFalse),
    ));
  }

  protected slice(value: HastRoot, start: number, end: number): HastRoot {
    const projection = getHastProjection(value);
    const fullRange = start === 0 && end === Infinity;
    const sliced = fullRange ? projection.full : projection.slice(start, end);

    if (sliced) {
      return retainHastProjection(sliced);
    }

    return {
      ...value,
      children: [],
    };
  }

  protected lengthOf(value: HastRoot) {
    return getHastProjection(value).length;
  }
}
