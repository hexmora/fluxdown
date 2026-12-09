import type { PartialBy } from '@fluxdown/utils';

import { isPropsEqual as isBasePropsEqual } from '@fluxdown/react-base';
import { isEqual } from '@fluxdown/utils';
import { shallowEqual } from 'shallow-equal';

import type { FluxdownRawProps } from '../type';

import { EO } from '../../../consts';

type ComparableProps = PartialBy<FluxdownRawProps, 'plugins'>;

export const isPropsEqual = (left: ComparableProps, right: ComparableProps): boolean => {
  if (left === right) {
    return true;
  }

  return (
    left.className === right.className &&
    isBasePropsEqual(left, right) &&
    shallowEqual(left.style ?? EO, right.style ?? EO) &&
    (left.theme === right.theme || isEqual(left.theme ?? 'light', right.theme ?? 'light'))
  );
};
