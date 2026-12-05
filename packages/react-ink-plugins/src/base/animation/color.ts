import { clamp } from '@fluxdown/utils';

interface RgbColor {
  red: number;

  green: number;

  blue: number;
}

const parseHexColor = (value: string): RgbColor | null => {
  const hex = value.trim().replace(/^#/, '');

  if (hex.length === 3) {
    const red = Number.parseInt(hex[0] + hex[0], 16);

    const green = Number.parseInt(hex[1] + hex[1], 16);

    const blue = Number.parseInt(hex[2] + hex[2], 16);

    return Number.isNaN(red) || Number.isNaN(green) || Number.isNaN(blue)
      ? null
      : { red, green, blue };
  }

  if (hex.length === 6) {
    const red = Number.parseInt(hex.slice(0, 2), 16);

    const green = Number.parseInt(hex.slice(2, 4), 16);

    const blue = Number.parseInt(hex.slice(4, 6), 16);

    return Number.isNaN(red) || Number.isNaN(green) || Number.isNaN(blue)
      ? null
      : { red, green, blue };
  }

  return null;
};

const toHexChannel = (channel: number): string => {
  return Math.round(clamp(channel, 0, 255))
    .toString(16)
    .padStart(2, '0');
};

export const toInkColor = (color: string | undefined): string | undefined => {
  if (!color || color === 'transparent') {
    return undefined;
  }

  return color;
};

export const mixHexColor = (from: string, to: string, ratio: number): string => {
  const start = parseHexColor(from);

  const end = parseHexColor(to);

  if (!start || !end) {
    return to;
  }

  const t = clamp(ratio, 0, 1);

  const red = start.red + (end.red - start.red) * t;

  const green = start.green + (end.green - start.green) * t;

  const blue = start.blue + (end.blue - start.blue) * t;

  return `#${toHexChannel(red)}${toHexChannel(green)}${toHexChannel(blue)}`;
};
