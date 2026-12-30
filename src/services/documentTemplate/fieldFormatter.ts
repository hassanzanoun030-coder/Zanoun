import { TemplateDataType, TemplateDirection } from '../../types/documentTemplate';
import { DocumentScalar } from './documentData';

export interface FieldFormatOptions {
  locale?: string;
  currency?: string;
  decimalPrecision?: number;
  dateFormat?: string;
  numberFormat?: string;
  direction?: TemplateDirection;
}

const isDateLike = (value: DocumentScalar): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && value.includes('-');

const formatNumber = (value: number, options: FieldFormatOptions): string => {
  const precision = options.decimalPrecision ?? 2;
  return new Intl.NumberFormat(options.locale || 'en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
    useGrouping: true
  }).format(value);
};

export const formatFieldValue = (value: DocumentScalar, type: TemplateDataType, format?: string, options: FieldFormatOptions = {}): string => {
  if (value === null || value === undefined) return '';
  if (format === 'raw') return String(value);

  switch (type) {
    case 'number':
      return typeof value === 'number' ? formatNumber(value, options) : String(value);
    case 'currency': {
      const number = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(number)) return '';
      const formatted = formatNumber(number, options);
      return options.currency ? `${formatted} ${options.currency}` : formatted;
    }
    case 'date': {
      const date = new Date(String(value));
      if (Number.isNaN(date.getTime())) return String(value);
      if (options.dateFormat === 'iso') return date.toISOString().slice(0, 10);
      if (options.dateFormat === 'dd/MM/yyyy') return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
      return new Intl.DateTimeFormat(options.locale || 'en-GB').format(date);
    }
    case 'boolean':
      return value ? 'true' : 'false';
    default:
      return isDateLike(value) && type === 'text' ? String(value) : String(value);
  }
};
