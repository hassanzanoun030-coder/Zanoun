import { DocumentTemplate, TemplateElement } from '../../types/documentTemplate';
import { interpolateBindings, ParsedBinding } from '../../utils/documentTemplateBindings';
import { DocumentDataContext, ResolvedDocumentTemplate, ResolvedField, ResolvedTemplateElement, ResolutionOptions, TemplateResolutionResult, UnresolvedField } from './documentData';
import { resolveField } from './fieldResolver';

const copyElementStyle = (element: TemplateElement) => element.style ? { ...element.style } : undefined;

export const resolveTemplate = (template: DocumentTemplate, context: DocumentDataContext, options: ResolutionOptions = {}): TemplateResolutionResult => {
  const unresolvedFields: UnresolvedField[] = [];
  const warnings: UnresolvedField[] = [];
  const errors: UnresolvedField[] = [];
  let resolvedCount = 0;

  const record = (field: ResolvedField): void => {
    if (field.resolved) resolvedCount++;
    if (!field.error) return;
    unresolvedFields.push(field.error);
    if (options.strict && field.error.reason === 'FIELD_NOT_REGISTERED') errors.push(field.error);
    else warnings.push(field.error);
  };

  const resolveBinding = (binding: ParsedBinding, currentItem?: import('./documentData').DocumentItemData): string => {
    const field = resolveField(binding.key, context, { ...options, format: binding.format }, currentItem);
    record(field);
    return field.displayValue;
  };

  const elements: ResolvedTemplateElement[] = template.elements.map(element => {
    const resolvedBinding = element.binding
      ? resolveField(element.binding.field, context, { ...options, format: element.binding.format, fallback: typeof element.binding.fallback === 'string' ? element.binding.fallback : undefined })
      : undefined;
    if (resolvedBinding) record(resolvedBinding);
    const resolvedContent = element.content
      ? interpolateBindings(element.content, binding => resolveBinding(binding))
      : undefined;
    return {
      id: element.id,
      type: element.type,
      resolvedContent,
      resolvedBinding,
      originalBinding: element.binding?.field,
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      rotation: element.rotation,
      zIndex: element.zIndex,
      locked: element.locked,
      visible: element.visible,
      editable: element.editable,
      style: copyElementStyle(element),
      properties: element.properties ? { ...element.properties } : undefined
    };
  });

  const resolvedTemplate: ResolvedDocumentTemplate = {
    id: template.id,
    name: template.name,
    type: template.type,
    version: template.version,
    schemaVersion: template.schemaVersion,
    status: template.status,
    isDefault: template.isDefault,
    pages: template.pages.map(page => ({ ...page })),
    elements,
    dataBindings: template.dataBindings.map(binding => ({ ...binding })),
    settings: { ...template.settings },
    metadata: template.metadata ? { ...template.metadata } : undefined,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt
  };

  return {
    template: resolvedTemplate,
    resolved: errors.length === 0 && unresolvedFields.length === 0,
    unresolvedFields,
    warnings,
    errors,
    resolvedCount,
    unresolvedCount: unresolvedFields.length
  };
};
