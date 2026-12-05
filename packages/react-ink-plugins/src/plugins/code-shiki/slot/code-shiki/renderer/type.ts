import type { ThemedToken } from 'shiki/core';

import type { ThemeTokens } from '../../../../../typings';

export interface ShikiHighlightParams {
  code: string;

  language: string;

  tokens: ThemeTokens;

  signal?: AbortSignal;
}

export interface ShikiHighlighter {
  highlight(params: ShikiHighlightParams): Promise<ThemedToken[][] | null>;

  dispose(): void;
}
