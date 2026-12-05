import type { HighlighterCore, ThemedToken, ThemeRegistration } from 'shiki/core';

import { has, toLower, trim } from '@fluxdown/utils';
import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import { bundledLanguages } from 'shiki/langs';

import type { ThemeTokens } from '../../../../../typings';
import type { ShikiHighlighter, ShikiHighlightParams } from './type';

const createCodeTheme = ({ colors, syntax }: ThemeTokens): ThemeRegistration => {
  return {
    name: 'fluxdown-ink',
    colors: {
      'editor.foreground': colors.fg,
      'editor.background': colors.surfaceSubtle,
    },
    tokenColors: [
      { scope: ['comment'], settings: { foreground: syntax.comment } },
      { scope: ['keyword', 'storage'], settings: { foreground: syntax.keyword } },
      { scope: ['string'], settings: { foreground: syntax.string } },
      { scope: ['constant.numeric'], settings: { foreground: syntax.number } },
      {
        scope: ['entity.name.function', 'support.function'],
        settings: { foreground: syntax.function },
      },
      { scope: ['variable', 'entity.name.tag'], settings: { foreground: syntax.variable } },
      { scope: ['punctuation'], settings: { foreground: syntax.punctuation } },
      { scope: ['markup.inserted'], settings: { foreground: syntax.inserted } },
      { scope: ['markup.deleted'], settings: { foreground: syntax.deleted } },
    ],
  };
};

export class ShikiHighlighterManager implements ShikiHighlighter {
  private highlighterPromise: Promise<HighlighterCore> | null = null;

  private readonly loadedLanguages = new Map<string, Promise<void>>();

  private disposed = false;

  async highlight({
    code,
    language,
    tokens,
    signal,
  }: ShikiHighlightParams): Promise<ThemedToken[][] | null> {
    const normalizedLanguage = toLower(trim(language));

    if (
      this.disposed ||
      signal?.aborted ||
      !normalizedLanguage ||
      !has(bundledLanguages, [normalizedLanguage])
    ) {
      return null;
    }

    const highlighter = await this.getHighlighter();

    if (this.disposed || signal?.aborted) {
      return null;
    }

    const loader = bundledLanguages[normalizedLanguage as keyof typeof bundledLanguages];

    if (!this.loadedLanguages.has(normalizedLanguage)) {
      this.loadedLanguages.set(
        normalizedLanguage,
        highlighter.loadLanguage(loader).catch((error: unknown) => {
          this.loadedLanguages.delete(normalizedLanguage);

          throw error;
        }),
      );
    }

    await this.loadedLanguages.get(normalizedLanguage);

    if (this.disposed || signal?.aborted) {
      return null;
    }

    return highlighter.codeToTokens(code.replace(/\t/g, '  '), {
      lang: normalizedLanguage,
      theme: createCodeTheme(tokens),
    }).tokens;
  }

  dispose() {
    this.disposed = true;

    const pending = this.highlighterPromise;

    this.highlighterPromise = null;

    this.loadedLanguages.clear();

    if (pending) {
      void pending.then(
        (instance) => instance.dispose(),
        () => undefined,
      );
    }
  }

  private getHighlighter(): Promise<HighlighterCore> {
    if (!this.highlighterPromise) {
      this.highlighterPromise = createHighlighterCore({
        engine: createJavaScriptRegexEngine(),
        langs: [],
        themes: [],
      }).catch((error: unknown) => {
        this.highlighterPromise = null;

        throw error;
      });
    }

    return this.highlighterPromise;
  }
}

export const createShikiHighlighter = (): ShikiHighlighter => {
  return new ShikiHighlighterManager();
};
