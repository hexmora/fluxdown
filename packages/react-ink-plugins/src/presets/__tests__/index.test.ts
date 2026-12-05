import { CjkPlugin } from '@fluxdown/react-base-plugins/plugins/cjk';
import { EmojiPlugin } from '@fluxdown/react-base-plugins/plugins/emoji';
import { describe, expect, it } from 'vitest';

import { CodePlugin } from '../../plugins/code';
import { CodePrismPlugin } from '../../plugins/code-prism';
import { ParagraphPlugin } from '../../plugins/paragraph';
import { TexPlugin } from '../../plugins/tex';
import { TexUnicodePlugin } from '../../plugins/tex-unicode';
import { PRESET_FULL_PLUGINS } from '../full';
import { PRESET_LITE_PLUGINS } from '../lite';

describe('react-ink-plugins presets', () => {
  it('keeps Lite free of syntax highlighting, Unicode math, CJK, and Emoji presets', () => {
    expect(PRESET_LITE_PLUGINS).toContain(ParagraphPlugin);

    expect(PRESET_LITE_PLUGINS).toContain(CodePlugin);

    expect(PRESET_LITE_PLUGINS).toContain(TexPlugin);

    expect(PRESET_LITE_PLUGINS).not.toContain(CodePrismPlugin);

    expect(PRESET_LITE_PLUGINS).not.toContain(TexUnicodePlugin);

    expect(PRESET_LITE_PLUGINS).not.toContain(CjkPlugin);

    expect(PRESET_LITE_PLUGINS).not.toContain(EmojiPlugin);
  });

  it('includes Prism highlighting, Unicode math, CJK, and Emoji in Full', () => {
    expect(PRESET_FULL_PLUGINS).toContain(CodePrismPlugin);

    expect(PRESET_FULL_PLUGINS).toContain(TexUnicodePlugin);

    expect(PRESET_FULL_PLUGINS).toContain(CjkPlugin);

    expect(PRESET_FULL_PLUGINS).toContain(EmojiPlugin);
  });
});
