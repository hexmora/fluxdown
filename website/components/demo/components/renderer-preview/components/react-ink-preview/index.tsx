import type { Theme } from '@fluxdown/react-ink';

import { Fluxdown } from '@fluxdown/react-ink';
import { useMemo, useState } from 'react';

import type { TerminalSize } from '../../../../../../react-ink/type';
import type { ReactInkPreviewProps } from './type';

import { DEFAULT_TERMINAL_COLS } from '../../../../../../react-ink/consts';
import { InkTerminalScreen } from '../../../../../../react-ink/ink-web';
import styles from './index.module.scss';

const VSCODE_DARK_COLORS = {
  bg: '#181818',
  fg: '#cccccc',
  fgMuted: '#8b949e',
  border: '#3c3c3c',
  borderEmphasis: '#6e7681',
  accent: '#3b8eea',
  accentHover: '#6cb6ff',
  surfaceMuted: '#2a2d2e',
  surfaceSubtle: '#202020',
};

const VSCODE_LIGHT_COLORS = {
  bg: '#ffffff',
  fg: '#333333',
  fgMuted: '#616161',
  border: '#d4d4d4',
  borderEmphasis: '#8c959f',
  accent: '#005fb8',
  accentHover: '#0451a5',
  surfaceMuted: '#eceff2',
  surfaceSubtle: '#f6f8fa',
};

const TerminalShellIcon = () => {
  return (
    <svg
      aria-hidden="true"
      className={styles.shellIcon}
      fill="none"
      height="13"
      viewBox="0 0 16 16"
      width="13"
    >
      <rect
        height="11"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.2"
        width="13"
        x="1.5"
        y="2.5"
      />
      <path
        d="M4.5 6.2L6.8 8.2L4.5 10.2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      <path d="M8.5 10.2H11.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.2" />
    </svg>
  );
};

export const ReactInkPreview = ({ build, dark, streaming, text }: ReactInkPreviewProps) => {
  const [size, setSize] = useState<TerminalSize>({ cols: DEFAULT_TERMINAL_COLS, rows: 0 });

  const theme = useMemo<Theme>(
    () => [
      dark ? 'dark' : 'light',
      {
        tokens: {
          colors: dark ? VSCODE_DARK_COLORS : VSCODE_LIGHT_COLORS,
        },
      },
    ],
    [dark],
  );

  const visibleRows = size.rows > 0 ? size.rows + 2 : 1;

  return (
    <div className={styles.terminal} data-dark={dark}>
      <div aria-hidden="true" className={styles.panelHeader}>
        <div className={styles.tabs}>
          <span className={styles.activeTab}>TERMINAL</span>
        </div>
        <div className={styles.session}>
          <TerminalShellIcon />
          <span className={styles.shellName}>zsh</span>
          <span className={styles.separator} />
          <span className={styles.dimensions}>{`${size.cols}×${visibleRows}`}</span>
        </div>
      </div>
      <div className={styles.screen}>
        <div aria-hidden="true" className={styles.promptRow}>
          <span className={styles.promptDot}>●</span>
          <span className={styles.promptCwd}>~/fluxdown</span>
          <span className={styles.promptArrow}>❯</span>
          <span className={styles.promptCmd}>fluxdown render</span>
          {size.rows === 0 ? <span className={styles.cursor} /> : null}
        </div>
        {size.rows > 0 ? (
          <div aria-hidden="true" className={styles.blankRow}>
            {' '}
          </div>
        ) : null}
        <InkTerminalScreen onResize={setSize}>
          <Fluxdown build={build} streaming={streaming} text={text} theme={theme} />
        </InkTerminalScreen>
      </div>
    </div>
  );
};
