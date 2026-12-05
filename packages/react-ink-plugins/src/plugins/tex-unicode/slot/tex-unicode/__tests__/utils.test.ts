import { describe, expect, it } from 'vitest';

import { formatTexToUnicode } from '../renderer/utils';

describe('formatTexToUnicode', () => {
  it('converts Greek letters, operators, arrows, and relations to Unicode', () => {
    expect(formatTexToUnicode('\\alpha + \\beta \\leq \\gamma')).toBe('α + β ≤ γ');

    expect(formatTexToUnicode('\\forall x \\in \\mathbb{R}, x \\to \\infty')).toBe(
      '∀ x ∈ R, x → ∞',
    );
  });

  it('converts superscripts, subscripts, fractions, and square roots', () => {
    expect(formatTexToUnicode('E = mc^2')).toBe('E = mc²');

    expect(formatTexToUnicode('\\sum_{i=1}^{n} \\frac{1}{i^2} = \\frac{\\pi^2}{6}')).toBe(
      '∑ᵢ₌₁ⁿ 1/i² = π²/6',
    );

    expect(formatTexToUnicode('\\sqrt{x + 1} + \\sqrt[3]{8}')).toBe('√(x + 1) + ³√8');
  });

  it('wraps compound fraction parts and falls back when a glyph has no script form', () => {
    expect(formatTexToUnicode('\\frac{a + b}{c - d}')).toBe('(a + b)/(c - d)');

    expect(formatTexToUnicode('x_{q}')).toBe('x_q');

    expect(formatTexToUnicode('\\text{velocity} = \\frac{d}{t}')).toBe('velocity = d/t');
  });
});
