import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { InvoiceQRCode, PrintAdditionalSections, PrintPageLayout } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface BrandedDocumentTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
  forceQuotation?: boolean;
  layout: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
}

const BrandedDocumentTemplate: React.FC<BrandedDocumentTemplateProps> = ({
  quotation,
  isAr = true,
  forceQuotation = false,
  layout,
}) => {
  const { settings: rawSettings } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);
  const isInvoice = Boolean(quotation.invoiceNumber) && !forceQuotation;
  const title = isInvoice
    ? (isAr ? 'فاتورة ضريبية' : 'TAX INVOICE')
    : (isAr ? 'عرض سعر' : 'QUOTATION');
  const documentNumber = isInvoice ? quotation.invoiceNumber : quotation.quotationNumber;
  const companyContact = [
    settings.companyAddress,
    settings.companyPhone,
    settings.companyEmail,
    settings.companyTaxNumber,
  ].filter(Boolean).join(' • ');
  const formatAmount = formatDocumentNumber;
  const details = [
    { label: isAr ? 'العميل' : 'CLIENT', value: quotation.clientName },
    { label: isAr ? 'رقم المستند' : 'DOCUMENT NO.', value: documentNumber },
    { label: isAr ? 'التاريخ' : 'DATE', value: formatDocumentDate(quotation.date) },
    { label: isAr ? 'صالح حتى' : 'VALID UNTIL', value: formatDocumentDate(quotation.validUntil) },
    { label: isAr ? 'العنوان' : 'ADDRESS', value: quotation.clientAddress },
    { label: isAr ? 'الهاتف' : 'PHONE', value: quotation.clientPhone },
    { label: isAr ? 'البريد الإلكتروني' : 'EMAIL', value: quotation.clientEmail },
    { label: isAr ? 'المندوب' : 'REPRESENTATIVE', value: quotation.representative },
  ].filter((detail) => detail.value);

  const signatures = [
    {
      title: isAr ? 'توقيع العميل' : 'Client Signature',
      image: quotation.recipientSignature,
    },
    {
      title: isAr ? 'اعتماد الشركة' : 'Company Approval',
      image: settings.generalManagerSignature,
    },
  ];

  return (
    <PrintPageLayout
      isAr={isAr}
      className={`zanoun-document-page zanoun-document-page-${layout}`}
      customHeader={
        <header className="zanoun-document-header" dir={isAr ? 'rtl' : 'ltr'}>
          <div className="zanoun-document-brand">
            {settings.logo && (
              <div className="zanoun-document-logo">
                <img src={settings.logo} alt={settings.companyName || 'Zanoun'} referrerPolicy="no-referrer" />
              </div>
            )}
            <div className="zanoun-document-company">
              <strong>{settings.companyName || 'Zanoun Systems'}</strong>
              <span>{normalizeDocumentDigits(companyContact)}</span>
            </div>
          </div>
          <div className="zanoun-document-heading">
            <span className="zanoun-document-eyebrow">{isInvoice ? 'INVOICE' : 'SALES OFFER'}</span>
            <h1>{title}</h1>
            <div className="zanoun-document-number">
              <span>{isAr ? 'رقم المستند' : 'REFERENCE'}</span>
              <strong>{normalizeDocumentDigits(documentNumber || '-')}</strong>
            </div>
            {isInvoice && <InvoiceQRCode quotation={quotation} isAr={isAr} />}
          </div>
        </header>
      }
      signatures={signatures}
    >
      <div className={`zanoun-document-content zanoun-document-content-${layout}`} dir={isAr ? 'rtl' : 'ltr'}>
        <style>{`
          .zanoun-document-page {
            --doc-primary: #702638;
            --doc-deep: #4f1928;
            --doc-gold: #c9a66b;
            --doc-cream: #faf7f1;
            color: #302329;
            font-family: 'Tajawal', 'Cairo', sans-serif;
          }
          .zanoun-document-header {
            min-height: 31mm;
            padding: 5mm 7mm;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8mm;
            position: relative;
            overflow: hidden;
            border-bottom: 1.5mm solid var(--doc-gold);
            background: white;
          }
          .zanoun-document-brand { display: flex; align-items: center; gap: 4mm; min-width: 0; }
          .zanoun-document-logo {
            width: 23mm;
            height: 23mm;
            flex: 0 0 23mm;
            display: grid;
            place-items: center;
            padding: 2mm;
            border: 1px solid rgba(112, 38, 56, .12);
            border-radius: 2mm;
            background: white;
            box-shadow: 0 2mm 5mm rgba(48, 35, 41, .12);
          }
          .zanoun-document-logo img { width: 100%; height: 100%; object-fit: contain; }
          .zanoun-document-company { display: flex; flex-direction: column; gap: 1.5mm; }
          .zanoun-document-company strong { color: var(--doc-primary); font-size: 15pt; font-weight: 900; }
          .zanoun-document-company span { color: #786a6a; font-size: 8pt; font-weight: 700; }
          .zanoun-document-heading { display: flex; flex-direction: column; align-items: flex-end; gap: 1mm; }
          .zanoun-document-heading h1 { margin: 0; color: var(--doc-primary); font-size: 21pt; font-weight: 900; line-height: 1.15; }
          .zanoun-document-eyebrow { color: #80612b; font-size: 7pt; font-weight: 900; letter-spacing: .18em; }
          .zanoun-document-number { display: flex; align-items: center; gap: 2mm; color: #786a6a; font-size: 8pt; }
          .zanoun-document-number strong { color: var(--doc-primary); font-size: 10pt; font-weight: 900; }
          .zanoun-document-content { padding: 5mm 7mm; font-size: 9pt; }
          .zanoun-document-meta { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2mm; margin-bottom: 5mm; }
          .zanoun-document-meta-item { min-width: 0; padding: 2.5mm; border: 1px solid #e8dfd8; border-radius: 1.5mm; background: var(--doc-cream); }
          .zanoun-document-meta-item span { display: block; margin-bottom: 1mm; color: #6f5f5f; font-size: 7pt; font-weight: 900; }
          .zanoun-document-meta-item strong { display: block; overflow-wrap: anywhere; color: #302329; font-size: 9pt; font-weight: 800; }
          .zanoun-document-intro { margin: 0 0 3mm; color: var(--doc-deep); font-weight: 800; }
          .zanoun-document-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          .zanoun-document-table th { padding: 2.5mm 2mm; background: var(--doc-primary); color: white; font-size: 8pt; font-weight: 900; text-align: center; border: 1px solid var(--doc-primary); }
          .zanoun-document-table td { padding: 2.5mm 2mm; border-bottom: 1px solid #e8dfd8; color: #302329; font-size: 8pt; font-weight: 700; vertical-align: top; }
          .zanoun-document-table tbody tr:nth-child(even) { background: #faf7f1; }
          .zanoun-document-item { overflow-wrap: anywhere; }
          .zanoun-document-item strong { display: block; color: var(--doc-deep); }
          .zanoun-document-specs { display: block; margin-top: 1mm; color: #786a6a; font-size: 7pt; white-space: pre-line; }
          .zanoun-document-bottom { display: grid; grid-template-columns: 1.1fr .9fr; gap: 5mm; align-items: start; margin-top: 5mm; }
          .zanoun-document-payment { min-height: 23mm; padding: 3mm; border-inline-start: 1.5mm solid var(--doc-gold); border-radius: 1mm; background: var(--doc-cream); }
          .zanoun-document-payment h2,.zanoun-document-totals h2 { margin: 0 0 2mm; color: var(--doc-primary); font-size: 8pt; font-weight: 900; }
          .zanoun-document-payment p { margin: 0; color: #51454a; font-size: 8pt; font-weight: 700; white-space: pre-line; }
          .zanoun-document-totals { border: 1px solid #e8dfd8; border-radius: 1.5mm; overflow: hidden; }
          .zanoun-document-total-row { display: flex; justify-content: space-between; gap: 3mm; padding: 2mm 3mm; border-bottom: 1px solid #eee8e2; color: #786a6a; font-size: 8pt; font-weight: 800; }
          .zanoun-document-total-final { padding: 3mm; background: var(--doc-primary); color: white; font-size: 11pt; font-weight: 900; }
          .zanoun-document-additional { margin-top: 4mm; }
          .zanoun-document-greeting { margin: 4mm 0 0; color: var(--doc-primary); font-size: 8pt; font-weight: 800; text-align: center; }
          .zanoun-document-page-1 .zanoun-document-header { min-height: 35mm; padding-inline: 8mm; background: var(--doc-primary); color: white; }
          .zanoun-document-page-1 .zanoun-document-heading h1,.zanoun-document-page-1 .zanoun-document-company strong { color: white; }
          .zanoun-document-page-1 .zanoun-document-eyebrow { color: #f5dfb1; }
          .zanoun-document-page-1 .zanoun-document-company span,.zanoun-document-page-1 .zanoun-document-number { color: #f5dfb1; }
          .zanoun-document-page-1 .zanoun-document-number strong { color: white; }
          .zanoun-document-page-2 .zanoun-document-header { justify-content: center; flex-direction: column; text-align: center; border-block: 1mm double var(--doc-gold); }
          .zanoun-document-page-2 .zanoun-document-brand,.zanoun-document-page-2 .zanoun-document-heading { align-items: center; }
          .zanoun-document-page-2 .zanoun-document-brand { flex-direction: column; gap: 1mm; }
          .zanoun-document-page-2 .zanoun-document-logo { border: 0; box-shadow: none; }
          .zanoun-document-page-2 .zanoun-document-company { align-items: center; }
          .zanoun-document-page-2 .zanoun-document-meta { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .zanoun-document-page-3 .zanoun-document-header { min-height: 38mm; border-inline-start: 9mm solid var(--doc-primary); border-bottom: 1px solid #e8dfd8; }
          .zanoun-document-page-3 .zanoun-document-logo { border-radius: 0; box-shadow: none; border-inline-end: 1mm solid var(--doc-gold); }
          .zanoun-document-page-3 .zanoun-document-heading { align-items: flex-start; padding-inline-start: 5mm; }
          .zanoun-document-page-3 .zanoun-document-eyebrow { color: var(--doc-primary); }
          .zanoun-document-page-3 .zanoun-document-content { padding-inline-start: 11mm; border-inline-start: 1px solid var(--doc-gold); }
          .zanoun-document-page-3 .zanoun-document-meta { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .zanoun-document-page-3 .zanoun-document-meta-item { border: 0; border-bottom: 1px solid #e8dfd8; border-radius: 0; background: transparent; }
          .zanoun-document-page-3 .zanoun-document-table th { background: white; color: var(--doc-primary); border: 0; border-bottom: 1mm solid var(--doc-gold); }
          .zanoun-document-page-3 .zanoun-document-table td { border-bottom: 1px solid #e8dfd8; }
          .zanoun-document-page-4 .zanoun-document-header { background: var(--doc-cream); border-top: 4mm solid var(--doc-gold); border-bottom: 0; }
          .zanoun-document-page-4 .zanoun-document-logo { width: 28mm; height: 28mm; flex-basis: 28mm; transform: rotate(-3deg); }
          .zanoun-document-page-4 .zanoun-document-heading h1 { padding: 2mm 4mm; background: var(--doc-primary); color: white; border-radius: 1mm 5mm 1mm 5mm; }
          .zanoun-document-page-4 .zanoun-document-meta-item { border-radius: 8mm; text-align: center; }
          .zanoun-document-page-4 .zanoun-document-table { border: 1px solid var(--doc-gold); }
          .zanoun-document-page-4 .zanoun-document-table th { background: var(--doc-cream); color: var(--doc-primary); border-color: var(--doc-gold); }
          .zanoun-document-page-4 .zanoun-document-table td { border: 1px solid #e8dfd8; }
          .zanoun-document-page-4 .zanoun-document-total-final { border-radius: 0 0 0 8mm; }
          .zanoun-document-page-5 .zanoun-document-header { flex-direction: column; justify-content: center; text-align: center; border: 1px solid var(--doc-primary); border-bottom: 3mm solid var(--doc-gold); }
          .zanoun-document-page-5 .zanoun-document-brand,.zanoun-document-page-5 .zanoun-document-heading { align-items: center; }
          .zanoun-document-page-5 .zanoun-document-brand { flex-direction: row; }
          .zanoun-document-page-5 .zanoun-document-logo { width: 18mm; height: 18mm; flex-basis: 18mm; border-radius: 50%; }
          .zanoun-document-page-5 .zanoun-document-meta { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .zanoun-document-page-5 .zanoun-document-table th { background: var(--doc-gold); color: var(--doc-deep); border-color: white; }
          .zanoun-document-page-5 .zanoun-document-table td { text-align: center; border: 1px solid #e8dfd8; }
          .zanoun-document-page-5 .zanoun-document-item { text-align: start !important; }
          .zanoun-document-page-5 .zanoun-document-bottom { grid-template-columns: 1fr; }
          .zanoun-document-page-5 .zanoun-document-totals { width: 70%; justify-self: center; }
          .zanoun-document-page-5 .zanoun-document-total-final { background: var(--doc-deep); }
          .zanoun-document-page-6 .zanoun-document-header { min-height: 43mm; background: var(--doc-deep); border-bottom: 2mm solid var(--doc-gold); }
          .zanoun-document-page-6 .zanoun-document-logo { order: 2; width: 29mm; height: 29mm; flex-basis: 29mm; border: 0; }
          .zanoun-document-page-6 .zanoun-document-brand { flex-direction: row-reverse; }
          .zanoun-document-page-6 .zanoun-document-heading h1,.zanoun-document-page-6 .zanoun-document-company strong,.zanoun-document-page-6 .zanoun-document-number strong { color: white; }
          .zanoun-document-page-6 .zanoun-document-eyebrow { color: #f5dfb1; }
          .zanoun-document-page-6 .zanoun-document-company span,.zanoun-document-page-6 .zanoun-document-number { color: #f5dfb1; }
          .zanoun-document-page-6 .zanoun-document-meta { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .zanoun-document-page-6 .zanoun-document-meta-item { background: white; border-inline-start: 1mm solid var(--doc-gold); }
          .zanoun-document-page-6 .zanoun-document-table th { background: var(--doc-deep); border-color: var(--doc-gold); }
          .zanoun-document-page-6 .zanoun-document-table td { border: 1px solid #e8dfd8; }
          .zanoun-document-page-6 .zanoun-document-total-final { background: var(--doc-deep); }
          .zanoun-document-page-7 .zanoun-document-header { min-height: 26mm; border: 0; border-bottom: 1px solid #ded5cf; }
          .zanoun-document-page-7 .zanoun-document-logo { width: 17mm; height: 17mm; flex-basis: 17mm; border: 0; box-shadow: none; padding: 0; }
          .zanoun-document-page-7 .zanoun-document-company strong { font-size: 11pt; }
          .zanoun-document-page-7 .zanoun-document-heading h1 { font-size: 26pt; }
          .zanoun-document-page-7 .zanoun-document-meta { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 4mm; border-bottom: 1px solid #ded5cf; }
          .zanoun-document-page-7 .zanoun-document-meta-item { padding: 2mm 0; border: 0; border-radius: 0; border-bottom: 1px solid #eee8e2; background: white; }
          .zanoun-document-page-7 .zanoun-document-table th { background: white; color: var(--doc-primary); border: 0; border-bottom: 2px solid var(--doc-primary); }
          .zanoun-document-page-7 .zanoun-document-table td { border-bottom: 1px solid #ded5cf; }
          .zanoun-document-page-7 .zanoun-document-table tbody tr:nth-child(even) { background: white; }
          .zanoun-document-page-7 .zanoun-document-bottom { grid-template-columns: .8fr 1.2fr; }
          .zanoun-document-page-7 .zanoun-document-total-final { background: white; border-top: 2px solid var(--doc-primary); color: var(--doc-primary); }
          .zanoun-document-page-7 .zanoun-document-meta { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .zanoun-document-page-8 .zanoun-document-header { min-height: 38mm; background: var(--doc-deep); border-inline-end: 8mm solid var(--doc-gold); flex-direction: row-reverse; }
          .zanoun-document-page-8 .zanoun-document-brand { flex-direction: column; align-items: center; }
          .zanoun-document-page-8 .zanoun-document-logo { width: 25mm; height: 25mm; flex-basis: 25mm; }
          .zanoun-document-page-8 .zanoun-document-company { align-items: center; text-align: center; }
          .zanoun-document-page-8 .zanoun-document-heading { align-items: flex-start; }
          .zanoun-document-page-8 .zanoun-document-heading h1,.zanoun-document-page-8 .zanoun-document-company strong,.zanoun-document-page-8 .zanoun-document-number strong { color: white; }
          .zanoun-document-page-8 .zanoun-document-eyebrow { color: #f5dfb1; }
          .zanoun-document-page-8 .zanoun-document-company span,.zanoun-document-page-8 .zanoun-document-number { color: #f5dfb1; }
          .zanoun-document-page-8 .zanoun-document-meta-item { background: #fff; }
          .zanoun-document-page-8 .zanoun-document-total-final { background: var(--doc-deep); }
        `}</style>

        <div className="zanoun-document-meta">
          {details.map((detail) => (
            <div className="zanoun-document-meta-item" key={detail.label}>
              <span>{detail.label}</span>
              <strong>{typeof detail.value === 'string' ? normalizeDocumentDigits(detail.value) : detail.value}</strong>
            </div>
          ))}
        </div>

        {!isInvoice && (
          <p className="zanoun-document-intro">
            {isAr ? 'يسعدنا تقديم عرضنا لكم، ونأمل أن يلبي تطلعاتكم.' : 'We are pleased to present our offer for your consideration.'}
          </p>
        )}

        <table className="zanoun-document-table">
          <colgroup>
            <col style={{ width: '6%' }} />
            <col style={{ width: '38%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '14%' }} />
          </colgroup>
          <thead>
            <tr>
              <th>{isAr ? 'م' : 'No.'}</th>
              <th>{isAr ? 'الوصف' : 'DESCRIPTION'}</th>
              <th>{isAr ? 'الكمية' : 'QTY'}</th>
              <th>{isAr ? 'سعر الوحدة' : 'UNIT PRICE'}</th>
              <th>{isAr ? 'الصافي' : 'NET'}</th>
              <th>{isAr ? 'الضريبة' : 'TAX'}</th>
              <th>{isAr ? 'الإجمالي' : 'TOTAL'}</th>
            </tr>
          </thead>
          <tbody>
            {quotation.items.map((item, index) => (
              <tr key={item.id || `branded-document-item-${index}`}>
                <td style={{ textAlign: 'center' }}>{index + 1}</td>
                <td className="zanoun-document-item">
                  <strong>{normalizeDocumentDigits(item.itemName)}</strong>
                  {item.specifications && <span className="zanoun-document-specs">{normalizeDocumentDigits(item.specifications)}</span>}
                </td>
                <td style={{ textAlign: 'center' }}>{formatAmount(item.quantity)} {item.unit || ''}</td>
                <td style={{ textAlign: 'center' }}>{formatAmount(item.price)}</td>
                <td style={{ textAlign: 'center' }}>{formatAmount(item.net ?? item.price * item.quantity)}</td>
                <td style={{ textAlign: 'center' }}>{formatAmount(item.tax)}</td>
                <td style={{ textAlign: 'center', fontWeight: 900 }}>{formatAmount(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!isInvoice && <p className="zanoun-document-greeting">{settings.quotationStandardFooter || (isAr ? 'نشكركم على ثقتكم، ونتطلع إلى العمل معكم.' : 'Thank you for your trust. We look forward to working with you.')}</p>}
        {isInvoice && settings.proFormaStandardFooter && <p className="zanoun-document-greeting">{settings.proFormaStandardFooter}</p>}

        <div className="zanoun-document-bottom">
          <div>
            <div className="zanoun-document-payment">
              <h2>{isAr ? 'معلومات الدفع' : 'PAYMENT INFORMATION'}</h2>
              <p>{normalizeDocumentDigits(quotation.paymentInfo || (isInvoice ? settings.proFormaStandardPayment : settings.quotationStandardPayment) || '-')}</p>
            </div>
            <div className="zanoun-document-additional">
              <PrintAdditionalSections
                isAr={isAr}
                notes={normalizeDocumentDigits(quotation.notes || (isInvoice ? settings.proFormaStandardNotes : settings.quotationStandardNotes) || '-')}
                terms={normalizeDocumentDigits(quotation.terms || (isInvoice ? settings.proFormaStandardTerms : settings.quotationStandardTerms) || '-')}
                primaryColor="#702638"
                layout="quotation"
              />
            </div>
          </div>
          <div className="zanoun-document-totals">
            <h2 style={{ padding: '2.5mm 3mm 0' }}>{isAr ? 'ملخص المبالغ' : 'AMOUNT SUMMARY'}</h2>
            <div className="zanoun-document-total-row">
              <span>{isAr ? 'الإجمالي الفرعي' : 'Subtotal'}</span>
              <span>{formatAmount(quotation.subtotal)}</span>
            </div>
            <div className="zanoun-document-total-row">
              <span>{isAr ? 'الضريبة' : 'Tax'}</span>
              <span>{formatAmount(quotation.tax)}</span>
            </div>
            <div className="zanoun-document-total-final">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '3mm' }}>
                <span>{isAr ? 'الإجمالي النهائي' : 'GRAND TOTAL'}</span>
                <span>{formatAmount(quotation.total)} {normalizeDocumentDigits(settings.currency)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PrintPageLayout>
  );
};

export default BrandedDocumentTemplate;
