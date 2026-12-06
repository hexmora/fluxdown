import type { BoxProps, NewlineProps, TextProps } from 'ink';
import type { CSSProperties, ForwardedRef, ReactNode } from 'react';

import { clamp, isFunction } from '@fluxdown/utils';
import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type {
  InkNode,
  InkTerminalScreenProps,
  StyledRun,
  TerminalCellStyle,
  TerminalRow,
  TerminalSize,
  TerminalSpan,
} from './type';

import { isCellStyleEqual, resolveColor } from './chars';
import { DEFAULT_TERMINAL_COLS, MAX_TERMINAL_COLS, MIN_TERMINAL_COLS } from './consts';
import styles from './ink-web.module.scss';
import { renderInkTreeToGrid } from './layout';

type InkElementRecord =
  | { kind: 'box'; props: BoxProps }
  | { kind: 'text'; props: TextProps }
  | { kind: 'spacer' };

interface InkHost {
  setRecord: (element: Element, record: InkElementRecord) => void;

  deleteRecord: (element: Element) => void;

  scheduleRender: () => void;
}

interface InkController {
  registry: WeakMap<Element, InkElementRecord>;

  host: InkHost;

  scheduled: boolean;

  flush: () => void;
}

const InkHostContext = createContext<InkHost | null>(null);

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const createInkController = (): InkController => {
  const registry = new WeakMap<Element, InkElementRecord>();

  const controller: InkController = {
    registry,
    scheduled: false,
    flush: () => {},
    host: {
      setRecord: (element, record) => {
        registry.set(element, record);
      },
      deleteRecord: (element) => {
        registry.delete(element);
      },
      scheduleRender: () => {
        if (controller.scheduled) {
          return;
        }

        controller.scheduled = true;

        queueMicrotask(() => {
          controller.flush();
        });
      },
    },
  };

  return controller;
};

const assignRef = <T,>(ref: ForwardedRef<T> | undefined, value: T | null): void => {
  if (!ref) {
    return;
  }

  if (isFunction(ref)) {
    ref(value);
  } else {
    ref.current = value;
  }
};

const areRowsEqual = (left: TerminalRow[], right: TerminalRow[]): boolean => {
  if (left.length !== right.length) {
    return false;
  }

  for (let rowIndex = 0; rowIndex < left.length; rowIndex += 1) {
    const leftSpans = left[rowIndex].spans;

    const rightSpans = right[rowIndex].spans;

    if (leftSpans.length !== rightSpans.length) {
      return false;
    }

    for (let spanIndex = 0; spanIndex < leftSpans.length; spanIndex += 1) {
      const a = leftSpans[spanIndex];

      const b = rightSpans[spanIndex];

      if (a.text !== b.text || a.cellWidth !== b.cellWidth || !isCellStyleEqual(a.style, b.style)) {
        return false;
      }
    }
  }

  return true;
};

const mergeTextStyle = (base: TerminalCellStyle, props: TextProps): TerminalCellStyle => {
  return {
    fg: props.color !== undefined ? resolveColor(props.color) : base.fg,
    bg: props.backgroundColor !== undefined ? resolveColor(props.backgroundColor) : base.bg,
    bold: props.bold !== undefined ? props.bold : base.bold,
    italic: props.italic !== undefined ? props.italic : base.italic,
    underline: props.underline !== undefined ? props.underline : base.underline,
    strikethrough: props.strikethrough !== undefined ? props.strikethrough : base.strikethrough,
    dim: props.dimColor !== undefined ? props.dimColor : base.dim,
    inverse: props.inverse !== undefined ? props.inverse : base.inverse,
  };
};

const collectTextRuns = (
  element: Element,
  registry: WeakMap<Element, InkElementRecord>,
  inherited: TerminalCellStyle,
): StyledRun[] => {
  const record = registry.get(element);

  const style = record?.kind === 'text' ? mergeTextStyle(inherited, record.props) : inherited;

  const runs: StyledRun[] = [];

  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === 3) {
      const text = child.nodeValue ?? '';

      if (text.length > 0) {
        runs.push({ text, style });
      }

      continue;
    }

    if (child.nodeType === 1) {
      runs.push(...collectTextRuns(child as Element, registry, style));
    }
  }

  return runs;
};

const collectBoxChildren = (
  container: Element,
  registry: WeakMap<Element, InkElementRecord>,
): InkNode[] => {
  const nodes: InkNode[] = [];

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === 3) {
      const text = child.nodeValue ?? '';

      if (text.length > 0) {
        nodes.push({ kind: 'text', runs: [{ text, style: {} }], wrap: 'wrap' });
      }

      continue;
    }

    if (child.nodeType !== 1) {
      continue;
    }

    const element = child as Element;

    const record = registry.get(element);

    if (!record) {
      nodes.push(...collectBoxChildren(element, registry));

      continue;
    }

    if (record.kind === 'spacer') {
      nodes.push({ kind: 'spacer' });

      continue;
    }

    if (record.kind === 'text') {
      nodes.push({
        kind: 'text',
        runs: collectTextRuns(element, registry, {}),
        wrap: record.props.wrap ?? 'wrap',
      });

      continue;
    }

    nodes.push({
      kind: 'box',
      props: record.props,
      children: collectBoxChildren(element, registry),
    });
  }

  return nodes;
};

const buildRootInkNode = (
  container: Element,
  registry: WeakMap<Element, InkElementRecord>,
): InkNode => {
  const children = collectBoxChildren(container, registry);

  if (children.length === 1 && children[0].kind === 'box') {
    return children[0];
  }

  return {
    kind: 'box',
    props: { flexDirection: 'column' },
    children,
  };
};

const getSpanClassName = (span: TerminalSpan): string | undefined => {
  const classes: string[] = [];

  if (span.cellWidth === 1) {
    classes.push(styles.cell1);
  } else if (span.cellWidth === 2) {
    classes.push(styles.cell2);
  }

  if (span.style.bold) {
    classes.push(styles.bold);
  }

  if (span.style.italic) {
    classes.push(styles.italic);
  }

  if (span.style.underline) {
    classes.push(styles.underline);
  }

  if (span.style.strikethrough) {
    classes.push(styles.strikethrough);
  }

  if (span.style.dim) {
    classes.push(styles.dim);
  }

  return classes.length > 0 ? classes.join(' ') : undefined;
};

const getSpanStyle = (span: TerminalSpan): CSSProperties | undefined => {
  const { bg, fg, inverse } = span.style;

  if (!fg && !bg && !inverse) {
    return undefined;
  }

  if (inverse) {
    return {
      color: bg ?? 'var(--ink-bg)',
      backgroundColor: fg ?? 'var(--ink-fg)',
    };
  }

  return {
    color: fg,
    backgroundColor: bg,
  };
};

type InkWebBoxProps = BoxProps & {
  children?: ReactNode;
};

export const Box = /*#__PURE__*/ forwardRef<HTMLSpanElement, InkWebBoxProps>(
  function Box(props, forwardedRef) {
    const host = useContext(InkHostContext);

    const elementRef = useRef<HTMLSpanElement | null>(null);

    const { children, ...boxProps } = props;

    useIsomorphicLayoutEffect(() => {
      const element = elementRef.current;

      if (!host || !element) {
        return;
      }

      host.setRecord(element, { kind: 'box', props: boxProps });

      host.scheduleRender();
    });

    useIsomorphicLayoutEffect(() => {
      const element = elementRef.current;

      if (!host || !element) {
        return;
      }

      return () => {
        host.deleteRecord(element);

        host.scheduleRender();
      };
    }, [host]);

    return (
      <span
        data-ink="box"
        ref={(node) => {
          elementRef.current = node;

          assignRef(forwardedRef, node);
        }}
      >
        {children}
      </span>
    );
  },
);

export const Text = (props: TextProps) => {
  const host = useContext(InkHostContext);

  const elementRef = useRef<HTMLSpanElement | null>(null);

  const { children, ...textProps } = props;

  useIsomorphicLayoutEffect(() => {
    const element = elementRef.current;

    if (!host || !element) {
      return;
    }

    host.setRecord(element, { kind: 'text', props: textProps });

    host.scheduleRender();
  });

  useIsomorphicLayoutEffect(() => {
    const element = elementRef.current;

    if (!host || !element) {
      return;
    }

    return () => {
      host.deleteRecord(element);

      host.scheduleRender();
    };
  }, [host]);

  if (children === undefined || children === null) {
    return null;
  }

  return (
    <span data-ink="text" ref={elementRef}>
      {children}
    </span>
  );
};

export const Newline = ({ count = 1 }: NewlineProps) => {
  return <>{'\n'.repeat(count)}</>;
};

export const Spacer = () => {
  const host = useContext(InkHostContext);

  const elementRef = useRef<HTMLSpanElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const element = elementRef.current;

    if (!host || !element) {
      return;
    }

    host.setRecord(element, { kind: 'spacer' });

    host.scheduleRender();

    return () => {
      host.deleteRecord(element);

      host.scheduleRender();
    };
  }, [host]);

  return <span data-ink="spacer" ref={elementRef} />;
};

export const InkTerminalScreen = ({ children, columns, onResize }: InkTerminalScreenProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sourceRef = useRef<HTMLDivElement | null>(null);

  const rulerRef = useRef<HTMLSpanElement | null>(null);

  const [controller] = useState(createInkController);

  const colsRef = useRef<number>(columns ?? DEFAULT_TERMINAL_COLS);

  const onResizeRef = useRef(onResize);

  const lastSizeRef = useRef<TerminalSize>({ cols: 0, rows: 0 });

  const mountedRef = useRef(true);

  const [rows, setRows] = useState<TerminalRow[]>([]);

  useIsomorphicLayoutEffect(() => {
    onResizeRef.current = onResize;
  }, [onResize]);

  useIsomorphicLayoutEffect(() => {
    mountedRef.current = true;

    controller.flush = () => {
      controller.scheduled = false;

      const source = sourceRef.current;

      if (!mountedRef.current || !source) {
        return;
      }

      const activeCols = colsRef.current;

      const root = buildRootInkNode(source, controller.registry);

      const grid = renderInkTreeToGrid(root, activeCols);

      const nextRows = grid.toRows();

      setRows((previous) => (areRowsEqual(previous, nextRows) ? previous : nextRows));

      const rowCount = nextRows.length;

      if (lastSizeRef.current.cols !== activeCols || lastSizeRef.current.rows !== rowCount) {
        lastSizeRef.current = { cols: activeCols, rows: rowCount };

        onResizeRef.current?.({ cols: activeCols, rows: rowCount });
      }
    };

    return () => {
      mountedRef.current = false;
    };
  }, [controller]);

  useIsomorphicLayoutEffect(() => {
    const container = containerRef.current;

    const ruler = rulerRef.current;

    if (columns !== undefined) {
      colsRef.current = clamp(Math.floor(columns), MIN_TERMINAL_COLS, MAX_TERMINAL_COLS);

      controller.flush();

      return;
    }

    if (!container || !ruler) {
      return;
    }

    const measure = () => {
      const rulerWidth = ruler.getBoundingClientRect().width;

      const availableWidth = container.clientWidth;

      if (rulerWidth <= 0 || availableWidth <= 0) {
        return;
      }

      const charWidth = rulerWidth / 10;

      const nextCols = clamp(
        Math.floor(availableWidth / charWidth),
        MIN_TERMINAL_COLS,
        MAX_TERMINAL_COLS,
      );

      if (nextCols !== colsRef.current) {
        colsRef.current = nextCols;

        controller.flush();
      }
    };

    measure();

    controller.flush();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;

    resizeObserver?.observe(container);

    let cancelled = false;

    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          measure();
        }
      });
    }

    return () => {
      cancelled = true;

      resizeObserver?.disconnect();
    };
  }, [columns, controller]);

  useIsomorphicLayoutEffect(() => {
    const source = sourceRef.current;

    if (!source || typeof MutationObserver === 'undefined') {
      return;
    }

    const observer = new MutationObserver(() => {
      controller.host.scheduleRender();
    });

    observer.observe(source, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
    };
  }, [controller]);

  return (
    <div className={styles.root} ref={containerRef}>
      <span aria-hidden="true" className={styles.ruler} ref={rulerRef}>
        0000000000
      </span>
      <InkHostContext.Provider value={controller.host}>
        <div aria-hidden="true" className={styles.source} hidden ref={sourceRef}>
          {children}
        </div>
      </InkHostContext.Provider>
      <div className={styles.canvas}>
        {rows.map((row) => (
          <div className={styles.row} key={row.y}>
            {row.spans.length === 0
              ? ' '
              : row.spans.map((span) => {
                  const className = getSpanClassName(span);

                  const style = getSpanStyle(span);

                  if (!className && !style) {
                    return <span key={span.col}>{span.text}</span>;
                  }

                  return (
                    <span className={className} key={span.col} style={style}>
                      {span.text}
                    </span>
                  );
                })}
          </div>
        ))}
      </div>
    </div>
  );
};
