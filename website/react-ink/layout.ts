import type { BoxProps } from 'ink';

import type { InkBoxNode, InkNode, InkTextNode, StyledGrapheme } from './type.ts';

import {
  createGraphemeSegmenter,
  measureGraphemeLine,
  resolveBorderGlyphs,
  resolveColor,
  runsToHardLines,
  wrapStyledLines,
} from './chars.ts';
import { TerminalGrid } from './grid.ts';

interface BoxMetrics {
  mt: number;

  mb: number;

  ml: number;

  mr: number;

  pt: number;

  pb: number;

  pl: number;

  pr: number;

  bt: number;

  bb: number;

  bl: number;

  br: number;

  horizontalChrome: number;

  verticalChrome: number;

  rowGap: number;

  colGap: number;
}

interface PositionedChild {
  x: number;

  y: number;

  node: LayoutNode;
}

interface LayoutBoxNode {
  kind: 'box';

  props: BoxProps;

  metrics: BoxMetrics;

  width: number;

  height: number;

  children: PositionedChild[];
}

interface LayoutTextNode {
  kind: 'text';

  lines: StyledGrapheme[][];

  width: number;

  height: number;
}

interface LayoutSpacerNode {
  kind: 'spacer';

  width: number;

  height: number;
}

type LayoutNode = LayoutBoxNode | LayoutTextNode | LayoutSpacerNode;

interface LayoutContext {
  segmenter: Intl.Segmenter | null;
}

const clampInt = (value: number, lower: number, upper: number): number => {
  return Math.min(Math.max(value, lower), upper);
};

const toNonNegativeInt = (value: number | undefined): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.floor(value));
};

const resolveLength = (value: number | string | undefined, basis: number): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }

  if (typeof value === 'string' && value.endsWith('%')) {
    const percent = Number.parseFloat(value);

    if (Number.isFinite(percent)) {
      return Math.max(0, Math.floor((basis * percent) / 100));
    }
  }

  return undefined;
};

const getBoxMetrics = (props: BoxProps): BoxMetrics => {
  const hasBorder = resolveBorderGlyphs(props.borderStyle) !== undefined;

  const bt = hasBorder && props.borderTop !== false ? 1 : 0;

  const bb = hasBorder && props.borderBottom !== false ? 1 : 0;

  const bl = hasBorder && props.borderLeft !== false ? 1 : 0;

  const br = hasBorder && props.borderRight !== false ? 1 : 0;

  const mt = toNonNegativeInt(props.marginTop ?? props.marginY ?? props.margin);

  const mb = toNonNegativeInt(props.marginBottom ?? props.marginY ?? props.margin);

  const ml = toNonNegativeInt(props.marginLeft ?? props.marginX ?? props.margin);

  const mr = toNonNegativeInt(props.marginRight ?? props.marginX ?? props.margin);

  const pt = toNonNegativeInt(props.paddingTop ?? props.paddingY ?? props.padding);

  const pb = toNonNegativeInt(props.paddingBottom ?? props.paddingY ?? props.padding);

  const pl = toNonNegativeInt(props.paddingLeft ?? props.paddingX ?? props.padding);

  const pr = toNonNegativeInt(props.paddingRight ?? props.paddingX ?? props.padding);

  const rowGap = toNonNegativeInt(props.rowGap ?? props.gap);

  const colGap = toNonNegativeInt(props.columnGap ?? props.gap);

  return {
    mt,
    mb,
    ml,
    mr,
    pt,
    pb,
    pl,
    pr,
    bt,
    bb,
    bl,
    br,
    horizontalChrome: bl + br + pl + pr,
    verticalChrome: bt + bb + pt + pb,
    rowGap,
    colGap,
  };
};

const getMargins = (node: InkNode): { mt: number; mb: number; ml: number; mr: number } => {
  if (node.kind !== 'box') {
    return { mt: 0, mb: 0, ml: 0, mr: 0 };
  }

  const metrics = getBoxMetrics(node.props);

  return { mt: metrics.mt, mb: metrics.mb, ml: metrics.ml, mr: metrics.mr };
};

const getFlexGrow = (node: InkNode): number => {
  if (node.kind === 'spacer') {
    return 1;
  }

  if (node.kind !== 'box') {
    return 0;
  }

  return typeof node.props.flexGrow === 'number' && node.props.flexGrow > 0
    ? node.props.flexGrow
    : 0;
};

const getFlexShrink = (node: InkNode): number => {
  if (node.kind === 'spacer') {
    return 1;
  }

  if (node.kind === 'text') {
    return 1;
  }

  return typeof node.props.flexShrink === 'number' ? Math.max(0, node.props.flexShrink) : 1;
};

const getAlignSelf = (node: InkNode, parentAlign: BoxProps['alignItems']): string => {
  if (node.kind === 'box' && node.props.alignSelf && node.props.alignSelf !== 'auto') {
    return node.props.alignSelf;
  }

  return parentAlign ?? 'stretch';
};

const reverseNodes = (nodes: InkNode[]): InkNode[] => {
  const result: InkNode[] = [];

  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    result.push(nodes[index]);
  }

  return result;
};

const isVisibleNode = (node: InkNode): boolean => {
  return !(node.kind === 'box' && node.props.display === 'none');
};

const distributeInteger = (total: number, weights: number[]): number[] => {
  const result = weights.map(() => 0);

  if (total <= 0) {
    return result;
  }

  const sumWeights = weights.reduce((sum, weight) => sum + weight, 0);

  if (sumWeights <= 0) {
    return result;
  }

  const remainders: { index: number; fraction: number }[] = [];

  let allocated = 0;

  for (let index = 0; index < weights.length; index += 1) {
    const exact = (total * weights[index]) / sumWeights;

    const whole = Math.floor(exact);

    result[index] = whole;

    allocated += whole;

    remainders.push({ index, fraction: exact - whole });
  }

  let leftover = total - allocated;

  remainders.sort((left, right) => right.fraction - left.fraction || left.index - right.index);

  for (let index = 0; index < remainders.length && leftover > 0; index += 1) {
    if (weights[remainders[index].index] <= 0) {
      continue;
    }

    result[remainders[index].index] += 1;

    leftover -= 1;
  }

  return result;
};

const shrinkIntegerWidths = (
  widths: number[],
  minWidths: number[],
  shrinkFactors: number[],
  overflow: number,
): number[] => {
  const next = [...widths];

  let remaining = overflow;

  while (remaining > 0) {
    const weights = next.map((width, index) => {
      if (shrinkFactors[index] <= 0 || width <= minWidths[index]) {
        return 0;
      }

      return shrinkFactors[index] * Math.max(1, width);
    });

    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

    if (totalWeight <= 0) {
      break;
    }

    const reductions = distributeInteger(remaining, weights);

    let reducedThisPass = 0;

    for (let index = 0; index < next.length; index += 1) {
      if (reductions[index] <= 0) {
        continue;
      }

      const maxReduction = Math.max(0, next[index] - minWidths[index]);

      const applied = Math.min(maxReduction, reductions[index]);

      next[index] -= applied;

      reducedThisPass += applied;
    }

    if (reducedThisPass <= 0) {
      break;
    }

    remaining -= reducedThisPass;
  }

  return next;
};

const computeJustifyPositions = (
  sizes: number[],
  marginsBefore: number[],
  marginsAfter: number[],
  containerSize: number,
  baseGap: number,
  justify: BoxProps['justifyContent'],
): number[] => {
  const count = sizes.length;

  if (count === 0) {
    return [];
  }

  let occupied = baseGap * Math.max(0, count - 1);

  for (let index = 0; index < count; index += 1) {
    occupied += marginsBefore[index] + sizes[index] + marginsAfter[index];
  }

  const freeSpace = Math.max(0, containerSize - occupied);

  let leading = 0;

  let extraGaps = sizes.map(() => 0);

  if (justify === 'flex-end') {
    leading = freeSpace;
  } else if (justify === 'center') {
    leading = Math.floor(freeSpace / 2);
  } else if (justify === 'space-between' && count > 1) {
    extraGaps = distributeInteger(
      freeSpace,
      sizes.map((_, index) => (index < count - 1 ? 1 : 0)),
    );
  } else if (justify === 'space-around' && count > 0) {
    const perItem = Math.floor(freeSpace / count);

    leading = Math.floor(perItem / 2);

    const remaining = Math.max(0, freeSpace - leading * 2);

    if (count > 1) {
      extraGaps = distributeInteger(
        remaining,
        sizes.map((_, index) => (index < count - 1 ? 1 : 0)),
      );
    }
  } else if (justify === 'space-evenly' && count > 0) {
    const slots = distributeInteger(
      freeSpace,
      Array.from({ length: count + 1 }, () => 1),
    );

    leading = slots[0];

    extraGaps = sizes.map((_, index) => (index < count - 1 ? slots[index + 1] : 0));
  }

  const positions: number[] = [];

  let cursor = leading;

  for (let index = 0; index < count; index += 1) {
    cursor += marginsBefore[index];

    positions.push(cursor);

    cursor += sizes[index] + marginsAfter[index];

    if (index < count - 1) {
      cursor += baseGap + extraGaps[index];
    }
  }

  return positions;
};

const measureNaturalWidth = (
  node: InkNode,
  availableWidth: number,
  context: LayoutContext,
): number => {
  if (node.kind === 'spacer') {
    return 0;
  }

  if (node.kind === 'text') {
    const hardLines = runsToHardLines(node.runs, context.segmenter);

    let widest = 0;

    for (const line of hardLines) {
      widest = Math.max(widest, measureGraphemeLine(line));
    }

    return widest;
  }

  if (node.props.display === 'none') {
    return 0;
  }

  const metrics = getBoxMetrics(node.props);

  const explicitWidth = resolveLength(node.props.width, availableWidth);

  if (explicitWidth !== undefined) {
    return Math.max(metrics.horizontalChrome, explicitWidth);
  }

  const children = node.children.filter(isVisibleNode);

  const isColumn =
    node.props.flexDirection === 'column' || node.props.flexDirection === 'column-reverse';

  const innerAvailable = Math.max(0, availableWidth - metrics.horizontalChrome);

  let contentWidth = 0;

  if (isColumn) {
    for (const child of children) {
      const margins = getMargins(child);

      const childWidth = measureNaturalWidth(
        child,
        Math.max(0, innerAvailable - margins.ml - margins.mr),
        context,
      );

      contentWidth = Math.max(contentWidth, margins.ml + childWidth + margins.mr);
    }
  } else {
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index];

      const margins = getMargins(child);

      const childWidth = measureNaturalWidth(child, innerAvailable, context);

      contentWidth += margins.ml + childWidth + margins.mr;

      if (index > 0) {
        contentWidth += metrics.colGap;
      }
    }
  }

  let total = contentWidth + metrics.horizontalChrome;

  const minWidth = resolveLength(node.props.minWidth, availableWidth);

  const maxWidth = resolveLength(node.props.maxWidth, availableWidth);

  if (minWidth !== undefined) {
    total = Math.max(total, minWidth);
  }

  if (maxWidth !== undefined) {
    total = Math.min(total, maxWidth);
  }

  return Math.max(metrics.horizontalChrome, total);
};

const layoutTextNode = (
  node: InkTextNode,
  availableWidth: number,
  context: LayoutContext,
): LayoutTextNode => {
  const hardLines = runsToHardLines(node.runs, context.segmenter);

  const isEmpty = hardLines.length === 1 && hardLines[0].length === 0;

  if (isEmpty) {
    return { kind: 'text', lines: [], width: 0, height: 0 };
  }

  const lines = wrapStyledLines(hardLines, Math.max(0, availableWidth), node.wrap);

  let widest = 0;

  for (const line of lines) {
    widest = Math.max(widest, measureGraphemeLine(line));
  }

  return {
    kind: 'text',
    lines,
    width: widest,
    height: lines.length,
  };
};

const layoutColumnChildren = (
  box: InkBoxNode,
  metrics: BoxMetrics,
  innerWidth: number,
  explicitInnerHeight: number | undefined,
  context: LayoutContext,
): { children: PositionedChild[]; contentWidth: number; contentHeight: number } => {
  const visible = box.children.filter(isVisibleNode);

  const ordered = box.props.flexDirection === 'column-reverse' ? reverseNodes(visible) : visible;

  const laidOut: {
    child: InkNode;
    layout: LayoutNode;
    margins: { mt: number; mb: number; ml: number; mr: number };
    align: string;
  }[] = [];

  for (const child of ordered) {
    const margins = getMargins(child);

    const childAvailable = Math.max(0, innerWidth - margins.ml - margins.mr);

    const align = getAlignSelf(child, box.props.alignItems);

    const stretchChild =
      child.kind === 'box' && align === 'stretch' && child.props.width === undefined;

    const layout = layoutNode(
      child,
      childAvailable,
      stretchChild ? childAvailable : undefined,
      context,
    );

    laidOut.push({ child, layout, margins, align });
  }

  if (explicitInnerHeight !== undefined && laidOut.length > 0) {
    let usedHeight = metrics.rowGap * Math.max(0, laidOut.length - 1);

    for (const entry of laidOut) {
      usedHeight += entry.margins.mt + entry.layout.height + entry.margins.mb;
    }

    const freeHeight = Math.max(0, explicitInnerHeight - usedHeight);

    const growWeights = laidOut.map((entry) => getFlexGrow(entry.child));

    if (freeHeight > 0 && growWeights.some((weight) => weight > 0)) {
      const additions = distributeInteger(freeHeight, growWeights);

      for (let index = 0; index < laidOut.length; index += 1) {
        if (additions[index] > 0) {
          laidOut[index].layout.height += additions[index];
        }
      }
    }
  }

  let contentWidth = 0;

  let naturalHeight = metrics.rowGap * Math.max(0, laidOut.length - 1);

  for (const entry of laidOut) {
    contentWidth = Math.max(contentWidth, entry.margins.ml + entry.layout.width + entry.margins.mr);

    naturalHeight += entry.margins.mt + entry.layout.height + entry.margins.mb;
  }

  const finalInnerHeight = explicitInnerHeight !== undefined ? explicitInnerHeight : naturalHeight;

  const yPositions = computeJustifyPositions(
    laidOut.map((entry) => entry.layout.height),
    laidOut.map((entry) => entry.margins.mt),
    laidOut.map((entry) => entry.margins.mb),
    finalInnerHeight,
    metrics.rowGap,
    box.props.justifyContent,
  );

  const positioned: PositionedChild[] = [];

  for (let index = 0; index < laidOut.length; index += 1) {
    const entry = laidOut[index];

    const availableX = Math.max(0, innerWidth - entry.margins.ml - entry.margins.mr);

    let x = entry.margins.ml;

    if (entry.align === 'center') {
      x = entry.margins.ml + Math.floor(Math.max(0, availableX - entry.layout.width) / 2);
    } else if (entry.align === 'flex-end') {
      x = entry.margins.ml + Math.max(0, availableX - entry.layout.width);
    }

    positioned.push({ x, y: yPositions[index], node: entry.layout });
  }

  return { children: positioned, contentWidth, contentHeight: finalInnerHeight };
};

const layoutRowChildren = (
  box: InkBoxNode,
  metrics: BoxMetrics,
  innerWidth: number,
  explicitInnerHeight: number | undefined,
  context: LayoutContext,
): { children: PositionedChild[]; contentWidth: number; contentHeight: number } => {
  const visible = box.children.filter(isVisibleNode);

  const ordered = box.props.flexDirection === 'row-reverse' ? reverseNodes(visible) : visible;

  if (ordered.length === 0) {
    return { children: [], contentWidth: 0, contentHeight: explicitInnerHeight ?? 0 };
  }

  const totalGaps = metrics.colGap * Math.max(0, ordered.length - 1);

  const marginsList = ordered.map(getMargins);

  const totalMargins = marginsList.reduce((sum, margin) => sum + margin.ml + margin.mr, 0);

  const usableWidth = Math.max(0, innerWidth - totalGaps - totalMargins);

  const baseWidths = ordered.map((child) => {
    if (child.kind === 'spacer') {
      return 0;
    }

    if (child.kind === 'box') {
      const basis = resolveLength(child.props.flexBasis, innerWidth);

      if (basis !== undefined) {
        return basis;
      }

      const explicit = resolveLength(child.props.width, innerWidth);

      if (explicit !== undefined) {
        return explicit;
      }
    }

    return measureNaturalWidth(child, usableWidth, context);
  });

  const minWidths = ordered.map((child) => {
    if (child.kind !== 'box') {
      return 0;
    }

    const childMetrics = getBoxMetrics(child.props);

    const minWidth = resolveLength(child.props.minWidth, innerWidth);

    return Math.max(childMetrics.horizontalChrome, minWidth ?? 0);
  });

  const totalBase = baseWidths.reduce((sum, width) => sum + width, 0);

  const growWeights = ordered.map(getFlexGrow);

  const shrinkWeights = ordered.map(getFlexShrink);

  let allocatedWidths = [...baseWidths];

  let shrunk = false;

  if (totalBase < usableWidth) {
    const remaining = usableWidth - totalBase;

    if (growWeights.some((weight) => weight > 0)) {
      const additions = distributeInteger(remaining, growWeights);

      allocatedWidths = allocatedWidths.map((width, index) => width + additions[index]);
    }
  } else if (totalBase > usableWidth) {
    shrunk = true;

    allocatedWidths = shrinkIntegerWidths(
      allocatedWidths,
      minWidths,
      shrinkWeights,
      totalBase - usableWidth,
    );
  }

  const layouts: LayoutNode[] = ordered.map((child, index) => {
    const assignedWidth = Math.max(0, allocatedWidths[index]);

    if (child.kind === 'spacer') {
      return { kind: 'spacer', width: assignedWidth, height: 0 };
    }

    if (child.kind === 'text') {
      return layoutTextNode(child, assignedWidth, context);
    }

    const forceBoxWidth =
      growWeights[index] > 0 ||
      child.props.width !== undefined ||
      child.props.flexBasis !== undefined ||
      (shrunk && assignedWidth < baseWidths[index]);

    return layoutNode(child, assignedWidth, forceBoxWidth ? assignedWidth : undefined, context);
  });

  let maxChildHeight = 0;

  for (let index = 0; index < layouts.length; index += 1) {
    const margin = marginsList[index];

    maxChildHeight = Math.max(maxChildHeight, margin.mt + layouts[index].height + margin.mb);
  }

  const finalInnerHeight = explicitInnerHeight !== undefined ? explicitInnerHeight : maxChildHeight;

  for (let index = 0; index < layouts.length; index += 1) {
    const child = ordered[index];

    const layout = layouts[index];

    const align = getAlignSelf(child, box.props.alignItems);

    const availableHeight = Math.max(
      0,
      finalInnerHeight - marginsList[index].mt - marginsList[index].mb,
    );

    if (
      child.kind === 'box' &&
      align === 'stretch' &&
      child.props.height === undefined &&
      layout.height < availableHeight
    ) {
      layout.height = availableHeight;
    }
  }

  const xPositions = computeJustifyPositions(
    layouts.map((layout) => layout.width),
    marginsList.map((margin) => margin.ml),
    marginsList.map((margin) => margin.mr),
    innerWidth,
    metrics.colGap,
    box.props.justifyContent,
  );

  const positioned: PositionedChild[] = [];

  let contentWidth = totalGaps;

  for (let index = 0; index < layouts.length; index += 1) {
    const child = ordered[index];

    const layout = layouts[index];

    const margin = marginsList[index];

    const align = getAlignSelf(child, box.props.alignItems);

    const availableHeight = Math.max(0, finalInnerHeight - margin.mt - margin.mb);

    let y = margin.mt;

    if (align === 'center') {
      y = margin.mt + Math.floor(Math.max(0, availableHeight - layout.height) / 2);
    } else if (align === 'flex-end') {
      y = margin.mt + Math.max(0, availableHeight - layout.height);
    }

    positioned.push({ x: xPositions[index], y, node: layout });

    contentWidth += margin.ml + layout.width + margin.mr;
  }

  return { children: positioned, contentWidth, contentHeight: finalInnerHeight };
};

const layoutNode = (
  node: InkNode,
  availableWidth: number,
  forcedWidth: number | undefined,
  context: LayoutContext,
): LayoutNode => {
  if (node.kind === 'spacer') {
    return { kind: 'spacer', width: forcedWidth ?? 0, height: 0 };
  }

  if (node.kind === 'text') {
    return layoutTextNode(node, forcedWidth ?? availableWidth, context);
  }

  const metrics = getBoxMetrics(node.props);

  const explicitWidth = resolveLength(node.props.width, availableWidth);

  const minWidth = resolveLength(node.props.minWidth, availableWidth);

  const maxWidth = resolveLength(node.props.maxWidth, availableWidth);

  let targetWidth = explicitWidth ?? forcedWidth;

  if (targetWidth === undefined) {
    const natural = measureNaturalWidth(node, availableWidth, context);

    targetWidth = Math.min(natural, availableWidth);
  }

  if (minWidth !== undefined) {
    targetWidth = Math.max(targetWidth, minWidth);
  }

  if (maxWidth !== undefined) {
    targetWidth = Math.min(targetWidth, maxWidth);
  }

  targetWidth = Math.max(metrics.horizontalChrome, targetWidth);

  const innerWidth = Math.max(0, targetWidth - metrics.horizontalChrome);

  const explicitHeight = resolveLength(node.props.height, 0);

  const minHeight = resolveLength(node.props.minHeight, 0);

  const maxHeight = resolveLength(node.props.maxHeight, 0);

  const explicitInnerHeight =
    explicitHeight !== undefined ? Math.max(0, explicitHeight - metrics.verticalChrome) : undefined;

  const isColumn =
    node.props.flexDirection === 'column' || node.props.flexDirection === 'column-reverse';

  const result = isColumn
    ? layoutColumnChildren(node, metrics, innerWidth, explicitInnerHeight, context)
    : layoutRowChildren(node, metrics, innerWidth, explicitInnerHeight, context);

  let finalWidth = targetWidth;

  if (explicitWidth === undefined && forcedWidth === undefined) {
    finalWidth = result.contentWidth + metrics.horizontalChrome;

    if (minWidth !== undefined) {
      finalWidth = Math.max(finalWidth, minWidth);
    }

    if (maxWidth !== undefined) {
      finalWidth = Math.min(finalWidth, maxWidth);
    }

    finalWidth = clampInt(
      finalWidth,
      metrics.horizontalChrome,
      Math.max(metrics.horizontalChrome, availableWidth),
    );
  }

  let finalHeight =
    explicitHeight !== undefined ? explicitHeight : result.contentHeight + metrics.verticalChrome;

  if (minHeight !== undefined) {
    finalHeight = Math.max(finalHeight, minHeight);
  }

  if (maxHeight !== undefined) {
    finalHeight = Math.min(finalHeight, maxHeight);
  }

  finalHeight = Math.max(metrics.verticalChrome, finalHeight);

  return {
    kind: 'box',
    props: node.props,
    metrics,
    width: finalWidth,
    height: finalHeight,
    children: result.children,
  };
};

const paintLayoutNode = (
  node: LayoutNode,
  originX: number,
  originY: number,
  clipRight: number,
  grid: TerminalGrid,
): void => {
  if (node.kind === 'spacer') {
    return;
  }

  if (node.kind === 'text') {
    for (let lineIndex = 0; lineIndex < node.lines.length; lineIndex += 1) {
      grid.writeLine(originX, originY + lineIndex, node.lines[lineIndex], clipRight);
    }

    return;
  }

  const { metrics, props } = node;

  const bg = resolveColor(props.backgroundColor);

  if (bg) {
    grid.fillRect({
      x: originX + metrics.bl,
      y: originY + metrics.bt,
      width: Math.max(0, node.width - metrics.bl - metrics.br),
      height: Math.max(0, node.height - metrics.bt - metrics.bb),
      bg,
    });
  }

  if (props.borderStyle) {
    grid.drawBorder({
      x: originX,
      y: originY,
      width: node.width,
      height: node.height,
      props,
    });
  }

  const contentX = originX + metrics.bl + metrics.pl;

  const contentY = originY + metrics.bt + metrics.pt;

  const innerClipRight = Math.min(clipRight, originX + node.width - metrics.br);

  for (const child of node.children) {
    paintLayoutNode(child.node, contentX + child.x, contentY + child.y, innerClipRight, grid);
  }
};

export const renderInkTreeToGrid = (root: InkNode, columns: number): TerminalGrid => {
  const safeCols = Math.max(1, Math.floor(columns));

  const context: LayoutContext = {
    segmenter: createGraphemeSegmenter(),
  };

  const laidOut = layoutNode(root, safeCols, safeCols, context);

  const grid = new TerminalGrid(safeCols, laidOut.height);

  paintLayoutNode(laidOut, 0, 0, safeCols, grid);

  return grid;
};
