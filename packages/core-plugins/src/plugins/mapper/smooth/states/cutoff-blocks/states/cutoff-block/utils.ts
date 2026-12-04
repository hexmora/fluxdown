import type { IBlockMeta } from '@fluxdown/types';

import { eq, isEqual } from '@fluxdown/utils';

export const isMetaEqual = (value: IBlockMeta, other: IBlockMeta): boolean => {
  return eq(value.blockCount, other.blockCount) && isEqual(value, other);
};
