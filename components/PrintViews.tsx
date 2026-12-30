
import React from 'react';
import { useTranslation } from 'react-i18next';
import { OperationOrder, PurchaseRequest, CostSheet, Quotation } from '../types';
import { User, Calendar, Layers, Clock, Activity, ShoppingBag, CheckCircle2, Phone, FileText, Mail } from 'lucide-react';
import { useApp, useAppData } from '../AppContext';
import { QRCodeCanvas } from 'qrcode.react';
import QuotationElegantTemplate from './quotations/QuotationElegantTemplate';
import QuotationCreativeTemplate from './quotations/QuotationCreativeTemplate';
import ProFormaModernTemplate from './invoices/ProFormaModernTemplate';
import ProFormaElegantTemplate from './invoices/ProFormaElegantTemplate';
import ProFormaProfessionalTemplate from './invoices/ProFormaProfessionalTemplate';
import ProFormaMinimalTemplate from './invoices/ProFormaMinimalTemplate';
import ProFormaBoldTemplate from './invoices/ProFormaBoldTemplate';
import ProFormaCreativeTemplate from './invoices/ProFormaCreativeTemplate';
import ProFormaClassicTemplate from './invoices/ProFormaClassicTemplate';
import ProFormaCompactTemplate from './invoices/ProFormaCompactTemplate';
import DeliveryNoteDocument from './invoices/DeliveryNoteDocument';
import QuotationZanounTemplate from './quotations/QuotationZanounTemplate';
import BrandedDocumentTemplate from './quotations/BrandedDocumentTemplate';
import { paginateTableRows, PrintPageOptions } from '../services/printPagination';
import CustomPrintTemplate from './CustomPrintTemplate';
import { getPurchaseOrderRepresentative, getPurchaseRequestRepresentative } from '../src/lib/orderSupplyRequests';
import { normalizeDocumentDigits, normalizeDocumentTextValues } from './formatDocumentValue';

interface PrintViewProps {
  isAr: boolean;
  data: any;
  type: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'employee-list' | 'employee-attendance' | 'quotation' | 'delivery-note';
  isNested?: boolean;
  forceQuotation?: boolean;
  quotationTemplateOverride?: number | string;
  printOptions?: PrintPageOptions;
}

const PrintHeader: React.FC<{ title: string; id?: string; color: string; isAr: boolean; hideCompanyName?: boolean; logoSize?: string }> = ({ title, id, color, isAr, hideCompanyName, logoSize = 'h-24' }) => {
  const { settings } = useApp();
  return (
    <div className={`flex justify-between items-start mb-8 border-b-2 border-${color}-600 pb-6`}>
      <div>
        <h1 className={`text-3xl font-black text-${color}-600 mb-2`}>{title}</h1>
        {id && <p className="text-sm font-bold text-gray-500 uppercase tracking-widest">#{id}</p>}
      </div>
      <div className="text-left flex flex-col items-end">
        {settings.logo && (
          <div className={`${logoSize} aspect-square flex items-center justify-center rounded-md border border-gray-100 bg-white p-2 shadow-sm mb-2 print-header-logo`}>
            <img
              src={settings.logo}
              alt="Company Logo"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
        {!hideCompanyName && <p className="text-xl font-black text-gray-700">{settings.companyName || 'Zanoun zanoun systems'}</p>}
      </div>
    </div>
  );
};

export const PrintFooter: React.FC<{ 
  isAr: boolean; 
  signatures?: { title: string; image?: string; name?: string }[];
  isLayout?: boolean;
}> = ({ isAr, signatures, isLayout = false }) => {
  const { user } = useApp();
  
  const defaultSignatures = [
    { 
      title: isAr ? 'توقيع المستخدم' : 'User Signature',
      image: user?.signature,
      name: undefined 
    }
  ];

  const displaySignatures = signatures && signatures.length > 0 ? signatures : defaultSignatures;

  return (
    <div className={isLayout ? 'print-footer-inner' : 'mt-20'} dir={isAr ? 'rtl' : 'ltr'} lang={isAr ? 'ar' : 'en'}>
      <div className="flex justify-end gap-12 mb-6">
        {displaySignatures.map((sig, idx) => (
          <div key={sig.title || `sig-${idx}`} className="text-center space-y-2 w-56 flex flex-col items-center">
            <div className="h-16 flex items-center justify-center w-full">
              {sig.image ? (
                <img 
                  src={sig.image} 
                  alt={sig.title} 
                  className="max-h-16 max-w-[180px] mb-1 object-contain" 
                  referrerPolicy="no-referrer" 
                />
              ) : (
                <div className="h-16" />
              )}
            </div>
            <div className="border-b-2 border-gray-200 w-full" />
            <p className={`text-[10px] font-black text-gray-400 pt-1 ${isAr ? '' : 'uppercase tracking-widest'}`}>{sig.title}</p>
          </div>
        ))}
      </div>
      
      <div className={`pt-4 border-t border-gray-100 flex justify-between items-center text-[9px] text-gray-400 font-bold ${isAr ? '' : 'uppercase tracking-tighter'}`}>
        <div>{isAr ? 'تم الإنشاء بواسطة:' : 'Generated by:'} <span dir="auto">{user?.username || 'System'}</span></div>
        <div className="flex items-center gap-1">
          <span>{isAr ? 'صفحة' : 'Page'}</span>
          <span className="print-page-number"></span>
        </div>
        <div dir="auto">{new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US')}</div>
      </div>
    </div>
  );
};

export const PrintPageLayout: React.FC<{
  title?: string;
  id?: string;
  color?: string;
  isAr: boolean;
  hideCompanyName?: boolean;
  logoSize?: string;
  signatures?: any[];
  children: React.ReactNode;
  isNested?: boolean;
  customHeader?: React.ReactNode;
  customFooter?: React.ReactNode;
  className?: string;
  pageNumber?: number;
  pageCount?: number;
}> = ({ title, id, color, isAr, hideCompanyName, logoSize, signatures, children, isNested, customHeader, customFooter, className, pageNumber, pageCount }) => {
  return (
    <div className={`${isNested ? 'w-full p-0' : 'a4-page'} shadow-none print-page-layout ${className || ''}`} dir={isAr ? 'rtl' : 'ltr'} data-app-table-selection-ignore-descendants data-disable-app-table-hover style={{ fontFamily: "'Tajawal', 'Cairo', sans-serif" }}>
      <table className="w-full border-collapse table-fixed">
        <thead>
          <tr>
            <td className="p-0">
              <div className="print-header-container">
                {customHeader || <PrintHeader title={title || ''} id={id} color={color || 'blue'} isAr={isAr} hideCompanyName={hideCompanyName} logoSize={logoSize} />}
              </div>
            </td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="p-0">
              <div className="print-content-container">
                {children}
              </div>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td className="p-0">
              <div className="print-footer-container">
                {customFooter || <PrintFooter isAr={isAr} signatures={signatures} isLayout={true} />}
              </div>
            </td>
          </tr>
        </tfoot>
      </table>
      {pageNumber && pageCount && (
        <div className="document-page-number">
          {isAr ? `صفحة ${pageNumber} من ${pageCount}` : `Page ${pageNumber} of ${pageCount}`}
        </div>
      )}
    </div>
  );
};

export const PrintAdditionalSections: React.FC<{ 
  isAr: boolean; 
  notes?: string;
  terms?: string;
  paymentInfo?: string;
  primaryColor?: string;
  layout?: 'standard' | 'quotation';
}> = ({ isAr, notes, terms, paymentInfo, primaryColor = '#702638', layout = 'standard' }) => {
  if (layout === 'quotation') {
    return (
      <div className="mt-8 space-y-4 w-full" dir={isAr ? 'rtl' : 'ltr'}>
        <div className="p-4 border border-gray-200 rounded-xl bg-gray-50/30">
          <p className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
            {normalizeDocumentDigits(terms || '-')}
          </p>
        </div>
        <div className="p-4 border border-gray-200 rounded-xl bg-gray-50/30">
          <p className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
            {normalizeDocumentDigits(notes || '-')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 w-full" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex gap-4 w-full">
        <div className="w-[60%] flex flex-col gap-4">
          <div className="p-4 border border-gray-200 rounded-xl bg-gray-50/30 flex-1">
            <h4 className="text-[10px] font-black text-gray-400 uppercase mb-2" style={{ color: primaryColor }}>
              {isAr ? 'الشروط والأحكام' : 'Terms & Conditions'}
            </h4>
            <p className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
              {normalizeDocumentDigits(terms || '-')}
            </p>
          </div>
          <div className="p-4 border border-gray-200 rounded-xl bg-gray-50/30 flex-1">
            <h4 className="text-[10px] font-black text-gray-400 uppercase mb-2" style={{ color: primaryColor }}>
              {isAr ? 'ملاحظات إضافية' : 'Additional Notes'}
            </h4>
            <p className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
              {normalizeDocumentDigits(notes || '-')}
            </p>
          </div>
        </div>
        <div className="w-[40%] p-4 border border-gray-200 rounded-xl bg-gray-50/30 flex flex-col">
          <h4 className="text-[10px] font-black text-gray-400 uppercase mb-2 whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: primaryColor }}>
            {isAr ? 'معلومات الدفع' : 'Payment Information'}
          </h4>
          <p className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed flex-1">
            {normalizeDocumentDigits(paymentInfo || '-')}
          </p>
        </div>
      </div>
      <div className="mt-4 p-4 border border-gray-200 rounded-xl bg-gray-50/30">
        <h4 className="text-[10px] font-black text-gray-400 uppercase mb-2" style={{ color: primaryColor }}>
          {isAr ? 'تأكيد التسليم' : 'Delivery Confirmation'}
        </h4>
        <p className="text-[11px] font-bold text-gray-700 whitespace-pre-line leading-relaxed">
          {isAr ? 'أقر باستلام البضاعة ومطابقتها للمواصفات المطلوبة.' : 'I confirm receipt of the delivered goods and that they match the required specifications.'}
        </p>
        <div className="mt-4 border-t border-gray-200 pt-4">
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
            {isAr ? 'توقيع العميل' : 'Client Signature'}
          </p>
        </div>
      </div>
    </div>
  );
};

export const InvoiceQRCode: React.FC<{ quotation: Quotation; isAr: boolean }> = ({ quotation, isAr }) => {
  const { settings } = useApp();
  if (!quotation.invoiceNumber) return null;

  const qrData = JSON.stringify({
    type: isAr ? 'فاتورة' : 'Invoice',
    number: quotation.invoiceNumber,
    client: quotation.clientName,
    date: quotation.date,
    total: quotation.total,
    tax: quotation.tax,
    itemsCount: quotation.items.length,
    currency: settings.currency
  });

  return (
    <div className="flex flex-col items-center gap-1">
      <QRCodeCanvas 
        value={qrData}
        size={80}
        level="H"
        includeMargin={true}
      />
      <p className="text-[8px] font-black text-gray-400 uppercase tracking-tighter">
        {isAr ? 'تحقق من الفاتورة' : 'Verify Invoice'}
      </p>
    </div>
  );
};

export const PrintView: React.FC<PrintViewProps> = ({ isAr, data, type, isNested = false, forceQuotation = false, quotationTemplateOverride, printOptions }) => {
  const { t } = useTranslation();
  const { settings, documentTemplates } = useApp();
  const { operationOrders, purchaseRequests } = useAppData();

  const formatDateOnly = (d: any) => {
    if (!d) return '-';
    try {
      if (typeof d === 'string') {
        if (d.indexOf('T') !== -1) return d.split('T')[0];
        if (d.indexOf(' ') !== -1) return d.split(' ')[0];
      }
      const dt = new Date(d);
      if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
    } catch (e) {
      // fallthrough
    }
    return String(d || '-');
  };

  const getPurchaseDocumentAmounts = (items: Array<{
    quantity?: number;
    unitPrice?: number;
    tax?: number;
    totalCost?: number;
  }>) => {
    const amounts = items.map(item => {
      const quantity = Number.isFinite(item.quantity) ? Number(item.quantity) : 0;
      const unitPrice = Number.isFinite(item.unitPrice) ? Number(item.unitPrice) : 0;
      const subtotal = quantity * unitPrice;
      const hasTotal = Number.isFinite(item.totalCost) && (Number(item.totalCost) !== 0 || subtotal === 0);
      const total = hasTotal
        ? Number(item.totalCost)
        : subtotal + (Number.isFinite(item.tax) ? Number(item.tax) : subtotal * (settings.defaultTax / 100));
      const tax = Number.isFinite(item.tax)
        ? Number(item.tax)
        : hasTotal
          ? total - subtotal
          : subtotal * (settings.defaultTax / 100);

      return { subtotal, tax, total };
    });

    return {
      amounts,
      subtotal: amounts.reduce((sum, item) => sum + item.subtotal, 0),
      tax: amounts.reduce((sum, item) => sum + item.tax, 0),
      total: amounts.reduce((sum, item) => sum + item.total, 0)
    };
  };

  const formatPurchaseAmount = (amount: number) =>
    new Intl.NumberFormat(isAr ? 'ar-EG' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);

  const renderEmployeeList = (employees: any[]) => (
    <PrintPageLayout 
      title={isAr ? 'قائمة الموظفين' : 'Employee List'} 
      color="blue" 
      isAr={isAr}
      isNested={isNested}
      signatures={[
        { 
          title: isAr ? 'مدير الانتاج' : 'Production Manager', 
          image: settings.productionManagerSignature 
        },
        { 
          title: isAr ? 'مدير الموارد البشرية' : 'HR Manager', 
          image: settings.hrManagerSignature 
        }
      ]}
    >
      <div className="neu-flat rounded-2xl overflow-hidden mb-8">
        <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
          <thead>
            <tr className="bg-blue-600 text-white">
              <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'م' : 'No.'}</th>
              <th className="p-3 text-[10px] font-black uppercase text-right">{t('employeeName')}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{t('position')}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{t('department')}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{t('salary')}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'تاريخ المباشرة' : 'Start Date'}</th>
            </tr>
          </thead>
          <tbody>
            {employees.map((emp, idx) => (
              <tr key={emp.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="p-3 text-xs font-bold text-center">{idx + 1}</td>
                <td className="p-3 text-xs font-bold">{emp.name}</td>
                <td className="p-3 text-xs font-bold text-center">{emp.position}</td>
                <td className="p-3 text-xs font-bold text-center">{emp.sectionId}</td>
                <td className="p-3 text-xs font-bold text-center">{emp.salary.toLocaleString()}</td>
                <td className="p-3 text-xs font-bold text-center">{emp.workPeriods?.[0]?.startDate || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PrintPageLayout>
  );

  const renderEmployeeAttendance = (attendanceData: any) => (
    <PrintPageLayout 
      title={isAr ? `تقرير الحضور اليومي - ${attendanceData.date}` : `Daily Attendance Report - ${attendanceData.date}`} 
      color="emerald" 
      isAr={isAr}
      isNested={isNested}
      signatures={[
        { 
          title: isAr ? 'مدير الانتاج' : 'Production Manager', 
          image: settings.productionManagerSignature 
        },
        { 
          title: isAr ? 'مدير الموارد البشرية' : 'HR Manager', 
          image: settings.hrManagerSignature 
        }
      ]}
    >
      <div className="neu-flat rounded-2xl overflow-hidden mb-8">
        <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
          <thead>
            <tr className="bg-emerald-600 text-white">
              <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'م' : 'No.'}</th>
              <th className="p-3 text-[10px] font-black uppercase text-right">{t('employeeName')}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'الحالة' : 'Status'}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'إضافي' : 'OT'}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'ساعات' : 'Hours'}</th>
              <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'ملاحظات' : 'Notes'}</th>
            </tr>
          </thead>
          <tbody>
            {attendanceData.records.map((rec: any, idx: number) => (
              <tr key={rec.employeeId || rec.employeeName || `att-${idx}`} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="p-3 text-xs font-bold text-center">{idx + 1}</td>
                <td className="p-3 text-xs font-bold">{rec.employeeName}</td>
                <td className="p-3 text-xs font-bold text-center">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                    rec.status === 'present' ? 'bg-emerald-100 text-emerald-600' :
                    rec.status === 'absent' ? 'bg-red-100 text-red-600' :
                    'bg-orange-100 text-orange-600'
                  }`}>
                    {isAr ? (
                      rec.status === 'present' ? 'حاضر' :
                      rec.status === 'absent' ? 'غائب' :
                      rec.status === 'late' ? 'متأخر' : 'إذن'
                    ) : rec.status}
                  </span>
                </td>
                <td className="p-3 text-xs font-bold text-center">{rec.overtime || 0}</td>
                <td className="p-3 text-xs font-bold text-center">{rec.hours || 0}</td>
                <td className="p-3 text-xs font-bold text-center">{rec.deductionReason || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PrintPageLayout>
  );

  const renderOrder = (order: OperationOrder) => {
    const orderPageOptions = printOptions || {
      orientation: 'portrait' as const,
      margins: { top: 10, right: 10, bottom: 10, left: 10 }
    };
    const pages = isNested
      ? [order.items.map((item, itemIndex) => ({
        itemIndex,
        quantity: item.quantity,
        unit: item.unit || '',
        itemName: item.itemName || '',
        technicalSpecs: item.technicalSpecs || ''
      }))]
      : paginateTableRows(
        order.items.map((item, itemIndex) => [
          String(itemIndex),
          String(item.quantity ?? ''),
          item.unit || '',
          item.itemName || '',
          item.technicalSpecs || ''
        ]),
        5,
        {
          ...orderPageOptions,
          firstPageExtraHeight: 45
        }
      ).map((pageRows) => pageRows.map((row) => ({
        itemIndex: Number(row[0]),
        quantity: row[1],
        unit: String(row[2] ?? ''),
        itemName: String(row[3] ?? ''),
        technicalSpecs: String(row[4] ?? '')
      })));

    return (
      <>
        {pages.map((pageItems, pageIndex) => (
          <PrintPageLayout
            key={`order-page-${pageIndex}`}
            pageNumber={pageIndex + 1}
            pageCount={pages.length}
            title={isAr ? 'أمر تشغيل' : 'Operation Order'}
            id={order.orderNumber || order.quotationId || order.id}
            color="blue"
            isAr={isAr}
            hideCompanyName={true}
            logoSize="h-24"
            isNested={isNested}
            className={isNested ? undefined : 'order-preview-sheet'}
            signatures={pageIndex === pages.length - 1 ? [
              {
                title: isAr ? 'مدير الانتاج' : 'Production Manager',
                image: settings.productionManagerSignature
              }
            ] : []}
          >
            {pageIndex === 0 && (
              <div className="order-preview-details">
                {[
                  [isAr ? 'رقم أمر التشغيل' : 'Order Number', order.orderNumber || '-'],
                  [isAr ? 'رقم عرض السعر' : 'Quotation Number', order.quotationId || '-'],
                  [isAr ? 'اسم العميل' : 'Client Name', order.clientName || '-'],
                  [isAr ? 'اسم المندوب' : 'Representative', order.representative || '-'],
                  [isAr ? 'تاريخ أمر التشغيل' : 'Order Date', formatDateOnly(order.registrationDate)],
                  [isAr ? 'تاريخ التسليم' : 'Delivery Date', formatDateOnly(order.deadline)],
                  [isAr ? 'تاريخ التسليم الفعلي' : 'Actual Delivery', order.deliveryDate || '-'],
                  [isAr ? 'رقم الفاتورة' : 'Invoice Number', order.invoiceNumber || '-']
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="order-preview-table-wrap">
              <table className="order-preview-table" dir={isAr ? 'rtl' : 'ltr'}>
                <thead>
                  <tr>
                    <th>{isAr ? 'م' : 'No.'}</th>
                    <th>{isAr ? 'الكمية' : 'Qty'}</th>
                    <th>{isAr ? 'الوحدة' : 'Unit'}</th>
                    <th>{isAr ? 'اسم المنتج' : 'Product Name'}</th>
                    <th>{isAr ? 'المواصفات الفنية' : 'Technical Specifications'}</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((pageItem) => {
                    const itemIndex = pageItem.itemIndex;
                    const item = order.items[itemIndex];
                    const completedCount = (item.sections || []).filter((sect: string) => item.statusPerSection?.[sect] === 'completed').length;
                    const totalCount = (item.sections || []).length;
                    const icon = (totalCount > 0 && completedCount === totalCount) ? '☑' : '☐';
                    const itemNumber = itemIndex + 1;
                    return (
                      <tr key={item.id || `print-order-item-${itemNumber}`}>
                        <td>{itemNumber}</td>
                        <td>{String(pageItem.quantity ?? '')}</td>
                        <td>{pageItem.unit}</td>
                        <td>{icon} {pageItem.itemName}</td>
                        <td>{pageItem.technicalSpecs || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </PrintPageLayout>
        ))}
      </>
    );
  };

  const renderRequest = (req: PurchaseRequest) => {
    const totals = getPurchaseDocumentAmounts(req.items);
    const representative = getPurchaseRequestRepresentative(req, operationOrders);
    return (
    <PrintPageLayout 
      title={isAr ? 'طلب توريد خامات' : 'Materials Supply Request'} 
      id={req.id} 
      color="emerald" 
      isAr={isAr} 
      hideCompanyName={true} 
      logoSize="h-24"
      isNested={isNested}
      className={isNested ? undefined : 'order-preview-sheet'}
      signatures={[
        { 
          title: isAr ? 'مدير الانتاج' : 'Production Manager', 
          image: settings.productionManagerSignature 
        },
        { 
          title: isAr ? 'مدير المخزن' : 'Warehouse Manager', 
          image: settings.warehouseManagerSignature 
        }
      ]}
    >
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="neu-flat p-2.5 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <ShoppingBag size={16} className="text-orange-500" />
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'رقم عرض السعر' : 'Quotation #'}</span>
            <span className="text-sm font-bold text-gray-700 mr-auto">{req.quotationId || '-'}</span>
          </div>
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <User size={16} className="text-purple-500" />
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'العميل' : 'Client'}</span>
            <span className="text-sm font-bold text-gray-700 mr-auto">{req.clientName || '-'}</span>
          </div>
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'المندوب' : 'Representative'}</span>
            <span className="text-sm font-bold text-gray-700 mr-auto">{representative || '-'}</span>
          </div>
        </div>
        <div className="neu-flat p-2.5 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <Clock size={16} className="text-emerald-500" />
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'تاريخ ووقت الطلب' : 'Request Date & Time'}</span>
            <span className="text-sm font-bold text-gray-700 mr-auto">
              {req.createdAt ? formatDateOnly(req.createdAt) : (req.date ? formatDateOnly(req.date) : '-')}
            </span>
          </div>
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <Calendar size={16} className="text-blue-500" />
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date'}</span>
            <span className="text-sm font-bold text-gray-700 mr-auto">{req.date || '-'}</span>
          </div>
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <CheckCircle2 size={16} className={req.status === 'received' ? 'text-emerald-500' : req.status === 'rejected' ? 'text-red-500' : 'text-orange-500'} />
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'حالة الطلب' : 'Order Status'}</span>
            <span className={`text-sm font-bold mr-auto ${req.status === 'received' ? 'text-emerald-600' : req.status === 'rejected' ? 'text-red-600' : 'text-orange-600'}`}>
              {isAr ? (
                req.status === 'pending' ? 'قيد الانتظار' :
                req.status === 'received' ? 'تم الاستلام' :
                req.status === 'rejected' ? 'تم الرفض' : req.status
              ) : (
                req.status.charAt(0).toUpperCase() + req.status.slice(1)
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="neu-flat rounded-2xl overflow-hidden mb-8">
        <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
          <thead>
            <tr className="bg-emerald-600 text-white">
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'م' : 'No.'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-right">{isAr ? 'الصنف' : 'Item'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{t('quantity')}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'المواصفات' : 'Specs'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'السعر' : 'Price'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'الضريبة' : 'Tax'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'الإجمالي' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            {req.items.map((item, idx) => (
              <tr key={item.id || `request-item-${idx}`} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="p-2 text-xs font-bold text-center">{idx + 1}</td>
                <td className="p-2 text-xs font-bold">{item.itemName}</td>
                <td className="p-2 text-xs font-bold text-center">{item.quantity} {item.unit}</td>
                <td className="p-2 text-[10px] text-gray-600 leading-snug">
                  <div className="whitespace-pre-line">{item.specs || '-'}</div>
                </td>
                <td className="p-2 text-xs font-bold text-center">{formatPurchaseAmount(item.unitPrice || 0)}</td>
                <td className="p-2 text-xs font-bold text-center">{formatPurchaseAmount(totals.amounts[idx].tax)}</td>
                <td className="p-2 text-xs font-bold text-center">{formatPurchaseAmount(totals.amounts[idx].total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-3 gap-3 mb-6" dir={isAr ? 'rtl' : 'ltr'}>
        {[
          [isAr ? 'الإجمالي بدون ضريبة' : 'Subtotal (Excl. Tax)', totals.subtotal],
          [isAr ? 'إجمالي الضريبة' : 'Total Tax', totals.tax],
          [isAr ? 'الإجمالي شامل الضريبة' : 'Total (Incl. Tax)', totals.total]
        ].map(([label, amount]) => (
          <div key={String(label)} className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-center">
            <p className="text-[9px] font-black text-gray-500">{label}</p>
            <p className="mt-1 text-xs font-black text-gray-800">
              {formatPurchaseAmount(Number(amount))} {settings.currency}
            </p>
          </div>
        ))}
      </div>
    </PrintPageLayout>
    );
  };

  const renderCost = (cost: any) => {
    const materials = cost.materials || cost.materialItems || [];
    const labor = cost.labor || cost.laborInsights || [];
    const totalCost = cost.totalCost || 0;

    return (
      <PrintPageLayout 
        title={isAr ? 'دراسة تكلفة' : 'Cost Estimation'} 
        id={cost.id} 
        color="purple" 
        isAr={isAr}
        isNested={isNested}
        signatures={[
          { 
            title: isAr ? 'محاسب التكاليف' : 'Cost Accountant', 
            image: settings.costAccountantSignature 
          },
          { 
            title: isAr ? 'مدير الانتاج' : 'Production Manager', 
            image: settings.productionManagerSignature 
          }
        ]}
      >
        <div className="grid grid-cols-2 gap-8 mb-8">
          <div className="neu-flat p-4 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <ShoppingBag size={16} className="text-purple-500" />
              <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'المنتج' : 'Product'}</span>
              <span className="text-sm font-bold text-gray-700 mr-auto">{cost.productName}</span>
            </div>
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <User size={16} className="text-blue-500" />
              <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'العميل' : 'Client'}</span>
              <span className="text-sm font-bold text-gray-700 mr-auto">{cost.clientName || '-'}</span>
            </div>
          </div>
          <div className="neu-flat p-4 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <Calendar size={16} className="text-emerald-500" />
              <span className="text-xs font-black text-gray-400 uppercase">{t('date')}</span>
              <span className="text-sm font-bold text-gray-700 mr-auto">{cost.date || new Date().toLocaleDateString()}</span>
            </div>
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <CheckCircle2 size={16} className="text-emerald-500" />
              <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'الإجمالي' : 'Total'}</span>
              <span className="text-sm font-black text-emerald-600 mr-auto">{totalCost.toLocaleString()} {settings.currency}</span>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="neu-flat rounded-2xl overflow-hidden">
            <h3 className="bg-gray-100 p-3 text-xs font-black uppercase text-gray-500 border-b border-gray-200">{isAr ? 'الخامات' : 'Materials'}</h3>
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-gray-100 text-gray-600">
                  <th className="p-3 text-[10px] font-black uppercase">{isAr ? 'الصنف' : 'Item'}</th>
                  <th className="p-3 text-[10px] font-black uppercase text-center">{t('quantity')}</th>
                  <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'السعر' : 'Price'}</th>
                  <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'الإجمالي' : 'Total'}</th>
                </tr>
              </thead>
              <tbody>
                {materials.map((m: any, i: number) => (
                  <tr key={`print-material-${m.id ?? m.name ?? i}`} className="border-b border-gray-50">
                    <td className="p-3 text-xs font-bold">{m.name}</td>
                    <td className="p-3 text-xs font-bold text-center">{m.quantity || m.qty} {m.unit}</td>
                    <td className="p-3 text-xs font-bold text-center">{(m.price || m.cost || 0).toLocaleString()}</td>
                    <td className="p-3 text-xs font-bold text-center">{(m.total || (m.quantity * m.price) || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="neu-flat rounded-2xl overflow-hidden">
            <h3 className="bg-gray-100 p-3 text-xs font-black uppercase text-gray-500 border-b border-gray-200">{isAr ? 'المصنعية والخدمات' : 'Labor & Services'}</h3>
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-gray-100 text-gray-600">
                  <th className="p-3 text-[10px] font-black uppercase">{isAr ? 'الخدمة' : 'Service'}</th>
                  <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'الدقائق' : 'Minutes'}</th>
                  <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'الفنيين' : 'Workers'}</th>
                  <th className="p-3 text-[10px] font-black uppercase text-center">{isAr ? 'التكلفة' : 'Cost'}</th>
                </tr>
              </thead>
              <tbody>
                {labor.map((l: any, i: number) => (
                  <tr key={`print-labor-${l.id ?? l.name ?? l.section ?? i}`} className="border-b border-gray-50">
                    <td className="p-3 text-xs font-bold">
                      {l.name || l.section}
                      {l.effectiveMins && l.effectiveMins !== l.minutes && (
                        <span className="text-[8px] text-amber-600 block">
                          ({isAr ? 'بعد خصم التداخل' : 'Adj. for overlap'})
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-xs font-bold text-center">{l.minutes}</td>
                    <td className="p-3 text-xs font-bold text-center">{l.workers}</td>
                    <td className="p-3 text-xs font-bold text-center">{(l.cost || l.calcCost || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-8 p-6 neu-inset rounded-3xl bg-gray-50 flex justify-between items-center">
          <div>
            <p className="text-xs font-black text-gray-400 uppercase mb-1">{isAr ? 'إجمالي التكلفة النهائية' : 'Final Total Cost'}</p>
            <p className="text-3xl font-black text-purple-600">{totalCost.toLocaleString()} <span className="text-sm">{settings.currency}</span></p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold text-gray-400 italic">*{isAr ? 'الأسعار تقريبية وتخضع للتغيير' : 'Prices are approximate and subject to change'}</p>
          </div>
        </div>
      </PrintPageLayout>
    );
  };

  const renderPurchaseOrder = (po: any) => {
    const totals = getPurchaseDocumentAmounts(po.items || []);
    const relatedRequest = purchaseRequests.find(request => request.id === String(po.requestId));
    const representative = getPurchaseOrderRepresentative(po, purchaseRequests, operationOrders);
    const operationOrderNumber = po.orderNumber || relatedRequest?.orderNumber || po.orderId;
    const requestDate = relatedRequest?.createdAt
      ? new Date(relatedRequest.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')
      : (po.date?.replace('T', ' ') || '-');
    const deliveryDate = po.deliveryDate || relatedRequest?.date || po.date || '-';
    const statusLabel = po.status === 'completed'
      ? (isAr ? 'مكتمل' : 'Completed')
      : po.status === 'pending'
        ? (isAr ? 'قيد الانتظار' : 'Pending')
        : (po.status || '-');
    return (
    <PrintPageLayout 
      title={isAr ? 'طلب شراء خامات' : 'Raw Material Purchase Request'} 
      id={po.id} 
      color="emerald" 
      isAr={isAr} 
      hideCompanyName={true} 
      logoSize="h-24"
      isNested={isNested}
      className={isNested ? undefined : 'order-preview-sheet'}
      signatures={[
        { 
          title: isAr ? 'مدير المخزن' : 'Warehouse Manager', 
          image: settings.warehouseManagerSignature 
        },
        { 
          title: isAr ? 'مدير المشتريات' : 'Purchasing Manager', 
          image: settings.purchasingManagerSignature 
        }
      ]}
    >
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="neu-flat p-2.5 rounded-2xl space-y-2">
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'رقم عرض السعر' : 'Quotation #'}</span>
            <span className="text-sm font-bold text-gray-700">{po.quotationId || relatedRequest?.quotationId || '-'}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'العميل' : 'Client'}</span>
            <span className="text-sm font-bold text-gray-700">{po.clientName || relatedRequest?.clientName || '-'}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'المندوب' : 'Representative'}</span>
            <span className="text-sm font-bold text-gray-700">{representative || '-'}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'رقم الطلب' : 'Request ID'}</span>
            <span className="text-sm font-bold text-gray-700">#{po.requestId}</span>
          </div>
        </div>
        <div className="neu-flat p-2.5 rounded-2xl space-y-2">
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'تاريخ ووقت الطلب' : 'Order Date & Time'}</span>
            <span className="text-sm font-bold text-gray-700">{requestDate}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'تاريخ التسليم' : 'Delivery Date'}</span>
            <span className="text-sm font-bold text-gray-700">{deliveryDate.replace('T', ' ')}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'حالة الطلب' : 'Order Status'}</span>
            <span className="text-sm font-bold text-gray-700">{statusLabel}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-xs font-black text-gray-400 uppercase">{isAr ? 'أمر التشغيل' : 'Order ID'}</span>
            <span className="text-sm font-bold text-gray-700">{operationOrderNumber ? `#${operationOrderNumber}` : '-'}</span>
          </div>
        </div>
      </div>

      <div className="neu-flat rounded-2xl overflow-hidden mb-8">
        <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
          <thead>
            <tr className="bg-emerald-600 text-white">
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'م' : 'No.'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-right">{isAr ? 'الخامة' : 'Material'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{t('quantity')}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'المواصفات' : 'Specs'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'السعر' : 'Price'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'الضريبة' : 'Tax'}</th>
              <th className="p-2 text-[10px] font-black uppercase text-center">{isAr ? 'الإجمالي' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            {po.items.map((item: any, idx: number) => (
              <tr key={item.id || `purchase-order-item-${idx}`} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="p-2 text-xs font-bold text-center">{idx + 1}</td>
                <td className="p-2 text-xs font-bold">{item.itemName}</td>
                <td className="p-2 text-xs font-bold text-center">{item.quantity} {item.unit}</td>
                <td className="p-2 text-[10px] text-gray-600 leading-snug">
                  <div className="whitespace-pre-line">{item.specs || '-'}</div>
                </td>
                <td className="p-2 text-xs font-bold text-center">{formatPurchaseAmount(item.unitPrice || 0)}</td>
                <td className="p-2 text-xs font-bold text-center">{formatPurchaseAmount(totals.amounts[idx].tax)}</td>
                <td className="p-2 text-xs font-bold text-center">{formatPurchaseAmount(totals.amounts[idx].total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-3 gap-3 mb-6" dir={isAr ? 'rtl' : 'ltr'}>
        {[
          [isAr ? 'الإجمالي بدون ضريبة' : 'Subtotal (Excl. Tax)', totals.subtotal],
          [isAr ? 'إجمالي الضريبة' : 'Total Tax', totals.tax],
          [isAr ? 'الإجمالي شامل الضريبة' : 'Total (Incl. Tax)', totals.total]
        ].map(([label, amount]) => (
          <div key={String(label)} className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-center">
            <p className="text-[9px] font-black text-gray-500">{label}</p>
            <p className="mt-1 text-xs font-black text-gray-800">
              {formatPurchaseAmount(Number(amount))} {settings.currency}
            </p>
          </div>
        ))}
      </div>
    </PrintPageLayout>
    );
  };

  const renderReport = (report: any) => {
    const pageOptions = printOptions || {
      orientation: 'portrait' as const,
      margins: { top: 10, right: 10, bottom: 10, left: 10 }
    };
    const pages = paginateTableRows(report.rows || [], report.columns?.length || 1, pageOptions);

    return pages.map((rows: any[][], pageIndex: number) => (
      <PrintPageLayout 
        key={`report-page-${pageIndex}`}
        pageNumber={pageIndex + 1}
        pageCount={pages.length}
        title={report.title}
        color="gray" 
        isAr={isAr}
        isNested={isNested}
      >
        <div className="mb-4">
          <div className="neu-flat rounded-2xl overflow-hidden">
            <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
              <thead>
                <tr className="bg-gray-800 text-white">
                  {report.columns.map((col: string, idx: number) => (
                    <th key={`${col}-${idx}`} className="p-4 text-xs font-black uppercase">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row: any[], rowIdx: number) => (
                  <tr key={`row-${rowIdx}`} className="border-b border-gray-100 hover:bg-gray-50">
                    {row.map((cell: any, cellIdx: number) => (
                      <td key={`cell-${rowIdx}-${cellIdx}`} className="p-2 text-[10px] font-bold break-words">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {pageIndex === pages.length - 1 && <div className="mt-4 pt-3 border-t-2 border-gray-100 flex justify-between items-center">
          <div className="text-[10px] font-bold text-gray-400 uppercase">
            {isAr ? 'تاريخ التقرير:' : 'Report Date:'} {new Date().toLocaleDateString()}
          </div>
          {report.summary && (
            <div className="text-right space-y-1">
              <p className="text-[10px] font-black text-gray-400 uppercase">{isAr ? 'الإجمالي' : 'Total'}</p>
              <p className="text-lg font-black text-gray-800">{report.summary}</p>
            </div>
          )}
        </div>}
      </PrintPageLayout>
    ));
  };

  const renderSectionInfo = (section: any) => {
    return (
      <PrintPageLayout 
        title={section.name} 
        color="blue" 
        isAr={isAr}
        isNested={isNested}
        signatures={[
          { 
            title: isAr ? 'مدير الانتاج' : 'Production Manager', 
            image: settings.productionManagerSignature 
          }
        ]}
      >
        <div className="grid grid-cols-2 gap-8 mb-8">
          <div className="neu-flat p-6 rounded-[30px] flex flex-col items-center justify-center">
            <span className="text-[11px] font-black text-gray-400 uppercase mb-2">{isAr ? 'مدير القسم' : 'Section Manager'}</span>
            <p className="text-xl font-black text-gray-700">{section.managerName || '-'}</p>
          </div>
          <div className="neu-flat p-6 rounded-[30px] flex flex-col items-center justify-center">
            <span className="text-[11px] font-black text-gray-400 uppercase mb-2">{isAr ? 'تكلفة التشغيل' : 'Operating Cost'}</span>
            <p className="text-2xl font-black text-blue-600">{section.operatingCostPerHour} {settings.currency}/hr</p>
          </div>
        </div>

        <div className="neu-flat rounded-2xl overflow-hidden mb-8">
          <h3 className="bg-gray-100 p-4 text-sm font-black uppercase text-gray-700 border-b border-gray-200">{isAr ? 'قائمة الماكينات' : 'Machines List'}</h3>
          <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
            <thead>
              <tr className="bg-gray-50 text-gray-400">
                <th className="p-4 text-xs font-black uppercase">{isAr ? 'الماكينة' : 'Machine'}</th>
                <th className="p-4 text-xs font-black uppercase text-center">{isAr ? 'النوع' : 'Type'}</th>
                <th className="p-4 text-xs font-black uppercase text-center">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="p-4 text-xs font-black uppercase text-center">{isAr ? 'القدرة' : 'Capacity'}</th>
              </tr>
            </thead>
            <tbody>
              {section.machines?.map((m: any, idx: number) => (
                <tr key={m.id || m.name || `mach-${idx}`} className="border-b border-gray-50">
                  <td className="p-4 text-sm font-bold">{m.name}</td>
                  <td className="p-4 text-sm font-bold text-center">{m.type}</td>
                  <td className="p-4 text-center">
                    <span className={`px-2 py-1 rounded text-[10px] font-black ${m.status === 'working' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                      {m.status === 'working' ? (isAr ? 'تعمل' : 'Working') : (isAr ? 'معطلة' : 'Down')}
                    </span>
                  </td>
                  <td className="p-4 text-sm font-bold text-center">{m.productionCapacity || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintPageLayout>
    );
  };

  const renderEmployee = (emp: any) => (
    <PrintPageLayout 
      title={isAr ? 'بيانات موظف' : 'Employee Details'} 
      color="blue" 
      isAr={isAr}
      isNested={isNested}
      signatures={[
        { 
          title: isAr ? 'مدير الموارد البشرية' : 'HR Manager', 
          image: settings.hrManagerSignature 
        },
        { 
          title: isAr ? 'مدير الانتاج' : 'Production Manager', 
          image: settings.productionManagerSignature 
        }
      ]}
    >
      <div className="grid grid-cols-3 gap-8 mb-8">
        <div className="col-span-1">
          <div className="w-full aspect-square neu-flat rounded-3xl overflow-hidden border-4 border-white shadow-xl">
            {emp.photo ? (
              <img src={emp.photo} alt={emp.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-50 text-gray-300">
                <User size={64} />
              </div>
            )}
          </div>
        </div>
        <div className="col-span-2 grid grid-cols-2 gap-4">
          <div className="neu-flat p-4 rounded-2xl">
            <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{isAr ? 'الوظيفة' : 'Position'}</p>
            <p className="text-sm font-bold text-gray-700">{emp.position}</p>
          </div>
          <div className="neu-flat p-4 rounded-2xl">
            <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{isAr ? 'القسم' : 'Department'}</p>
            <p className="text-sm font-bold text-gray-700">{emp.sectionId}</p>
          </div>
          <div className="neu-flat p-4 rounded-2xl">
            <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{isAr ? 'الجنسية' : 'Nationality'}</p>
            <p className="text-sm font-bold text-gray-700">{emp.nationality || '-'}</p>
          </div>
          <div className="neu-flat p-4 rounded-2xl">
            <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{isAr ? 'رقم الهوية' : 'ID Number'}</p>
            <p className="text-sm font-bold text-gray-700">{emp.idNumber || '-'}</p>
          </div>
          <div className="neu-flat p-4 rounded-2xl">
            <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{isAr ? 'اسم المهنة بالعقد' : 'Contract Profession'}</p>
            <p className="text-sm font-bold text-gray-700">{emp.contractProfession || '-'}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-8 mb-8">
        <div className="neu-flat p-6 rounded-3xl space-y-4">
          <h3 className="text-xs font-black text-blue-600 uppercase border-b border-blue-50 pb-2">{isAr ? 'معلومات الاتصال' : 'Contact Info'}</h3>
          <div className="flex items-center gap-3">
            <Activity size={14} className="text-gray-400" />
            <span className="text-xs font-bold text-gray-600">{emp.phone || '-'}</span>
          </div>
          <div className="flex items-center gap-3">
            <Activity size={14} className="text-gray-400" />
            <span className="text-xs font-bold text-gray-600">{emp.email || '-'}</span>
          </div>
        </div>
        <div className="neu-flat p-6 rounded-3xl space-y-4">
          <h3 className="text-xs font-black text-emerald-600 uppercase border-b border-emerald-50 pb-2">{isAr ? 'المعلومات المالية' : 'Financial Info'}</h3>
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-black text-gray-400 uppercase">{isAr ? 'الراتب الأساسي' : 'Basic Salary'}</span>
            <span className="text-sm font-black text-emerald-600">{emp.salary.toLocaleString()} {settings.currency}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-black text-gray-400 uppercase">{isAr ? 'المصاريف' : 'Expenses'}</span>
            <span className="text-sm font-black text-orange-600">{emp.monthlyExpenses?.toLocaleString() || 0} {settings.currency}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-black text-gray-400 uppercase">{isAr ? 'مبلغ الإقامة' : 'Iqama Cost'}</span>
            <span className="text-sm font-black text-blue-600">{emp.iqamaCost?.toLocaleString() || 0} {settings.currency}</span>
          </div>
        </div>
      </div>

      {emp.allowances && emp.allowances.length > 0 && (
        <div className="neu-flat p-6 rounded-3xl mb-8">
          <h3 className="text-xs font-black text-blue-500 uppercase border-b border-gray-100 pb-2 mb-4">{isAr ? 'البدلات المستحقة' : 'Allowances'}</h3>
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="text-[10px] font-black text-gray-400 uppercase">
                <th className="pb-2">{isAr ? 'نوع البدلة' : 'Allowance Type'}</th>
                <th className="pb-2 text-center">{isAr ? 'المبلغ' : 'Amount'}</th>
              </tr>
            </thead>
            <tbody>
              {emp.allowances.map((a: any, i: number) => (
                <tr key={`${a.type}-${i}`} className="border-t border-gray-50">
                  <td className="py-2 text-xs font-bold text-gray-700">{a.type}</td>
                  <td className="py-2 text-xs font-bold text-gray-700 text-center">{a.amount.toLocaleString()} {settings.currency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="neu-flat p-6 rounded-3xl">
        <h3 className="text-xs font-black text-gray-400 uppercase border-b border-gray-100 pb-2 mb-4">{isAr ? 'فترات العمل' : 'Work Periods'}</h3>
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="text-[10px] font-black text-gray-400 uppercase">
              <th className="pb-2">{isAr ? 'تاريخ المباشرة' : 'Start Date'}</th>
              <th className="pb-2">{isAr ? 'تاريخ التوقف' : 'Stop Date'}</th>
            </tr>
          </thead>
          <tbody>
            {(emp.workPeriods || []).map((p: any, i: number) => (
              <tr key={`${p.startDate}-${i}`} className="border-t border-gray-50">
                <td className="py-2 text-xs font-bold text-gray-700">{p.startDate}</td>
                <td className="py-2 text-xs font-bold text-gray-700">{p.stopDate || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PrintPageLayout>
  );

  const renderEmployeeReport = (reportData: any) => (
    <PrintPageLayout 
      title={isAr ? `تقرير رواتب الموظفين - ${reportData.month}` : `Employee Salary Report - ${reportData.month}`} 
      color="purple" 
      isAr={isAr}
      isNested={isNested}
      signatures={[
        { 
          title: isAr ? 'مدير الانتاج' : 'Production Manager', 
          image: settings.productionManagerSignature 
        }
      ]}
    >
      <div className="grid grid-cols-5 gap-4 mb-8">
        <div className="neu-flat p-3 rounded-xl text-center">
          <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{isAr ? 'إجمالي الرواتب الأساسية' : 'Total Basic Salaries'}</p>
          <p className="text-sm font-black text-gray-700">{reportData.totalBasicSalaries.toLocaleString()} <span className="text-[8px]">{settings.currency}</span></p>
        </div>
        <div className="neu-flat p-3 rounded-xl text-center">
          <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{isAr ? 'إجمالي تكلفة الإضافي' : 'Total OT Cost'}</p>
          <p className="text-sm font-black text-blue-600">{reportData.totalOTCost.toLocaleString()} <span className="text-[8px]">{settings.currency}</span></p>
        </div>
        <div className="neu-flat p-3 rounded-xl text-center">
          <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{isAr ? 'إجمالي البدلات' : 'Total Allowances'}</p>
          <p className="text-sm font-black text-blue-500">{reportData.totalAllowancesCost.toLocaleString()} <span className="text-[8px]">{settings.currency}</span></p>
        </div>
        <div className="neu-flat p-3 rounded-xl text-center">
          <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{isAr ? 'إجمالي الخصومات' : 'Total Deductions'}</p>
          <p className="text-sm font-black text-red-500">{reportData.totalDeductionsCost.toLocaleString()} <span className="text-[8px]">{settings.currency}</span></p>
        </div>
        <div className="neu-flat p-3 rounded-xl text-center bg-purple-50/30">
          <p className="text-[8px] font-black text-purple-400 uppercase mb-1">{isAr ? 'إجمالي المستحقات' : 'Total Due'}</p>
          <p className="text-sm font-black text-purple-600">{reportData.totalDueAll.toLocaleString()} <span className="text-[8px]">{settings.currency}</span></p>
        </div>
      </div>

      <div className="neu-flat rounded-2xl overflow-hidden mb-8">
        <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
          <thead>
            <tr className="bg-purple-600 text-white">
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'م' : 'No.'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-right">{t('employeeName')}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{t('position')}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{t('workDays')}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'حضور' : 'Pres'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'غياب' : 'Abs'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'تأخير' : 'Late'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'إذن' : 'Exc'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'إضافي' : 'OT'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'الراتب' : 'Salary'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'ت.إضافي' : 'OT Cost'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'بدلات' : 'Allow.'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'خصومات' : 'Deduc.'}</th>
              <th className="p-2 text-[8px] font-black uppercase text-center">{isAr ? 'المستحق' : 'Due'}</th>
            </tr>
          </thead>
          <tbody>
            {reportData.report.map((row: any, idx: number) => (
              <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="p-2 text-[9px] font-bold text-center">{idx + 1}</td>
                <td className="p-2 text-[9px] font-bold">{row.name}</td>
                <td className="p-2 text-[9px] font-bold text-center">{row.position}</td>
                <td className="p-2 text-[9px] font-bold text-center">{row.workDays}</td>
                <td className="p-2 text-[9px] font-bold text-center text-emerald-600">{row.present}</td>
                <td className="p-2 text-[9px] font-bold text-center text-red-500">{row.absent}</td>
                <td className="p-2 text-[9px] font-bold text-center text-orange-500">{row.late}</td>
                <td className="p-2 text-[9px] font-bold text-center text-blue-500">{row.excused}</td>
                <td className="p-2 text-[9px] font-bold text-center text-blue-600">{row.overtime}</td>
                <td className="p-2 text-[9px] font-bold text-center">{row.salary.toLocaleString()}</td>
                <td className="p-2 text-[9px] font-bold text-center">{row.overtimeCost.toLocaleString()}</td>
                <td className="p-2 text-[9px] font-bold text-center text-blue-500">{row.allowancesCost.toLocaleString()}</td>
                <td className="p-2 text-[9px] font-bold text-center text-red-500">{row.deductionsCost.toLocaleString()}</td>
                <td className="p-2 text-[9px] font-black text-center text-purple-600 bg-purple-50/20">{row.totalDue.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PrintPageLayout>
  );

  const renderFullOrderReport = (report: any) => (
    <PrintPageLayout 
      title={report.title} 
      color="blue" 
      isAr={isAr}
      isNested={isNested}
    >
      <div className="space-y-8 py-8">
        {report.sections.map((section: any, idx: number) => (
          <div key={`report-${report.id || report.title}-${idx}`} className="overflow-visible">
            <div className="flex items-center gap-4 mb-8">
              <span className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center text-lg font-black shadow-lg shadow-blue-200">
                {idx + 1}
              </span>
              <h2 className="text-2xl font-black text-gray-800">
                {section.title}
              </h2>
            </div>
            <div className="bg-white overflow-visible">
              <PrintView isAr={isAr} type={section.type} data={section.data} isNested={true} />
            </div>
          </div>
        ))}
      </div>
    </PrintPageLayout>
  );

  const content = (() => {
    const renderQuotation = (sourceQuotation: Quotation) => {
      const quotation = normalizeDocumentTextValues(sourceQuotation);
      if (quotation.invoiceNumber && !forceQuotation) {
        const customInvoiceTemplate = documentTemplates.find((template) =>
          template.type === 'invoice'
          && template.status === 'active'
          && template.isDefault
          && template.metadata?.customPdfTemplate === true
        );
        if (customInvoiceTemplate) {
          return <CustomPrintTemplate template={customInvoiceTemplate} quotation={quotation} type="invoice" isAr={isAr} />;
        }
        switch (settings.proFormaTemplate) {
          case 1: return <ProFormaModernTemplate quotation={quotation} isAr={isAr} />;
          case 2: return <ProFormaElegantTemplate quotation={quotation} isAr={isAr} />;
          case 3: return <ProFormaProfessionalTemplate quotation={quotation} isAr={isAr} />;
          case 4: return <ProFormaMinimalTemplate quotation={quotation} isAr={isAr} />;
          case 5: return <ProFormaBoldTemplate quotation={quotation} isAr={isAr} />;
          case 6: return <ProFormaCreativeTemplate quotation={quotation} isAr={isAr} />;
          case 7: return <ProFormaClassicTemplate quotation={quotation} isAr={isAr} />;
          case 8: return <ProFormaCompactTemplate quotation={quotation} isAr={isAr} />;
          case 9: return <QuotationZanounTemplate quotation={quotation} isAr={isAr} />;
          case 10: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} layout={8} />;
          default: return <ProFormaModernTemplate quotation={quotation} isAr={isAr} />;
        }
      }

      const customQuotationTemplate = !forceQuotation
        ? documentTemplates.find((template) =>
          template.type === 'quotation'
          && template.status === 'active'
          && template.metadata?.customPdfTemplate === true
          && (typeof quotationTemplateOverride === 'string'
            ? template.id === quotationTemplateOverride
            : quotationTemplateOverride === undefined && template.isDefault)
        )
        : undefined;
      if (customQuotationTemplate) {
        return <CustomPrintTemplate template={customQuotationTemplate} quotation={quotation} type="quotation" isAr={isAr} />;
      }

      switch (quotationTemplateOverride ?? settings.quotationTemplate) {
        case 2: return <QuotationElegantTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} />;
        case 6: return <QuotationCreativeTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} />;
        case 9: return <QuotationZanounTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} />;
        case 10: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} layout={1} />;
        case 11: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} layout={2} />;
        case 12: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} layout={3} />;
        case 13: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} layout={4} />;
        case 14: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} layout={5} />;
        case 15: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} layout={6} />;
        case 16: return <BrandedDocumentTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} layout={7} />;
        default: return <QuotationElegantTemplate quotation={quotation} isAr={isAr} forceQuotation={forceQuotation} />;
      }
    };

    switch (type) {
      case 'quotation': return renderQuotation(data);
      case 'delivery-note': return (
        <DeliveryNoteDocument
          order={data.order}
          settings={settings}
          isAr={isAr}
          printOptions={printOptions}
          quantities={data.quantities || {}}
          deliveredBy={data.deliveredBy || ''}
          noteDate={data.noteDate}
          noteNumber={data.noteNumber}
          notes={data.notes}
        />
      );
      case 'order': return renderOrder(data);
      case 'request': return renderRequest(data);
      case 'cost': return renderCost(data);
      case 'purchase-order': return renderPurchaseOrder(data);
      case 'report': return renderReport(data);
      case 'section-info': return renderSectionInfo(data);
      case 'employee': return renderEmployee(data);
      case 'employee-report': return renderEmployeeReport(data);
      case 'employee-list': return renderEmployeeList(data);
      case 'employee-attendance': return renderEmployeeAttendance(data);
      case 'full-order-report': return renderFullOrderReport(data);
      default: return null;
    }
  })();

  return (
    <div className="print-view-container" data-app-table-disable-numbering="true">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&family=Inter:wght@400;700;900&display=swap');
        
        .print-view-container {
          font-family: 'Tajawal', 'Cairo', sans-serif !important;
        }

        /* Sticky Headers for Web View */
        @media screen {
          .print-view-container thead th {
            position: sticky;
            top: 0;
            z-index: 50;
            background-color: inherit;
            box-shadow: inset 0 -1px 0 rgba(0,0,0,0.1);
          }
          
          /* Ensure the parent tr background doesn't bleed through if th is sticky */
          .print-view-container thead tr {
            background-color: inherit;
          }
          
          /* Specific colors for sticky headers to avoid transparency */
          .print-view-container thead tr.bg-blue-600 th { background-color: #702638 !important; }
          .print-view-container thead tr.bg-emerald-600 th { background-color: #86EFAC !important; color: #14532D !important; }
          .print-view-container thead tr.bg-purple-600 th { background-color: #9333ea !important; }
          .print-view-container thead tr.bg-orange-600 th { background-color: #ea580c !important; }
          .print-view-container thead tr.bg-gray-800 th { background-color: #1f2937 !important; }
          .print-view-container thead tr.bg-gray-100 th { background-color: #f3f4f6 !important; color: #4b5563 !important; }
        }

        @media print {
          @page {
            size: A4 ${settings.printOrientation || 'portrait'};
            margin: 0;
          }
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            background: white !important;
          }
          .bg-white {
            background-color: white !important;
          }
          
          /* Ensure colors print correctly */
          .bg-[#1a3353] { background-color: #1a3353 !important; }
          .bg-[#fdb913] { background-color: #fdb913 !important; }
          .text-white { color: white !important; }
          .text-[#1a3353] { color: #1a3353 !important; }
          .border-[#1a3353] { border-color: #1a3353 !important; }

          .pdf-page {
            width: 210mm !important;
            min-height: 297mm !important;
            padding: 0 !important;
            margin: 0 auto !important;
            box-shadow: none !important;
            background-color: white !important;
            position: relative !important;
            display: block !important;
          }

          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
          tr { page-break-inside: avoid; }

          .page-break-always {
            page-break-before: always !important;
          }
          .page-break-inside-avoid {
            page-break-inside: avoid !important;
          }
        }
      `}</style>
      {content}
    </div>
  );
};
