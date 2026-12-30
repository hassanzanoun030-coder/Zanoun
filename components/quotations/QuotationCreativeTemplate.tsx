
import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { PrintAdditionalSections, InvoiceQRCode } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface QuotationTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
  forceQuotation?: boolean;
}

const QuotationCreativeTemplate: React.FC<QuotationTemplateProps> = ({ quotation, isAr = true, forceQuotation = false }) => {
  const { settings: rawSettings, user } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';
  const secondaryColor = '#4f1928';
  const accentColor = '#c9a66b';

  const isInvoice = !!quotation.invoiceNumber && !forceQuotation;

  return (
    <div 
      id={`quotation-creative-${quotation.id}`}
      className="quotation-creative-template a4-page relative flex flex-col"
      data-app-table-selection-ignore-descendants
      data-disable-app-table-hover
      dir="rtl"
      style={{ 
        fontFamily: "'Cairo', sans-serif",
        padding: '0',
        fontSize: `${settings.quotationFontSize || 12}px`
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
        
        .creative-bg {
          position: absolute;
          top: -100px;
          right: -100px;
          width: 400px;
          height: 400px;
          background: radial-gradient(circle, ${primaryColor}22 0%, transparent 70%);
          border-radius: 50%;
          z-index: 0;
        }

        .creative-bg-2 {
          position: absolute;
          bottom: -150px;
          left: -150px;
          width: 500px;
          height: 500px;
          background: radial-gradient(circle, ${accentColor}11 0%, transparent 70%);
          border-radius: 50%;
          z-index: 0;
        }

        .header-bar {
          height: 12px;
          background: linear-gradient(to left, ${primaryColor}, ${secondaryColor}, ${accentColor});
        }

        .table-header {
          background-color: transparent;
          color: black;
          font-weight: 900;
          font-size: 11px;
          padding: 8px 4px;
          text-align: center;
          border: 1px solid #e5dad2;
        }

        .table-cell {
          padding: 8px 4px;
          font-size: 12px;
          font-weight: 700;
          border: 1px solid #e5dad2;
          color: #5a4b4d;
        }

        .quotation-creative-template table {
          table-layout: fixed;
        }

        .quotation-creative-template .product-cell {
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

      <div className="header-bar w-full"></div>
      
      <div className="creative-bg"></div>
      <div className="creative-bg-2"></div>

      <div className="relative z-10 px-4 pt-4 flex justify-between items-center border-b border-gray-100 pb-6">
        <div className="flex items-center gap-4">
          {settings.logo && (
            <div className="p-2 bg-white rounded-2xl shadow-sm border border-gray-100">
              <img src={settings.logo} alt="Logo" className="max-h-24 max-w-[180px] object-contain" referrerPolicy="no-referrer" />
            </div>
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

      {/* Info Section */}
      <div className="relative z-10 px-4 py-4 grid grid-cols-2 gap-4">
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
        <div className="text-center mt-2 relative z-10">
          <p className="text-xs font-black text-gray-800">يسرنا ان نقدم لكم عرضنا التالي</p>
        </div>
      )}

      <div className="px-4 mt-2 flex-1 relative z-10">
        <div className="rounded-3xl overflow-hidden border border-gray-100 shadow-sm bg-white/80 backdrop-blur-sm">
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
                <th className="table-header">#</th>
                <th className="table-header text-right">المنتج</th>
                <th className="table-header">الكمية</th>
                <th className="table-header">سعر الوحدة</th>
                <th className="table-header">الصافي</th>
                <th className="table-header">الضريبة</th>
                <th className="table-header">الاجمالي</th>
              </tr>
            </thead>
            <tbody>
              {quotation.items.map((item, idx) => (
                <tr key={item.id || `quotation-item-${idx}`} className="group hover:bg-[#faf7f1] transition-colors">
                  <td className="table-cell text-center text-gray-400 align-top">{idx + 1}</td>
                  <td className="table-cell product-cell text-right text-gray-700 align-top">
                    <div className="font-black">
                      <span>{item.itemName}</span>
                      {item.specifications && (
                        <span className="mr-2 text-[10px] text-gray-500 font-bold leading-relaxed inline-block">
                            {item.specifications.split('\n').filter(s => s.trim()).map((s, i) => (
                              <span key={`spec-${item.id}-${i}`} className="ml-1">({s.trim()})</span>
                            ))}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="table-cell text-center text-gray-600 align-top whitespace-nowrap">{formatDocumentNumber(item.quantity)}</td>
                  <td className="table-cell text-center text-gray-600 align-top whitespace-nowrap">{formatDocumentNumber(item.price)}</td>
                  <td className="table-cell text-center text-gray-600 align-top whitespace-nowrap">{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                  <td className="table-cell text-center text-gray-600 align-top whitespace-nowrap">{formatDocumentNumber(item.tax || 0)}</td>
                  <td className="table-cell text-center font-black align-top whitespace-nowrap" style={{ color: primaryColor }}>{formatDocumentNumber(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {!isInvoice && (
        <div className="text-center mt-1 mb-2 relative z-10">
          <p className="text-xs font-black text-gray-800">نأمل ان ينال عرضنا هذا قبولكم شاكرين ثقتكم بنا</p>
        </div>
      )}

      {/* Additional Sections */}
      <div className="px-4 mb-2 relative z-10">
        <PrintAdditionalSections 
          isAr={isAr}
          notes={quotation.notes || (isInvoice ? settings.proFormaStandardNotes : settings.quotationStandardNotes)}
          terms={quotation.terms || (isInvoice ? settings.proFormaStandardTerms : settings.quotationStandardTerms)}
          primaryColor={primaryColor}
          layout="quotation"
        />
      </div>

      <div className="px-4 mb-4 flex gap-4 items-start relative z-10">
        <div className="flex-1 p-5 border border-gray-100 rounded-[2rem] bg-white/80 backdrop-blur-sm shadow-sm">
          <div className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
            {quotation.paymentInfo || (isInvoice ? settings.proFormaStandardPayment : settings.quotationStandardPayment)}
          </div>
        </div>

        <div className="w-1/2 space-y-3">
          <div className="flex justify-between items-center px-4">
            <span className="text-xs font-black text-gray-400 uppercase">المجموع</span>
            <span className="text-sm font-bold text-gray-700">{formatDocumentNumber(quotation.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center px-4">
            <span className="text-xs font-black text-gray-400 uppercase">الضريبة (15%)</span>
            <span className="text-sm font-bold text-gray-700">{formatDocumentNumber(quotation.tax)}</span>
          </div>
          <div className="p-6 rounded-[2rem] bg-gradient-to-br from-violet-600 to-pink-600 text-white shadow-xl shadow-violet-200 flex justify-between items-center">
            <div>
              <p className="text-[10px] font-black uppercase opacity-70 mb-1">الإجمالي النهائي</p>
              <p className="text-3xl font-black">{formatDocumentNumber(quotation.total)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-black uppercase opacity-70">{settings.currency}</p>
              <p className="text-xs font-bold">{settings.currency}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-auto relative z-10">
        {!isInvoice && quotation.representative && (
          <div className="px-4 mb-2">
            <div className="p-3 border-r-4 bg-[#faf7f1] rounded-l-xl" style={{ borderColor: primaryColor }}>
              <p className="text-sm font-black text-gray-800">
                لعناية / {quotation.representative}
              </p>
            </div>
          </div>
        )}
        <div className="px-4 py-4 flex justify-between items-center border-t border-gray-100 bg-gray-50/30">
          <div className="flex gap-6">
            <div className="text-right">
              <p className="text-[8px] font-black text-gray-400 uppercase">اتصل بنا</p>
              <p className="text-[10px] font-bold text-gray-600">{settings.companyPhone}</p>
            </div>
            <div className="text-right">
              <p className="text-[8px] font-black text-gray-400 uppercase">البريد الإلكتروني</p>
              <p className="text-[10px] font-bold text-gray-600">{settings.companyEmail}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[8px] font-black text-gray-400 uppercase">الموقع</p>
            <p className="text-[10px] font-bold text-gray-600">{settings.companyAddress}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuotationCreativeTemplate;
