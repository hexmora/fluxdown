import { has, isUndefined, markStateClosureDescriptor } from '../__internal__';
import { Fragment } from './main';

export type RuntimeProps = Readonly<Record<string, unknown>>;

export type FragmentProps = { readonly children?: unknown };

export const createDescriptorElement = (
  Factory: unknown,
  props: RuntimeProps | FragmentProps,
  key?: unknown,
): unknown => {
  if (Factory === Fragment) {
    throw new TypeError('Descriptor JSX fragments are not supported.');
  }

  const descriptorProps = isUndefined(key) || has(props, 'key') ? props : { ...props, key };

  return markStateClosureDescriptor([Factory, descriptorProps]);
};
