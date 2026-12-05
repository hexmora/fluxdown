import { Box } from 'ink';

import type { CodeBlockProps } from '../../../../../base';

import { createTypeOfSlot, toInkColor, useTheme } from '../../../../../base';

const CodeHeader = /*#__PURE__*/ createTypeOfSlot('CodeHeader');

const CodeHighlighter = /*#__PURE__*/ createTypeOfSlot('CodeHighlighter');

export const CodeBlockRenderer = ({
  code,
  language,
  loading,
  meta,
  onCopy,
  showHeader = true,
  suffix,
}: CodeBlockProps) => {
  const { tokens } = useTheme();

  return (
    <Box
      borderColor={toInkColor(loading ? tokens.colors.borderEmphasis : tokens.colors.border)}
      borderStyle={tokens.code.borderStyle}
      flexDirection="column"
      marginBottom={tokens.spacing.md}
    >
      {showHeader ? (
        <CodeHeader code={code} language={language} meta={meta} onCopy={onCopy} />
      ) : null}
      <CodeHighlighter code={code} language={language} meta={meta} suffix={suffix} />
    </Box>
  );
};
