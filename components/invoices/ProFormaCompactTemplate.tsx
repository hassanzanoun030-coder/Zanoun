
import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { PrintAdditionalSections, InvoiceQRCode } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface QuotationTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
}

const ProFormaCompactTemplate: React.FC<QuotationTemplateProps> = ({ quotation, isAr = true }) => {
  const { settings: rawSettings, user } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';
  const secondaryColor = '#4f1928';

  return (
    <div 
      id={`proforma-compact-${quotation.id}`}
      className="a4-page relative flex flex-col" 
      dir="rtl"
      style={{ 
        fontFamily: "'Inter', 'Cairo', sans-serif",
        padding: '0',
        boxSizing: 'border-box',
        fontSize: `${settings.proFormaFontSize || 12}px`
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&family=Inter:wght@400;700;900&display=swap');
        
        .compact-header {
          border-bottom: 2px solid ${primaryColor};
          padding: 10px 20px;
          background-color: white;
        }

        .table-header {
          background-color: transparent;
          color: black;
          padding: 8px;
          font-size: 10px;
          font-weight: 900;
          text-align: center;
          text-transform: uppercase;
          border: 1px solid #e5dad2;
        }

        .table-cell {
          border: 1px solid #e5dad2;
          padding: 8px;
          font-size: 10px;
          font-weight: 700;
          text-align: center;
        }

        .label-box {
          background-color: ${primaryColor};
          color: white;
          padding: 4px 12px;
          font-weight: 900;
          font-size: 10px;
          border-radius: 4px;
          display: inline-block;
          min-width: 100px;
          text-align: center;
        }

        .value-text {
          font-weight: 700;
          font-size: 11px;
          color: #000;
          margin-right: 12px;
        }
      `}</style>

      {/* Header */}
      <div className="compact-header flex justify-between items-center relative z-10 border-b border-gray-100">
        <div className="flex items-center gap-6">
          {settings.logo && (
            <img src={settings.logo} alt="Logo" className="max-h-20 max-w-[180px] object-contain" referrerPolicy="no-referrer" />
          )}
        </div>
        
        <div className="text-right">
          <h1 className="text-2xl font-black" style={{ color: primaryColor }}>
            {quotation.invoiceNumber ? 'فاتورة مبدئية / PROFORMA INVOICE' : 'عرض سعر / QUOTATION'}
          </h1>
          <div className="mt-1 flex justify-end">
            <InvoiceQRCode quotation={quotation} isAr={isAr} />
          </div>
        </div>
      </div>

      {/* Info Section */}
      <div className="px-4 py-2 grid grid-cols-2 gap-2 relative z-10">
        <div className="space-y-2">
          <div className="flex items-center">
            <div className="label-box">اسم العميل</div>
            <span className="value-text">{quotation.clientName}</span>
          </div>
          <div className="flex items-center">
            <div className="label-box">{quotation.invoiceNumber ? 'رقم الفاتورة' : 'رقم عرض السعر'}</div>
            <span className="value-text">#{normalizeDocumentDigits(quotation.invoiceNumber || quotation.quotationNumber)}</span>
          </div>
        </div>
        
        <div className="flex justify-end items-start">
          <div className="flex items-center">
            <div className="label-box">التاريخ</div>
            <span className="value-text">{formatDocumentDate(quotation.date)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 flex-1 relative z-10">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="table-header w-8">#</th>
              <th className={`table-header ${isAr ? 'text-right' : 'text-left'}`}>{isAr ? 'المنتج' : 'Product'}</th>
              <th className="table-header w-12">{isAr ? 'الكمية' : 'Qty'}</th>
              <th className="table-header w-16">{isAr ? 'سعر الوحدة' : 'Price'}</th>
              <th className="table-header w-16">{isAr ? 'الصافي' : 'Net'}</th>
              <th className="table-header w-16">{isAr ? 'الضريبة' : 'Tax'}</th>
              <th className="table-header w-20">{isAr ? 'الاجمالي' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            {quotation.items.map((item, idx) => (
              <tr key={item.id || `proforma-compact-item-${idx}`}>
                <td className="table-cell align-top">{idx + 1}</td>
                <td className="table-cell text-right align-top">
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
                <td className="table-cell align-top">{formatDocumentNumber(item.quantity)}</td>
                <td className="table-cell align-top">{formatDocumentNumber(item.price)}</td>
                <td className="table-cell align-top">{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                <td className="table-cell align-top">{formatDocumentNumber(item.tax || 0)}</td>
                <td className="table-cell font-black text-gray-900 align-top">{formatDocumentNumber(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Additional Sections */}
      <div className="relative z-10 mb-2">
        <PrintAdditionalSections 
          isAr={isAr}
          notes={quotation.notes || settings.proFormaStandardNotes}
          terms={quotation.terms || settings.proFormaStandardTerms}
          paymentInfo={quotation.paymentInfo || settings.proFormaStandardPayment}
          primaryColor={primaryColor}
        />
      </div>

      <div className="flex justify-end relative z-10">
        <div className="w-1/3 space-y-1">
          <div className="flex justify-between items-center px-2 py-1 border-b border-gray-50">
            <span className="text-[10px] font-bold text-gray-400">Subtotal / الإجمالي الفرعي</span>
            <span className="text-[10px] font-black">{formatDocumentNumber(quotation.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center px-2 py-1 border-b border-gray-50">
            <span className="text-[10px] font-bold text-gray-400">VAT (15%) / الضريبة</span>
            <span className="text-[10px] font-black">{formatDocumentNumber(quotation.tax)}</span>
          </div>
          <div className="flex justify-between items-center p-3 bg-gray-900 text-white rounded-lg mt-2">
            <span className="text-xs font-black uppercase">Grand Total / الإجمالي النهائي</span>
            <span className="text-lg font-black">{formatDocumentNumber(quotation.total)} <span className="text-[10px]">{normalizeDocumentDigits(settings.currency)}</span></span>
          </div>
        </div>
      </div>

      <div className="mt-8 pt-4 border-t border-gray-100 flex flex-col relative z-10">
        {!quotation.invoiceNumber && quotation.representative && (
          <div className="mb-4 p-2 border-r-4 border-slate-900 bg-slate-50 inline-block self-start">
            <p className="text-[10px] font-black text-gray-800">
              لعناية / {quotation.representative}
            </p>
          </div>
        )}
        <div className="flex justify-between items-center text-[8px] font-bold text-gray-400 uppercase">
          <div className="flex gap-4">
            <span>{settings.companyPhone}</span>
            <span>{settings.companyEmail}</span>
            <span>{settings.companyAddress}</span>
          </div>
          <div>
            Generated by {user?.username || 'System'} | {formatDocumentDate(new Date(), true)}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProFormaCompactTemplate;
