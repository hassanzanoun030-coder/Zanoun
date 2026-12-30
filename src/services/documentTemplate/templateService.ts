import { generateId } from '../../../utils';
import { dbService } from '../../../dbService';
import {
  ActiveDocumentType,
  DEFAULT_PAGE_DEFINITION,
  DEFAULT_TEMPLATE_SETTINGS,
  DocumentTemplate,
  DocumentTemplateSnapshot,
  DocumentTemplateVersion,
  TemplateAuditAction,
  TemplateAuditLog,
  TemplateElement,
  TemplateImportJob,
  TemplateSettings,
  TemplateStatus
} from '../../types/documentTemplate';

const now = () => Date.now();

const isDocumentType = (value: unknown): value is ActiveDocumentType => value === 'quotation' || value === 'invoice';
const isTemplateStatus = (value: unknown): value is TemplateStatus => ['draft', 'active', 'inactive', 'archived'].includes(String(value));

export const validateDocumentTemplate = (template: DocumentTemplate): void => {
  if (!template.id || !template.name) throw new Error('Document template id and name are required');
  if (!isDocumentType(template.type)) throw new Error(`Unsupported document template type: ${String(template.type)}`);
  if (!Number.isInteger(template.version) || template.version < 1) throw new Error('Document template version must be a positive integer');
  if (!Number.isInteger(template.schemaVersion) || template.schemaVersion < 1) throw new Error('Invalid document template schema version');
  if (!isTemplateStatus(template.status)) throw new Error('Invalid document template status');
  if (!Array.isArray(template.pages) || template.pages.length === 0) throw new Error('Document template must contain at least one page');
  if (!Array.isArray(template.elements)) throw new Error('Document template elements must be an array');
};

const audit = async (templateId: string, action: TemplateAuditAction, userId?: string, details?: Record<string, string | number | boolean | null>) => {
  const log: TemplateAuditLog = { id: generateId(), templateId, action, userId, timestamp: now(), details };
  await dbService.saveTemplateAuditLog(log);
};

const makeSnapshot = (template: DocumentTemplate): DocumentTemplateSnapshot => ({
  pages: template.pages,
  elements: template.elements,
  dataBindings: template.dataBindings,
  settings: template.settings,
  metadata: template.metadata
});

export const createTemplateVersion = async (template: DocumentTemplate, changeNote?: string, createdBy?: string): Promise<DocumentTemplateVersion> => {
  validateDocumentTemplate(template);
  const version: DocumentTemplateVersion = {
    id: `${template.id}-v${template.version}-${generateId()}`,
    templateId: template.id,
    version: template.version,
    createdAt: now(),
    createdBy,
    changeNote,
    schemaVersion: template.schemaVersion,
    snapshot: makeSnapshot(template)
  };
  await dbService.saveTemplateVersion(version);
  await audit(template.id, 'version-create', createdBy, { version: template.version, changeNote: changeNote || null });
  return version;
};

export const getDocumentTemplates = async (type?: ActiveDocumentType): Promise<DocumentTemplate[]> => {
  const templates = await dbService.getDocumentTemplates();
  return type ? templates.filter(template => template.type === type) : templates;
};

export const getDocumentTemplate = async (id: string): Promise<DocumentTemplate | undefined> =>
  (await dbService.getDocumentTemplates()).find(template => template.id === id);

export const createDocumentTemplate = async (template: DocumentTemplate, userId?: string): Promise<DocumentTemplate> => {
  const existing = await getDocumentTemplate(template.id);
  if (existing) throw new Error(`Document template already exists: ${template.id}`);
  const created = { ...template, createdAt: template.createdAt || now(), updatedAt: now(), createdBy: template.createdBy || userId, updatedBy: userId };
  validateDocumentTemplate(created);
  if (created.isDefault) await clearDefaultForType(created.type, created.id);
  await dbService.saveDocumentTemplate(created);
  await createTemplateVersion(created, 'Initial version', userId);
  await audit(created.id, 'create', userId);
  return created;
};

export const updateDocumentTemplate = async (id: string, patch: Partial<DocumentTemplate>, userId?: string): Promise<DocumentTemplate> => {
  const current = await getDocumentTemplate(id);
  if (!current) throw new Error(`Document template not found: ${id}`);
  const updated: DocumentTemplate = { ...current, ...patch, id: current.id, updatedAt: now(), updatedBy: userId || current.updatedBy, version: patch.version || current.version + 1 };
  validateDocumentTemplate(updated);
  if (updated.isDefault) await clearDefaultForType(updated.type, updated.id);
  await dbService.saveDocumentTemplate(updated);
  await createTemplateVersion(updated, 'Template updated', userId);
  await audit(id, 'update', userId);
  return updated;
};

export const archiveDocumentTemplate = async (id: string, userId?: string): Promise<DocumentTemplate> =>
  updateDocumentTemplate(id, { status: 'archived', isDefault: false }, userId);

export const duplicateDocumentTemplate = async (id: string, name?: string, userId?: string): Promise<DocumentTemplate> => {
  const source = await getDocumentTemplate(id);
  if (!source) throw new Error(`Document template not found: ${id}`);
  const duplicate: DocumentTemplate = {
    ...source,
    id: `${source.id}-copy-${generateId()}`,
    name: name || `${source.name} Copy`,
    status: 'draft',
    isDefault: false,
    version: 1,
    createdAt: now(),
    updatedAt: now(),
    createdBy: userId,
    updatedBy: userId,
    migrationKey: undefined
  };
  await dbService.saveDocumentTemplate(duplicate);
  await createTemplateVersion(duplicate, `Duplicated from ${source.id}`, userId);
  await audit(duplicate.id, 'duplicate', userId, { sourceId: source.id });
  return duplicate;
};

export const deleteDocumentTemplate = async (id: string, userId?: string): Promise<void> => {
  const template = await getDocumentTemplate(id);
  if (!template) return;
  await archiveDocumentTemplate(id, userId);
};

export const setDefaultDocumentTemplate = async (id: string, userId?: string): Promise<DocumentTemplate> => {
  const template = await getDocumentTemplate(id);
  if (!template) throw new Error(`Document template not found: ${id}`);
  await clearDefaultForType(template.type, id);
  const updated = await updateDocumentTemplate(id, { isDefault: true, status: template.status === 'archived' ? 'active' : template.status }, userId);
  await audit(id, 'set-default', userId, { type: template.type });
  return updated;
};

export const clearDefaultDocumentTemplate = async (type: ActiveDocumentType): Promise<void> => {
  await clearDefaultForType(type);
};

const clearDefaultForType = async (type: ActiveDocumentType, exceptId?: string): Promise<void> => {
  const templates = await dbService.getDocumentTemplates();
  await Promise.all(templates.filter(template => template.type === type && template.isDefault && template.id !== exceptId).map(template =>
    dbService.saveDocumentTemplate({ ...template, isDefault: false, updatedAt: now() })
  ));
};

export const getTemplateVersions = async (templateId: string): Promise<DocumentTemplateVersion[]> =>
  (await dbService.getTemplateVersions()).filter(version => version.templateId === templateId).sort((a, b) => b.version - a.version);

export const getTemplateVersion = async (templateId: string, versionNumber: number): Promise<DocumentTemplateVersion | undefined> =>
  (await getTemplateVersions(templateId)).find(version => version.version === versionNumber);

export const restoreTemplateVersion = async (templateId: string, versionNumber: number, userId?: string): Promise<DocumentTemplate> => {
  const current = await getDocumentTemplate(templateId);
  const version = await getTemplateVersion(templateId, versionNumber);
  if (!current || !version) throw new Error('Template version not found');
  const restored = await updateDocumentTemplate(templateId, { ...version.snapshot, version: current.version + 1 }, userId);
  await audit(templateId, 'version-restore', userId, { restoredVersion: versionNumber });
  return restored;
};

export const createTemplateImportJob = async (fileName: string, createdBy?: string): Promise<TemplateImportJob> => {
  const job: TemplateImportJob = { id: generateId(), fileName, status: 'pending', createdAt: now(), createdBy };
  await dbService.saveTemplateImportJob(job);
  return job;
};

export const getDefaultDocumentTemplate = async (type: ActiveDocumentType): Promise<DocumentTemplate | undefined> =>
  (await getDocumentTemplates(type)).find(template => template.isDefault && template.status !== 'archived');

export const createEmptyDocumentTemplate = (id: string, name: string, type: ActiveDocumentType): DocumentTemplate => {
  const settings: TemplateSettings = { ...DEFAULT_TEMPLATE_SETTINGS };
  const elements: TemplateElement[] = [];
  return {
    id,
    name,
    type,
    version: 1,
    status: 'draft',
    isDefault: false,
    schemaVersion: 1,
    pages: [{ ...DEFAULT_PAGE_DEFINITION }],
    elements,
    dataBindings: [],
    settings,
    metadata: {},
    createdAt: now(),
    updatedAt: now(),
    migrationStatus: 'pending',
    isMigrated: false
  };
};
