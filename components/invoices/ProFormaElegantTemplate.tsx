import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { PrintAdditionalSections, InvoiceQRCode } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface ProFormaTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
}

const ProFormaElegantTemplate: React.FC<ProFormaTemplateProps> = ({ quotation, isAr = true }) => {
  const { settings: rawSettings, user } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';
  const secondaryColor = '#4f1928';

  return (
    <div 
      id={`proforma-elegant-${quotation.id}`}
      className="a4-page relative flex flex-col" 
      dir={isAr ? 'rtl' : 'ltr'}
      style={{ 
        fontFamily: isAr ? "'Tajawal', sans-serif" : "'Inter', sans-serif",
        padding: '0',
        fontSize: `${settings.proFormaFontSize || 12}px`
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&family=Inter:wght@400;700;900&display=swap');
        
        .elegant-border {
          border: 20px solid ${primaryColor};
          border-image: linear-gradient(to bottom, ${primaryColor}, ${secondaryColor}) 1;
          position: absolute;
          inset: 0;
          pointer-events: none;
          opacity: 0.05;
        }

        .header-line {
          height: 4px;
          background: linear-gradient(to left, ${primaryColor}, ${secondaryColor});
          width: 100%;
          margin-top: 10px;
        }

        .section-title {
          color: ${primaryColor};
          font-weight: 900;
          font-size: 14px;
          border-bottom: 2px solid ${primaryColor};
          display: inline-block;
          padding-bottom: 2px;
          margin-bottom: 15px;
        }

        .table-header {
          background-color: transparent;
          color: black;
          font-weight: 900;
          font-size: 12px;
          padding: 12px;
          text-align: center;
          border: 1px solid #e5dad2;
        }

        .table-cell {
          border: 1px solid #e5dad2;
          padding: 12px;
          font-size: 12px;
          font-weight: 500;
          color: #5a4b4d;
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

      <div className="elegant-border"></div>
      
      {/* Header */}
      <div className="px-4 pt-4 flex justify-between items-center border-b border-gray-100 pb-6">
        <div className="flex items-center gap-6">
          {settings.logo && (
            <img src={settings.logo} alt="Logo" className="max-h-24 max-w-[180px] object-contain mb-2" referrerPolicy="no-referrer" />
          )}
        </div>
        
        <div className="text-right">
          <h1 className="text-3xl font-black" style={{ color: primaryColor }}>
            {quotation.invoiceNumber ? 'فاتورة مبدئية / PROFORMA INVOICE' : 'عرض سعر / QUOTATION'}
          </h1>
          <div className="mt-2 flex justify-end">
            <InvoiceQRCode quotation={quotation} isAr={isAr} />
          </div>
        </div>
      </div>

      {/* Info Section */}
      <div className="px-4 py-4 grid grid-cols-2 gap-4">
        <div className="space-y-3">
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

      {/* Table */}
      <div className="px-4 mt-2 flex-1">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="table-header w-10">#</th>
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
              <tr key={item.id || `proforma-elegant-item-${idx}`}>
                <td className="table-cell text-center text-gray-400 font-bold align-top">{idx + 1}</td>
                <td className={`table-cell ${isAr ? 'text-right' : 'text-left'} font-black text-gray-700 align-top`}>
                  <div>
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
                <td className="table-cell text-center font-bold align-top">{formatDocumentNumber(item.quantity)}</td>
                <td className="table-cell text-center font-bold align-top">{formatDocumentNumber(item.price)}</td>
                <td className="table-cell text-center font-bold align-top">{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                <td className="table-cell text-center font-bold align-top">{formatDocumentNumber(item.tax || 0)}</td>
                <td className="table-cell text-center font-black align-top" style={{ color: primaryColor }}>{formatDocumentNumber(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Additional Sections */}
      <div className="px-4 mb-2">
        <PrintAdditionalSections 
          isAr={isAr}
          notes={quotation.notes || settings.proFormaStandardNotes}
          terms={quotation.terms || settings.proFormaStandardTerms}
          paymentInfo={quotation.paymentInfo || settings.proFormaStandardPayment}
          primaryColor={primaryColor}
        />
      </div>

      {/* Summary */}
      <div className="px-4 mb-4 flex justify-end">
        <div className="w-64 space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm font-bold text-gray-400">{isAr ? 'المجموع الفرعي' : 'Subtotal'}</span>
            <span className="text-sm font-black text-gray-700">{formatDocumentNumber(quotation.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm font-bold text-gray-400">{isAr ? 'الضريبة' : 'Tax'}</span>
            <span className="text-sm font-black text-gray-700">{formatDocumentNumber(quotation.tax)}</span>
          </div>
          <div className="h-px bg-gray-100"></div>
          <div className="flex justify-between items-center pt-2">
            <span className="text-lg font-black" style={{ color: secondaryColor }}>{isAr ? 'الإجمالي' : 'Total'}</span>
            <span className="text-2xl font-black" style={{ color: primaryColor }}>{formatDocumentNumber(quotation.total)}</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto py-4 px-4 border-t border-gray-50 bg-gray-50/30">
        {!quotation.invoiceNumber && quotation.representative && (
          <div className="mb-4 p-2 border-r-4 bg-[#faf7f1]" style={{ borderColor: primaryColor }}>
            <p className="text-sm font-black text-gray-800">
              لعناية / {quotation.representative}
            </p>
          </div>
        )}
        <div className="flex justify-between items-center">
          <div className="space-y-1">
            <p className="text-[10px] font-black text-gray-700">{settings.companyName}</p>
            <p className="text-[8px] font-bold text-gray-400">{settings.companyAddress}</p>
          </div>
          <div className="text-right space-y-1">
            <p className="text-[8px] font-bold text-gray-400">{settings.companyPhone}</p>
            <p className="text-[8px] font-bold text-gray-400">{settings.companyEmail}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProFormaElegantTemplate;
