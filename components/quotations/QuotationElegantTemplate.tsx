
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

const QuotationElegantTemplate: React.FC<QuotationTemplateProps> = ({ quotation, isAr = true, forceQuotation = false }) => {
  const { settings: rawSettings, user } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';
  const secondaryColor = '#4f1928';

  const isInvoice = !!quotation.invoiceNumber && !forceQuotation;

  return (
    <PrintPageLayout
      isAr={isAr}
      customHeader={
        <div className="elegant-header flex justify-between items-center border-b border-gray-100 w-full">
          <div className="flex items-center gap-6">
            {settings.logo && (
              <img src={settings.logo} alt="Logo" className="max-h-24 max-w-[180px] object-contain" referrerPolicy="no-referrer" />
            )}
          </div>
          
          <div className="text-right">
            <h1 className="text-3xl font-black" style={{ color: primaryColor }}>
              {isInvoice ? 'فاتورة مبدئية / PROFORMA INVOICE' : 'عرض سعر / QUOTATION'}
            </h1>
            {isInvoice && (
              <div className="mt-2 flex justify-end">
                <InvoiceQRCode quotation={quotation} isAr={isAr} />
              </div>
            )}
          </div>
        </div>
      }
      customFooter={
        <div className="elegant-footer flex justify-between items-center w-full">
          <div className="space-y-2">
            {!isInvoice && quotation.representative && (
              <div className="mb-4 p-2 border-r-4 bg-[#faf7f1]" style={{ borderColor: primaryColor }}>
                <p className="text-sm font-black text-gray-800">
                    لعناية / {quotation.representative} {quotation.representativeNumber ? `(${normalizeDocumentDigits(quotation.representativeNumber)})` : ''}
                </p>
                {quotation.representativePhone && (
                  <p className="text-xs font-bold text-gray-600 mt-1">
                    هاتف / {quotation.representativePhone}
                  </p>
                )}
              </div>
            )}
            <p className="text-xs font-black text-gray-400 uppercase tracking-widest">معلومات الاتصال</p>
            <p className="text-sm font-bold text-gray-700">{settings.companyPhone || '-'}</p>
            <p className="text-sm font-bold text-gray-700">{settings.companyEmail || '-'}</p>
          </div>
          
          <div className="text-left space-y-2">
            <div className="flex flex-col items-end">
              <div className="w-48 h-12 border-b border-gray-300 mb-2"></div>
              <p className="text-[10px] font-black text-gray-400 uppercase">الختم والتوقيع الرسمي</p>
            </div>
            <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter pt-4">
            تم الإنشاء بواسطة: {user?.username || 'System'} | {formatDocumentDate(new Date(), true)}
            </p>
          </div>
        </div>
      }
    >
      <div 
        id={`quotation-elegant-${quotation.id}`}
        className="quotation-elegant-template relative flex flex-col" 
        dir="rtl"
        style={{ 
          fontFamily: "'Cairo', sans-serif",
          padding: '5mm',
          fontSize: `${settings.quotationFontSize || 12}px`
        }}
      >
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
          
          .elegant-header {
            border-top: 15px solid ${primaryColor};
            padding: 10px 20px;
            background-color: white;
          }

          .elegant-footer {
            border-bottom: 15px solid ${primaryColor};
            border-top: 1px solid #e9e1de;
            padding: 10px 20px;
            background-color: #faf8f5;
          }

          .quotation-elegant-template .table-header {
            background-color: transparent;
            color: black;
            font-weight: 900;
            font-size: 10px;
            line-height: 1.2;
            padding: 5px 6px;
            text-align: center;
            border: 1px solid #e5dad2;
          }

          .quotation-elegant-template .table-cell {
            border: 1px solid #e5dad2;
            padding: 4px 6px;
            font-size: 10px;
            line-height: 1.25;
            font-weight: 700;
            color: ${secondaryColor};
          }

          .quotation-elegant-template table {
            table-layout: fixed;
          }

          .quotation-elegant-template .product-cell {
            overflow-wrap: anywhere;
          }

          .label-box {
            background-color: ${primaryColor};
            color: white;
            padding: 4px 12px;
            font-weight: 900;
            font-size: 11px;
            border-radius: 4px;
            display: inline-block;
            min-width: 100px;
            text-align: center;
          }

          .value-text {
            font-weight: 900;
            font-size: 13px;
            color: #302329;
            margin-right: 12px;
          }
        `}</style>

        {/* Info Section */}
        <div className="px-4 py-4 grid grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="flex items-center">
              <div className="label-box">اسم العميل</div>
              <span className="value-text">{quotation.clientName}</span>
            </div>
            {!isInvoice && quotation.representative && (
              <div className="flex items-center">
                <div className="label-box">اسم المندوب</div>
                <span className="value-text">{quotation.representative}</span>
              </div>
            )}
          </div>
          
          <div className="flex flex-col items-end gap-3">
            <div className="flex items-center">
              <div className="label-box">التاريخ</div>
              <span className="value-text">{formatDocumentDate(quotation.date)}</span>
            </div>
            <div className="flex items-center">
              <div className="label-box">{isInvoice ? 'رقم الفاتورة' : 'رقم عرض السعر'}</div>
              <span className="value-text">#{normalizeDocumentDigits(isInvoice ? quotation.invoiceNumber || '' : quotation.quotationNumber)}</span>
            </div>
          </div>
        </div>

        {!isInvoice && (
          <div className="text-center mt-2">
            <p className="text-xs font-black text-gray-800">يسرنا ان نقدم لكم عرضنا التالي</p>
          </div>
        )}

        {/* Table */}
        <div className="px-4 mt-2 flex-1">
          <table className="w-full border-collapse">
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
                <th className="table-header text-center">#</th>
                <th className="table-header">المنتج</th>
                <th className="table-header text-center">الكمية</th>
                <th className="table-header text-center">سعر الوحدة</th>
                <th className="table-header text-center">الصافي</th>
                <th className="table-header text-center">الضريبة</th>
                <th className="table-header text-center">الاجمالي</th>
              </tr>
            </thead>
            <tbody>
              {quotation.items.map((item, idx) => (
                <tr key={item.id || `quotation-item-${idx}`}>
                  <td className="table-cell text-center align-top">{idx + 1}</td>
                  <td className="table-cell product-cell text-right align-top">
                    <div className="font-black text-gray-700">
                      <span>{item.itemName}</span>
                      {item.specifications && (
                        <span className="mr-2 text-[9px] text-gray-500 font-bold leading-tight inline-block">
                            {item.specifications.split('\n').filter(s => s.trim()).map((s, i) => (
                              <span key={`spec-${item.id}-${i}`} className="ml-1">({s.trim()})</span>
                            ))}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="table-cell text-center align-top whitespace-nowrap">{formatDocumentNumber(item.quantity)}</td>
                  <td className="table-cell text-center align-top whitespace-nowrap">{formatDocumentNumber(item.price)}</td>
                  <td className="table-cell text-center align-top whitespace-nowrap">{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                  <td className="table-cell text-center align-top whitespace-nowrap">{formatDocumentNumber(item.tax || 0)}</td>
                  <td className="table-cell text-center align-top whitespace-nowrap font-black text-gray-800">{formatDocumentNumber(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!isInvoice && (
          <div className="text-center mt-1 mb-2">
            <p className="text-xs font-black text-gray-800">نأمل ان ينال عرضنا هذا قبولكم شاكرين ثقتكم بنا</p>
          </div>
        )}

        {/* Additional Sections */}
        <div className="px-4 mb-2">
          <PrintAdditionalSections 
            isAr={isAr}
            notes={quotation.notes || (isInvoice ? settings.proFormaStandardNotes : settings.quotationStandardNotes)}
            terms={quotation.terms || (isInvoice ? settings.proFormaStandardTerms : settings.quotationStandardTerms)}
            primaryColor={primaryColor}
            layout="quotation"
          />
        </div>

        {/* Summary & Payment */}
        <div className="px-4 mb-4 flex gap-4 items-start">
          <div className="flex-1 p-5 border border-gray-200 rounded-xl bg-gray-50/30">
            <div className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
              {quotation.paymentInfo || (isInvoice ? settings.proFormaStandardPayment : settings.quotationStandardPayment)}
            </div>
          </div>

          <div className="w-1/3 space-y-4">
            <div className="flex justify-between items-center text-gray-500 font-bold">
              <span className="text-sm">الإجمالي الفرعي</span>
              <span className="text-sm">{formatDocumentNumber(quotation.subtotal)}</span>
            </div>
            <div className="flex justify-between items-center text-gray-500 font-bold">
              <span className="text-sm">الضريبة (15%)</span>
              <span className="text-sm">{formatDocumentNumber(quotation.tax)}</span>
            </div>
            <div className="pt-2 border-t-2 border-gray-100 flex flex-nowrap justify-between items-center gap-2">
              <span className="text-[11px] font-black text-gray-800 whitespace-nowrap">الإجمالي النهائي</span>
              <span className="text-sm font-black whitespace-nowrap shrink-0" style={{ color: primaryColor }}>{formatDocumentNumber(quotation.total)} {normalizeDocumentDigits(settings.currency)}</span>
            </div>
            <div className="mt-8 text-center">
              <p className="text-[10px] font-bold text-gray-400 italic">
                {(isInvoice ? settings.proFormaStandardFooter : settings.quotationStandardFooter) || 'شكراً لتعاملكم معنا'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </PrintPageLayout>
  );
};

export default QuotationElegantTemplate;
