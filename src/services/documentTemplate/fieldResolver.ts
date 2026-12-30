import { getDocumentTemplateField } from './fieldRegistry';
import { TemplateDataType, TemplateDirection } from '../../types/documentTemplate';
import { DocumentDataContext, DocumentItemData, DocumentScalar, ResolvedField, ResolutionOptions, UnresolvedField } from './documentData';
import { formatFieldValue } from './fieldFormatter';

const arabicPattern = /[\u0600-\u06FF]/;

const directionFor = (value: unknown, options: ResolutionOptions): TemplateDirection => {
  if (options.direction && options.direction !== 'auto') return options.direction;
  return typeof value === 'string' && arabicPattern.test(value) ? 'rtl' : 'ltr';
};

const unresolved = (key: string, reason: UnresolvedField['reason'], type: TemplateDataType = 'text', fallback = ''): ResolvedField => ({
  key,
  rawValue: undefined,
  displayValue: fallback,
  type,
  resolved: false,
  error: { key, reason },
  direction: 'auto',
  repeatable: false
});

const valueForKey = (key: string, context: DocumentDataContext, currentItem?: DocumentItemData): DocumentScalar | DocumentItemData[] | undefined => {
  if (key === 'items') return context.items;
  if (key.startsWith('item.')) {
    if (!currentItem) return undefined;
    return currentItem[key.slice(5) as keyof DocumentItemData] as DocumentScalar;
  }
  if (key.startsWith('company.')) return context.company[key.slice(8) as keyof typeof context.company] as string;
  if (key.startsWith('customer.')) return context.customer[key.slice(9) as keyof typeof context.customer] as string;
  if (key.startsWith('quotation.')) return context.quotation[key.slice(10) as keyof typeof context.quotation] as DocumentScalar;
  if (key.startsWith('invoice.')) return context.invoice[key.slice(8) as keyof typeof context.invoice] as DocumentScalar;
  if (key.startsWith('system.')) return context.system[key.slice(7) as keyof typeof context.system] as DocumentScalar;
  if (key in context.totals) return context.totals[key as keyof typeof context.totals] as DocumentScalar;
  return undefined;
};

export const resolveField = (fieldKey: string, context: DocumentDataContext, options: ResolutionOptions = {}, currentItem?: DocumentItemData): ResolvedField => {
  const key = fieldKey.trim();
  if (['company', 'customer', 'quotation', 'invoice', 'document', 'totals', 'system', 'item'].includes(key)) {
    return unresolved(key, 'UNSUPPORTED_OBJECT');
  }
  const definition = getDocumentTemplateField(key);
  if (!definition) return unresolved(key, 'FIELD_NOT_REGISTERED');
  if (!definition.documentTypes.includes(context.type)) return unresolved(key, 'DOCUMENT_TYPE_NOT_SUPPORTED', definition.type, options.fallback || '');

  const value = valueForKey(key, context, currentItem);
  if (Array.isArray(value)) {
    if (!definition.repeatable) return unresolved(key, 'UNSUPPORTED_ARRAY_CONTEXT', definition.type);
    return { key, rawValue: value, displayValue: '', type: definition.type, resolved: true, direction: 'auto', repeatable: true };
  }
  if (value === null || value === undefined || value === '') {
    const fallback = options.fallback || '';
    return { ...unresolved(key, 'MISSING_VALUE', definition.type, fallback), repeatable: definition.repeatable };
  }
  const displayValue = formatFieldValue(value, definition.type, options.format, {
    locale: options.locale,
    currency: options.currency || context.totals.currency,
    decimalPrecision: options.decimalPrecision,
    dateFormat: options.dateFormat,
    numberFormat: options.numberFormat,
    direction: options.direction
  });
  return {
    key,
    rawValue: value,
    displayValue,
    type: definition.type,
    resolved: true,
    direction: directionFor(value, options),
    repeatable: definition.repeatable
  };
};
