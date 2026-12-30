import React from 'react';
import { Download, FilePlus2, Pencil, Trash2, Upload, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../AppContext';
import LoadingPanel from '../common/LoadingPanel';
import { DocumentTemplate, TemplateElement } from '../../src/types/documentTemplate';
import { DOCUMENT_TEMPLATE_FIELD_REGISTRY } from '../../src/services/documentTemplate/fieldRegistry';
import { validateDocumentTemplate, createEmptyDocumentTemplate } from '../../src/services/documentTemplate/templateService';
import { isSupportedTemplateBackground, renderPdfFileToPages } from '../../src/services/documentTemplate/pdfTemplateImport';
import { createDocumentTemplatePdf } from '../../src/services/documentTemplate/pdfTemplateExport';
import PdfTemplateEditor from './PdfTemplateEditor';

type TemplateType = 'quotation' | 'invoice';

interface CustomDocumentTemplateManagerProps {
  type: TemplateType;
}

const createTemplateId = () => `custom-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

const allowedElementTypes = new Set(['field', 'text', 'image', 'logo', 'itemsTable', 'shape', 'line', 'pageNumber']);
const allowedItemColumns = new Set(['code', 'name', 'description', 'quantity', 'unitPrice', 'discount', 'tax', 'total']);
const isValidBackground = (value: unknown) =>
  value === undefined
  || isSupportedTemplateBackground(value)
  || (typeof value === 'string' && /^#[\da-f]{3,8}$/i.test(value));

const normalizeImportedTemplate = (value: unknown, type: TemplateType): DocumentTemplate => {
  const templateFields = new Set(DOCUMENT_TEMPLATE_FIELD_REGISTRY
    .filter((field) => field.documentTypes.includes(type))
    .map((field) => field.key));
  if (!value || typeof value !== 'object') throw new Error('TEMPLATE_INVALID');
  const source = value as DocumentTemplate;
  if (source.type !== type || !Array.isArray(source.pages) || source.pages.length < 1 || source.pages.length > 8) {
    throw new Error('TEMPLATE_TYPE_OR_PAGES_INVALID');
  }
  if (!Array.isArray(source.elements) || source.elements.length > 150) throw new Error('TEMPLATE_ELEMENTS_INVALID');

  const pages = source.pages.map((page, index) => {
    if (!Number.isFinite(page.width) || !Number.isFinite(page.height) || page.width <= 0 || page.height <= 0 || page.width > 1000 || page.height > 1000) {
      throw new Error('TEMPLATE_PAGE_SIZE_INVALID');
    }
    if (!isValidBackground(page.background)) throw new Error('TEMPLATE_BACKGROUND_INVALID');
    return { ...page, id: `page-${index + 1}` };
  });

  const elements = source.elements.map((element) => {
    if (!allowedElementTypes.has(element.type)) throw new Error('TEMPLATE_ELEMENT_TYPE_INVALID');
    const pageIndex = Number(element.properties?.pageIndex ?? 0);
    if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pages.length) throw new Error('TEMPLATE_ELEMENT_PAGE_INVALID');
    if (![element.x, element.y, element.width, element.height].every(Number.isFinite) || element.width <= 0 || element.height <= 0) {
      throw new Error('TEMPLATE_ELEMENT_SIZE_INVALID');
    }
    if (element.x < 0 || element.y < 0 || element.x + element.width > pages[pageIndex].width || element.y + element.height > pages[pageIndex].height) {
      throw new Error('TEMPLATE_ELEMENT_OUT_OF_BOUNDS');
    }
    if (element.binding && element.binding.field !== 'items' && !templateFields.has(element.binding.field)) {
      throw new Error('TEMPLATE_FIELD_INVALID');
    }
    if (element.type === 'itemsTable' && element.binding?.field !== 'items') throw new Error('TEMPLATE_TABLE_BINDING_INVALID');
    const columns = element.properties?.columns;
    if (Array.isArray(columns) && columns.some((column) => typeof column !== 'string' || !allowedItemColumns.has(column))) {
      throw new Error('TEMPLATE_TABLE_COLUMNS_INVALID');
    }
    return { ...element, properties: { ...element.properties, pageIndex } };
  });

  const normalized: DocumentTemplate = {
    ...source,
    id: createTemplateId(),
    name: String(source.name || '').trim().slice(0, 80),
    type,
    version: 1,
    schemaVersion: 1,
    status: 'active',
    isDefault: false,
    pages,
    elements,
    dataBindings: elements.flatMap((element) => element.binding ? [element.binding] : []),
    metadata: { ...source.metadata, customPdfTemplate: true, imported: true },
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  validateDocumentTemplate(normalized);
  return normalized;
};

const downloadFile = (filename: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = filename;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const safeFileName = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim() || 'template';

const createEditableStarterTemplate = (type: TemplateType, isAr: boolean): DocumentTemplate => {
  const isQuotation = type === 'quotation';
  const template = createEmptyDocumentTemplate(
    createTemplateId(),
    isQuotation
      ? (isAr ? 'قالب بداية قابل للتعديل - عرض سعر' : 'Editable quotation starter')
      : (isAr ? 'قالب بداية قابل للتعديل - فاتورة أولية' : 'Editable pro forma starter'),
    type
  );
  const direction = isAr ? 'rtl' : 'ltr';
  const alignment = isAr ? 'right' : 'left';
  const documentPrefix = isQuotation ? 'quotation' : 'invoice';
  const addField = (id: string, field: string, x: number, y: number, width: number, height: number): TemplateElement => ({
    id,
    type: field === 'company.logo' ? 'image' : 'field',
    x,
    y,
    width,
    height,
    zIndex: template.elements.length + 1,
    binding: { field },
    style: { fontSize: 10, fontWeight: 600, color: '#302329', textAlign: alignment, direction },
    properties: { pageIndex: 0 }
  });
  const addText = (id: string, content: string, x: number, y: number, width: number, height: number): TemplateElement => ({
    id,
    type: 'text',
    x,
    y,
    width,
    height,
    zIndex: template.elements.length + 1,
    content,
    style: { fontSize: 16, fontWeight: 700, color: '#702638', textAlign: 'center', direction },
    properties: { pageIndex: 0 }
  });
  const add = (element: TemplateElement) => template.elements.push(element);

  add(addField('company-name', 'company.name', 10, 12, 125, 10));
  add(addField('company-logo', 'company.logo', 165, 10, 35, 25));
  add(addField('company-address', 'company.address', 10, 25, 125, 10));
  add(addText(
    'document-title',
    isQuotation ? 'QUOTATION' : 'PRO FORMA INVOICE',
    10,
    43,
    190,
    12
  ));
  add(addField('document-number', `${documentPrefix}.number`, 10, 63, 85, 9));
  add(addField('document-date', `${documentPrefix}.date`, 110, 63, 90, 9));
  add(addField('customer-name', 'customer.name', 10, 78, 190, 9));
  add(addField('customer-address', 'customer.address', 10, 89, 190, 9));
  add({
    id: 'items-table',
    type: 'itemsTable',
    x: 10,
    y: 105,
    width: 190,
    height: 110,
    zIndex: template.elements.length + 1,
    binding: { field: 'items', repeat: true },
    style: { fontSize: 9, color: '#302329', textAlign: 'center', direction, borderWidth: 0.2, borderColor: '#e5dad2' },
    properties: {
      pageIndex: 0,
      columns: ['name', 'quantity', 'unitPrice', 'tax', 'total'],
      headerColor: '#702638',
      headerTextColor: '#ffffff'
    }
  });
  add(addField('subtotal', 'subtotal', 115, 222, 85, 8));
  add(addField('tax', 'tax', 115, 232, 85, 8));
  add(addField('grand-total', 'grandTotal', 115, 243, 85, 10));
  add(addField(`${documentPrefix}-notes`, `${documentPrefix}.notes`, 10, 260, 190, 20));

  template.dataBindings = template.elements.flatMap((element) => element.binding ? [element.binding] : []);
  template.status = 'active';
  template.metadata = { customPdfTemplate: true, starterTemplate: true };
  return template;
};

const CustomDocumentTemplateManager: React.FC<CustomDocumentTemplateManagerProps> = ({ type }) => {
  const {
    documentTemplates,
    createDocumentTemplate,
    updateDocumentTemplate,
    deleteDocumentTemplate,
    setDefaultDocumentTemplate,
    isAr
  } = useApp();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [editingTemplate, setEditingTemplate] = React.useState<DocumentTemplate | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);
  const templates = documentTemplates.filter((template) =>
    template.type === type
    && template.status !== 'archived'
    && template.metadata?.customPdfTemplate === true
  );
  const title = type === 'quotation'
    ? (isAr ? 'قوالب عروض الأسعار المستوردة' : 'Imported quotation templates')
    : (isAr ? 'قوالب الفواتير الأولية المستوردة' : 'Imported pro forma templates');

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setIsImporting(true);
    try {
      if (file.size > 30 * 1024 * 1024) throw new Error('FILE_SIZE_LIMIT');
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const pages = await renderPdfFileToPages(file);
        const template = createEmptyDocumentTemplate(createTemplateId(), file.name.replace(/\.pdf$/i, '').slice(0, 80), type);
        template.pages = pages;
        template.settings.orientation = pages[0].orientation;
        template.settings.paperSize = Math.abs(pages[0].width - 210) < 2 && Math.abs(pages[0].height - 297) < 2 ? 'A4' : 'Custom';
        template.status = 'active';
        template.metadata = { customPdfTemplate: true, imported: true, sourceFileName: file.name };
        setEditingTemplate(template);
        return;
      }

      if (file.type !== 'application/json' && !file.name.toLowerCase().endsWith('.json')) {
        throw new Error('UNSUPPORTED_TEMPLATE_FILE');
      }
      const parsed = JSON.parse(await file.text()) as { templates?: unknown[] } | unknown;
      const candidates = parsed && typeof parsed === 'object' && 'templates' in parsed && Array.isArray(parsed.templates)
        ? parsed.templates
        : Array.isArray(parsed) ? parsed : [parsed];
      if (candidates.length === 0 || candidates.length > 50) throw new Error('TEMPLATE_COUNT_INVALID');
      const normalized = candidates.map((candidate) => normalizeImportedTemplate(candidate, type));
      for (const template of normalized) await createDocumentTemplate(template);
      toast.success(isAr ? `تم استيراد ${normalized.length} قالب` : `Imported ${normalized.length} template(s)`);
    } catch (error) {
      console.error('Could not import print template', error);
      const message = error instanceof Error ? error.message : '';
      const localized = message === 'PDF_PAGE_LIMIT'
        ? (isAr ? 'الحد الأقصى لملف PDF هو 8 صفحات' : 'PDF templates are limited to 8 pages')
        : message === 'PDF_SIZE_LIMIT' || message === 'FILE_SIZE_LIMIT'
          ? (isAr ? 'حجم الملف أكبر من الحد المسموح (25 ميجابايت)' : 'File exceeds the 25 MB size limit')
          : isAr ? 'تعذر استيراد الملف. تحقق من صحة PDF أو ملف القالب.' : 'Import failed. Check that the PDF or template file is valid.';
      toast.error(localized);
    } finally {
      setIsImporting(false);
    }
  };

  const exportTemplatePdf = async (template: DocumentTemplate, filename: string) => {
    setIsExporting(true);
    try {
      const blob = await createDocumentTemplatePdf(template);
      downloadFile(filename, blob);
      toast.success(isAr ? 'تم تصدير القالب بصيغة PDF' : 'Template exported as PDF');
    } catch (error) {
      console.error('Could not export print template PDF', error);
      toast.error(isAr ? 'تعذر تصدير القالب بصيغة PDF' : 'Could not export the template as PDF');
    } finally {
      setIsExporting(false);
    }
  };

  const exportSelectedOrStarterPdf = () => {
    const template = templates.find((item) => item.isDefault) || templates[0];
    if (template) {
      void exportTemplatePdf(template, `zanoun-${safeFileName(template.name)}.pdf`);
      return;
    }
    const starter = createEditableStarterTemplate(type, isAr);
    const prefix = type === 'quotation' ? 'quotation' : 'proforma';
    void exportTemplatePdf(starter, `zanoun-${prefix}-editable-starter.pdf`);
  };

  const handleSaveEditor = async (template: DocumentTemplate) => {
    try {
      const existing = documentTemplates.some((item) => item.id === template.id);
      if (existing) await updateDocumentTemplate(template.id, template);
      else await createDocumentTemplate(template);
      setEditingTemplate(null);
      toast.success(isAr ? 'تم حفظ القالب' : 'Template saved');
    } catch (error) {
      console.error('Could not save print template', error);
      toast.error(isAr ? 'تعذر حفظ القالب' : 'Could not save the template');
    }
  };

  const handleSelect = async (template: DocumentTemplate) => {
    if (template.isDefault) return;
    try {
      await setDefaultDocumentTemplate(template.id);
      toast.success(isAr ? 'تم اعتماد القالب' : 'Template selected');
    } catch (error) {
      console.error('Could not select print template', error);
      toast.error(isAr ? 'تعذر اعتماد القالب' : 'Could not select the template');
    }
  };

  const handleDelete = async (template: DocumentTemplate) => {
    const confirmed = window.confirm(isAr ? `هل تريد حذف القالب «${template.name}»؟` : `Delete template "${template.name}"?`);
    if (!confirmed) return;
    try {
      await deleteDocumentTemplate(template.id);
      toast.success(isAr ? 'تم حذف القالب' : 'Template deleted');
    } catch (error) {
      console.error('Could not delete print template', error);
      toast.error(isAr ? 'تعذر حذف القالب' : 'Could not delete the template');
    }
  };

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      {isImporting && (
        <LoadingPanel
          isAr={isAr}
          title={isAr ? 'جارٍ استيراد القالب' : 'Importing template'}
          message={isAr ? 'يتم تجهيز الملف، وقد يستغرق ذلك لحظات...' : 'Preparing the file. This may take a few moments...'}
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-700">{title}</h3>
          <p className="text-[10px] text-slate-500">
            {isAr
              ? 'نزّل قالب PDF وعدّله في Illustrator ثم أعد استيراده. احذف رموز الحقول مثل {{company.name}} من التصميم قبل الاستيراد، ثم ضع الحقول فوقه.'
              : 'Download and edit the PDF in Illustrator, then import it. Remove field tokens such as {{company.name}} before importing, then position the data fields over the design.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting || isExporting}
            className="neu-button inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-50"
            title={isAr ? 'استيراد PDF أو قالب JSON قديم' : 'Import PDF or a legacy JSON template'}
          >
            <Upload size={15} />
            {isAr ? 'استيراد' : 'Import'}
          </button>
          <button
            type="button"
            onClick={exportSelectedOrStarterPdf}
            disabled={isImporting || isExporting}
            className="neu-button inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-emerald-700 disabled:opacity-40"
            title={templates.length > 0
              ? (isAr ? 'تصدير القالب المحدد بصيغة PDF' : 'Export the selected template as PDF')
              : (isAr ? 'تنزيل قالب PDF قابل للتعديل في Illustrator' : 'Download a PDF starter template for editing in Illustrator')}
          >
            <Download size={15} />
            {isExporting ? (isAr ? 'جارٍ التصدير...' : 'Exporting...') : (isAr ? 'تصدير PDF' : 'Export PDF')}
          </button>
          <input ref={fileInputRef} type="file" accept=".pdf,.json,application/pdf,application/json" className="hidden" onChange={handleImport} />
        </div>
      </div>

      {templates.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((template) => (
            <div key={template.id} className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${template.isDefault ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200 bg-white/70'}`}>
              <button type="button" onClick={() => void handleSelect(template)} className="flex min-w-0 flex-1 items-center gap-2 text-start">
                {template.isDefault && <Check size={15} className="shrink-0 text-emerald-600" />}
                <span className="truncate text-xs font-bold text-slate-700">{template.name}</span>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void exportTemplatePdf(template, `zanoun-${safeFileName(template.name)}.pdf`)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-40"
                  title={isAr ? 'تصدير القالب بصيغة PDF' : 'Export template as PDF'}
                >
                  <Download size={14} />
                </button>
                <button type="button" onClick={() => setEditingTemplate(template)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title={isAr ? 'تعديل التصميم' : 'Edit design'}>
                  <Pencil size={14} />
                </button>
                <button type="button" onClick={() => void handleDelete(template)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" title={isAr ? 'حذف القالب' : 'Delete template'}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs font-medium text-slate-400">
          <FilePlus2 size={18} className="mx-auto mb-1" />
          {isAr ? 'لا توجد قوالب مستوردة بعد' : 'No imported templates yet'}
        </div>
      )}

      {editingTemplate && (
        <PdfTemplateEditor
          key={editingTemplate.id}
          template={editingTemplate}
          isAr={isAr}
          onSave={handleSaveEditor}
          onClose={() => setEditingTemplate(null)}
        />
      )}
    </div>
  );
};

export default CustomDocumentTemplateManager;
