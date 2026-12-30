import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { PrintAdditionalSections, InvoiceQRCode } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface ProFormaTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
}

const ProFormaMinimalTemplate: React.FC<ProFormaTemplateProps> = ({ quotation, isAr = true }) => {
  const { settings: rawSettings, user } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';
  const secondaryColor = '#4f1928';

  return (
    <div 
      id={`proforma-minimal-${quotation.id}`}
      className="a4-page relative flex flex-col" 
      dir={isAr ? 'rtl' : 'ltr'}
      style={{ 
        fontFamily: isAr ? "'Inter', sans-serif" : "'Inter', sans-serif",
        padding: '0',
        fontSize: `${settings.proFormaFontSize || 12}px`
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
        
        .minimal-header {
          padding: 10px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #f3f4f6;
          background-color: white;
        }

        .table-header {
          background-color: transparent;
          color: black;
          font-size: 10px;
          font-weight: 900;
          text-transform: uppercase;
          letter-spacing: 2px;
          padding: 12px;
          text-align: center;
          border: 1px solid #e5dad2;
        }

        .table-cell {
          padding: 12px;
          font-size: 14px;
          font-weight: 700;
          border: 1px solid #e5dad2;
          text-align: center;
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

      {/* Header */}
      <div className="minimal-header relative z-10 border-b border-gray-100">
        <div className="flex items-center gap-6">
          {settings.logo && (
            <img src={settings.logo} alt="Logo" className="max-h-24 max-w-[180px] object-contain" referrerPolicy="no-referrer" />
          )}
        </div>
        
        <div className="text-right">
          <h1 className="text-3xl font-black" style={{ color: secondaryColor }}>
            {quotation.invoiceNumber ? 'فاتورة مبدئية / PROFORMA INVOICE' : 'عرض سعر / QUOTATION'}
          </h1>
          <div className="mt-2 flex justify-end">
            <InvoiceQRCode quotation={quotation} isAr={isAr} />
          </div>
        </div>
      </div>

      {/* Info Section */}
      <div className="px-4 py-4 grid grid-cols-2 gap-4 relative z-10">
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
      <div className="px-4 mt-2 flex-1 relative z-10">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="table-header w-10 text-center">#</th>
              <th className={`table-header ${isAr ? 'text-right' : 'text-left'}`}>{isAr ? 'المنتج' : 'Product'}</th>
              <th className="table-header w-12 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
              <th className="table-header w-16 text-center">{isAr ? 'سعر الوحدة' : 'Price'}</th>
              <th className="table-header w-16 text-center">{isAr ? 'الصافي' : 'Net'}</th>
              <th className="table-header w-16 text-center">{isAr ? 'الضريبة' : 'Tax'}</th>
              <th className="table-header w-20 text-center">{isAr ? 'الاجمالي' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            {quotation.items.map((item, idx) => (
              <tr key={item.id || `proforma-minimal-item-${idx}`}>
                <td className="table-cell text-center text-gray-300 font-bold align-top">{idx + 1}</td>
                <td className="table-cell text-gray-800 align-top text-right">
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
                <td className="table-cell text-center text-gray-800 align-top">{formatDocumentNumber(item.quantity)}</td>
                <td className="table-cell text-center text-gray-800 align-top">{formatDocumentNumber(item.price)}</td>
                <td className="table-cell text-center text-gray-800 align-top">{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                <td className="table-cell text-center text-gray-800 align-top">{formatDocumentNumber(item.tax || 0)}</td>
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
      <div className="px-4 minimal-summary">
        <div className="w-64 space-y-2">
          <div className="flex justify-between items-center text-sm font-bold text-gray-400">
            <span>{isAr ? 'المجموع الفرعي' : 'Subtotal'}</span>
            <span>{formatDocumentNumber(quotation.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center text-sm font-bold text-gray-400">
            <span>{isAr ? 'الضريبة' : 'Tax'}</span>
            <span>{formatDocumentNumber(quotation.tax)}</span>
          </div>
          <div className="flex justify-between items-center pt-4 border-t border-gray-100 mt-2">
            <span className="text-lg font-black text-gray-800">{isAr ? 'الإجمالي' : 'Total'}</span>
            <span className="text-3xl font-black" style={{ color: primaryColor }}>{formatDocumentNumber(quotation.total)}</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto py-4 px-4 border-t border-gray-50 flex flex-col items-center">
        {!quotation.invoiceNumber && quotation.representative && (
          <div className="mb-8 p-3 border-r-4 bg-[#faf7f1] inline-block self-start" style={{ borderColor: primaryColor }}>
            <p className="text-sm font-black text-gray-800">
              لعناية / {quotation.representative}
            </p>
          </div>
        )}
        <p className="text-[10px] font-black text-gray-300 uppercase tracking-[4px]">
          {settings.companyWebsite || 'WWW.ZANOUN.COM'}
        </p>
      </div>
    </div>
  );
};

export default ProFormaMinimalTemplate;
