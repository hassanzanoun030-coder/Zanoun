import React from 'react';
import { Quotation } from '../types';
import { DocumentTemplate, TemplateElement, TemplateStyle } from '../src/types/documentTemplate';
import { resolveTemplate } from '../src/services/documentTemplate/templateResolver';
import {
  adaptProFormaQuotationToDocumentContext,
  adaptQuotationToDocumentContext
} from '../src/services/documentTemplate/documentDataAdapter';
import type { DocumentItemData } from '../src/services/documentTemplate/documentData';
import { useApp } from '../AppContext';
import { formatDocumentNumber, normalizeDocumentDigits } from './formatDocumentValue';

interface CustomPrintTemplateProps {
  template: DocumentTemplate;
  quotation: Quotation;
  type: 'quotation' | 'invoice';
  isAr: boolean;
}

const pageIndexFor = (element: { properties?: Record<string, unknown> }) => {
  const index = Number(element.properties?.pageIndex ?? 0);
  return Number.isInteger(index) && index >= 0 ? index : 0;
};

const itemColumnLabels = (isAr: boolean): Record<string, string> => ({
  code: isAr ? 'الرمز' : 'Code',
  name: isAr ? 'المنتج' : 'Product',
  description: isAr ? 'التفاصيل' : 'Details',
  quantity: isAr ? 'الكمية' : 'Qty',
  unitPrice: isAr ? 'سعر الوحدة' : 'Unit price',
  discount: isAr ? 'الخصم' : 'Discount',
  tax: isAr ? 'الضريبة' : 'Tax',
  total: isAr ? 'الإجمالي' : 'Total'
});

const getItemCell = (item: DocumentItemData, column: string, currency: string) => {
  const values: Record<string, string | number> = {
    code: item.code,
    name: item.name,
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discount: item.discount,
    tax: item.tax,
    total: item.total
  };
  const value = values[column];
  if (typeof value === 'number') {
    const formatted = formatDocumentNumber(value);
    return column === 'unitPrice' || column === 'total' ? `${formatted} ${normalizeDocumentDigits(currency)}` : formatted;
  }
  return normalizeDocumentDigits(value ?? '');
};

const colorWithOpacity = (color?: string, opacity?: number) => {
  if (!color || color === 'transparent' || opacity === 0) return 'transparent';
  const alpha = Math.max(0, Math.min(100, opacity ?? 100)) / 100;
  const match = /^#([\da-f]{6})$/i.exec(color);
  if (!match || alpha === 1) return color;
  const value = match[1];
  return `rgba(${Number.parseInt(value.slice(0, 2), 16)}, ${Number.parseInt(value.slice(2, 4), 16)}, ${Number.parseInt(value.slice(4, 6), 16)}, ${alpha})`;
};

const tableColumns = (element: Pick<TemplateElement, 'properties'>) => {
  const columns = element.properties?.columns;
  const validColumns = Array.isArray(columns)
    ? columns.filter((column): column is string => typeof column === 'string')
    : [];
  return validColumns.length > 0 ? validColumns : ['name', 'quantity', 'unitPrice', 'tax', 'total'];
};

const normalizedColumnWidths = (element: Pick<TemplateElement, 'properties'>, count: number) => {
  const rawWidths = element.properties?.columnWidths;
  const widths = Array.isArray(rawWidths) && rawWidths.length === count
    ? rawWidths.map((value) => Math.max(1, Number(value) || 1))
    : Array.from({ length: count }, () => 100 / count);
  const total = widths.reduce((sum, width) => sum + width, 0);
  return widths.map((width) => `${width / total * 100}%`);
};

const cellStyle = (style?: TemplateStyle, backgroundColor = 'transparent'): React.CSSProperties => ({
  border: `${style?.borderWidth ?? 0.2}mm ${style?.borderStyle || 'solid'} ${style?.borderColor || '#b5a7a0'}`,
  padding: '1mm',
  fontSize: `${style?.fontSize ?? 9}pt`,
  fontWeight: style?.fontWeight || 600,
  color: style?.color || '#302329',
  backgroundColor,
  textAlign: style?.textAlign === 'left' || style?.textAlign === 'right' ? style.textAlign : 'center',
  verticalAlign: 'middle',
  overflowWrap: 'anywhere'
});

const CustomPrintTemplate: React.FC<CustomPrintTemplateProps> = ({ template, quotation, type, isAr }) => {
  const { settings } = useApp();
  const context = React.useMemo(
    () => type === 'invoice'
      ? adaptProFormaQuotationToDocumentContext(quotation, settings)
      : adaptQuotationToDocumentContext(quotation, settings),
    [isAr, quotation, settings, type]
  );
  const resolved = React.useMemo(
    () => resolveTemplate(template, context, {
      locale: isAr ? 'ar-EG' : 'en-US',
      currency: settings.currency,
      direction: isAr ? 'rtl' : 'ltr'
    }).template,
    [context, isAr, settings.currency, template]
  );
  const items = context.items;
  const pageDescriptors: Array<{
    pageIndex: number;
    page: DocumentTemplate['pages'][number];
    elements: typeof resolved.elements;
    rows: typeof items;
    tableElement?: typeof resolved.elements[number];
    capacity: number;
  }> = [];
  let itemCursor = 0;

  template.pages.forEach((page, pageIndex) => {
    const elements = resolved.elements.filter((element) => pageIndexFor(element) === pageIndex && element.visible !== false);
    const tableElement = elements.find((element) => element.type === 'itemsTable');
    const fontSize = Number(tableElement?.style?.fontSize || 9);
    const headerHeight = Number(tableElement?.properties?.headerHeight || 8);
    const rowHeight = Number(tableElement?.properties?.rowHeight || Math.max(8, fontSize * 0.7));
    const physicalCapacity = tableElement
      ? Math.max(1, Math.floor((tableElement.height - headerHeight) / rowHeight))
      : 0;
    const configuredCapacity = Number(tableElement?.properties?.rowsPerPage);
    const capacity = tableElement
      ? configuredCapacity > 0 ? Math.min(physicalCapacity, configuredCapacity) : physicalCapacity
      : 0;
    const rows = tableElement ? items.slice(itemCursor, itemCursor + capacity) : [];
    if (tableElement) itemCursor += rows.length;
    pageDescriptors.push({ pageIndex, page, elements, rows, tableElement, capacity });
  });

  const overflowPage = [...pageDescriptors].reverse().find((descriptor) => descriptor.tableElement);
  if (overflowPage && itemCursor < items.length) {
    while (itemCursor < items.length) {
      const rows = items.slice(itemCursor, itemCursor + overflowPage.capacity);
      pageDescriptors.push({ ...overflowPage, pageIndex: pageDescriptors.length, rows });
      itemCursor += rows.length;
    }
  }

  const renderElement = (
    element: typeof resolved.elements[number],
    pageNumber: number,
    pageCount: number,
    tableRows: typeof items
  ) => {
    const style: React.CSSProperties = {
      position: 'absolute',
      left: `${element.x}mm`,
      top: `${element.y}mm`,
      width: `${element.width}mm`,
      height: `${element.height}mm`,
      zIndex: element.zIndex ?? 1,
      boxSizing: 'border-box',
      overflow: 'hidden',
      fontFamily: element.style?.fontFamily || settings.fontFamily,
      fontSize: `${element.style?.fontSize ?? 11}pt`,
      fontWeight: element.style?.fontWeight || 700,
      fontStyle: element.style?.fontStyle,
      color: element.style?.color || '#302329',
      backgroundColor: colorWithOpacity(element.style?.backgroundColor, element.style?.backgroundOpacity),
      textAlign: element.style?.textAlign as React.CSSProperties['textAlign'],
      verticalAlign: element.style?.verticalAlign as React.CSSProperties['verticalAlign'],
      direction: element.style?.direction === 'auto' ? undefined : element.style?.direction,
      lineHeight: element.style?.lineHeight,
      border: element.style?.borderStyle === 'none'
        ? 'none'
        : element.style?.borderWidth
          ? `${element.style.borderWidth}mm ${element.style.borderStyle || 'solid'} ${element.style.borderColor || '#b5a7a0'}`
          : undefined,
      borderRadius: element.style?.borderRadius ? `${element.style.borderRadius}mm` : undefined,
      padding: element.style?.paddingTop || element.style?.paddingRight || element.style?.paddingBottom || element.style?.paddingLeft
        ? `${element.style.paddingTop || 0}mm ${element.style.paddingRight || 0}mm ${element.style.paddingBottom || 0}mm ${element.style.paddingLeft || 0}mm`
        : undefined
    };

    if (element.type === 'itemsTable') {
      const columns = tableColumns(element);
      const widths = normalizedColumnWidths(element, columns.length);
      const rowHeight = Math.max(2, Number(element.properties?.rowHeight || 8));
      const headerHeight = Math.max(2, Number(element.properties?.headerHeight || 9));
      const headerColor = String(element.properties?.headerColor || '#e9e1de');
      const headerTextColor = String(element.properties?.headerTextColor || element.style?.color || '#302329');
      const rowColor = String(element.properties?.rowColor || '#ffffff');
      const alternateRowColor = String(element.properties?.alternateRowColor || rowColor);
      const headerOpacity = Number(element.properties?.headerOpacity ?? 100);
      const rowOpacity = Number(element.properties?.rowOpacity ?? 100);
      const alternateRowOpacity = Number(element.properties?.alternateRowOpacity ?? rowOpacity);
      return (
        <div key={element.id} style={style}>
          <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
            <colgroup>{columns.map((column, index) => <col key={column} style={{ width: widths[index] }} />)}</colgroup>
            <thead>
              <tr style={{ height: `${headerHeight}mm` }}>
                {columns.map((column) => (
                  <th key={column} style={{ ...cellStyle(element.style, colorWithOpacity(headerColor, headerOpacity)), color: headerTextColor, height: `${headerHeight}mm` }}>
                    {itemColumnLabels(isAr)[column] || column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map((item, index) => (
                <tr key={`${element.id}-${index}`} style={{ height: `${rowHeight}mm` }}>
                  {columns.map((column) => (
                      <td key={column} style={cellStyle(element.style, colorWithOpacity(index % 2 ? alternateRowColor : rowColor, index % 2 ? alternateRowOpacity : rowOpacity))}>{getItemCell(item, column, settings.currency)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (element.type === 'line') {
      return <div key={element.id} style={{ ...style, height: 0, borderTop: style.border || `0.3mm solid ${element.style?.borderColor || '#5a4b4d'}` }} />;
    }

    const imageValue = element.resolvedBinding?.rawValue;
    if ((element.type === 'image' || element.type === 'logo') && typeof imageValue === 'string' && imageValue.startsWith('data:image/')) {
      return <img key={element.id} src={imageValue} alt="" style={{ ...style, objectFit: 'contain' }} />;
    }

    if (element.type === 'pageNumber') {
      return <div key={element.id} style={style}>{isAr ? `صفحة ${pageNumber} من ${pageCount}` : `Page ${pageNumber} of ${pageCount}`}</div>;
    }

    if (element.type === 'shape') return <div key={element.id} style={style} />;

    const content = normalizeDocumentDigits(element.resolvedBinding?.displayValue || element.resolvedContent || '');
    return <div key={element.id} style={style}>{content}</div>;
  };

  return (
    <div className="custom-print-template" data-app-table-selection-ignore-descendants data-disable-app-table-hover>
      {pageDescriptors.map((descriptor, index) => (
        <div
          key={`${descriptor.page.id}-${index}`}
          className="a4-page custom-template-page"
          dir={isAr ? 'rtl' : 'ltr'}
          style={{
            width: `${descriptor.page.width}mm`,
            minHeight: `${descriptor.page.height}mm`,
            height: `${descriptor.page.height}mm`,
            padding: 0,
            margin: '0 auto 6mm',
            position: 'relative',
            overflow: 'hidden',
            boxSizing: 'border-box',
            flexShrink: 0,
            boxShadow: '0 0 10px rgba(0,0,0,.25)',
            backgroundColor: descriptor.page.background?.startsWith('data:image/') ? '#fff' : descriptor.page.background || '#fff'
          }}
        >
          {descriptor.page.background?.startsWith('data:image/') && (
            <img
              src={descriptor.page.background}
              alt=""
              aria-hidden="true"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill' }}
            />
          )}
          {descriptor.elements.map((element) => renderElement(element, index + 1, pageDescriptors.length, element === descriptor.tableElement ? descriptor.rows : []))}
        </div>
      ))}
    </div>
  );
};

export default CustomPrintTemplate;
