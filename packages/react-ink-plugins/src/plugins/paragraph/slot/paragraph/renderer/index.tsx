import { last } from '@fluxdown/utils';
import { Box } from 'ink';

import type { ParagraphProps } from '../../../../../base';

import {
  InheritedText,
  isBlockMathOnlyParagraph,
  isHastElement,
  isImageOnlyParagraph,
  isLastChild,
  useTheme,
} from '../../../../../base';

export const ParagraphRenderer = ({ children, current, parents }: ParagraphProps) => {
  const { tokens } = useTheme();

  const marginBottom =
    last(parents)?.type !== 'root' && isLastChild(current, parents)
      ? 0
      : tokens.paragraph.marginBottom;

  if (
    current.type === 'element' &&
    (isImageOnlyParagraph(current) || isBlockMathOnlyParagraph(current))
  ) {
    return (
      <Box
        flexDirection="column"
        marginBottom={marginBottom}
        marginTop={tokens.paragraph.marginTop}
      >
        {children}
      </Box>
    );
  }

  const inBlockquote = parents.some((parent) => isHastElement(parent, 'blockquote'));

  return (
    <Box flexDirection="column" marginBottom={marginBottom} marginTop={tokens.paragraph.marginTop}>
      <InheritedText color={inBlockquote ? tokens.colors.fgMuted : tokens.colors.fg}>
        {children}
      </InheritedText>
    </Box>
  );
};
