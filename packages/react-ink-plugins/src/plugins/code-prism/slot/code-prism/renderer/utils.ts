import type { hooks, TokenStream } from 'prismjs';

import { castArray, has, isObjectLike, isString, toLower, trim } from '@fluxdown/utils';

import type { CodeToken } from './style';

import './languages';
import Prism from './runtime';

const getGrammar = (language: string) => {
  const grammar = has(Prism.languages, [language]) ? Prism.languages[language] : undefined;

  return isObjectLike(grammar) ? grammar : null;
};

const splitTokens = (tokens: TokenStream): CodeToken[][] => {
  const lines: CodeToken[][] = [[]];

  const append = (stream: TokenStream, types: string[]) => {
    if (isString(stream)) {
      stream.split('\n').forEach((content, index) => {
        if (index > 0) {
          lines.push([]);
        }

        if (content) {
          lines[lines.length - 1].push({ content, types });
        }
      });

      return;
    }

    for (const token of castArray(stream)) {
      if (isString(token)) {
        append(token, types);
      } else {
        append(token.content, [...types, token.type, ...castArray(token.alias ?? [])]);
      }
    }
  };

  append(tokens, []);

  return lines;
};

export const highlightCode = (code: string, language: string): CodeToken[][] | null => {
  const name = toLower(trim(language));

  if (!name || getGrammar(name) === Prism.languages.plaintext) {
    return null;
  }

  const grammar = getGrammar(name);

  if (!grammar) {
    return null;
  }

  const environment: hooks.TokenizeEnvironment = {
    code: code.replace(/\t/g, '  '),
    grammar,
    language: name,
  };

  Prism.hooks.run('before-tokenize', environment);

  environment.tokens = Prism.tokenize(environment.code, environment.grammar);

  Prism.hooks.run('after-tokenize', environment);

  return splitTokens(environment.tokens);
};
