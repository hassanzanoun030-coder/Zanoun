import { AppSettings } from '../../../types';
import { dbService } from '../../../dbService';
import { ActiveDocumentType, DocumentTemplate, LegacyTemplateMetadata } from '../../types/documentTemplate';
import { createTemplateVersion } from './templateService';

export const TEMPLATE_MIGRATION_VERSION = 1;

const legacyDefinitions: LegacyTemplateMetadata[] = [
  { legacyTemplateId: 'quotation-2', legacyComponent: 'QuotationElegantTemplate', documentType: 'quotation', displayName: 'Elegant Emerald', isMigrated: false, migrationStatus: 'pending' },
  { legacyTemplateId: 'quotation-6', legacyComponent: 'QuotationCreativeTemplate', documentType: 'quotation', displayName: 'Creative Violet', isMigrated: false, migrationStatus: 'pending' },
  ...[
    ['1', 'ProFormaModernTemplate', 'Modern Blue'],
    ['2', 'ProFormaElegantTemplate', 'Elegant Emerald'],
    ['3', 'ProFormaProfessionalTemplate', 'Professional Indigo'],
    ['4', 'ProFormaMinimalTemplate', 'Minimal Rose'],
    ['5', 'ProFormaBoldTemplate', 'Bold Amber'],
    ['6', 'ProFormaCreativeTemplate', 'Creative Sky'],
    ['7', 'ProFormaClassicTemplate', 'Classic Slate'],
    ['8', 'ProFormaCompactTemplate', 'Compact Dark']
  ].map(([id, component, displayName]) => ({
    legacyTemplateId: `invoice-${id}`,
    legacyComponent: component,
    documentType: 'invoice' as ActiveDocumentType,
    displayName,
    isMigrated: false,
    migrationStatus: 'pending' as const
  }))
];

const createMetadataTemplate = (definition: LegacyTemplateMetadata, isDefault: boolean): DocumentTemplate => {
  const timestamp = Date.now();
  return {
    id: definition.legacyTemplateId,
    name: definition.displayName,
    type: definition.documentType,
    version: 1,
    status: 'active',
    isDefault,
    schemaVersion: 1,
    pages: [{ id: 'page-1', width: 210, height: 297, unit: 'mm', orientation: 'portrait', marginTop: 10, marginRight: 10, marginBottom: 10, marginLeft: 10, background: '#ffffff' }],
    elements: [],
    dataBindings: [],
    settings: {
      paperSize: 'A4', orientation: 'portrait', unit: 'mm', language: 'ar-en', direction: 'auto',
      showHeader: true, showFooter: true, pageNumbering: true, decimalPrecision: 2, taxDisplay: 'separate'
    },
    metadata: { migrationVersion: TEMPLATE_MIGRATION_VERSION, legacyTemplateId: definition.legacyTemplateId },
    createdAt: timestamp,
    updatedAt: timestamp,
    migrationKey: `legacy-template:${definition.legacyTemplateId}:v${TEMPLATE_MIGRATION_VERSION}`,
    legacyTemplateId: definition.legacyTemplateId,
    legacyComponent: definition.legacyComponent,
    isMigrated: true,
    migrationStatus: 'metadata-only'
  };
};

export const migrateLegacyTemplates = async (settings: AppSettings, userId?: string): Promise<{ created: number; existing: number }> => {
  const templates = await dbService.getDocumentTemplates();
  const existingKeys = new Set(templates.map(template => template.migrationKey));
  const quotationDefault = `quotation-${settings.quotationTemplate || 2}`;
  const invoiceDefault = `invoice-${settings.proFormaTemplate || 1}`;
  let created = 0;
  let existing = 0;

  for (const definition of legacyDefinitions) {
    const migrationKey = `legacy-template:${definition.legacyTemplateId}:v${TEMPLATE_MIGRATION_VERSION}`;
    if (existingKeys.has(migrationKey) || templates.some(template => template.id === definition.legacyTemplateId)) {
      existing++;
      continue;
    }
    const template = createMetadataTemplate(definition, definition.legacyTemplateId === quotationDefault || definition.legacyTemplateId === invoiceDefault);
    template.createdBy = userId;
    template.updatedBy = userId;
    await dbService.saveDocumentTemplate(template);
    await createTemplateVersion(template, 'Legacy template metadata migration', userId);
    created++;
  }

  return { created, existing };
};

export const getLegacyTemplateDefinitions = (): readonly LegacyTemplateMetadata[] => legacyDefinitions;
