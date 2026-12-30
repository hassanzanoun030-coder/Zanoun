import { ActiveDocumentType, PageDefinition, TemplateBinding, TemplateDataType, TemplateDirection, TemplateSettings, TemplateStyle } from '../../types/documentTemplate';

export type DocumentScalar = string | number | boolean | null;

export interface CompanyDocumentData {
  name: string;
  logo: string | null;
  address: string;
  phone: string;
  email: string;
  website: string;
  taxNumber: string;
  commercialRegistration: string;
}

export interface CustomerDocumentData {
  name: string;
  phone: string;
  email: string;
  address: string;
  taxNumber: string;
}

export interface DocumentHeaderData {
  type: ActiveDocumentType;
  number: string;
  date: string;
  validUntil: string;
  dueDate: string;
  customer: string;
  notes: string;
  terms: string;
}

export interface DocumentItemData {
  code: string;
  name: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
  total: number;
  unit: string;
}

export interface DocumentTotalsData {
  subtotal: number;
  discount: number;
  tax: number;
  grandTotal: number;
  currency: string;
}

export interface SystemDocumentData {
  currentDate: string;
  currentUser: string;
  direction: TemplateDirection;
}

export interface DocumentDataContext {
  type: ActiveDocumentType;
  company: CompanyDocumentData;
  customer: CustomerDocumentData;
  document: DocumentHeaderData;
  quotation: DocumentHeaderData;
  invoice: DocumentHeaderData;
  items: DocumentItemData[];
  totals: DocumentTotalsData;
  system: SystemDocumentData;
}

export interface UnresolvedField {
  key: string;
  reason: 'FIELD_NOT_REGISTERED' | 'MISSING_VALUE' | 'UNSUPPORTED_OBJECT' | 'UNSUPPORTED_ARRAY_CONTEXT' | 'DOCUMENT_TYPE_NOT_SUPPORTED';
}

export interface ResolvedField {
  key: string;
  rawValue: DocumentScalar | DocumentItemData[] | undefined;
  displayValue: string;
  type: TemplateDataType;
  resolved: boolean;
  error?: UnresolvedField;
  direction: TemplateDirection;
  repeatable: boolean;
}

export interface ResolutionOptions {
  strict?: boolean;
  locale?: string;
  currency?: string;
  decimalPrecision?: number;
  dateFormat?: string;
  numberFormat?: string;
  direction?: TemplateDirection;
  format?: string;
  fallback?: string;
}

export interface ResolvedTemplateElement {
  id: string;
  type: string;
  resolvedContent?: string;
  resolvedBinding?: ResolvedField;
  originalBinding?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  zIndex?: number;
  locked?: boolean;
  visible?: boolean;
  editable?: boolean;
  style?: TemplateStyle;
  properties?: Record<string, string | number | boolean | null | string[] | number[]>;
}

export interface ResolvedDocumentTemplate {
  id: string;
  name: string;
  type: ActiveDocumentType;
  version: number;
  schemaVersion: number;
  status: string;
  isDefault: boolean;
  pages: PageDefinition[];
  elements: ResolvedTemplateElement[];
  dataBindings: TemplateBinding[];
  settings: TemplateSettings;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: number;
  updatedAt: number;
}

export interface TemplateResolutionResult {
  template: ResolvedDocumentTemplate;
  resolved: boolean;
  unresolvedFields: UnresolvedField[];
  warnings: UnresolvedField[];
  errors: UnresolvedField[];
  resolvedCount: number;
  unresolvedCount: number;
}
