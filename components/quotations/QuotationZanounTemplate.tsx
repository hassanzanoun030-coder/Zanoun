
import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { PrintAdditionalSections, InvoiceQRCode, PrintPageLayout } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface QuotationTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
  forceQuotation?: boolean;
}

const QuotationZanounTemplate: React.FC<QuotationTemplateProps> = ({ quotation, isAr = true, forceQuotation = false }) => {
  const { settings: rawSettings, user } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';
  const secondaryColor = '#4f1928';

  const isInvoice = !!quotation.invoiceNumber && !forceQuotation;

  return (
    <PrintPageLayout
      isAr={isAr}
      customHeader={
        <div className="zanoun-header w-full">
          <div className="flex items-center gap-4">
            {settings.logo ? (
              <div className="flex h-20 w-28 items-center justify-center rounded-xl border border-white/30 bg-white p-2 shadow-sm">
                <img src={settings.logo} alt="Logo" className="max-h-full max-w-full object-contain" referrerPolicy="no-referrer" />
              </div>
            ) : (
              <div className="zanoun-logo">{settings.companyName || 'Zanoun Systems'}</div>
            )}
          </div>
          <div className="zanoun-title">
            {isInvoice ? (isAr ? 'فاتورة مبدئية' : 'Proforma Invoice') : (isAr ? 'عرض سعر' : 'Quotation')}
          </div>
        </div>
      }
      customFooter={
        <div className="zanoun-footer w-full">
          <div className="flex justify-between items-center px-10">
            <div>{settings.companyName || 'Zanoun Systems'}</div>
            <div className="flex items-center gap-1">
              <span>{isAr ? 'صفحة' : 'Page'}</span>
              <span className="print-page-number"></span>
            </div>
            <div>{isAr ? 'جميع الحقوق محفوظة ©' : 'All Rights Reserved ©'} {new Date().getFullYear()}</div>
          </div>
        </div>
      }
    >
      <div 
        id={`quotation-zanoun-${quotation.id}`}
        className="quotation-zanoun-template relative flex flex-col" 
        dir={isAr ? 'rtl' : 'ltr'}
        style={{ 
          fontFamily: isAr ? "'Cairo', sans-serif" : "'Inter', sans-serif",
          padding: '0',
          fontSize: `${settings.quotationFontSize || 12}px`
        }}
      >
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&family=Inter:wght@400;700;900&display=swap');
          
          .zanoun-header {
            background: linear-gradient(90deg, ${primaryColor}, ${secondaryColor});
            color: white;
            border-bottom: 4px solid #c9a66b;
            padding: 10px 20px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .zanoun-logo {
            font-size: 24px;
            font-weight: 900;
          }

          .zanoun-title {
            font-size: 28px;
            font-weight: 900;
          }

          .info-section {
            padding: 10px 20px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }

          .label-tag {
            background: ${secondaryColor};
            color: white;
            padding: 6px 15px;
            margin-bottom: 8px;
            display: inline-block;
            font-weight: 900;
            font-size: 12px;
            border-radius: 4px;
          }

          .value-box {
            font-weight: 700;
            font-size: 15px;
            color: #302329;
          }

          .quotation-zanoun-template table {
            width: calc(100% - 40px);
            margin: 10px 20px;
            border-collapse: collapse;
            background: white;
            table-layout: fixed;
          }

          .quotation-zanoun-template th {
            background: ${primaryColor};
            color: white;
            padding: 8px 4px;
            font-weight: 900;
            font-size: 13px;
            text-align: center;
            border: 1px solid ${primaryColor};
          }

          .quotation-zanoun-template td {
            border: 1px solid #e9e1de;
            padding: 8px 4px;
            text-align: center;
            font-size: 13px;
            font-weight: 700;
          }

          .quotation-zanoun-template .product-cell {
            overflow-wrap: anywhere;
          }

          .summary-container {
            padding: 10px 20px;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
          }

          .summary-box {
            width: 280px;
            background: ${primaryColor};
            color: white;
            padding: 25px;
            border-radius: 15px;
          }

          .summary-item {
            display: flex;
            justify-content: space-between;
            margin: 12px 0;
            font-size: 14px;
            border-bottom: 1px solid rgba(255,255,255,0.1);
            padding-bottom: 8px;
          }

          .summary-total {
            margin-top: 15px;
            padding-top: 15px;
            border-top: 2px solid rgba(255,255,255,0.3);
            font-size: 18px;
            font-weight: 900;
            display: flex;
            justify-content: space-between;
          }

          .notes-container {
            padding: 0 20px 20px;
            display: flex;
            gap: 10px;
          }

          .note-box {
            flex: 1;
            background: #faf8f5;
            padding: 20px;
            border-radius: 12px;
            border: 1px solid #e9e1de;
          }

          .note-title {
            font-weight: 900;
            font-size: 11px;
            color: ${secondaryColor};
            text-transform: uppercase;
            margin-bottom: 10px;
            display: block;
          }

          .note-content {
            font-size: 12px;
            font-weight: 700;
            color: #786a6a;
            line-height: 1.6;
            white-space: pre-line;
          }

          .zanoun-footer {
            background: ${primaryColor};
            color: white;
            text-align: center;
            padding: 20px;
          }

          .qr-container {
            display: flex;
            justify-content: center;
            margin-bottom: 10px;
          }
        `}</style>

        {/* Info Section */}
        <div className="info-section">
          <div className="space-y-6">
            <div>
              <span className="label-tag">{isAr ? 'العميل' : 'Client'}</span>
              <div className="value-box">{quotation.clientName}</div>
            </div>
            {!isInvoice && quotation.representative && (
              <div>
                <span className="label-tag">{isAr ? 'اسم المندوب' : 'Representative'}</span>
                <div className="value-box">{quotation.representative}</div>
              </div>
            )}
          </div>

          <div className="space-y-6 text-left" dir="ltr">
            <div className={isAr ? 'text-right' : 'text-left'}>
              <span className="label-tag">{isAr ? 'التاريخ' : 'Date'}</span>
              <div className="value-box">{formatDocumentDate(quotation.date)}</div>
            </div>
            <div className={isAr ? 'text-right' : 'text-left'}>
              <span className="label-tag">{isAr ? (isInvoice ? 'رقم الفاتورة' : 'رقم عرض السعر') : (isInvoice ? 'Invoice No.' : 'Quotation No.')}</span>
              <div className="value-box">#{normalizeDocumentDigits(isInvoice ? quotation.invoiceNumber || '' : (quotation.quotationNumber || quotation.id))}</div>
            </div>
            <div className="flex justify-end">
              {isInvoice && <InvoiceQRCode quotation={quotation} isAr={isAr} />}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1">
          <table>
            <colgroup>
              <col style={{ width: '4%' }} />
              <col style={{ width: '40%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '11%' }} />
              <col style={{ width: '11%' }} />
              <col style={{ width: '13%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>#</th>
                <th style={{ textAlign: isAr ? 'right' : 'left' }}>{isAr ? 'اسم الصنف' : 'Item Name'}</th>
                <th>{isAr ? 'الكمية' : 'Qty'}</th>
                <th>{isAr ? 'سعر الوحدة' : 'Unit Price'}</th>
                <th>{isAr ? 'الصافي' : 'Net'}</th>
                <th>{isAr ? 'الضريبة' : 'Tax'}</th>
                <th>{isAr ? 'الإجمالي' : 'Total'}</th>
              </tr>
            </thead>
            <tbody>
              {quotation.items.map((item, idx) => (
                <tr key={item.id || `quotation-item-${idx}`}>
                  <td>{idx + 1}</td>
                  <td className="product-cell" style={{ textAlign: isAr ? 'right' : 'left' }}>
                    <div className="font-black">{item.itemName}</div>
                    {item.specifications && (
                      <div className="text-[10px] text-gray-500 font-bold mt-1">
                        {item.specifications}
                      </div>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDocumentNumber(item.quantity)} {item.unit}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDocumentNumber(item.price)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDocumentNumber(item.tax || 0)}</td>
                  <td style={{ color: primaryColor, fontWeight: 900, whiteSpace: 'nowrap' }}>{formatDocumentNumber(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Notes */}
        <div className="px-[10px] space-y-2 mb-2">
          <div className="p-5 bg-gray-50/50 border border-gray-200 rounded-xl">
            <div className="text-[12px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
              {quotation.terms || settings.quotationStandardTerms}
            </div>
          </div>
          <div className="p-5 bg-gray-50/50 border border-gray-200 rounded-xl">
            <div className="text-[12px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
              {quotation.notes || settings.quotationStandardNotes}
            </div>
          </div>
        </div>

        {/* Summary & Payment */}
        <div className="px-[10px] pb-2 flex gap-4 items-start">
          <div className="flex-1 p-5 bg-gray-50/50 border border-gray-200 rounded-xl">
            <div className="text-[12px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
              {quotation.paymentInfo || settings.quotationStandardPayment}
            </div>
          </div>

          <div className="w-[280px] text-white p-6 rounded-2xl" style={{ backgroundColor: primaryColor }}>
            <div className="flex justify-between mb-3 pb-3 border-b border-white/10 text-sm">
              <span>{isAr ? 'الإجمالي الفرعي' : 'Subtotal'}</span>
              <span className="font-bold">{formatDocumentNumber(quotation.subtotal)}</span>
            </div>
            <div className="flex justify-between mb-3 pb-3 border-b border-white/10 text-sm">
              <span>{isAr ? 'الضريبة (15%)' : 'VAT (15%)'}</span>
              <span className="font-bold">{formatDocumentNumber(quotation.tax)}</span>
            </div>
            <div className="flex justify-between pt-2 text-lg font-black">
              <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
              <span>{formatDocumentNumber(quotation.total)} {normalizeDocumentDigits(settings.currency)}</span>
            </div>
          </div>
        </div>

        {/* Representative Info */}
        {quotation.representative && (
          <div className="px-[10px] pb-2">
            <div className="p-4 border-r-4 bg-[#faf7f1] rounded-lg" style={{ borderColor: primaryColor }}>
              <p className="text-sm font-black text-gray-800">
                {isAr ? 'لعناية /' : 'Attention /'} {quotation.representative} {quotation.representativeNumber ? `(${normalizeDocumentDigits(quotation.representativeNumber)})` : ''}
              </p>
              {quotation.representativePhone && (
                <p className="text-xs font-bold text-gray-600 mt-1">
                  {isAr ? 'هاتف /' : 'Phone /'} {quotation.representativePhone}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </PrintPageLayout>
  );
};

export default QuotationZanounTemplate;
