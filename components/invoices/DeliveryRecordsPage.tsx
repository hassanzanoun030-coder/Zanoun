import React from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../AppContext';
import { OperationOrder } from '../../types';
import { ArrowRight, Download, History as HistoryIcon, FileText } from 'lucide-react';
import { reportingService } from '../../services/reportingService';
import { pdfService } from '../../services/pdfService';
import { toast } from 'sonner';

interface DeliveryRecordsPageProps {
  selectedOrderForNotes: OperationOrder;
  isAr: boolean;
  setView: (view: 'list' | 'delivery-note' | 'delivery-records') => void;
  backLabel?: string;
}

const DeliveryRecordsPage: React.FC<DeliveryRecordsPageProps> = ({ selectedOrderForNotes, isAr, setView, backLabel }) => {
  const { t, settings, user } = useApp();
  const title = isAr ? 'سجلات التسليم' : 'Delivery Records';
  const orderLabel = selectedOrderForNotes.orderNumber || selectedOrderForNotes.id.slice(0, 8);
  const notes = selectedOrderForNotes.deliveryNotes || [];

  const handleExportExcel = async () => {
    if (notes.length === 0) {
      toast.error(isAr ? 'لا توجد سجلات للتصدير' : 'No records to export');
      return;
    }

    const rows = notes.flatMap((note, idx) =>
      note.items.map((item) => ({
        [isAr ? 'سجل' : 'Record']: idx + 1,
        [isAr ? 'التاريخ' : 'Date']: new Date(note.date).toLocaleDateString(isAr ? 'ar-EG' : 'en-US'),
        [isAr ? 'اسم المستلم' : 'Recipient Name']: note.recipientName,
        [isAr ? 'اسم الصنف' : 'Item Name']: item.itemName,
        [isAr ? 'الكمية' : 'Quantity']: item.quantity,
      }))
    );

    await reportingService.exportGenericToExcel(
      rows,
      title,
      `${isAr ? 'سجلات_التسليم' : 'Delivery_Records'}_${orderLabel}.xlsx`,
      settings.companyName,
      [8, 16, 24, 30, 12],
      isAr,
      user?.username
    );
  };

  const handleExportPDF = async () => {
    await reportingService.exportToPDF(`delivery-records-print`, `${isAr ? 'سجلات_التسليم' : 'Delivery_Records'}_${orderLabel}.pdf`, user?.username);
  };

  const totalDelivered = notes.reduce(
    (sum, note) => sum + note.items.reduce((itemSum, item) => itemSum + item.quantity, 0),
    0
  );
  const orderDetails = [
    { label: isAr ? 'أمر التشغيل' : 'Work Order', value: orderLabel },
    { label: isAr ? 'العميل' : 'Client', value: selectedOrderForNotes.clientName || '-' },
    { label: isAr ? 'المندوب' : 'Representative', value: selectedOrderForNotes.representative || '-' },
    { label: isAr ? 'إجمالي الكمية المسلمة' : 'Total Delivered', value: totalDelivered }
  ];

  const renderPageHeader = () => (
    <>
      <header className="delivery-records-header">
        <div className="delivery-records-logo">
          {settings.logo ? (
            <img src={settings.logo} alt={settings.companyName || 'Company logo'} referrerPolicy="no-referrer" />
          ) : (
            <span>{settings.companyName}</span>
          )}
        </div>
        <div className="delivery-records-title">
          <p>{settings.companyName}</p>
          <h1>{title}</h1>
        </div>
      </header>
      <dl className="delivery-records-details">
        {orderDetails.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );

  return (
    <div className="delivery-records-screen" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="delivery-records-toolbar no-print">
        <div>
          <button
            type="button"
            onClick={() => setView('list')}
            className="flex items-center gap-2 text-gray-500 hover:text-blue-600 transition-colors text-sm font-black"
          >
            <ArrowRight className={isAr ? '' : 'rotate-180'} size={18} />
            <span>{backLabel || (isAr ? 'العودة للفواتير' : 'Back to Invoices')}</span>
          </button>
          <h1>{title}</h1>
          <p>{isAr ? 'سجل جميع سندات التسليم للفاتورة المحددة' : 'All delivery notes for the selected invoice'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="neu-button px-4 py-3 rounded-2xl bg-white border border-gray-200 text-gray-700 font-black hover:bg-gray-50 transition-all flex items-center gap-2"
          >
            <FileText size={16} />
            <span>{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="neu-button px-4 py-3 rounded-2xl bg-blue-600 text-white font-black hover:bg-blue-700 transition-all flex items-center gap-2"
          >
            <Download size={16} />
            <span>{isAr ? 'تصدير PDF' : 'Export PDF'}</span>
          </button>
        </div>
      </div>

      <div id="delivery-records-print" className="delivery-records-preview a4-container">
        {notes.length === 0 ? (
          <article className="delivery-records-sheet a4-page">
            {renderPageHeader()}
            <div className="delivery-records-empty">
              <HistoryIcon size={32} />
              <p>{isAr ? 'لا توجد سجلات تسليم بعد' : 'No delivery records yet'}</p>
            </div>
          </article>
        ) : notes.map((note, idx) => (
          <article key={note.id} className="delivery-records-sheet a4-page">
            {renderPageHeader()}

            <section className="delivery-record-note-meta">
              <div>
                <span>{isAr ? 'رقم السند' : 'Delivery Note #'}</span>
                <strong>{idx + 1}</strong>
              </div>
              <div>
                <span>{isAr ? 'رقم عرض السعر' : 'Quotation #'}</span>
                <strong>{selectedOrderForNotes.quotationId || '-'}</strong>
              </div>
              <div>
                <span>{isAr ? 'التاريخ' : 'Date'}</span>
                <strong>{new Date(note.date).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</strong>
              </div>
              <div>
                <span>{isAr ? 'كمية هذا السند' : 'Note Quantity'}</span>
                <strong>{note.items.reduce((sum, item) => sum + item.quantity, 0)}</strong>
              </div>
            </section>

            <div className="delivery-records-table-wrap">
              <table className="delivery-records-table">
                <thead>
                  <tr>
                    <th>{isAr ? 'م' : '#'}</th>
                    <th>{isAr ? 'الصنف' : 'Item'}</th>
                    <th>{isAr ? 'الكمية' : 'Quantity'}</th>
                  </tr>
                </thead>
                <tbody>
                  {note.items.map((item, itemIndex) => (
                    <tr key={`${note.id}-${item.itemId}`}>
                      <td>{itemIndex + 1}</td>
                      <td>{item.itemName}</td>
                      <td>{item.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="delivery-records-signatures">
              <div>
                <span>{isAr ? 'اسم المسلم' : 'Delivered By'}</span>
                <strong>{note.recipientName || '-'}</strong>
              </div>
              <div>
                <span>{isAr ? 'توقيع المستلم' : 'Recipient Signature'}</span>
                <i />
              </div>
              <div>
                <span>{isAr ? 'ختم الشركة' : 'Company Stamp'}</span>
                <i />
              </div>
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
};

export default DeliveryRecordsPage;
