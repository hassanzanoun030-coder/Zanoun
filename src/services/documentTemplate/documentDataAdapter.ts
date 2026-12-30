import { AppSettings, OperationOrder, Quotation } from '../../../types';
import { ActiveDocumentType } from '../../types/documentTemplate';
import {
  CompanyDocumentData,
  CustomerDocumentData,
  DocumentDataContext,
  DocumentHeaderData,
  DocumentItemData,
  DocumentTotalsData
} from './documentData';

const emptyCustomer = (name = ''): CustomerDocumentData => ({ name, phone: '', email: '', address: '', taxNumber: '' });

const companyFromSettings = (settings: AppSettings): CompanyDocumentData => ({
  name: settings.companyName || '',
  logo: settings.logo || null,
  address: settings.companyAddress || '',
  phone: settings.companyPhone || '',
  email: settings.companyEmail || '',
  website: settings.companyWebsite || '',
  taxNumber: settings.companyTaxNumber || '',
  commercialRegistration: ''
});

const header = (type: ActiveDocumentType, number: string, date: string, customer: string, notes: string, terms: string): DocumentHeaderData => ({
  type, number, date, validUntil: '', dueDate: '', customer, notes, terms
});

const totals = (subtotal: number, discount: number, tax: number, grandTotal: number, currency: string): DocumentTotalsData => ({
  subtotal: Number.isFinite(subtotal) ? subtotal : 0,
  discount: Number.isFinite(discount) ? discount : 0,
  tax: Number.isFinite(tax) ? tax : 0,
  grandTotal: Number.isFinite(grandTotal) ? grandTotal : 0,
  currency
});

const contextBase = (type: ActiveDocumentType, settings: AppSettings, customer: CustomerDocumentData, document: DocumentHeaderData, items: DocumentItemData[], documentTotals: DocumentTotalsData): DocumentDataContext => ({
  type,
  company: companyFromSettings(settings),
  customer,
  document,
  quotation: type === 'quotation' ? document : header('quotation', '', '', customer.name, '', ''),
  invoice: type === 'invoice' ? document : header('invoice', '', '', customer.name, '', ''),
  items,
  totals: documentTotals,
  system: {
    currentDate: new Date().toISOString(),
    currentUser: '',
    direction: settings.language === 'ar' ? 'rtl' : settings.language === 'en' ? 'ltr' : 'auto'
  }
});

export const adaptQuotationToDocumentContext = (quotation: Quotation, settings: AppSettings): DocumentDataContext => {
  const customer = {
    ...emptyCustomer(quotation.clientName),
    address: quotation.clientAddress || '',
    phone: quotation.clientPhone || '',
    email: quotation.clientEmail || ''
  };
  const items: DocumentItemData[] = quotation.items.map(item => ({
    code: '',
    name: item.itemName,
    description: item.specifications || '',
    quantity: item.quantity,
    unitPrice: item.price,
    discount: Math.max(0, item.price * item.quantity - item.net),
    tax: item.tax,
    total: item.total,
    unit: item.unit || ''
  }));
  const document = {
    ...header('quotation', quotation.quotationNumber, quotation.date, customer.name, quotation.notes || '', quotation.terms || ''),
    validUntil: quotation.validUntil || ''
  };
  return contextBase('quotation', settings, customer, document, items, totals(quotation.subtotal, 0, quotation.tax, quotation.total, settings.currency));
};

export const adaptProFormaQuotationToDocumentContext = (quotation: Quotation, settings: AppSettings): DocumentDataContext => {
  const quotationContext = adaptQuotationToDocumentContext(quotation, settings);
  const invoice = {
    ...quotationContext.quotation,
    type: 'invoice' as const,
    number: quotation.invoiceNumber || quotation.quotationNumber
  };
  return {
    ...quotationContext,
    type: 'invoice',
    document: invoice,
    invoice
  };
};

export const adaptInvoiceToDocumentContext = (order: OperationOrder, settings: AppSettings): DocumentDataContext => {
  const customer = emptyCustomer(order.clientName);
  const items: DocumentItemData[] = order.items.map(item => {
    const unitPrice = item.unitPrice || 0;
    const total = unitPrice * item.quantity;
    return {
      code: '',
      name: item.itemName,
      description: item.technicalSpecs || '',
      quantity: item.quantity,
      unitPrice,
      discount: 0,
      tax: 0,
      total,
      unit: item.unit || ''
    };
  });
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const document = header('invoice', order.invoiceNumber || '', order.registrationDate, customer.name, '', '');
  return contextBase('invoice', settings, customer, document, items, totals(subtotal, 0, 0, order.quotationTotal ?? subtotal, settings.currency));
};

export const adaptDocumentData = (type: ActiveDocumentType, data: Quotation | OperationOrder, settings: AppSettings): DocumentDataContext =>
  type === 'quotation'
    ? adaptQuotationToDocumentContext(data as Quotation, settings)
    : adaptInvoiceToDocumentContext(data as OperationOrder, settings);
