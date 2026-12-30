import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../AppContext';
import { OperationOrder, PurchaseRequest, PurchaseOrder, CostSheet, DeliveryNote } from '../types';
import { generateId } from '../utils';
import { 
  Search, 
  FileText, 
  Download, 
  Send, 
  ChevronRight, 
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  ArrowRight,
  FileSearch,
  Package,
  ShoppingCart,
  DollarSign,
  Hash,
  ClipboardCheck,
  History as HistoryIcon,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { reportService } from '../services/reportService';
import { reportingService } from '../services/reportingService';
import { toast } from 'sonner';
import { PrintView } from '../components/PrintViews';
import { DateRangeFilter } from '../components/common/DateRangeFilter';
import { useTableToolbar } from '../components/common/TableToolbar';
import EmailModal from '../components/EmailModal';
import { calculateOrderAnalysis } from '../services/costService';
import { soundService } from '../soundService';

import DeliveryNoteView from '../components/invoices/DeliveryNoteView';
import DeliveryRecordsPage from '../components/invoices/DeliveryRecordsPage';
import { syncDeliveredQuantityToSections } from '../src/lib/operationOrderProgress';
import DisplayFilterSelect from '../components/common/DisplayFilterSelect';
import { getStatusColorClass } from '../utils/statusColors';

interface InvoicesProps {
  isInternal?: boolean;
}

const Invoices: React.FC<InvoicesProps> = ({ isInternal = false }) => {
  const { t } = useTranslation();
  const { settings, isAr, user, previewData, setPreviewData, setActiveTab, sendAutomatedEmail, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, issueInvoice, saveOperationOrder } = useApp();
  const { operationOrders, purchaseRequests, purchaseOrders, costSheets, quotations, products, materialPrices, employees, sections } = useAppData();

  const getAnalysis = useCallback((order: OperationOrder) => {
    return calculateOrderAnalysis(
      order,
      purchaseRequests,
      operationOrders,
      products,
      materialPrices,
      employees,
      costSheets,
      sections
    );
  }, [purchaseRequests, operationOrders, products, materialPrices, employees, costSheets, sections]);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed' | 'delivered'>('active');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [sortBy, setSortBy] = useState<'orderNumber' | 'clientName' | 'representative'>('orderNumber');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const [selectedOrder, setSelectedOrder] = useState<OperationOrder | null>(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'delivery-note' | 'delivery-records'>('list');
  const [selectedOrderForDelivery, setSelectedOrderForDelivery] = useState<OperationOrder | null>(null);
  const [selectedOrderForNotes, setSelectedOrderForNotes] = useState<OperationOrder | null>(null);

  useEffect(() => {
    if (!isInternal) setPageTitleContent(null);
  }, [isInternal, setPageTitleContent]);

  const statusCounts = useMemo(() => {
    return {
      all: operationOrders.length,
      active: operationOrders.filter(o => o.status !== 'completed' && o.status !== 'delivered').length,
      completed: operationOrders.filter(o => o.status === 'completed').length,
      delivered: operationOrders.filter(o => o.status === 'delivered').length
    };
  }, [operationOrders]);

  useEffect(() => {
    const getStatusLabel = (status: string) => {
      if (!isAr) return t(`orders.status.${status}`);
      switch (status) {
        case 'all': return 'الكل';
        case 'active': return 'نشط';
        case 'completed': return 'مكتمل';
        case 'delivered': return 'تم التسليم';
        default: return status;
      }
    };

    const getStatusIcon = (status: string) => {
      switch (status) {
        case 'all': return <FileText size={14} />;
        case 'active': return <Clock size={14} />;
        case 'completed': return <Package size={14} />;
        case 'delivered': return <CheckCircle2 size={14} />;
        default: return null;
      }
    };

    setSubHeaderContent(
      <div className="flex flex-wrap items-center justify-between gap-4 flex-1" dir={isAr ? 'rtl' : 'ltr'}>
        <div className="flex items-center gap-3 flex-1">
          <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={isAr ? 'بحث في الفواتير والطلبيات...' : t('common.search')} />

          <div className="h-8 w-[1px] bg-gray-200 mx-1" />

          <DisplayFilterSelect
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as typeof statusFilter)}
            ariaLabel={isAr ? 'فلتر حالة الفواتير' : 'Invoice status filter'}
            isAr={isAr}
            options={(['all', 'active', 'completed', 'delivered'] as const).map(status => ({
              value: status,
              label: getStatusLabel(status),
              icon: getStatusIcon(status) || <Filter size={14} />,
              count: statusCounts[status]
            }))}
          />
        </div>

      </div>
    );
    return () => setSubHeaderContent(null);
  }, [isAr, t, searchTerm, statusFilter, setSubHeaderContent, statusCounts]);

  useEffect(() => {
    if (isInternal) {
      setSubHeaderActions(undefined);
      return;
    }

    setSubHeaderActions({
      sortFilter: {
        options: [
          { value: 'orderNumber', label: isAr ? 'رقم الطلب' : 'Order number' },
          { value: 'clientName', label: isAr ? 'العميل' : 'Client' },
          { value: 'representative', label: isAr ? 'المندوب' : 'Representative' }
        ],
        value: sortBy,
        order: sortOrder,
        onValueChange: (value: string) => {
          if (value === 'orderNumber' || value === 'clientName' || value === 'representative') setSortBy(value);
        },
        onOrderChange: setSortOrder
      }
    });
  }, [isInternal, isAr, sortBy, sortOrder, setSortBy, setSortOrder, setSubHeaderActions]);

  useEffect(() => () => setSubHeaderActions(undefined), [setSubHeaderActions]);

  const filteredOrders = useMemo(() => {
    let result = operationOrders.filter(order => {
      const matchesSearch = 
        order.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (order.representative && order.representative.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (order.orderNumber && order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (order.quotationId && order.quotationId.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (order.invoiceNumber && order.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const matchesStatus = 
        statusFilter === 'all' || 
        (statusFilter === 'active' && order.status !== 'completed' && order.status !== 'delivered') ||
        order.status === statusFilter;

      const matchesDate = 
        (!dateRange.from || order.registrationDate >= dateRange.from) && 
        (!dateRange.to || order.registrationDate <= dateRange.to);

      return matchesSearch && matchesStatus && matchesDate;
    });

    result.sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'orderNumber') {
        comparison = (a.orderNumber || '').localeCompare(b.orderNumber || '');
      } else if (sortBy === 'clientName') {
        comparison = a.clientName.localeCompare(b.clientName);
      } else if (sortBy === 'representative') {
        comparison = (a.representative || '').localeCompare(b.representative || '');
      }
      if (sortOrder === null) return 0;
      return sortOrder === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [operationOrders, searchTerm, statusFilter, dateRange, sortBy, sortOrder]);

  const invoicesTableRef = useRef<HTMLDivElement>(null);
  const invoicesToolbar = useTableToolbar({
    storageKey: 'invoices',
    total: filteredOrders.length,
    tableRef: invoicesTableRef,
    enabled: view === 'list',
    resetKey: `${searchTerm}-${statusFilter}-${sortBy}-${sortOrder}`
  });
  const pagedOrders = invoicesToolbar.slice(filteredOrders);
  const invoicesPageOffset = (invoicesToolbar.page - 1) * invoicesToolbar.pageSize;

  const getOrderData = useCallback((order: OperationOrder) => {
    // IMPORTANT: keep everything scoped to the selected order only
    const relatedRequests = purchaseRequests.filter(r => r.orderId === order.id);
    const relatedPurchaseOrders = purchaseOrders.filter(po => po.orderId === order.id || relatedRequests.some(r => r.id === po.requestId));
    const relatedCostSheet = costSheets.find(cs => cs.orderId === order.id);
    const relatedQuotation = quotations.find(q => q.id === order.quotationId || q.quotationNumber === order.quotationId);

    return {
      order,
      requests: relatedRequests,
      purchaseOrders: relatedPurchaseOrders,
      costSheet: relatedCostSheet,
      quotation: relatedQuotation
    };
  }, [purchaseRequests, purchaseOrders, costSheets, quotations]);

  const buildInvoiceFromOrder = useCallback((order: OperationOrder) => {
    const items = order.items.map((item, index) => ({
      id: item.id || `${order.id}-${index}`,
      itemName: item.itemName,
      quantity: item.quantity,
      unit: (item as any).unit || '',
      price: (item as any).unitPrice || 0,
      net: 0,
      tax: (item as any).tax || 0,
      total: ((item as any).unitPrice || 0) * item.quantity
    }));

    const subtotal = items.reduce((sum, item) => sum + (item.total || 0), 0);
    const total = order.totalPrice || subtotal;

    return {
      id: order.id,
      quotationNumber: order.quotationId || order.orderNumber || order.id,
      clientName: order.clientName,
      clientAddress: '',
      clientPhone: '',
      clientEmail: '',
      date: order.registrationDate || new Date().toISOString().split('T')[0],
      validUntil: order.deadline || order.registrationDate || '',
      items,
      subtotal,
      tax: 0,
      total,
      status: 'pending',
      representative: order.representative,
      notes: isAr ? 'فاتورة طلب هذه العملية' : 'Invoice for this order',
      terms: '',
      supplyRequestNumber: order.supplyRequestNumber,
      purchaseRequestNumber: order.purchaseRequestNumber,
      invoiceNumber: order.invoiceNumber || order.orderNumber || order.quotationId || order.id,
      orderNumber: order.orderNumber || '',
      createdBy: user?.username,
      updatedBy: user?.username
    };
  }, [isAr, user?.username]);

  const getInvoiceSections = useCallback((order: OperationOrder, data: any) => {
    const sections: any[] = [];

    // 1. Quotation (عرض السعر) - only in external invoices view
    if (!isInternal && data.quotation) {
      sections.push({
        title: isAr ? 'عرض السعر' : 'Quotation',
        type: 'quotation',
        data: data.quotation
      });
    }

    // 2. Operation Order (امر التشغيل)
    sections.push({
      title: isAr ? 'امر التشغيل' : 'Operation Order',
      type: 'order',
      data: order
    });

    // 3. Supply Request (طلب التوريد)
    data.requests.forEach((req: PurchaseRequest) => {
      sections.push({
        title: isAr ? 'طلب التوريد' : 'Supply Request',
        type: 'request',
        data: req
      });
    });

    // 4. Purchase Order (طلب الشراء)
    data.purchaseOrders.forEach((po: PurchaseOrder) => {
      sections.push({
        title: isAr ? 'طلب الشراء' : 'Purchase Order',
        type: 'purchase-order',
        data: po
      });
    });

    // 5. Actual Cost Analysis (ملف تحليل التكاليف الفعلية)
    if (data.costSheet) {
      const analysis = getAnalysis(order);
      sections.push({
        title: isAr ? 'ملف تحليل التكاليف الفعلية' : 'Actual Cost Analysis',
        type: 'cost',
        data: {
          ...data.costSheet,
          ...analysis,
          productName: order.items[0]?.itemName || '',
          clientName: order.clientName,
          date: order.registrationDate
        }
      });
    }

    // 6. Invoice (الفاتورة)
    if (data.quotation && order.invoiceNumber) {
      sections.push({
        title: isAr ? 'الفاتورة' : 'Invoice',
        type: 'quotation',
        data: { ...data.quotation, invoiceNumber: order.invoiceNumber }
      });
    }

    return sections;
  }, [isAr, isInternal, getAnalysis]);

  const handlePreview = (order: OperationOrder) => {
    const data = getOrderData(order);
    const invoiceData = data.quotation
      ? { ...data.quotation, invoiceNumber: order.invoiceNumber || data.quotation.invoiceNumber || order.orderNumber || order.quotationId || order.id }
      : buildInvoiceFromOrder(order);

    setPreviewData({
      title: `${isAr ? 'فاتورة' : 'Invoice'} #${invoiceData.invoiceNumber} - ${order.clientName}`,
      type: 'quotation',
      data: invoiceData,
      previousTab: isInternal ? 'costs' : 'invoices',
      onDownload: () => handleDownloadPDF(order, invoiceData),
      onEmail: () => handleEmail(order),
      onExportExcel: async () => {
        const header = [{
          [isAr ? 'العميل' : 'Client']: order.clientName,
          [isAr ? 'رقم الفاتورة' : 'Invoice #']: invoiceData.invoiceNumber || '-',
          [isAr ? 'تاريخ' : 'Date']: order.registrationDate || ''
        }];

        const items = (invoiceData.items || []).map((it: any, idx: number) => ({
          [isAr ? 'م' : 'No']: idx + 1,
          [isAr ? 'الصنف' : 'Item']: it.itemName || it.name,
          [isAr ? 'الكمية' : 'Quantity']: it.quantity,
          [isAr ? 'السعر' : 'Price']: it.price || it.unitPrice || '',
          [isAr ? 'الإجمالي' : 'Total']: (it.quantity || 0) * (it.price || it.unitPrice || 0)
        }));

        const rows = [...header, ...items];
        await reportingService.exportGenericToExcel(
          rows,
          isAr ? 'فاتورة' : 'Invoice',
          `${isAr ? 'فاتورة' : 'Invoice'}_${invoiceData.invoiceNumber || order.orderNumber || order.id}.xlsx`,
          settings.companyName,
          [20, 40, 16, 16, 20],
          isAr,
          user?.username
        );
      }
    });

  };

  const handleDownloadPDF = async (order: OperationOrder, invoiceData?: any) => {
    setIsGeneratingPDF(order.id);
    try {
      let blob: Blob;
      if (invoiceData) {
        blob = await reportService.generateQuotationReport(invoiceData, settings, isAr, user);
      } else {
        const data = getOrderData(order);
        if (!isInternal && data.quotation && order.invoiceNumber) {
          blob = await reportService.generateQuotationReport(
            { ...data.quotation, invoiceNumber: order.invoiceNumber || data.quotation.invoiceNumber },
            settings,
            isAr,
            user
          );
        } else {
          const title = !isInternal && !order.invoiceNumber
            ? (isAr ? 'تنبيه: لم تصدر فاتورة بعد' : 'Notice: Invoice not issued yet')
            : (isAr ? 'تقرير الطلبيات الشامل' : 'Comprehensive Order Report');
          const subtitle = `${isAr ? 'رقم' : '#'} ${order.orderNumber || order.quotationId}`;
          const sections = !isInternal && !order.invoiceNumber
            ? [
                {
                  title: isAr ? 'تنبيه' : 'Notice',
                  type: 'report',
                  data: {
                    title: isAr ? 'لم تصدر فاتورة لهذه الطلبية بعد' : 'No invoice has been issued for this order yet',
                    columns: [isAr ? 'ملاحظة' : 'Note'],
                    rows: [[isAr ? 'سيتم عرض أمر التشغيل فقط إلى حين إصدار رقم الفاتورة.' : 'Showing operation order only until an invoice number is issued.']]
                  }
                },
                { title: isAr ? 'امر التشغيل' : 'Operation Order', type: 'order', data: order }
              ]
            : getInvoiceSections(order, data);
          blob = await reportService.generateFullOrderReport(title, subtitle, sections, settings, isAr, user);
        }
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const fileName = `${isAr ? (isInternal ? 'تقرير شامل' : 'فاتورة') : (isInternal ? 'Full_Report' : 'Invoice')}_${order.invoiceNumber || order.orderNumber || order.id}_${order.clientName}.pdf`;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t('common.success'));
      soundService.playSuccess();
    } catch (error) {
      console.error(error);
      toast.error(t('common.error'));
      soundService.playError();
    } finally {
      setIsGeneratingPDF(null);
    }
  };

  const handleEmail = (order: OperationOrder) => {
    setSelectedOrder(order);
    setShowEmailModal(true);
  };

  const handleIssueInvoiceNumber = async (order: OperationOrder) => {
    if (order.invoiceNumber) {
      toast.error(isAr ? 'الفاتورة لها رقم بالفعل' : 'Invoice already has a number');
      return;
    }
    
    try {
      const nextNum = await issueInvoice(order);
      toast.success(`${isAr ? 'تم إصدار رقم الفاتورة:' : 'Invoice number issued:'} ${nextNum}`);
    } catch (error: any) {
      toast.error(isAr ? 'فشل إصدار رقم الفاتورة' : 'Failed to issue invoice number');
    }
  };

  const handleDeliveryNote = (order: OperationOrder) => {
    setSelectedOrderForDelivery(order);
    setView('delivery-note');
  };

  const handleDeliveryRecords = (order: OperationOrder) => {
    setSelectedOrderForNotes(order);
    setView('delivery-records');
  };

  const handleSaveDeliveryNote = async (updatedOrder: OperationOrder, note: DeliveryNote) => {
    try {
      const orderWithNote = {
        ...updatedOrder,
        items: syncDeliveredQuantityToSections(updatedOrder.items),
        deliveryNotes: [...(updatedOrder.deliveryNotes || []), note]
      };
      await saveOperationOrder(orderWithNote);
      toast.success(isAr ? 'تم حفظ سند التسليم بنجاح' : 'Delivery note saved successfully');
      setView('list');
      setSelectedOrderForDelivery(null);
    } catch (error) {
      toast.error(isAr ? 'فشل حفظ سند التسليم' : 'Failed to save delivery note');
    }
  };

  const confirmSendEmail = useCallback(async (recipient: string, subject: string, body: string) => {
    if (!selectedOrder) return;
    
    setShowEmailModal(false); // Close modal immediately
    const toastId = toast.loading(isAr ? 'جاري تحضير وإرسال البريد الإلكتروني...' : 'Preparing and sending email...');

    try {
      let pdfBlob: Blob;
      if (previewData?.type === 'quotation' && previewData.data) {
        pdfBlob = await reportService.generateQuotationReport(previewData.data, settings, isAr, user);
      } else {
        const data = getOrderData(selectedOrder);
        const title = isAr ? 'الفاتورة المبدئية' : 'Proforma Invoice';
        const subtitle = `${isAr ? 'رقم' : '#'} ${selectedOrder.invoiceNumber || selectedOrder.orderNumber || selectedOrder.quotationId}`;
        const sections = getInvoiceSections(selectedOrder, data);

        pdfBlob = await reportService.generateFullOrderReport(title, subtitle, sections, settings, isAr, user);
      }

      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onloadend = () => {
          const base64data = reader.result as string;
          resolve(base64data.split(',')[1]);
        };
      });
      reader.readAsDataURL(pdfBlob);
      const base64Content = await base64Promise;

      const result = await sendAutomatedEmail({
        to: recipient,
        subject: subject,
        html: `<div dir="rtl">${body.replace(/\n/g, '<br/>')}</div>`,
        attachments: [{
          filename: `Order_Report_${selectedOrder.orderNumber || selectedOrder.id}.pdf`,
          content: base64Content,
          encoding: 'base64'
        }]
      });

      if (result) {
        toast.success(t('common.success'), { id: toastId });
        soundService.playSuccess();
      } else {
        toast.error(t('common.error'), { id: toastId });
        soundService.playError();
      }
    } catch (error) {
      console.error(error);
      toast.error(t('common.error'), { id: toastId });
      soundService.playError();
    }
  }, [selectedOrder, previewData, isAr, sendAutomatedEmail, t, settings, getOrderData, getInvoiceSections]);

  if (view === 'delivery-note' && selectedOrderForDelivery) {
    return (
      <DeliveryNoteView
        selectedOrderForDelivery={selectedOrderForDelivery}
        isAr={isAr}
        t={t}
        settings={settings}
        setView={setView}
        onSave={handleSaveDeliveryNote}
      />
    );
  }

  if (view === 'delivery-records' && selectedOrderForNotes) {
    return (
      <DeliveryRecordsPage
        selectedOrderForNotes={selectedOrderForNotes}
        isAr={isAr}
        setView={setView}
      />
    );
  }

  return (
    <div className={`${isInternal ? 'space-y-6' : 'min-h-0 w-full'}`} dir={isAr ? 'rtl' : 'ltr'}>
      <div ref={invoicesTableRef} className="w-full">
        <div className="max-h-[calc(100vh-10rem)] overflow-auto">
          <table className="w-full min-w-[1000px] border-collapse text-right">
            <thead>
              <tr className="bg-[var(--zanoun-primary)] text-white">
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">#</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'رقم عرض السعر' : 'Quotation #'}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'رقم أمر التشغيل' : 'Operation Order #'}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{t('orders.type')}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'رقم الفاتورة' : 'Invoice #'}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'العميل' : 'Client'}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'المندوب' : 'Representative'}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="sticky top-0 z-20 whitespace-nowrap border border-blue-400 px-2 py-2 text-center text-[11px] font-black uppercase bg-[var(--zanoun-primary)]">{isAr ? 'الإجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence mode="popLayout">
                {pagedOrders.map((order, index) => {
                  const data = getOrderData(order);
                  const isFinished = order.status === 'completed' || order.status === 'delivered';
                  
                  return (
                    <motion.tr
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      key={order.id}
                      className="transition-colors group"
                    >
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        <span className="text-sm font-black text-gray-400">{invoicesPageOffset + index + 1}</span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        <span className="text-sm font-bold text-gray-600">{order.quotationId || '-'}</span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        <span className="text-sm font-black text-blue-600">{order.orderNumber || order.id.slice(0, 8)}</span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                          order.orderType === 'sample' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'
                        }`}>
                          {order.orderType === 'sample' ? t('orders.sample') : t('orders.order')}
                        </span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        {order.invoiceNumber ? (
                          <span className="text-sm font-black text-gray-700">{order.invoiceNumber}</span>
                        ) : (
                          <span className="text-xs text-gray-400 italic">{isAr ? 'لم تصدر بعد' : 'Not issued'}</span>
                        )}
                      </td>
                      <td className="border border-slate-300 px-2 py-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-black text-xs">
                            {order.clientName.charAt(0)}
                          </div>
                          <span className="text-sm font-bold text-gray-700">{order.clientName}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        <span className="text-sm font-bold text-gray-700">{order.representative || '-'}</span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        <div className="flex flex-col">
                          {isFinished ? (
                            <span className="text-sm font-bold text-emerald-600">{order.endDate || order.deliveryDate || order.registrationDate}</span>
                          ) : (
                            <span className="text-xs text-gray-400 italic">{isAr ? 'قيد التنفيذ' : 'In progress'}</span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1.5 w-fit ${getStatusColorClass(order.status)}`}>
                          {order.status === 'delivered' ? <CheckCircle2 size={12} /> : 
                           order.status === 'completed' ? <Package size={12} /> : <Clock size={12} />}
                          {t(`orders.status_${order.status}`)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-300 px-2 py-2">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleIssueInvoiceNumber(order)}
                          className={`p-2 rounded-xl transition-all ${
                            order.invoiceNumber 
                              ? 'text-gray-300 cursor-not-allowed' 
                              : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'
                          }`}
                          title={isAr ? 'اصدار رقم' : 'Issue Number'}
                          disabled={!!order.invoiceNumber}
                        >
                          <Hash size={18} />
                        </button>
                        <button
                          onClick={() => handleDeliveryRecords(order)}
                          className={`p-2 rounded-xl transition-all ${
                            order.deliveryNotes && order.deliveryNotes.length > 0
                              ? 'text-orange-600 bg-orange-50'
                              : 'text-gray-400 hover:text-orange-600 hover:bg-orange-50'
                          }`}
                          title={isAr ? 'سجلات التسليم' : 'Delivery Records'}
                        >
                          <HistoryIcon size={18} />
                        </button>
                        <button
                          onClick={() => handleDeliveryNote(order)}
                          className="p-2 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
                          title={isAr ? 'سند تسليم جديد' : 'New Delivery Note'}
                        >
                          <ClipboardCheck size={18} />
                        </button>
                        <button
                          onClick={() => handlePreview(order)}
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                          title={t('common.view')}
                        >
                          <Eye size={18} />
                        </button>
                        <button
                          onClick={() => handleEmail(order)}
                          className="p-2 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
                          title={t('common.sendEmail')}
                        >
                          <Send size={18} />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
    </div>

      {showEmailModal && selectedOrder && (
        <EmailModal
          isOpen={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          onSend={confirmSendEmail}
          initialRecipient={''}
          subject={`${isAr ? 'تقرير الطلبية' : 'Order Report'} - ${selectedOrder.orderNumber || selectedOrder.id}`}
          attachmentName={`${isAr ? 'تقرير_طلبية' : 'order_report'}_${selectedOrder.orderNumber || selectedOrder.id.slice(0, 8)}.pdf`}
        />
      )}
    </div>
  );
};

export default Invoices;
