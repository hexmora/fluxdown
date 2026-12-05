import { Fluxdown } from '@fluxdown/react-ink';

import type { ReactInkPreviewProps } from './type';

import styles from './index.module.scss';

export const ReactInkPreview = ({ build, dark, streaming, text }: ReactInkPreviewProps) => {
  return (
    <div className={styles.terminal} data-dark={dark}>
      <div aria-hidden="true" className={styles.chrome}>
        <span className={styles.lights}>
          <span />
          <span />
          <span />
        </span>
        <span className={styles.title}>fluxdown — react-ink</span>
        <span className={styles.badge}>TTY</span>
      </div>
      <div className={styles.screen}>
        <Fluxdown build={build} streaming={streaming} text={text} theme={dark ? 'dark' : 'light'} />
      </div>
    </div>
  );
};
