import { Text } from 'ink';
import { Fragment } from 'react';

import type { CodeHighlighterProps } from '../../../../../base';

import { useTheme } from '../../../../../base';
import { CodeHighlighterRenderer } from '../../../../code';
import { useHighlighted } from './hooks';
import { getTokenStyle } from './style';

export const CodePrismRenderer = ({
  code,
  language = 'plaintext',
  ...props
}: CodeHighlighterProps) => {
  const { tokens } = useTheme();

  const lines = useHighlighted(code, language);

  return (
    <CodeHighlighterRenderer {...props} code={code} language={language}>
      {lines?.map((line, lineIndex) => (
        <Fragment key={lineIndex}>
          {lineIndex > 0 ? '\n' : null}
          {line.map((token, tokenIndex) => {
            const style = getTokenStyle(token.types, tokens);

            return (
              <Text bold={style.bold} color={style.color} italic={style.italic} key={tokenIndex}>
                {token.content}
              </Text>
            );
          })}
        </Fragment>
      ))}
    </CodeHighlighterRenderer>
  );
};
