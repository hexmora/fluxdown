import { isEqual, pick } from '@fluxdown/utils';
import { memoReturns } from 'stative';

import type { TextChunkerConfig } from '../../../base';
import type { ChunkerConfigInputs } from './type';

export * from './type';

export const ChunkerConfig = /*#__PURE__*/ memoReturns(function ChunkerConfig({
  config,
}: ChunkerConfigInputs): TextChunkerConfig {
  return pick(config, ['chunk', 'indentedCode', 'setextHeading', 'tex']);
}, isEqual);
