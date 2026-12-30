import assert from 'node:assert/strict';
import { AppSettings, OperationOrder, Quotation } from '../types';
import { DocumentTemplate } from '../src/types/documentTemplate';
import { adaptInvoiceToDocumentContext, adaptQuotationToDocumentContext } from '../src/services/documentTemplate/documentDataAdapter';
import { resolveField } from '../src/services/documentTemplate/fieldResolver';
import { resolveTemplate } from '../src/services/documentTemplate/templateResolver';
import { interpolateBindings, parseBindings } from '../src/utils/documentTemplateBindings';

const settings = {
  language: 'en',
  currency: 'SAR',
  companyName: 'Zanoun',
  logo: '',
  companyAddress: 'Riyadh',
  companyPhone: '000',
  companyWhatsApp: '',
  companyEmail: 'info@zanoun.test',
  companyWebsite: '',
  companyTaxNumber: 'VAT-1'
} as AppSettings;

const quotation: Quotation = {
  id: 'q1', quotationNumber: 'QT1001', clientName: 'Zanoun Customer', clientAddress: 'Riyadh', clientPhone: '111', clientEmail: '',
  date: '2026-09-22', validUntil: '2026-10-22', items: [{ id: 'i1', itemName: 'Product', quantity: 2, unit: 'pcs', price: 100, net: 200, tax: 30, total: 230 }],
  subtotal: 200, tax: 30, total: 230, status: 'draft', notes: 'Note', terms: 'Terms'
};

const invoice: OperationOrder = {
  id: 'o1', quotationId: 'QT1001', invoiceNumber: 'INV1001', clientName: 'Invoice Customer', registrationDate: '2026-09-22', deadline: '2026-10-01',
  representative: 'rep', status: 'pending', progress: 0, items: [{ id: 'i1', itemName: 'Product', quantity: 2, unit: 'pcs', unitPrice: 100, technicalSpecs: '', sections: [] }]
};

const quotationContext = adaptQuotationToDocumentContext(quotation, settings);
const invoiceContext = adaptInvoiceToDocumentContext(invoice, settings);
assert.equal(resolveField('customer.name', quotationContext).displayValue, 'Zanoun Customer');
assert.equal(resolveField('quotation.number', quotationContext).displayValue, 'QT1001');
assert.equal(resolveField('grandTotal', quotationContext).displayValue, '230.00 SAR');
assert.equal(resolveField('invoice.number', invoiceContext).displayValue, 'INV1001');
assert.equal(resolveField('customer.secret', quotationContext).error?.reason, 'FIELD_NOT_REGISTERED');
assert.equal(resolveField('customer.email', quotationContext, { fallback: '-' }).displayValue, '-');
assert.equal(resolveField('items', quotationContext).repeatable, true);
assert.equal(resolveField('customer', quotationContext).error?.reason, 'UNSUPPORTED_OBJECT');
assert.deepEqual(parseBindings('{{ customer.name }} - {{quotation.number}}').map(binding => binding.key), ['customer.name', 'quotation.number']);
assert.equal(interpolateBindings('Customer: {{customer.name}} / {{customer.phone}}', binding => resolveField(binding.key, quotationContext).displayValue), 'Customer: Zanoun Customer / 111');
assert.equal(interpolateBindings('Escaped \\{{customer.name}}', binding => resolveField(binding.key, quotationContext).displayValue), 'Escaped {{customer.name}}');

const template: DocumentTemplate = {
  id: 'quotation-test', name: 'Test', type: 'quotation', version: 1, status: 'draft', isDefault: false, schemaVersion: 1,
  pages: [{ id: 'page-1', width: 210, height: 297, unit: 'mm', orientation: 'portrait', marginTop: 10, marginRight: 10, marginBottom: 10, marginLeft: 10 }],
  elements: [{ id: 'text-1', type: 'text', x: 0, y: 0, width: 100, height: 10, content: 'Quote {{quotation.number}} for {{customer.name}}', binding: { field: 'customer.name' } }],
  dataBindings: [], settings: { paperSize: 'A4', orientation: 'portrait', unit: 'mm', language: 'en', direction: 'ltr', showHeader: true, showFooter: true, pageNumbering: true, currency: 'SAR', decimalPrecision: 2, taxDisplay: 'separate' },
  createdAt: 1, updatedAt: 1
};
const originalContent = template.elements[0].content;
const result = resolveTemplate(template, quotationContext);
assert.equal(result.template.elements[0].resolvedContent, 'Quote QT1001 for Zanoun Customer');
assert.equal(template.elements[0].content, originalContent);
assert.equal(result.errors.length, 0);
console.log('Phase 2 document template tests passed');
