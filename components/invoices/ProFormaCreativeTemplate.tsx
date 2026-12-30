
import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { PrintAdditionalSections, InvoiceQRCode } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface QuotationTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
}

const ProFormaCreativeTemplate: React.FC<QuotationTemplateProps> = ({ quotation, isAr = true }) => {
  const { settings: rawSettings, user } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';
  const secondaryColor = '#4f1928';
  const accentColor = '#c9a66b';

  return (
    <div 
      id={`proforma-creative-${quotation.id}`}
      className="a4-page relative flex flex-col" 
      dir="rtl"
      style={{ 
        fontFamily: "'Cairo', sans-serif",
        padding: '0',
        fontSize: `${settings.proFormaFontSize || 12}px`
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
        
        .creative-header {
          border-top: 15px solid ${primaryColor};
          padding: 10px 20px;
          background-color: white;
        }

        .creative-footer {
          height: 80px;
          background: linear-gradient(135deg, ${secondaryColor} 0%, ${primaryColor} 100%);
          clip-path: polygon(0 30%, 100% 0, 100% 100%, 0% 100%);
          margin-top: auto;
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          padding: 10px 20px;
          color: white;
        }

        .table-header {
          background-color: transparent;
          color: black;
          font-weight: 900;
          font-size: 11px;
          padding: 12px;
          text-align: center;
          border: 1px solid #e5dad2;
        }

        .table-cell {
          padding: 12px;
          font-size: 12px;
          font-weight: 700;
          border: 1px solid #e5dad2;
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
      <div className="creative-header flex justify-between items-center relative z-10 border-b border-gray-100">
        <div className="flex items-center gap-6">
          {settings.logo && (
            <img src={settings.logo} alt="Logo" className="max-h-24 max-w-[180px] object-contain" referrerPolicy="no-referrer" />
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

      <div className="px-4 mt-2 flex-1 relative z-10">
        <div className="rounded-3xl overflow-hidden border border-gray-100 shadow-sm bg-white/80 backdrop-blur-sm">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="table-header w-10">#</th>
                <th className="table-header text-right">{isAr ? 'المنتج' : 'Product'}</th>
                <th className="table-header w-12">{isAr ? 'الكمية' : 'Qty'}</th>
                <th className="table-header w-16">{isAr ? 'سعر الوحدة' : 'Price'}</th>
                <th className="table-header w-16">{isAr ? 'الصافي' : 'Net'}</th>
                <th className="table-header w-16">{isAr ? 'الضريبة' : 'Tax'}</th>
                <th className="table-header w-20">{isAr ? 'الاجمالي' : 'Total'}</th>
              </tr>
            </thead>
            <tbody>
              {quotation.items.map((item, idx) => (
                <tr key={item.id || `proforma-creative-item-${idx}`} className="group hover:bg-[#faf7f1] transition-colors">
                  <td className="table-cell text-center text-gray-400 align-top">{idx + 1}</td>
                  <td className="table-cell text-right text-gray-700 align-top">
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
                  <td className="table-cell text-center text-gray-600 align-top">{formatDocumentNumber(item.quantity)}</td>
                  <td className="table-cell text-center text-gray-600 align-top">{formatDocumentNumber(item.price)}</td>
                  <td className="table-cell text-center text-gray-600 align-top">{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                  <td className="table-cell text-center text-gray-600 align-top">{formatDocumentNumber(item.tax || 0)}</td>
                  <td className="table-cell text-center font-black align-top" style={{ color: primaryColor }}>{formatDocumentNumber(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Additional Sections */}
      <div className="px-4 mb-2 relative z-10">
        {!quotation.invoiceNumber && quotation.representative && (
          <div className="mb-4 p-3 border-r-4 bg-[#faf7f1] rounded-l-xl inline-block" style={{ borderColor: primaryColor }}>
            <p className="text-sm font-black text-gray-800">
              لعناية / {quotation.representative}
            </p>
          </div>
        )}
        <PrintAdditionalSections 
          isAr={isAr}
          notes={quotation.notes || settings.proFormaStandardNotes}
          terms={quotation.terms || settings.proFormaStandardTerms}
          paymentInfo={quotation.paymentInfo || settings.proFormaStandardPayment}
          primaryColor={primaryColor}
        />
      </div>

      <div className="px-4 mb-4 flex justify-end relative z-10">
        <div className="w-1/3 space-y-3">
          <div className="flex justify-between items-center px-4">
            <span className="text-xs font-black text-gray-400 uppercase">المجموع / Subtotal</span>
            <span className="text-sm font-bold text-gray-700">{formatDocumentNumber(quotation.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center px-4">
            <span className="text-xs font-black text-gray-400 uppercase">الضريبة (15%) / VAT</span>
            <span className="text-sm font-bold text-gray-700">{formatDocumentNumber(quotation.tax)}</span>
          </div>
          <div className="p-6 rounded-[2rem] text-white flex justify-between items-center" style={{ background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` }}>
            <div>
              <p className="text-[10px] font-black uppercase opacity-70 mb-1">الإجمالي النهائي / Total</p>
              <p className="text-3xl font-black">{formatDocumentNumber(quotation.total)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-black uppercase opacity-70">{settings.currency}</p>
              <p className="text-xs font-bold">{settings.currency}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="creative-footer relative z-10">
        <div className="flex gap-4">
          <div className="text-right">
            <p className="text-[8px] font-black text-white/60 uppercase">اتصل بنا</p>
            <p className="text-[10px] font-bold text-white">{settings.companyPhone}</p>
          </div>
          <div className="text-right">
            <p className="text-[8px] font-black text-white/60 uppercase">البريد الإلكتروني</p>
            <p className="text-[10px] font-bold text-white">{settings.companyEmail}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[8px] font-black text-white/60 uppercase">الموقع</p>
          <p className="text-[10px] font-bold text-white">{settings.companyAddress}</p>
        </div>
      </div>
    </div>
  );
};

export default ProFormaCreativeTemplate;
