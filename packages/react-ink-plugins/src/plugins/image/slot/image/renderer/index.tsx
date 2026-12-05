import { last } from '@fluxdown/utils';
import { Box } from 'ink';

import type { ImageProps } from '../../../../../base';

import {
  InheritedText,
  isImageOnlyParagraph,
  toInkColor,
  useTextStyle,
  useTheme,
} from '../../../../../base';

export const ImageRenderer = ({ alt, parents, src, title }: ImageProps) => {
  const { tokens } = useTheme();

  const { inText } = useTextStyle();

  const label = alt?.trim() || title?.trim() || src;

  const parent = last(parents);

  const isBlock = !inText && (!parent || parent.type === 'root' || isImageOnlyParagraph(parent));

  if (!isBlock) {
    return <InheritedText color={tokens.colors.accent}>{`[${label}]`}</InheritedText>;
  }

  return (
    <Box
      borderColor={toInkColor(tokens.colors.border)}
      borderStyle="round"
      flexDirection="column"
      paddingX={1}
    >
      <InheritedText bold color={tokens.colors.accent}>
        {`▣ ${label}`}
      </InheritedText>
      {label !== src ? (
        <InheritedText color={tokens.colors.fgMuted} dimColor>
          {src}
        </InheritedText>
      ) : null}
    </Box>
  );
};
