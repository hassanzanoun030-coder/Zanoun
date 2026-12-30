import React from 'react';
import { OperationOrder } from '../../types';
import { getPrintPageDimensions, PrintPageOptions } from '../../services/printPagination';

interface DeliveryNoteDocumentProps {
  order: OperationOrder;
  settings: { logo?: string; companyName?: string };
  isAr: boolean;
  printOptions?: PrintPageOptions;
  quantities: Record<string, number>;
  deliveredBy: string;
  noteDate?: string;
  noteNumber?: number | string;
  notes?: string;
  editable?: boolean;
  onQuantityChange?: (itemId: string, quantity: number) => void;
  onDeliveredByChange?: (name: string) => void;
}

const DeliveryNoteDocument: React.FC<DeliveryNoteDocumentProps> = ({
  order,
  settings,
  isAr,
  printOptions = {
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
  },
  quantities,
  deliveredBy,
  noteDate,
  noteNumber,
  notes,
  editable = false,
  onQuantityChange,
  onDeliveredByChange,
}) => {
  const parsedDate = noteDate ? new Date(noteDate) : new Date();
  const date = Number.isNaN(parsedDate.getTime())
    ? noteDate || '-'
    : parsedDate.toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
  const { height: paperHeight } = getPrintPageDimensions(printOptions.paperSize, printOptions.orientation);
  const signatureSpace = printOptions.orientation === 'landscape' ? 110 : 135;
  const maximumRowsPerPage = paperHeight >= 350 ? 16 : paperHeight >= 300 ? 8 : 6;
  const pageSize = Math.max(
    1,
    Math.min(maximumRowsPerPage, Math.floor((paperHeight - printOptions.margins.top - printOptions.margins.bottom - signatureSpace) / 12))
  );
  const pages = Array.from(
    { length: Math.max(1, Math.ceil(order.items.length / pageSize)) },
    (_, pageIndex) => order.items.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
  );

  return (
    <>
    {pages.map((pageItems, pageIndex) => <div className="delivery-note-paper a4-page" dir={isAr ? 'rtl' : 'ltr'} key={`delivery-note-page-${pageIndex}`}>
      <header className="delivery-note-header">
        <div className="delivery-note-logo">
          {settings.logo ? (
            <img src={settings.logo} alt="Company Logo" referrerPolicy="no-referrer" />
          ) : (
            <span>{settings.companyName}</span>
          )}
        </div>
        <div className="delivery-note-heading">
          <p>{settings.companyName}</p>
          <h2>{isAr ? 'سند تسليم' : 'DELIVERY NOTE'}</h2>
        </div>
        <div className="delivery-note-meta">
          <div>
            <span>{isAr ? 'رقم السند' : 'Delivery Note #'}</span>
            <strong>{noteNumber ?? order.orderNumber ?? order.id.slice(0, 8)}</strong>
          </div>
          <div>
            <span>{isAr ? 'رقم عرض السعر' : 'Quotation #'}</span>
            <strong>{order.quotationId || '-'}</strong>
          </div>
          <div>
            <span>{isAr ? 'التاريخ' : 'Date'}</span>
            <strong>{date}</strong>
          </div>
        </div>
      </header>

      <section className="delivery-note-parties">
        <div>
          <span>{isAr ? 'العميل' : 'Client'}</span>
          <strong>{order.clientName || '-'}</strong>
        </div>
        <div>
          <span>{isAr ? 'المندوب' : 'Representative'}</span>
          <strong>{order.representative || '-'}</strong>
        </div>
      </section>

      <div className="delivery-note-table-wrap">
        <table
          className="delivery-note-table"
          data-app-table-filtered-total={order.items.length}
          data-app-table-row-start={pageIndex * pageSize}
        >
          <thead>
            <tr>
              <th>{isAr ? 'المنتج' : 'Product'}</th>
              <th>{isAr ? 'الكمية الإجمالية' : 'Total Qty'}</th>
              <th>{isAr ? 'تم تسليمه سابقا' : 'Prev. Delivered'}</th>
              <th>{isAr ? 'المتبقي' : 'Remaining'}</th>
              <th>{isAr ? 'الكمية المسلمة الآن' : 'Delivering Now'}</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map(item => {
              const index = order.items.indexOf(item);
              const itemId = item.id || `delivery-item-${index}`;
              const delivered = item.deliveredQuantity || 0;
              const delivering = quantities[itemId] || 0;
              const remaining = item.quantity - delivered - delivering;

              return (
                <tr key={itemId}>
                  <td>
                    <strong>{item.itemName}</strong>
                    {item.technicalSpecs && <small>{item.technicalSpecs}</small>}
                  </td>
                  <td>{item.quantity}</td>
                  <td className="delivery-note-delivered">{delivered}</td>
                  <td className="delivery-note-remaining">{remaining}</td>
                  <td>
                    {editable ? (
                      <>
                        <div className="no-print">
                          <input
                            type="number"
                            value={quantities[itemId] || 0}
                            onChange={event => {
                              const value = Math.min(
                                Math.max(0, Number.parseInt(event.target.value, 10) || 0),
                                item.quantity - delivered
                              );
                              onQuantityChange?.(itemId, value);
                            }}
                            min="0"
                            max={item.quantity - delivered}
                            aria-label={`${isAr ? 'الكمية المسلمة الآن' : 'Delivering now'}: ${item.itemName}`}
                          />
                        </div>
                        <span className="only-print">{delivering}</span>
                      </>
                    ) : delivering}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pageIndex === pages.length - 1 && (
        <div className="delivery-note-footer">
          {notes && <section className="delivery-note-notes">
            <strong>{isAr ? 'ملاحظات السند' : 'Note Details'}: </strong>
            <span>{notes}</span>
          </section>}

          <section className="delivery-note-signatures">
            <div className="delivery-note-signature-fields">
              <h3>{isAr ? 'توقيع المستلم' : 'Recipient Signature'}</h3>
              {[isAr ? 'الاسم' : 'Name', isAr ? 'التوقيع' : 'Signature', isAr ? 'رقم الإقامة' : 'ID Number', isAr ? 'رقم الهاتف' : 'Phone Number'].map(label => (
                <div key={label}><span>{label}</span><i /></div>
              ))}
            </div>
            <div className="delivery-note-stamp">
              <h3>{isAr ? 'ختم الشركة' : 'Company Stamp'}</h3>
              <div />
            </div>
          </section>

          <footer className="delivery-note-delivered-by">
            <label htmlFor={editable ? `delivery-by-name-${pageIndex}` : undefined}>{isAr ? 'اسم المسلم' : 'Delivered By'}</label>
            {editable ? (
              <>
                <input
                  id={`delivery-by-name-${pageIndex}`}
                  className="no-print"
                  type="text"
                  value={deliveredBy}
                  onChange={event => onDeliveredByChange?.(event.target.value)}
                  placeholder={isAr ? 'أدخل اسم المسلم...' : 'Enter delivered by name...'}
                />
                <span className="only-print">{deliveredBy || '-'}</span>
              </>
            ) : <strong>{deliveredBy || '-'}</strong>}
          </footer>
        </div>
      )}
    </div>)}
    </>
  );
};

export default DeliveryNoteDocument;
