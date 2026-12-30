export const DOCUMENT_TEMPLATE_SCHEMA_VERSION = 1 as const;

export type DocumentType =
  | 'quotation'
  | 'invoice'
  | 'purchase-order'
  | 'delivery-note'
  | 'credit-note'
  | 'debit-note'
  | 'receipt';

export type ActiveDocumentType = 'quotation' | 'invoice';
export type TemplateStatus = 'draft' | 'active' | 'inactive' | 'archived';
export type TemplateUnit = 'mm' | 'cm' | 'px';
export type PageOrientation = 'portrait' | 'landscape';
export type TemplateLanguage = 'ar' | 'en' | 'ar-en';
export type TemplateDirection = 'rtl' | 'ltr' | 'auto';
export type TemplateDataType = 'text' | 'number' | 'currency' | 'date' | 'image' | 'boolean' | 'array' | 'qr' | 'barcode';

export type TemplateElementType =
  | 'text'
  | 'image'
  | 'logo'
  | 'field'
  | 'table'
  | 'itemsTable'
  | 'shape'
  | 'line'
  | 'barcode'
  | 'qr'
  | 'signature'
  | 'header'
  | 'footer'
  | 'pageNumber'
  | 'notes'
  | 'terms'
  | 'importedGraphic';

export interface PageDefinition {
  id: string;
  width: number;
  height: number;
  unit: TemplateUnit;
  orientation: PageOrientation;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  background?: string;
}

export interface TemplateStyle {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic' | string;
  color?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  textAlign?: 'left' | 'center' | 'right' | 'justify' | string;
  verticalAlign?: 'top' | 'middle' | 'bottom' | string;
  direction?: TemplateDirection;
  lineHeight?: number | string;
  letterSpacing?: number | string;
  borderWidth?: number;
  borderStyle?: 'none' | 'solid' | 'dashed' | 'dotted' | string;
  borderColor?: string;
  borderRadius?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  opacity?: number;
}

export interface TemplateBinding {
  field: string;
  format?: string;
  fallback?: string | number | boolean | null;
  repeat?: boolean;
  condition?: string;
}

export interface TemplateElement {
  id: string;
  type: TemplateElementType;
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
  content?: string;
  binding?: TemplateBinding;
  properties?: Record<string, string | number | boolean | null | string[] | number[]>;
}

export interface TemplateSettings {
  paperSize: 'A4' | 'A5' | 'Letter' | 'Legal' | 'Custom';
  orientation: PageOrientation;
  unit: TemplateUnit;
  language: TemplateLanguage;
  direction: TemplateDirection;
  showHeader: boolean;
  showFooter: boolean;
  pageNumbering: boolean;
  currency?: string;
  decimalPrecision?: number;
  dateFormat?: string;
  numberFormat?: string;
  taxDisplay?: 'hidden' | 'included' | 'separate';
}

export interface DocumentTemplateVersion {
  id: string;
  templateId: string;
  version: number;
  createdAt: number;
  createdBy?: string;
  changeNote?: string;
  schemaVersion: number;
  snapshot: DocumentTemplateSnapshot;
}

export interface DocumentTemplateSnapshot {
  pages: PageDefinition[];
  elements: TemplateElement[];
  dataBindings: TemplateBinding[];
  settings: TemplateSettings;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface DocumentTemplate extends DocumentTemplateSnapshot {
  id: string;
  name: string;
  type: ActiveDocumentType;
  version: number;
  status: TemplateStatus;
  isDefault: boolean;
  schemaVersion: number;
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
  updatedBy?: string;
  migrationKey?: string;
  legacyTemplateId?: string;
  legacyComponent?: string;
  isMigrated?: boolean;
  migrationStatus?: 'pending' | 'metadata-only' | 'completed';
}

export interface TemplateImportJob {
  id: string;
  templateId?: string;
  fileName: string;
  status: 'pending' | 'analyzing' | 'completed' | 'failed';
  createdAt: number;
  createdBy?: string;
  error?: string;
}

export type TemplateAuditAction =
  | 'create'
  | 'update'
  | 'duplicate'
  | 'archive'
  | 'restore'
  | 'set-default'
  | 'import'
  | 'export'
  | 'version-create'
  | 'version-restore';

export interface TemplateAuditLog {
  id: string;
  templateId: string;
  action: TemplateAuditAction;
  userId?: string;
  timestamp: number;
  details?: Record<string, string | number | boolean | null>;
}

export interface LegacyTemplateMetadata {
  legacyTemplateId: string;
  legacyComponent: string;
  documentType: ActiveDocumentType;
  displayName: string;
  isMigrated: boolean;
  migrationStatus: 'pending' | 'metadata-only' | 'completed';
}

export const DEFAULT_PAGE_DEFINITION: PageDefinition = {
  id: 'page-1',
  width: 210,
  height: 297,
  unit: 'mm',
  orientation: 'portrait',
  marginTop: 10,
  marginRight: 10,
  marginBottom: 10,
  marginLeft: 10,
  background: '#ffffff'
};

export const DEFAULT_TEMPLATE_SETTINGS: TemplateSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  unit: 'mm',
  language: 'ar-en',
  direction: 'auto',
  showHeader: true,
  showFooter: true,
  pageNumbering: true,
  decimalPrecision: 2,
  taxDisplay: 'separate'
};
