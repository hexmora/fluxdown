import { useEffect, useState } from 'react';

import type { CodeToken } from './style';

interface HighlightedCode {
  code: string;

  language: string;

  lines: CodeToken[][];
}

export const useHighlighted = (code: string, language: string): CodeToken[][] | null => {
  const [highlighted, setHighlighted] = useState<HighlightedCode | null>(null);

  useEffect(() => {
    let active = true;

    async function highlight() {
      try {
        const { highlightCode } = await import('./utils');

        if (!active) {
          return;
        }

        const lines = highlightCode(code, language);

        if (active && lines) {
          setHighlighted({ code, language, lines });
        }
      } catch {
        // Keep the source readable when Prism highlighting is unavailable.
      }
    }

    void highlight();

    return () => {
      active = false;
    };
  }, [code, language]);

  return highlighted?.code === code && highlighted.language === language ? highlighted.lines : null;
};
