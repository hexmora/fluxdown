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
  const config = useDefaults(_config, { indentedCode: true, setextHeading: true, tex: true });

  const chunker = new LexerChunker();

  const texts = useMap([text, config], ([currentText, currentConfig]) =>
    chunker.chunk(currentText, currentConfig),
  );

  return useMap([texts, patches], mapBlockSections, shallowEqual);
});
