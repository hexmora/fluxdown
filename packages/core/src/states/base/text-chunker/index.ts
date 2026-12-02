import { isEqual } from '@fluxdown/utils';
import { once, useDefaults, useMap } from 'stative';

import type { IBlockSection, TextChunkerInputs } from './type';

import { chunkPatchesByTexts, isSectionEqual } from './utils';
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

  return useMap(
    [texts, patches],
    ([currentTexts, currentPatches], previous): IBlockSection[] => {
      const patchGroups =
        currentPatches.length > 0 ? chunkPatchesByTexts(currentPatches, currentTexts) : null;

      return currentTexts.map((sectionText, index) => {
        const section = { text: sectionText, patches: patchGroups?.[index] ?? [] };

        const previousSection = previous?.[1][index];

        if (previousSection && isSectionEqual(previousSection, section)) {
          return previousSection;
        }

        return section;
      });
    },
    isEqual,
  );
});
