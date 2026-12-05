import type { TexProps } from '../../../../../base';

import { TexRenderer } from '../../../../tex';
import { formatTexToUnicode } from './utils';

export { formatTexToUnicode } from './utils';

export const TexUnicodeRenderer = ({ Raw, tex, ...props }: TexProps) => {
  const formatted = formatTexToUnicode(tex);

  if (Raw) {
    return <Raw {...props} tex={formatted} />;
  }

  return <TexRenderer {...props} Raw={null} tex={formatted} />;
};
