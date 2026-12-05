import type { StrongProps } from '../../../../../base';

import { InheritedText } from '../../../../../base';

export const StrongRenderer = ({ children }: StrongProps) => {
  return <InheritedText bold>{children}</InheritedText>;
};
