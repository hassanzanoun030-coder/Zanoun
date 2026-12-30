import { ActiveDocumentType, TemplateDataType } from '../../types/documentTemplate';

export interface DocumentTemplateFieldDefinition {
  key: string;
  label: { ar: string; en: string };
  type: TemplateDataType;
  documentTypes: ActiveDocumentType[];
  format?: string;
  nullable: boolean;
  repeatable: boolean;
  description: { ar: string; en: string };
  category: 'company' | 'customer' | 'document' | 'item' | 'totals' | 'tax' | 'system';
}

type DocumentTemplateFieldInput = Omit<DocumentTemplateFieldDefinition, 'description' | 'category'>;

const both = ['quotation', 'invoice'] as ActiveDocumentType[];

const fields: DocumentTemplateFieldInput[] = [
  { key: 'company.name', label: { ar: 'اسم الشركة', en: 'Company Name' }, type: 'text', documentTypes: both, nullable: false, repeatable: false },
  { key: 'company.logo', label: { ar: 'شعار الشركة', en: 'Company Logo' }, type: 'image', documentTypes: both, nullable: true, repeatable: false },
  { key: 'company.address', label: { ar: 'عنوان الشركة', en: 'Company Address' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'company.phone', label: { ar: 'هاتف الشركة', en: 'Company Phone' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'company.email', label: { ar: 'بريد الشركة', en: 'Company Email' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'company.website', label: { ar: 'موقع الشركة', en: 'Company Website' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'company.taxNumber', label: { ar: 'الرقم الضريبي', en: 'Tax Number' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'company.commercialRegistration', label: { ar: 'السجل التجاري', en: 'Commercial Registration' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'customer.name', label: { ar: 'اسم العميل', en: 'Customer Name' }, type: 'text', documentTypes: both, nullable: false, repeatable: false },
  { key: 'customer.phone', label: { ar: 'هاتف العميل', en: 'Customer Phone' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'customer.email', label: { ar: 'بريد العميل', en: 'Customer Email' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'customer.address', label: { ar: 'عنوان العميل', en: 'Customer Address' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'customer.taxNumber', label: { ar: 'الرقم الضريبي للعميل', en: 'Customer Tax Number' }, type: 'text', documentTypes: both, nullable: true, repeatable: false },
  { key: 'quotation.number', label: { ar: 'رقم عرض السعر', en: 'Quotation Number' }, type: 'text', documentTypes: ['quotation'], nullable: false, repeatable: false },
  { key: 'quotation.date', label: { ar: 'تاريخ عرض السعر', en: 'Quotation Date' }, type: 'date', documentTypes: ['quotation'], nullable: false, repeatable: false },
  { key: 'quotation.validUntil', label: { ar: 'ساري حتى', en: 'Valid Until' }, type: 'date', documentTypes: ['quotation'], nullable: true, repeatable: false },
  { key: 'quotation.customer', label: { ar: 'عميل عرض السعر', en: 'Quotation Customer' }, type: 'text', documentTypes: ['quotation'], nullable: false, repeatable: false },
  { key: 'quotation.notes', label: { ar: 'ملاحظات عرض السعر', en: 'Quotation Notes' }, type: 'text', documentTypes: ['quotation'], nullable: true, repeatable: false },
  { key: 'quotation.terms', label: { ar: 'شروط عرض السعر', en: 'Quotation Terms' }, type: 'text', documentTypes: ['quotation'], nullable: true, repeatable: false },
  { key: 'invoice.number', label: { ar: 'رقم الفاتورة', en: 'Invoice Number' }, type: 'text', documentTypes: ['invoice'], nullable: false, repeatable: false },
  { key: 'invoice.date', label: { ar: 'تاريخ الفاتورة', en: 'Invoice Date' }, type: 'date', documentTypes: ['invoice'], nullable: false, repeatable: false },
  { key: 'invoice.dueDate', label: { ar: 'تاريخ الاستحقاق', en: 'Due Date' }, type: 'date', documentTypes: ['invoice'], nullable: true, repeatable: false },
  { key: 'invoice.customer', label: { ar: 'عميل الفاتورة', en: 'Invoice Customer' }, type: 'text', documentTypes: ['invoice'], nullable: false, repeatable: false },
  { key: 'invoice.notes', label: { ar: 'ملاحظات الفاتورة', en: 'Invoice Notes' }, type: 'text', documentTypes: ['invoice'], nullable: true, repeatable: false },
  { key: 'invoice.terms', label: { ar: 'شروط الفاتورة', en: 'Invoice Terms' }, type: 'text', documentTypes: ['invoice'], nullable: true, repeatable: false },
  { key: 'items', label: { ar: 'الأصناف', en: 'Items' }, type: 'array', documentTypes: both, nullable: false, repeatable: true },
  { key: 'item.code', label: { ar: 'رمز الصنف', en: 'Item Code' }, type: 'text', documentTypes: both, nullable: true, repeatable: true },
  { key: 'item.name', label: { ar: 'اسم الصنف', en: 'Item Name' }, type: 'text', documentTypes: both, nullable: false, repeatable: true },
  { key: 'item.description', label: { ar: 'وصف الصنف', en: 'Item Description' }, type: 'text', documentTypes: both, nullable: true, repeatable: true },
  { key: 'item.quantity', label: { ar: 'الكمية', en: 'Quantity' }, type: 'number', documentTypes: both, nullable: false, repeatable: true },
  { key: 'item.unitPrice', label: { ar: 'سعر الوحدة', en: 'Unit Price' }, type: 'currency', documentTypes: both, nullable: false, repeatable: true },
  { key: 'item.discount', label: { ar: 'الخصم', en: 'Discount' }, type: 'currency', documentTypes: both, nullable: true, repeatable: true },
  { key: 'item.tax', label: { ar: 'الضريبة', en: 'Tax' }, type: 'currency', documentTypes: both, nullable: true, repeatable: true },
  { key: 'item.total', label: { ar: 'إجمالي الصنف', en: 'Item Total' }, type: 'currency', documentTypes: both, nullable: false, repeatable: true },
  { key: 'subtotal', label: { ar: 'الإجمالي الفرعي', en: 'Subtotal' }, type: 'currency', documentTypes: both, nullable: false, repeatable: false },
  { key: 'discount', label: { ar: 'الخصم', en: 'Discount' }, type: 'currency', documentTypes: both, nullable: true, repeatable: false },
  { key: 'tax', label: { ar: 'الضريبة', en: 'Tax' }, type: 'currency', documentTypes: both, nullable: false, repeatable: false },
  { key: 'grandTotal', label: { ar: 'الإجمالي النهائي', en: 'Grand Total' }, type: 'currency', documentTypes: both, nullable: false, repeatable: false },
  { key: 'system.currentDate', label: { ar: 'التاريخ الحالي', en: 'Current Date' }, type: 'date', documentTypes: both, nullable: false, repeatable: false },
  { key: 'system.currentUser', label: { ar: 'المستخدم الحالي', en: 'Current User' }, type: 'text', documentTypes: both, nullable: true, repeatable: false }
];

const categoryForKey = (key: string): DocumentTemplateFieldDefinition['category'] => {
  if (key.startsWith('company.')) return 'company';
  if (key.startsWith('customer.')) return 'customer';
  if (key.startsWith('quotation.') || key.startsWith('invoice.')) return 'document';
  if (['tax', 'item.tax'].includes(key)) return 'tax';
  if (key.startsWith('item')) return 'item';
  if (['subtotal', 'discount', 'grandTotal', 'item.total'].includes(key)) return 'totals';
  return 'system';
};

export const DOCUMENT_TEMPLATE_FIELD_REGISTRY: readonly DocumentTemplateFieldDefinition[] = fields.map(field => ({
  ...field,
  category: categoryForKey(field.key),
  description: { ar: field.label.ar, en: field.label.en }
}));

export const getDocumentTemplateField = (key: string): DocumentTemplateFieldDefinition | undefined =>
  DOCUMENT_TEMPLATE_FIELD_REGISTRY.find(field => field.key === key);

export const getDocumentTemplateFields = (type: ActiveDocumentType): DocumentTemplateFieldDefinition[] =>
  DOCUMENT_TEMPLATE_FIELD_REGISTRY.filter(field => field.documentTypes.includes(type));
