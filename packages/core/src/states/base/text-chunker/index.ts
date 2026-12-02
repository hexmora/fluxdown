import { isEmpty } from '@fluxdown/utils';
import { shallowEqual } from 'shallow-equal';
import { once, useDefaults, useMap } from 'stative';

import type { TextChunkerInputs } from './type';

import { mapBlockSections } from './utils';
import { LexerChunker } from './utils/chunker';

export * from './type';

export const TextChunker = /*#__PURE__*/ once(function TextChunker({
  config: _config,
  patches,
  text,
}: TextChunkerInputs) {
  const config = useDefaults(_config, {
    chunk: true,
    indentedCode: true,
    setextHeading: true,
    tex: true,
  });

  let chunker: LexerChunker | null = null;

  const texts = useMap([text, config], ([currentText, currentConfig]) => {
    if (!currentConfig.chunk) {
      chunker = null;

      return isEmpty(currentText) ? [] : [currentText];
    }

    chunker ??= new LexerChunker();

    return chunker.chunk(currentText, currentConfig);
  });

  return useMap([texts, patches], mapBlockSections, shallowEqual);
});
