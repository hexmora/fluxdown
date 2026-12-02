import type { TexRender } from '../type';

import { TexValidator } from './validator';

export const renderTex: TexRender = (source, mode) => {
  return new TexValidator(source, mode === 'display').validate() ? source : null;
};
