import { FluxdownBase } from '@fluxdown/react-base';
import { getReactProps } from '@fluxdown/react-plugins/base';
import cn from 'classnames';
import { forwardRef, memo, useInsertionEffect, useMemo, useRef } from 'react';
import { shallowEqual } from 'shallow-equal';

import type { FluxdownRawProps, FluxdownRef } from './type';

import { ROOT_CLASS_NAME } from '../../consts';
import styles from '../../styles/index.module.scss';
import { useThemeStyles } from '../../theme';
import { isPropsEqual } from './utils';

export * from '../../types';
export * from './type';
export { isPropsEqual } from './utils';

const useStableStyle = (style: FluxdownRawProps['style']): FluxdownRawProps['style'] => {
  const styleRef = useRef(style);

  const nextStyle = shallowEqual(style, styleRef.current) ? styleRef.current : style;

  useInsertionEffect(() => {
    styleRef.current = nextStyle;
  }, [nextStyle]);

  return nextStyle;
};

export const FluxdownRaw = /*#__PURE__*/ memo(
  /*#__PURE__*/ forwardRef<FluxdownRef, FluxdownRawProps>(function FluxdownRaw(
    { className, style, theme = 'light', plugins, ...props },
    ref,
  ) {
    const themeStyles = useThemeStyles(theme);

    const stableStyle = useStableStyle(style);

    const mergedStyle = useMemo(
      () => (stableStyle ? { ...themeStyles, ...stableStyle } : themeStyles),
      [stableStyle, themeStyles],
    );

    return (
      <div className={cn(styles.root, ROOT_CLASS_NAME, className)} style={mergedStyle}>
        <FluxdownBase {...props} getProps={getReactProps} plugins={plugins} ref={ref} />
      </div>
    );
  }),
  isPropsEqual,
);
