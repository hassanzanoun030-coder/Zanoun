import { DocumentTemplate, TemplateElement, TemplateStyle } from '../../types/documentTemplate';

type JsPdfModule = typeof import('jspdf');
type PdfDocument = InstanceType<JsPdfModule['jsPDF']>;
type PdfColor = [number, number, number];

const colorValue = (value: string | undefined, fallback: PdfColor): PdfColor => {
  if (!value || !/^#[\da-f]{3}(?:[\da-f]{3})?(?:[\da-f]{2})?$/i.test(value)) return fallback;
  const hex = value.slice(1);
  const expanded = hex.length === 3
    ? hex.split('').map((part) => `${part}${part}`).join('')
    : hex.slice(0, 6);
  return [
    Number.parseInt(expanded.slice(0, 2), 16),
    Number.parseInt(expanded.slice(2, 4), 16),
    Number.parseInt(expanded.slice(4, 6), 16)
  ];
};

const setDrawColor = (pdf: PdfDocument, style?: TemplateStyle) => {
  const [red, green, blue] = colorValue(style?.borderColor, [148, 163, 184]);
  pdf.setDrawColor(red, green, blue);
  pdf.setLineWidth(Math.max(0.1, style?.borderWidth ?? 0.2));
};

const setFillColor = (
  pdf: PdfDocument,
  GState: JsPdfModule['GState'],
  value: string | undefined,
  opacity = 100,
  fallback: PdfColor = [255, 255, 255]
) => {
  if (value === 'transparent' || opacity <= 0) return false;
  const [red, green, blue] = colorValue(value, fallback);
  pdf.setFillColor(red, green, blue);
  pdf.setGState(new GState({ opacity: Math.max(0, Math.min(100, opacity)) / 100 }));
  return true;
};

const fieldToken = (element: TemplateElement) => element.binding?.field ? `{{${element.binding.field}}}` : element.content || '';

const setFont = (pdf: PdfDocument, element: TemplateElement) => {
  const familyName = element.style?.fontFamily?.toLowerCase() || 'helvetica';
  const family = familyName.includes('courier') ? 'courier' : familyName.includes('times') ? 'times' : 'helvetica';
  const weight = element.style?.fontWeight;
  const bold = typeof weight === 'string' ? weight === 'bold' || Number(weight) >= 600 : Number(weight || 400) >= 600;
  const italic = element.style?.fontStyle === 'italic';
  const fontStyle = bold ? italic ? 'bolditalic' : 'bold' : italic ? 'italic' : 'normal';
  pdf.setFont(family, fontStyle);
};

const drawText = (
  pdf: PdfDocument,
  element: TemplateElement,
  text: string,
  pageHeight: number
) => {
  const fontSize = Math.max(5, Math.min(72, element.style?.fontSize ?? 10));
  const textColor = colorValue(element.style?.color, [30, 41, 59]);
  pdf.setTextColor(...textColor);
  setFont(pdf, element);
  pdf.setFontSize(fontSize);

  const maxLines = Math.max(1, Math.floor(element.height / (fontSize * 0.42)));
  const lines = pdf.splitTextToSize(text.slice(0, 500), Math.max(1, element.width)).slice(0, maxLines);
  const align = element.style?.textAlign === 'center' || element.style?.textAlign === 'right'
    ? element.style.textAlign
    : 'left';
  const textX = align === 'center' ? element.x + element.width / 2 : align === 'right' ? element.x + element.width : element.x;
  const baseline = Math.min(pageHeight, element.y + Math.min(element.height, fontSize * 0.4));
  pdf.text(lines, textX, baseline, {
    align,
    maxWidth: Math.max(1, element.width),
    angle: element.rotation || 0
  });
};

const columnTitle = (column: string) => ({
  code: 'Code',
  name: 'Product',
  description: 'Details',
  quantity: 'Qty',
  unitPrice: 'Unit price',
  discount: 'Discount',
  tax: 'Tax',
  total: 'Total'
}[column] || column);

const drawItemsTable = (pdf: PdfDocument, GState: JsPdfModule['GState'], element: TemplateElement) => {
  const requestedColumns = element.properties?.columns;
  const columns = Array.isArray(requestedColumns) && requestedColumns.length > 0
    ? requestedColumns.filter((column): column is string => typeof column === 'string')
    : ['name', 'quantity', 'unitPrice', 'tax', 'total'];
  if (columns.length === 0) return;

  const rawWidths = element.properties?.columnWidths;
  const widths = Array.isArray(rawWidths) && rawWidths.length === columns.length
    ? rawWidths.map((width) => Math.max(1, Number(width) || 1))
    : Array.from({ length: columns.length }, () => 100 / columns.length);
  const totalWidth = widths.reduce((total, width) => total + width, 0);
  const headerHeight = Math.max(2, Math.min(element.height, Number(element.properties?.headerHeight || 9)));
  const configuredRowHeight = Number(element.properties?.rowHeight);
  const rowCount = Math.max(1, Math.min(50, Number(element.properties?.rowsPerPage || 3)));
  const rowHeight = Math.max(1, Math.min(configuredRowHeight || (element.height - headerHeight) / rowCount, (element.height - headerHeight) / rowCount));
  const [borderRed, borderGreen, borderBlue] = colorValue(element.style?.borderColor, [148, 163, 184]);
  const [headerRed, headerGreen, headerBlue] = colorValue(
    typeof element.properties?.headerColor === 'string' ? element.properties.headerColor : undefined,
    [219, 234, 254]
  );
  const [headerTextRed, headerTextGreen, headerTextBlue] = colorValue(
    typeof element.properties?.headerTextColor === 'string' ? element.properties.headerTextColor : undefined,
    [30, 41, 59]
  );
  const rowColor = typeof element.properties?.rowColor === 'string' ? element.properties.rowColor : '#ffffff';
  const alternateRowColor = typeof element.properties?.alternateRowColor === 'string' ? element.properties.alternateRowColor : rowColor;
  const headerOpacity = Number(element.properties?.headerOpacity ?? 100);
  const rowOpacity = Number(element.properties?.rowOpacity ?? 100);
  const alternateRowOpacity = Number(element.properties?.alternateRowOpacity ?? rowOpacity);
  const direction = element.style?.direction === 'rtl' ? 'rtl' : 'ltr';
  const fontSize = Math.max(5, Math.min(24, element.style?.fontSize ?? 9));

  setFont(pdf, { ...element, style: { ...element.style, fontWeight: 700 } });
  pdf.setFontSize(fontSize);
  pdf.setDrawColor(borderRed, borderGreen, borderBlue);
  pdf.setLineWidth(Math.max(0.1, element.style?.borderWidth ?? 0.2));
  columns.forEach((column, index) => {
    const columnIndex = direction === 'rtl' ? columns.length - 1 - index : index;
    const columnWidth = element.width * widths[columnIndex] / totalWidth;
    const x = element.x + element.width * widths.slice(0, columnIndex).reduce((total, width) => total + width, 0) / totalWidth;
    if (setFillColor(pdf, GState, typeof element.properties?.headerColor === 'string' ? element.properties.headerColor : undefined, headerOpacity, [headerRed, headerGreen, headerBlue])) {
      pdf.rect(x, element.y, columnWidth, headerHeight, 'FD');
    } else {
      pdf.rect(x, element.y, columnWidth, headerHeight, 'D');
    }
    pdf.setGState(new GState({ opacity: 1 }));
    pdf.setTextColor(headerTextRed, headerTextGreen, headerTextBlue);
    pdf.text(columnTitle(column), x + columnWidth / 2, element.y + headerHeight * 0.65, {
      align: 'center',
      maxWidth: Math.max(1, columnWidth - 1)
    });
    for (let row = 0; row < rowCount; row += 1) {
      const rowY = element.y + headerHeight + row * rowHeight;
      if (rowY + rowHeight > element.y + element.height) break;
      const rowBackground = row % 2 ? alternateRowColor : rowColor;
      const rowBackgroundOpacity = row % 2 ? alternateRowOpacity : rowOpacity;
      if (setFillColor(pdf, GState, rowBackground, rowBackgroundOpacity)) pdf.rect(x, rowY, columnWidth, rowHeight, 'FD');
      else pdf.rect(x, rowY, columnWidth, rowHeight, 'D');
      pdf.setGState(new GState({ opacity: 1 }));
    }
  });
};

const drawElement = (pdf: PdfDocument, GState: JsPdfModule['GState'], element: TemplateElement, pageHeight: number, pageNumber: number, pageCount: number) => {
  if (element.visible === false) return;

  if (element.type === 'itemsTable') {
    drawItemsTable(pdf, GState, element);
    return;
  }

  if (element.type === 'line') {
    setDrawColor(pdf, element.style);
    pdf.line(element.x, element.y, element.x + element.width, element.y + element.height);
    return;
  }

  if (element.type === 'shape') {
    setDrawColor(pdf, element.style);
    const hasFill = setFillColor(pdf, GState, element.style?.backgroundColor, element.style?.backgroundOpacity ?? 100, [226, 232, 240]);
    pdf.rect(element.x, element.y, element.width, element.height, hasFill ? 'FD' : 'D');
    pdf.setGState(new GState({ opacity: 1 }));
    return;
  }

  const text = element.type === 'pageNumber'
    ? `Page ${pageNumber} of ${pageCount}`
    : fieldToken(element);
  if (!text && element.type !== 'image' && element.type !== 'logo') return;

  if (element.type === 'image' || element.type === 'logo') {
    setDrawColor(pdf, element.style);
    const hasFill = setFillColor(pdf, GState, element.style?.backgroundColor, element.style?.backgroundOpacity ?? 100, [248, 250, 252]);
    pdf.rect(element.x, element.y, element.width, element.height, hasFill ? 'FD' : 'D');
    pdf.setGState(new GState({ opacity: 1 }));
    drawText(pdf, element, text || '{{company.logo}}', pageHeight);
    return;
  }

  if (element.style?.backgroundColor && element.style.backgroundColor !== 'transparent' && (element.style.backgroundOpacity ?? 100) > 0) {
    setDrawColor(pdf, element.style);
    setFillColor(pdf, GState, element.style.backgroundColor, element.style.backgroundOpacity);
    pdf.rect(element.x, element.y, element.width, element.height, element.style.borderWidth ? 'FD' : 'F');
    pdf.setGState(new GState({ opacity: 1 }));
  } else if (element.style?.borderWidth) {
    setDrawColor(pdf, element.style);
    pdf.rect(element.x, element.y, element.width, element.height);
  }
  drawText(pdf, element, text, pageHeight);
};

export const createDocumentTemplatePdf = async (template: DocumentTemplate): Promise<Blob> => {
  if (template.pages.length === 0 || template.pages.length > 8) throw new Error('TEMPLATE_PAGE_LIMIT');
  const { jsPDF, GState } = await import('jspdf');
  const firstPage = template.pages[0];
  const pdf = new jsPDF({
    orientation: firstPage.orientation === 'landscape' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [firstPage.width, firstPage.height],
    compress: true
  });

  for (let pageIndex = 0; pageIndex < template.pages.length; pageIndex += 1) {
    const page = template.pages[pageIndex];
    if (pageIndex > 0) {
      pdf.addPage(
        [page.width, page.height],
        page.orientation === 'landscape' ? 'landscape' : 'portrait'
      );
    }

    if (page.background?.startsWith('data:image/')) {
      const format = page.background.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      pdf.addImage(page.background, format, 0, 0, page.width, page.height, undefined, 'FAST');
    } else {
      const hasFill = setFillColor(pdf, GState, page.background, 100, [255, 255, 255]);
      if (hasFill) pdf.rect(0, 0, page.width, page.height, 'F');
    }

    template.elements
      .filter((element) => Number(element.properties?.pageIndex ?? 0) === pageIndex)
      .sort((left, right) => (left.zIndex ?? 0) - (right.zIndex ?? 0))
      .forEach((element) => drawElement(pdf, GState, element, page.height, pageIndex + 1, template.pages.length));
  }

  return pdf.output('blob');
};
