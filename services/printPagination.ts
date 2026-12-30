export interface PrintPageOptions {
  orientation: 'portrait' | 'landscape';
  paperSize?: 'A3' | 'A4' | 'A5' | 'Letter' | 'Legal' | 'Tabloid';
  margins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  firstPageExtraHeight?: number;
}

const MM_PER_CHARACTER_AT_9PT = 1.35;
const ROW_VERTICAL_PADDING_MM = 4;
const LINE_HEIGHT_MM = 4;
const HEADER_FOOTER_MM = 70;
const PAPER_SIZES_MM = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
  Tabloid: [279.4, 431.8],
} as const;

export const getPrintPageDimensions = (
  paperSize: NonNullable<PrintPageOptions['paperSize']> = 'A4',
  orientation: PrintPageOptions['orientation'] = 'portrait'
) => {
  const [width, height] = PAPER_SIZES_MM[paperSize];
  return orientation === 'portrait' ? { width, height } : { width: height, height: width };
};

const splitTextAtWordBoundary = (text: string, maxCharacters: number): string[] => {
  const parts: string[] = [];
  let remaining = text;

  while (remaining.length > maxCharacters) {
    let splitAt = remaining.lastIndexOf(' ', maxCharacters);
    if (splitAt < Math.floor(maxCharacters * 0.75)) splitAt = maxCharacters;
    parts.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt);
  }

  if (remaining || parts.length === 0) parts.push(remaining);
  return parts;
};

export const paginateTableRows = (
  rows: unknown[][],
  columnCount: number,
  options: PrintPageOptions
): unknown[][][] => {
  if (rows.length === 0) return [[]];

  const { width: pageWidth, height: pageHeight } = getPrintPageDimensions(options.paperSize, options.orientation);
  const printableWidth = Math.max(40, pageWidth - options.margins.left - options.margins.right);
  const printableHeight = Math.max(
    40,
    pageHeight - options.margins.top - options.margins.bottom - HEADER_FOOTER_MM
  );
  const firstPageCapacity = Math.max(
    1,
    Math.floor((printableHeight - (options.firstPageExtraHeight || 0)) / LINE_HEIGHT_MM)
  );
  const safeColumnCount = Math.max(1, columnCount);
  const charactersPerLine = Math.max(
    8,
    Math.floor(printableWidth / safeColumnCount / MM_PER_CHARACTER_AT_9PT)
  );
  const rowCapacity = Math.max(1, Math.floor(printableHeight / LINE_HEIGHT_MM));
  const maxLinesPerRow = Math.max(1, Math.min(rowCapacity, firstPageCapacity) - 1);
  const maxCharactersPerCell = charactersPerLine * maxLinesPerRow;
  const preparedRows = rows.flatMap((row) => {
    const rowLines = Math.max(
      1,
      ...row.map((cell) => Math.ceil(Math.max(1, String(cell ?? '').length) / charactersPerLine))
    );
    if (rowLines <= maxLinesPerRow) return [row];

    const cellParts = row.map((cell) => splitTextAtWordBoundary(String(cell ?? ''), maxCharactersPerCell));
    const fragments = Math.max(...cellParts.map((parts) => parts.length));
    return Array.from({ length: fragments }, (_, fragmentIndex) =>
      cellParts.map((parts) => parts.length === 1 ? parts[0] : parts[fragmentIndex] || '')
    );
  });
  const pages: unknown[][][] = [];
  let currentPage: unknown[][] = [];
  let usedLines = 0;
  let currentPageCapacity = firstPageCapacity;

  preparedRows.forEach((row) => {
    const rowLines = Math.max(
      1,
      ...row.map((cell) => {
        const cellText = String(cell ?? '');
        return Math.ceil(Math.max(1, cellText.length) / charactersPerLine);
      })
    );
    const boundedRowLines = rowLines + Math.ceil(ROW_VERTICAL_PADDING_MM / LINE_HEIGHT_MM);

    if (currentPage.length > 0 && usedLines + boundedRowLines > currentPageCapacity) {
      pages.push(currentPage);
      currentPage = [];
      usedLines = 0;
      currentPageCapacity = rowCapacity;
    }

    currentPage.push(row);
    usedLines += boundedRowLines;
  });

  if (currentPage.length > 0) pages.push(currentPage);
  return pages;
};
