import type { Root as HastRoot } from 'hast';

import { countHast, createHastIndexCache, type HastIndexCache } from './base/size';
import { copyHastRange } from './base/slice';
import { IndexedTextContent } from './base/text';

export type HastProjection = {
  readonly root: HastRoot;
  readonly length: number;
  readonly full: HastProjection | null;

  slice(start: number, end: number): HastProjection | null;
};

class IndexedHast implements HastProjection {
  private fullValue: IndexedHast | null | undefined;

  constructor(
    readonly root: HastRoot,
    private readonly text: IndexedTextContent,
    private readonly cache: HastIndexCache,
    private lengthValue?: number,
  ) {}

  get length() {
    return (this.lengthValue ??= countHast(this.root, this.text, this.cache));
  }

  get full(): IndexedHast | null {
    if (this.fullValue === undefined) {
      this.fullValue = this.slice(0, Infinity);

      if (this.fullValue) {
        this.fullValue.fullValue = this.fullValue;
      }
    }

    return this.fullValue;
  }

  slice(start: number, end: number): IndexedHast | null {
    const range = copyHastRange(this.root, start, end, this.text, this.cache);

    return range ? new IndexedHast(range.root, this.text, this.cache, range.length) : null;
  }
}

/**
 * Owns lazy indexes for one immutable HAST revision and its copied slices.
 * The root, returned roots and their descendants must remain immutable.
 * `full` reuses a normalized view; `slice` always copies selected nodes.
 */
export const createHastProjection = (root: HastRoot): HastProjection => {
  return new IndexedHast(root, new IndexedTextContent(), createHastIndexCache());
};
