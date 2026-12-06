import type { BoxProps } from 'ink';

import type {
  StyledGrapheme,
  TerminalCell,
  TerminalCellStyle,
  TerminalRow,
  TerminalSpan,
} from './type.ts';

import {
  hasVisibleCellStyle,
  isCellStyleEqual,
  needsFixedCellSpan,
  resolveBorderGlyphs,
  resolveColor,
} from './chars.ts';

export interface DrawBorderParams {
  x: number;

  y: number;

  width: number;

  height: number;

  props: BoxProps;
}

export interface FillRectParams {
  x: number;

  y: number;

  width: number;

  height: number;

  bg: string;
}

const createBlankRow = (cols: number): TerminalCell[] => {
  const row: TerminalCell[] = [];

  for (let col = 0; col < cols; col += 1) {
    row.push({ char: ' ', width: 1, style: {} });
  }

  return row;
};

export class TerminalGrid {
  cols: number;

  private cells: TerminalCell[][];

  constructor(cols: number, rows: number) {
    this.cols = Math.max(1, Math.floor(cols));

    this.cells = [];

    this.ensureRows(rows);
  }

  getRowCount(): number {
    return this.cells.length;
  }

  fillRect(params: FillRectParams): void {
    const { bg, height, width, x, y } = params;

    if (width <= 0 || height <= 0) {
      return;
    }

    this.ensureRows(y + height);

    const startX = Math.max(0, x);

    const endX = Math.min(this.cols, x + width);

    const startY = Math.max(0, y);

    const endY = y + height;

    for (let row = startY; row < endY; row += 1) {
      for (let col = startX; col < endX; col += 1) {
        this.writeGrapheme(col, row, ' ', 1, { bg });
      }
    }
  }

  writeGrapheme(x: number, y: number, char: string, width: 1 | 2, style: TerminalCellStyle): void {
    if (y < 0 || x < 0 || x >= this.cols) {
      return;
    }

    if (width === 2 && x + 1 >= this.cols) {
      return;
    }

    this.ensureRows(y + 1);

    const row = this.cells[y];

    const existing = row[x];

    this.clearOverlappingWideCell(row, x);

    if (width === 2) {
      this.clearOverlappingWideCell(row, x + 1);
    }

    const mergedStyle: TerminalCellStyle =
      style.bg === undefined && existing.style.bg !== undefined
        ? { ...style, bg: existing.style.bg }
        : style;

    row[x] = { char, width, style: mergedStyle };

    if (width === 2) {
      row[x + 1] = { char: '', width: 0, style: mergedStyle };
    }
  }

  writeLine(x: number, y: number, line: StyledGrapheme[], clipRight: number): void {
    let cursor = x;

    const maxCol = Math.min(this.cols, clipRight);

    for (const grapheme of line) {
      if (cursor >= maxCol) {
        break;
      }

      if (grapheme.width === 2 && cursor + 1 >= maxCol) {
        break;
      }

      this.writeGrapheme(cursor, y, grapheme.char, grapheme.width, grapheme.style);

      cursor += grapheme.width;
    }
  }

  drawBorder(params: DrawBorderParams): void {
    const { height, props, width, x, y } = params;

    const glyphs = resolveBorderGlyphs(props.borderStyle);

    if (!glyphs || width <= 0 || height <= 0) {
      return;
    }

    const showTop = props.borderTop !== false;

    const showBottom = props.borderBottom !== false;

    const showLeft = props.borderLeft !== false;

    const showRight = props.borderRight !== false;

    const baseColor = resolveColor(props.borderColor);

    const baseDim = props.borderDimColor;

    const topStyle: TerminalCellStyle = {
      fg: resolveColor(props.borderTopColor) ?? baseColor,
      dim: props.borderTopDimColor ?? baseDim,
    };

    const bottomStyle: TerminalCellStyle = {
      fg: resolveColor(props.borderBottomColor) ?? baseColor,
      dim: props.borderBottomDimColor ?? baseDim,
    };

    const leftStyle: TerminalCellStyle = {
      fg: resolveColor(props.borderLeftColor) ?? baseColor,
      dim: props.borderLeftDimColor ?? baseDim,
    };

    const rightStyle: TerminalCellStyle = {
      fg: resolveColor(props.borderRightColor) ?? baseColor,
      dim: props.borderRightDimColor ?? baseDim,
    };

    const innerStartX = x + (showLeft ? 1 : 0);

    const innerWidth = Math.max(0, width - (showLeft ? 1 : 0) - (showRight ? 1 : 0));

    if (showTop) {
      if (showLeft) {
        this.writeGrapheme(x, y, glyphs.topLeft, 1, topStyle);
      }

      for (let offset = 0; offset < innerWidth; offset += 1) {
        this.writeGrapheme(innerStartX + offset, y, glyphs.top, 1, topStyle);
      }

      if (showRight && width > (showLeft ? 1 : 0)) {
        this.writeGrapheme(x + width - 1, y, glyphs.topRight, 1, topStyle);
      }
    }

    const sideStartY = y + (showTop ? 1 : 0);

    const sideEndY = y + height - (showBottom ? 1 : 0);

    for (let row = sideStartY; row < sideEndY; row += 1) {
      if (showLeft) {
        this.writeGrapheme(x, row, glyphs.left, 1, leftStyle);
      }

      if (showRight) {
        this.writeGrapheme(x + width - 1, row, glyphs.right, 1, rightStyle);
      }
    }

    if (showBottom) {
      const bottomY = y + height - 1;

      if (showLeft) {
        this.writeGrapheme(x, bottomY, glyphs.bottomLeft, 1, bottomStyle);
      }

      for (let offset = 0; offset < innerWidth; offset += 1) {
        this.writeGrapheme(innerStartX + offset, bottomY, glyphs.bottom, 1, bottomStyle);
      }

      if (showRight && width > (showLeft ? 1 : 0)) {
        this.writeGrapheme(x + width - 1, bottomY, glyphs.bottomRight, 1, bottomStyle);
      }
    }
  }

  toRows(): TerminalRow[] {
    let lastVisibleRow = this.cells.length - 1;

    while (lastVisibleRow >= 0 && this.getLastVisibleColumn(this.cells[lastVisibleRow]) < 0) {
      lastVisibleRow -= 1;
    }

    if (lastVisibleRow < 0) {
      return [];
    }

    const rows: TerminalRow[] = [];

    for (let rowIndex = 0; rowIndex <= lastVisibleRow; rowIndex += 1) {
      const rowCells = this.cells[rowIndex];

      const lastCol = this.getLastVisibleColumn(rowCells);

      if (lastCol < 0) {
        rows.push({ y: rowIndex, spans: [] });

        continue;
      }

      const spans: TerminalSpan[] = [];

      for (let col = 0; col <= lastCol; col += 1) {
        const cell = rowCells[col];

        if (cell.width === 0) {
          continue;
        }

        if (needsFixedCellSpan(cell.char, cell.width)) {
          spans.push({ col, text: cell.char, style: cell.style, cellWidth: cell.width });

          continue;
        }

        const prev = spans[spans.length - 1];

        if (prev && prev.cellWidth === undefined && isCellStyleEqual(prev.style, cell.style)) {
          prev.text += cell.char;
        } else {
          spans.push({ col, text: cell.char, style: cell.style });
        }
      }

      rows.push({ y: rowIndex, spans });
    }

    return rows;
  }

  toPlainText(): string {
    return this.toRows()
      .map((row) => row.spans.map((span) => span.text).join(''))
      .join('\n');
  }

  private ensureRows(count: number): void {
    while (this.cells.length < count) {
      this.cells.push(createBlankRow(this.cols));
    }
  }

  private clearOverlappingWideCell(row: TerminalCell[], col: number): void {
    const current = row[col];

    if (current.width === 0 && col > 0 && row[col - 1].width === 2) {
      const bg = row[col - 1].style.bg;

      row[col - 1] = { char: ' ', width: 1, style: bg ? { bg } : {} };

      row[col] = { char: ' ', width: 1, style: bg ? { bg } : {} };

      return;
    }

    if (current.width === 2 && col + 1 < this.cols && row[col + 1].width === 0) {
      const bg = row[col + 1].style.bg;

      row[col + 1] = { char: ' ', width: 1, style: bg ? { bg } : {} };
    }
  }

  private getLastVisibleColumn(row: TerminalCell[]): number {
    for (let col = row.length - 1; col >= 0; col -= 1) {
      const cell = row[col];

      if (cell.width === 0) {
        return col;
      }

      if (cell.char !== ' ' || hasVisibleCellStyle(cell.style)) {
        return col;
      }
    }

    return -1;
  }
}
