import { describe, expect, it } from 'vitest';

import { mixHexColor, toInkColor } from '../color';

describe('animation color helpers', () => {
  it('filters empty and transparent values for Ink colors', () => {
    expect(toInkColor(undefined)).toBeUndefined();

    expect(toInkColor('')).toBeUndefined();

    expect(toInkColor('transparent')).toBeUndefined();

    expect(toInkColor('#82b7ff')).toBe('#82b7ff');

    expect(toInkColor('cyan')).toBe('cyan');
  });

  it('interpolates 3-digit and 6-digit hex colors with ratio clamping', () => {
    expect(mixHexColor('#000000', '#ffffff', 0)).toBe('#000000');

    expect(mixHexColor('#000000', '#ffffff', 1)).toBe('#ffffff');

    expect(mixHexColor('#000', '#fff', 0.5)).toBe('#808080');

    expect(mixHexColor('#000000', '#ffffff', -1)).toBe('#000000');

    expect(mixHexColor('#000000', '#ffffff', 2)).toBe('#ffffff');
  });

  it('falls back to the target color when inputs are not valid hex strings', () => {
    expect(mixHexColor('transparent', '#ececf1', 0.5)).toBe('#ececf1');

    expect(mixHexColor('#161821', 'cyan', 0.5)).toBe('cyan');
  });
});
