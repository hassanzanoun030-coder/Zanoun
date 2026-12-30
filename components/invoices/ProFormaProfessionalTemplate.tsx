import React from 'react';
import { Quotation } from '../../types';
import { useApp } from '../../AppContext';
import { PrintAdditionalSections, InvoiceQRCode, PrintPageLayout } from '../PrintViews';
import { formatDocumentDate, formatDocumentNumber, normalizeDocumentDigits, normalizeDocumentTextValues } from '../formatDocumentValue';

interface ProFormaTemplateProps {
  quotation: Quotation;
  isAr?: boolean;
}

const ProFormaProfessionalTemplate: React.FC<ProFormaTemplateProps> = ({ quotation, isAr = true }) => {
  const { settings: rawSettings } = useApp();
  const settings = normalizeDocumentTextValues(rawSettings);

  const primaryColor = '#702638';

  const customHeader = (
    <div className="flex justify-between items-center border-b-2 pb-6" style={{ borderColor: primaryColor }}>
      <div className="flex items-center gap-6">
        {settings.logo && (
          <img src={settings.logo} alt="Logo" className="max-h-24 max-w-[180px] object-contain" referrerPolicy="no-referrer" />
        )}
      </div>
      
      <div className="text-right">
        <h1 className="text-3xl font-black" style={{ color: primaryColor }}>
          {quotation.invoiceNumber ? (isAr ? 'فاتورة مبدئية' : 'PROFORMA INVOICE') : (isAr ? 'عرض سعر' : 'QUOTATION')}
        </h1>
        <div className="mt-2 flex justify-end">
          <InvoiceQRCode quotation={quotation} isAr={isAr} />
        </div>
      </div>
    </div>
  );

  const customFooter = (
    <div className="mt-auto pt-6 border-t border-gray-100">
      <div className="flex justify-between items-center text-[10px] font-bold text-gray-500 uppercase tracking-widest">
        <div className="flex gap-4">
          <span>{settings.companyPhone}</span>
          <span>{settings.companyEmail}</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="print-page-number"></span>
          <span>{settings.companyWebsite}</span>
        </div>
      </div>
    </div>
  );

  return (
    <PrintPageLayout
      id={`proforma-professional-${quotation.id}`}
      isAr={isAr}
      customHeader={customHeader}
      customFooter={customFooter}
    >
      <style>{`
        .professional-table {
          width: 100%;
          border-collapse: collapse;
        }

        .professional-table th {
          background-color: #faf8f5;
          color: #302329;
          font-weight: 800;
          font-size: 11px;
          padding: 12px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          border: 1px solid #e9e1de;
        }

        .professional-table td {
          padding: 12px;
          font-size: 12px;
          border: 1px solid #e9e1de;
          color: #5a4b4d;
        }

        .professional-summary {
          background-color: #faf8f5;
          padding: 24px;
          border-radius: 12px;
          border: 1px solid #e9e1de;
        }

        .label-box {
          background-color: ${primaryColor};
          color: white;
          padding: 4px 12px;
          font-weight: 800;
          font-size: 11px;
          border-radius: 4px;
          display: inline-block;
          min-width: 100px;
          text-align: center;
        }

        .value-text {
          font-weight: 800;
          font-size: 13px;
          color: #302329;
          margin-right: 12px;
          margin-left: 12px;
        }
      `}</style>

      {/* Info Section */}
      <div className="grid grid-cols-2 gap-2 mb-2">
        <div className="space-y-3">
          <div className="flex items-center">
            <div className="label-box">{isAr ? 'اسم العميل' : 'Client Name'}</div>
            <span className="value-text">{quotation.clientName}</span>
          </div>
          <div className="flex items-center">
            <div className="label-box">{quotation.invoiceNumber ? (isAr ? 'رقم الفاتورة' : 'Invoice #') : (isAr ? 'رقم العرض' : 'Quotation #')}</div>
            <span className="value-text">#{normalizeDocumentDigits(quotation.invoiceNumber || quotation.quotationNumber)}</span>
          </div>
        </div>
        
        <div className="flex justify-end items-start">
          <div className="flex items-center">
            <div className="label-box">{isAr ? 'التاريخ' : 'Date'}</div>
            <span className="value-text">{formatDocumentDate(quotation.date)}</span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="mb-2">
        <table className="professional-table">
          <thead>
            <tr>
              <th className="w-10">#</th>
              <th className={isAr ? 'text-right' : 'text-left'}>{isAr ? 'المنتج' : 'Product'}</th>
              <th className="w-12">{isAr ? 'الكمية' : 'Qty'}</th>
              <th className="w-20">{isAr ? 'سعر الوحدة' : 'Price'}</th>
              <th className="w-20">{isAr ? 'الصافي' : 'Net'}</th>
              <th className="w-20">{isAr ? 'الضريبة' : 'Tax'}</th>
              <th className="w-24">{isAr ? 'الاجمالي' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            {quotation.items.map((item, idx) => (
              <tr key={item.id || `proforma-professional-item-${idx}`}>
                <td className="text-center text-gray-400 font-bold">{idx + 1}</td>
                <td className={isAr ? 'text-right' : 'text-left'}>
                  <div className="font-bold text-gray-800">
                    <span>{item.itemName}</span>
                    {item.specifications && (
                      <div className="text-[10px] text-gray-500 font-normal mt-1">
                        {item.specifications}
                      </div>
                    )}
                  </div>
                </td>
                <td className="text-center">{formatDocumentNumber(item.quantity)} {item.unit}</td>
                <td className="text-center">{formatDocumentNumber(item.price)}</td>
                <td className="text-center">{formatDocumentNumber(item.net || (item.price * item.quantity))}</td>
                <td className="text-center">{formatDocumentNumber(item.tax || 0)}</td>
                <td className="text-center font-bold" style={{ color: primaryColor }}>{formatDocumentNumber(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Additional Sections */}
      <div className="mb-2">
        <PrintAdditionalSections 
          isAr={isAr}
          notes={quotation.notes || settings.proFormaStandardNotes}
          terms={quotation.terms || settings.proFormaStandardTerms}
          paymentInfo={quotation.paymentInfo || settings.proFormaStandardPayment}
          primaryColor={primaryColor}
        />
      </div>

      {/* Summary Section */}
      <div className="mb-4 flex justify-end">
        <div className="professional-summary w-1/2 space-y-4">
          <div className="flex justify-between items-center text-sm font-bold text-gray-500">
            <span>{isAr ? 'المجموع الفرعي' : 'Subtotal'}</span>
            <span>{formatDocumentNumber(quotation.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center text-sm font-bold text-gray-500">
            <span>{isAr ? 'الضريبة' : 'Tax'}</span>
            <span>{formatDocumentNumber(quotation.tax)}</span>
          </div>
          <div className="h-px bg-gray-200"></div>
          <div className="flex justify-between items-center">
            <span className="text-lg font-black" style={{ color: primaryColor }}>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
            <span className="text-2xl font-black" style={{ color: primaryColor }}>{formatDocumentNumber(quotation.total)}</span>
          </div>
        </div>
      </div>

      {/* Representative Info */}
      {!quotation.invoiceNumber && quotation.representative && (
        <div className="mb-8 p-3 border-r-4 bg-[#faf7f1]" style={{ borderColor: primaryColor }}>
          <p className="text-sm font-bold text-gray-800">
            {isAr ? 'لعناية /' : 'Attention /'} {quotation.representative}
          </p>
        </div>
      )}
    </PrintPageLayout>
  );
};

export default ProFormaProfessionalTemplate;
