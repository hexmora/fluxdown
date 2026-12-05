import { Text } from 'ink';
import { Fragment } from 'react';

import type { CodeHighlighterProps } from '../../../../../base';
import type { ShikiHighlighter } from './type';

import { useTheme } from '../../../../../base';
import { CodeHighlighterRenderer } from '../../../../code';
import { useShikiHighlighted } from './hooks';

export type CodeShikiRendererProps = CodeHighlighterProps & {
  highlighter?: ShikiHighlighter | null;
};

export const CodeShikiRenderer = ({
  code,
  highlighter,
  language = 'plaintext',
  ...props
}: CodeShikiRendererProps) => {
  const { tokens } = useTheme();

  const lines = useShikiHighlighted({ code, highlighter, language, tokens });

  return (
    <CodeHighlighterRenderer {...props} code={code} language={language}>
      {lines?.map((line, lineIndex) => (
        <Fragment key={lineIndex}>
          {lineIndex > 0 ? '\n' : null}
          {line.map((token) => (
            <Text
              bold={Boolean((token.fontStyle ?? 0) & 2)}
              color={token.color}
              italic={Boolean((token.fontStyle ?? 0) & 1)}
              key={token.offset}
              underline={Boolean((token.fontStyle ?? 0) & 4)}
            >
              {token.content}
            </Text>
          ))}
        </Fragment>
      ))}
    </CodeHighlighterRenderer>
  );
};
