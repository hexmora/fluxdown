import type { ThemedToken } from 'shiki/core';

import { useEffect, useRef, useState } from 'react';

import type { ThemeTokens } from '../../../../../typings';
import type { ShikiHighlighter } from './type';

interface HighlightedCode {
  code: string;

  language: string;

  lines: ThemedToken[][];
}

export interface UseShikiHighlightedParams {
  code: string;

  language: string;

  tokens: ThemeTokens;

  highlighter?: ShikiHighlighter | null;
}

export const useShikiHighlighted = ({
  code,
  language,
  tokens,
  highlighter: externalHighlighter,
}: UseShikiHighlightedParams): ThemedToken[][] | null => {
  const [highlighted, setHighlighted] = useState<HighlightedCode | null>(null);

  const localHighlighterRef = useRef<ShikiHighlighter | null>(null);

  useEffect(() => {
    return () => {
      localHighlighterRef.current?.dispose();

      localHighlighterRef.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function highlight() {
      try {
        let activeHighlighter = externalHighlighter ?? localHighlighterRef.current;

        if (!activeHighlighter) {
          const { createShikiHighlighter } = await import('./utils');

          if (controller.signal.aborted) {
            return;
          }

          activeHighlighter = createShikiHighlighter();

          localHighlighterRef.current = activeHighlighter;
        }

        const lines = await activeHighlighter.highlight({
          code,
          language,
          tokens,
          signal: controller.signal,
        });

        if (!controller.signal.aborted && lines) {
          setHighlighted({ code, language, lines });
        }
      } catch {
        // Keep the source readable when an optional language chunk cannot load.
      }
    }

    void highlight();

    return () => {
      controller.abort();
    };
  }, [code, externalHighlighter, language, tokens]);

  return highlighted?.code === code && highlighted.language === language ? highlighted.lines : null;
};
