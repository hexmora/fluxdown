import type { ReactNode } from 'react';

import { render, renderToString } from 'ink';
import { EventEmitter } from 'node:events';

// eslint-disable-next-line no-control-regex -- Strip ANSI CSI escape sequences for plain-text assertions.
const ANSI_PATTERN = /\u001B\[[0-?]*[ -/]*[@-~]/g;

export const stripAnsi = (value: string): string => {
  return value.replace(ANSI_PATTERN, '');
};

export interface InkTestStdout extends EventEmitter {
  columns: number;

  rows: number;

  isTTY: boolean;

  frames: string[];

  write(chunk: string, encodingOrCallback?: string | (() => void), callback?: () => void): boolean;

  lastFrame(): string;
}

const createStdout = (columns = 80, rows = 24): InkTestStdout => {
  const emitter = new EventEmitter();

  const frames: string[] = [];

  return Object.assign(emitter, {
    columns,
    rows,
    isTTY: true,
    frames,
    write(chunk: string, encodingOrCallback?: string | (() => void), callback?: () => void) {
      if (chunk.length > 0) {
        frames.push(chunk);
      }

      const done = typeof encodingOrCallback === 'function' ? encodingOrCallback : callback;

      if (typeof done === 'function') {
        done();
      }

      return true;
    },
    lastFrame() {
      return frames.at(-1) ?? '';
    },
  });
};

export const renderInkToString = (node: ReactNode, columns = 80): string => {
  return renderToString(node, { columns });
};

export const renderInk = (node: ReactNode, columns = 80) => {
  const stdout = createStdout(columns);

  const instance = render(node, {
    stdout: stdout as unknown as NodeJS.WritableStream,
    debug: true,
    exitOnCtrlC: false,
    patchConsole: false,
  });

  return {
    stdout,
    rerender: instance.rerender,
    unmount: instance.unmount,
    cleanup: instance.cleanup,
    waitUntilRenderFlush: instance.waitUntilRenderFlush,
    lastFrame: () => stdout.lastFrame(),
    lastPlainFrame: () => stripAnsi(stdout.lastFrame()),
  };
};
