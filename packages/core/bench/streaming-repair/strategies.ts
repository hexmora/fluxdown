/**
 * Reproducible streaming split schedules:
 * - cp1 / cp3 / cp7: fixed 1 / 3 / 7 Unicode code-point increments
 * - cp-random: seeded random 1..13 Unicode code-point increments
 * - utf8-random: seeded random 1..12 UTF-8 byte increments via fatal streaming TextDecoder
 * - utf16-split: seeded 1..7 UTF-16 code-unit increments (intentionally splits surrogate pairs)
 */
import { createRandom, int } from './corpus';

export type StrategyId = 'cp1' | 'cp3' | 'cp7' | 'cp-random' | 'utf8-random' | 'utf16-split';

export const STRATEGIES: StrategyId[] = [
  'cp1',
  'cp3',
  'cp7',
  'cp-random',
  'utf8-random',
  'utf16-split',
];

const byCodePoints = (text: string, step: () => number): string[] => {
  const points = Array.from(text);
  const prefixes: string[] = [];
  let offset = 0;
  let prefix = '';

  while (offset < points.length) {
    const size = step();

    prefix += points.slice(offset, offset + size).join('');
    offset += size;
    prefixes.push(prefix);
  }

  return prefixes;
};

const byUtf8Bytes = (text: string, seed: number): string[] => {
  const random = createRandom(seed);
  const bytes = new TextEncoder().encode(text);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const prefixes: string[] = [];
  let prefix = '';

  for (let offset = 0; offset < bytes.length; ) {
    const end = Math.min(bytes.length, offset + int(random, 1, 12));
    const decoded = decoder.decode(bytes.subarray(offset, end), { stream: end < bytes.length });

    if (decoded) {
      prefix += decoded;
      prefixes.push(prefix);
    }

    offset = end;
  }

  if (prefix !== text) {
    throw new Error('UTF-8 stream failed to round-trip source text');
  }

  return prefixes;
};

const byUtf16Units = (text: string, seed: number): string[] => {
  const random = createRandom(seed);
  const prefixes: string[] = [];

  for (let offset = 0; offset < text.length; ) {
    // Include single-unit cuts so surrogate pairs (e.g. emoji) are split across frames.
    const size = int(random, 1, 5);

    offset = Math.min(text.length, offset + size);
    prefixes.push(text.slice(0, offset));
  }

  return prefixes;
};

export const splitPrefixes = (text: string, strategy: StrategyId, seed: number): string[] => {
  switch (strategy) {
    case 'cp1':
      return byCodePoints(text, () => 1);
    case 'cp3':
      return byCodePoints(text, () => 3);
    case 'cp7':
      return byCodePoints(text, () => 7);
    case 'cp-random': {
      const random = createRandom(seed);

      return byCodePoints(text, () => int(random, 1, 13));
    }
    case 'utf8-random':
      return byUtf8Bytes(text, seed);
    case 'utf16-split':
      return byUtf16Units(text, seed);
  }
};

/** Stable FNV-1a 32-bit string hash for per-document / per-strategy seeds. */
export const hashString = (value: string): number => {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return hash >>> 0;
};
