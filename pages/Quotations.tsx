
import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useMemo, useEffect, useCallback, useRef, ReactNode } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useTranslation } from 'react-i18next';
import { TableToolbarView, useColumnPrefs, TableColumnOption } from '../components/common/TableToolbar';
import { 
  FileText, 
  Search, 
  PlusCircle, 
  Filter,
  MoreVertical,
  Edit,
  Trash2,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Calendar,
  User,
  DollarSign,
  ChevronDown,
  CheckSquare,
  Plus,
  ChevronLeft,
  ChevronRight,
  Save,
  Factory,
  Package,
  Minimize2,
  Eye,
  Mail,
  Info,
  X,
  TestTube
} from 'lucide-react';
import { useApp, useAppData } from '../AppContext';
import { Quotation, OperationOrder, OperationOrderItem } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useClickOutside } from '../hooks/useClickOutside';
import { QuotationForm } from '../components/quotations/QuotationForm';
import { QuotationStatusModal } from '../components/quotations/QuotationStatusModal';
import { generateId } from '../utils';
import { createQuotationPdfFileName, pdfService } from '../services/pdfService';
import { PrintView } from '../components/PrintViews';
import { DateRangeFilter } from '../components/common/DateRangeFilter';
import DisplayFilterSelect from '../components/common/DisplayFilterSelect';
import { getStatusColorClass } from '../utils/statusColors';

const Quotations: React.FC = () => {
  const { t } = useTranslation();
  const { isAr, settings, deleteQuotation, triggerPrint, setPreviewData, setActiveTab, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, setRightPageTitleContent, saveQuotation, saveOperationOrder, savePurchaseRequest, getNextOperationOrderNumber, getNextQuotationNumber, sendAutomatedEmail, fetchQuotationsPaginated, prompt, confirm, user: currentUser } = useApp();
  const { quotations, products, salesReps, operationOrders, purchaseRequests } = useAppData();

  const [view, setView] = useState<'list' | 'add' | 'edit'>('list');
  const [quotationForm, setQuotationForm] = useState<Partial<Quotation>>({});
  const [formErrors, setFormErrors] = useState<Record<string, boolean>>({});
  const [editingQuotationId, setEditingQuotationId] = useState<string | null>(null);
  const [formViewMode, setFormViewMode] = useState<'modern' | 'excel'>('excel');
  const [isSampleMode, setIsSampleMode] = useState(false);

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedOrderForStatus, setSelectedOrderForStatus] = useState<OperationOrder | null>(null);
  const [statusModalTitle, setStatusModalTitle] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);

  useEffect(() => {
    // Auto-sync quotation statuses with operation orders
    const syncStatuses = async () => {
      let updatedCount = 0;
      for (const q of quotations) {
        const mainOrder = q.orderNumber ? operationOrders.find(o => o.orderNumber === q.orderNumber) : operationOrders.find(o => o.quotationId === q.quotationNumber && o.orderType === 'order');
        const sampleOrder = q.sampleOrderId ? operationOrders.find(o => o.id === q.sampleOrderId) : operationOrders.find(o => o.quotationId === q.quotationNumber && o.orderType === 'sample');
        
        let updatedQ = { ...q };
        let needsUpdate = false;

        if (mainOrder) {
          let newStatus: Quotation['status'] = q.status;
          if (mainOrder.status === 'completed' || mainOrder.status === 'delivered') {
            newStatus = 'produced';
          } else if (mainOrder.status === 'in_progress' || mainOrder.status === 'pending') {
            newStatus = 'in_factory';
          }

          if (newStatus !== q.status) {
            updatedQ.status = newStatus;
            needsUpdate = true;
          }
        }

        if (sampleOrder) {
          if (sampleOrder.status !== q.sampleStatus) {
            updatedQ.sampleStatus = sampleOrder.status as any;
            needsUpdate = true;
          }
        }

        if (needsUpdate) {
          await saveQuotation(updatedQ);
          updatedCount++;
        }
      }
      if (updatedCount > 0) {
        console.log(`Synced ${updatedCount} quotation statuses`);
      }
    };

    syncStatuses();
  }, [operationOrders, quotations, saveQuotation]);

  const viewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon' = 'table';
  const [sortBy, setSortBy] = useState<'date' | 'total' | 'number'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const [statusFilter, setStatusFilter] = useState<Quotation['status'] | 'all' | 'samples'>('all');
  const [repFilter, setRepFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });

  const [currentPage, setCurrentPage] = useState(1);
  const [quotationsLimit, setQuotationsLimit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [paginatedQuotations, setPaginatedQuotations] = useState<Quotation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [totalSum, setTotalSum] = useState(0);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const filters = {
        searchTerm,
        statusFilter,
        repFilter,
        dateRange,
        sortBy,
        sortOrder
      };
      const result = await fetchQuotationsPaginated(currentPage, quotationsLimit, filters);
      setPaginatedQuotations(result.data);
      setTotalPages(result.pages);
      setTotalRecords(result.total);
      setTotalSum((result as any).totalSum || 0);
    } catch (error) {
      console.error('Error fetching quotations:', error);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, quotationsLimit, searchTerm, statusFilter, repFilter, dateRange, sortBy, sortOrder, fetchQuotationsPaginated]);

  useEffect(() => {
    if (view === 'list') {
      fetchData();
    }
  }, [fetchData, view]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, repFilter, dateRange, sortBy, sortOrder, quotationsLimit]);

  const statusOptions = [
    { id: 'all', label: isAr ? 'الكل' : 'All', icon: Filter },
    { id: 'pending', label: isAr ? 'منتظره' : 'Pending', icon: Clock },
    { id: 'in_factory', label: isAr ? 'داخل المصنع' : 'In Factory', icon: Factory },
    { id: 'produced', label: isAr ? 'تم الانتاج' : 'Produced', icon: Package },
    { id: 'samples', label: isAr ? 'عينات' : 'Samples', icon: TestTube },
    { id: 'expired', label: isAr ? 'منتهى الصلاحية' : 'Expired', icon: AlertCircle },
  ];

  const getStatusCount = (status: string) => {
    if (status === 'all') return quotations.length;
    if (status === 'samples') {
      return quotations.filter(q => q.sampleOrderId || operationOrders.some(o => o.quotationId === q.quotationNumber && o.orderType === 'sample')).length;
    }
    if (status === 'expired') {
      const today = new Date().toISOString().split('T')[0];
      return quotations.filter(q => {
        const isNotOrder = !q.orderNumber && q.status !== 'approved' && q.status !== 'accepted' && q.status !== 'produced' && q.status !== 'in_factory';
        return isNotOrder && q.validUntil < today;
      }).length;
    }
    return quotations.filter(q => q.status === status).length;
  };

  const repsWithQuotations = useMemo(() => {
    const reps = new Set(quotations.map(q => q.representative).filter(Boolean));
    return Array.from(reps);
  }, [quotations]);

  const [showRepDropdown, setShowRepDropdown] = useState(false);
  const repDropdownRef = useRef<HTMLDivElement>(null);

  useClickOutside(repDropdownRef, () => setShowRepDropdown(false));

  const quotationColumnOptions = useMemo<TableColumnOption[]>(() => [
    { key: 'number', label: isAr ? 'رقم العرض' : 'Quotation #' },
    { key: 'client', label: isAr ? 'العميل' : 'Client' },
    { key: 'rep', label: isAr ? 'المندوب' : 'Representative' },
    { key: 'date', label: isAr ? 'التاريخ' : 'Date' },
    { key: 'total', label: isAr ? 'الإجمالي' : 'Total' },
    { key: 'status', label: isAr ? 'الحالة' : 'Status' },
    { key: 'samples', label: isAr ? 'عينات' : 'Samples' },
    { key: 'actions', label: isAr ? 'إجراءات' : 'Actions' }
  ], [isAr]);
  const quotationColumns = useColumnPrefs('quotations', quotationColumnOptions);
  const qcv = quotationColumns.isVisible;

  const pageNavigationContent = useMemo(() => {
    if (view !== 'list') return null;

    return (
      <TableToolbarView
        page={currentPage}
        totalPages={totalPages || 1}
        pageSize={quotationsLimit}
        onPageChange={setCurrentPage}
        onPageSizeChange={(size) => { setQuotationsLimit(size); setCurrentPage(1); }}
        columns={quotationColumnOptions}
        visibility={quotationColumns.visibility}
        onVisibilityChange={quotationColumns.setVisibility}
        onVisibilityReset={quotationColumns.resetVisibility}
      />
    );
  }, [view, currentPage, totalPages, quotationsLimit, quotationColumnOptions, quotationColumns.visibility, quotationColumns.setVisibility, quotationColumns.resetVisibility]);

  useEffect(() => {
    if (view !== 'list') {
      setRightPageTitleContent(null);
      return;
    }

    setRightPageTitleContent(pageNavigationContent);

    return () => setRightPageTitleContent(null);
  }, [view, pageNavigationContent, setRightPageTitleContent]);

  const lastSentTitle = useRef<ReactNode | null>(null);
  const lastSentSubHeader = useRef<ReactNode | null>(null);

  useEffect(() => {
    const permission = currentUser?.permissions.quotations || 'none';

    if (view !== 'list') {
      if (lastSentSubHeader.current !== null) {
        setSubHeaderContent(null);
        lastSentSubHeader.current = null;
      }
      
      const titleBar = (
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setView('list')}
              className="p-2.5 hover:bg-gray-100 rounded-2xl transition-all text-gray-400 hover:text-gray-600 active:scale-95"
            >
              {isAr ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
            </button>
            <div>
              <h2 className="text-xl font-black text-gray-800 flex items-center gap-3">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <FileText size={20} />
                </div>
                {view === 'add' ? (isAr ? 'عرض سعر جديد' : 'New Quotation') : (isAr ? 'تعديل عرض سعر' : 'Edit Quotation')}
              </h2>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                {isAr ? 'إدارة وتوثيق عروض الأسعار للعملاء' : 'Manage and document customer quotations'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {permission !== 'view' && (
              <div className="flex items-center gap-2">
                <button 
                  onClick={isSampleMode ? () => handleSendToProduction(quotationForm as Quotation) : handleSaveQuotation}
                  className={`px-6 py-2.5 ${isSampleMode ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'} text-white rounded-2xl transition-all shadow-md flex items-center gap-2 active:scale-95`}
                >
                  {isSampleMode ? <Factory size={18} /> : <Save size={18} />}
                  <span className="text-xs font-black uppercase tracking-wider">
                    {isSampleMode ? (isAr ? 'ارسال للانتاج' : 'Send to Production') : (isAr ? 'حفظ' : 'Save')}
                  </span>
                </button>
              </div>
            )}
            
            <button 
              onClick={() => setView('list')}
              className="px-6 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-2xl hover:bg-gray-50 transition-all active:scale-95"
            >
              <span className="text-xs font-black uppercase tracking-wider">{isAr ? 'إلغاء' : 'Cancel'}</span>
            </button>
          </div>
        </div>
      );

      if (lastSentTitle.current !== titleBar) {
        setPageTitleContent(titleBar);
        lastSentTitle.current = titleBar;
      }
      
      return () => {
        setPageTitleContent(null);
        lastSentTitle.current = null;
      };
    }

    setPageTitleContent(null);
    lastSentTitle.current = null;

    setSubHeaderContent(
      <div className={`flex items-center justify-between w-full gap-2 flex-row overflow-x-auto no-scrollbar`}>
        <div className="flex items-center gap-2 flex-1">
          <ExpandableSearch value={searchTerm} onChange={setSearchTerm} />

          <div className="h-6 w-px bg-gray-200 shrink-0" />

          <DisplayFilterSelect
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as any)}
            ariaLabel={isAr ? 'فلتر حالة عروض الأسعار' : 'Quotation status filter'}
            isAr={isAr}
            options={statusOptions.map(option => ({
              value: option.id,
              label: option.label,
              icon: <option.icon size={14} />,
              count: getStatusCount(option.id)
            }))}
          />

          <div className="h-6 w-px bg-gray-200 shrink-0" />

          {/* Date Range Filter - Day, Month, Year, Date */}
          <div className="shrink-0">
            <DateRangeFilter customDateRange={dateRange} setCustomDateRange={setDateRange} />
          </div>

          <div className="h-6 w-px bg-gray-200 shrink-0" />

        </div>
        <SubHeaderAddButton
          type="button"
          onClick={handleAddNew}
          className="fc-filter-add-button neu-button rounded-xl border border-blue-200 bg-blue-50 text-blue-600 shadow-sm transition-all hover:bg-blue-100 hover:text-blue-700 active:scale-95"
          title={isAr ? 'إضافة عرض سعر جديد' : 'Add New Quotation'}
          aria-label={isAr ? 'إضافة عرض سعر جديد' : 'Add New Quotation'}
        >
          <Plus size={18} strokeWidth={2.5} />
        </SubHeaderAddButton>
      </div>
    );

    return () => {
      setSubHeaderContent(null);
      setPageTitleContent(null);
    };
  }, [isAr, viewMode, statusFilter, repFilter, searchTerm, setSubHeaderContent, setPageTitleContent, dateRange, view, formViewMode, quotationForm, currentUser?.permissions.quotations, isSampleMode]);

  useEffect(() => {
    if (view !== 'list') {
      setSubHeaderActions(undefined);
      return;
    }

    setSubHeaderActions({
      sortFilter: {
        options: [
          { value: 'date', label: isAr ? 'تاريخ العرض' : 'Quotation date' },
          { value: 'number', label: isAr ? 'رقم العرض' : 'Quotation number' },
          { value: 'total', label: isAr ? 'الإجمالي' : 'Total' }
        ],
        value: sortBy,
        order: sortOrder,
        onValueChange: (value: string) => {
          if (value === 'date' || value === 'number' || value === 'total') setSortBy(value);
        },
        onOrderChange: setSortOrder
      }
    });
  }, [view, isAr, sortBy, sortOrder, setSortBy, setSortOrder, setSubHeaderActions]);

  useEffect(() => () => setSubHeaderActions(undefined), [setSubHeaderActions]);

  const handleAddNew = () => {
    setQuotationForm({
      quotationNumber: getNextQuotationNumber(),
      date: new Date().toISOString().split('T')[0],
      validUntil: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 15 days valid
      items: [{
        id: generateId(),
        itemName: '',
        quantity: 1,
        unit: isAr ? 'حبه' : 'Piece',
        price: 0,
        net: 0,
        tax: 0,
        total: 0,
        specifications: ''
      }],
      status: 'pending',
      subtotal: 0,
      tax: 0,
      total: 0,
      representative: '',
      notes: settings.quotationStandardNotes || settings.printAdditionalNotes || '',
      terms: settings.quotationStandardTerms || settings.printTerms || '',
      paymentInfo: settings.quotationStandardPayment || settings.printPaymentInfo || ''
    });
    setEditingQuotationId(null);
    setFormErrors({});
    setIsSampleMode(false);
    setView('add');
  };

  const handleRequestSample = (q: Quotation) => {
    // Just open the form with the current quotation data
    // The user wants to keep the original quantities in the quotation
    setQuotationForm({ ...q });
    setEditingQuotationId(q.id);
    setFormErrors({});
    setIsSampleMode(true);
    setView('edit');
  };

  const handleSendToProduction = useCallback(async (q: Quotation) => {
    const confirmed = await confirm({
      title: isAr ? 'تعميد عرض السعر' : 'Approve Quotation',
      message: isAr ? 'هل أنت متأكد من تعميد عرض السعر وإرساله للإنتاج؟' : 'Are you sure you want to approve this quotation and send it to production?',
      type: 'info'
    });

    if (!confirmed) return;

    try {
      let updatedQuotation = { ...q };
      
      // Generate quotation number if it's still pending/placeholder
      if (q.quotationNumber === 'Pending' || q.quotationNumber === 'قيد الانتظار' || !q.quotationNumber) {
        updatedQuotation.quotationNumber = getNextQuotationNumber();
      }
      
      updatedQuotation.status = 'in_factory';
      
      // Check if there is an existing sample order for this quotation
      const existingSampleOrder = operationOrders.find(o => o.quotationId === updatedQuotation.quotationNumber && o.orderType === 'sample');

      // Create Operation Order automatically
      const nextOrderNumber = await getNextOperationOrderNumber();
      const now = new Date();
      const dateStr = now.toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T');
      
      // If in sample mode, append "Sample" to the order number
      const finalOrderNumber = isSampleMode ? `${nextOrderNumber} Sample` : nextOrderNumber;

      const newOrder: OperationOrder = {
        id: generateId(),
        orderNumber: finalOrderNumber,
        quotationId: updatedQuotation.quotationNumber,
        clientName: updatedQuotation.clientName,
        registrationDate: dateStr,
        registrationTimestamp: now.getTime(),
        deadline: updatedQuotation.deliveryDate || dateStr,
        items: updatedQuotation.items.map(item => ({
          id: generateId(),
          itemName: item.itemName,
          quantity: isSampleMode ? 1 : item.quantity,
          unit: item.unit,
          technicalSpecs: isSampleMode ? (item.specifications ? item.specifications.split('\n').map(line => {
            const parts = line.split(' | ');
            if (parts.length > 1) {
              return `1 | ${parts.slice(1).join(' | ')}`;
            }
            return line.trim() ? `1 | ${line}` : '';
          }).filter(Boolean).join('\n') : '1 | ') : (item.specifications || ''),
          sections: [], // Will be filled in production
          isReceived: false
        })),
        representative: updatedQuotation.representative || '',
        status: 'pending',
        progress: 0,
        isNew: true,
        orderType: isSampleMode ? 'sample' : 'order',
        sampleDelivered: !isSampleMode && !!existingSampleOrder,
        totalPrice: updatedQuotation.total
      };
      
      // If we are creating a regular order and a sample order exists, we need to "hide" the sample order
      // and merge supply requests/costs.
      if (!isSampleMode && existingSampleOrder) {
        const updatedSampleOrder: OperationOrder = {
          ...existingSampleOrder,
          status: 'delivered' as const,
          mergedIntoId: newOrder.id
        };
        await saveOperationOrder(updatedSampleOrder);

        // Merge supply requests
        const sampleSupplyRequests = purchaseRequests.filter(pr => pr.orderId === existingSampleOrder.id || pr.orderId === existingSampleOrder.quotationId);
        for (const pr of sampleSupplyRequests) {
          await savePurchaseRequest({
            ...pr,
            orderId: newOrder.id,
            orderNumber: newOrder.orderNumber,
            notes: pr.notes ? `${pr.notes} | (Sample Order Cost)` : '(Sample Order Cost)'
          });
        }
      }

      await saveOperationOrder(newOrder);
      
      if (isSampleMode) {
        updatedQuotation.sampleOrderId = newOrder.id;
      } else {
        updatedQuotation.orderNumber = nextOrderNumber;
      }
      
      await saveQuotation(updatedQuotation);
      toast.success(isAr ? 'تم إرسال عرض السعر للإنتاج وإنشاء أمر التشغيل بنجاح' : 'Quotation sent to production and operation order created successfully');
      
      if (view !== 'list') {
        setView('list');
      }
    } catch (error) {
      console.error('Error sending to production:', error);
      toast.error(isAr ? 'حدث خطأ أثناء الإرسال للإنتاج' : 'Error sending to production');
    }
  }, [isAr, confirm, getNextQuotationNumber, operationOrders, getNextOperationOrderNumber, isSampleMode, saveOperationOrder, saveQuotation, view, setView]);

  const handleSendEmail = async (q: Quotation, autoEmail?: string, silent = false) => {
    let recipientEmail = autoEmail;

    if (!recipientEmail) {
      const rep = salesReps.find(r => r.name === q.representative);
      const repEmail = rep?.email || '';
      
      recipientEmail = await prompt({
        title: isAr ? 'إرسال عرض السعر' : 'Send Quotation',
        message: isAr ? 'أدخل البريد الإلكتروني للمستلم' : 'Enter recipient email address',
        placeholder: repEmail || 'example@mail.com',
        required: true
      });
    }

    if (!recipientEmail) return;

    const toastId = silent ? null : toast.loading(isAr ? 'جاري إرسال البريد الإلكتروني...' : 'Sending email...');
    
    try {
      // Generate PDF for the quotation
      const quotationElement = document.getElementById(`quotation-print-${q.id}`);
      if (!quotationElement) {
        if (!silent) toast.error(isAr ? 'خطأ في إنشاء ملف PDF' : 'Error generating PDF', { id: toastId });
        return;
      }

      const pdfFileName = createQuotationPdfFileName(q, isAr);
      const pdfBlob = await pdfService.generateFromElement(
        quotationElement,
        pdfFileName,
        true,
        currentUser?.username,
        false,
        { foreignObjectRendering: true }
      );

      const reader = new FileReader();
      reader.readAsDataURL(pdfBlob);
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        const base64Content = base64data.split(',')[1];

        const result = await sendAutomatedEmail({
          to: recipientEmail as string,
          subject: `${isAr ? 'عرض سعر' : 'Quotation'} #${q.quotationNumber} - ${q.clientName}`,
          attachments: [
            {
              filename: pdfFileName,
              content: base64Content,
              encoding: 'base64',
              contentType: 'application/pdf'
            }
          ],
          html: `
            <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f4f4;">
              <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 40px; border-radius: 10px; shadow: 0 4px 6px rgba(0,0,0,0.1);">
                <h1 style="color: #702638; margin-bottom: 20px;">${isAr ? 'عرض سعر جديد' : 'New Quotation'}</h1>
                <p><strong>${isAr ? 'رقم عرض السعر' : 'Quotation Number'}:</strong> ${q.quotationNumber}</p>
                <p><strong>${isAr ? 'العميل' : 'Client'}:</strong> ${q.clientName}</p>
                <p><strong>${isAr ? 'التاريخ' : 'Date'}:</strong> ${q.date}</p>
                <p><strong>${isAr ? 'المندوب' : 'Representative'}:</strong> ${q.representative}</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p>${isAr ? 'يرجى تجد عرض السعر المرفق.' : 'Please find the attached quotation.'}</p>
                <div style="margin-top: 20px; text-align: ${isAr ? 'left' : 'right'};">
                  <p style="font-size: 18px; font-weight: bold;">${isAr ? 'الإجمالي النهائي' : 'Grand Total'}: ${q.total.toLocaleString()}</p>
                </div>
              </div>
            </div>
          `,
          category: 'sales_reps'
        });

        if (result.success) {
          if (!silent) {
            toast.success(isAr ? 'تم إرسال البريد الإلكتروني بنجاح' : 'Email sent successfully', { id: toastId! });
          } else {
            toast.success(isAr ? `تم إرسال نسخة للمندوب: ${recipientEmail}` : `Copy sent to representative: ${recipientEmail}`);
          }
        } else {
          if (!silent) {
            toast.error(isAr ? 'فشل إرسال البريد الإلكتروني' : 'Failed to send email', { id: toastId! });
          }
        }
      };
    } catch (error) {
      console.error('Error sending email:', error);
      if (!silent) {
        toast.error(isAr ? 'حدث خطأ أثناء إرسال البريد الإلكتروني' : 'Error sending email', { id: toastId! });
      }
    }
  };

  const handleViewOrder = (q: Quotation) => {
    if (!q.orderNumber) {
      toast.error(isAr ? 'لا يوجد أمر تشغيل مرتبط' : 'No associated operation order');
      return;
    }
    
    const order = operationOrders.find(o => o.orderNumber === q.orderNumber);
    if (order) {
      setPreviewData({
        title: `${isAr ? 'تفاصيل أمر التشغيل' : 'Order Details'} #${order.orderNumber} - ${order.clientName}`,
        type: 'order',
        data: order,
        previousTab: 'quotations'
      });
    } else {
      toast.error(isAr ? 'تعذر العثور على أمر التشغيل' : 'Could not find operation order');
    }
  };

  const handleEdit = (q: Quotation) => {
    setQuotationForm({ ...q });
    setEditingQuotationId(q.id);
    setFormErrors({});
    setIsSampleMode(false);
    setView('edit');
  };

  const handleSaveQuotation = useCallback(async () => {
    // Validation
    const errors: Record<string, boolean> = {};
    if (!quotationForm.clientName) errors.clientName = true;
    if (!quotationForm.representative) errors.representative = true;
    if (!quotationForm.date) errors.date = true;
    if (!quotationForm.validUntil) errors.validUntil = true;
    
    if (!quotationForm.items || quotationForm.items.length === 0) {
      toast.error(isAr ? 'يجب إضافة بند واحد على الأقل' : 'At least one item must be added');
      return;
    }

    // Only require prices if not a draft/pending (optional: user might want to save progress)
    // But usually for a quotation we want prices. 
    // The user request was about "speed and ease of writing", so maybe they want to save even if not finished.
    // However, the existing code was strict. I will keep it strict unless it's a draft.
    const isDraft = quotationForm.status === 'draft';
    const hasItemsWithoutPrice = quotationForm.items.some(item => !item.price || item.price <= 0);
    
    if (!isDraft && hasItemsWithoutPrice) {
      toast.error(isAr ? 'يجب تسجيل وكتابة سعر المنتج لجميع البنود' : 'Product price must be entered for all items');
      return;
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      toast.error(isAr ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill all required fields');
      return;
    }

    try {
      // Recalculate totals one last time to be sure
      const items = quotationForm.items || [];
      const subtotal = items.reduce((sum, item) => sum + (item.net || 0), 0);
      const tax = items.reduce((sum, item) => sum + (item.tax || 0), 0);
      const total = subtotal + tax;

      const quotationData: Quotation = {
        ...quotationForm as Quotation,
        id: editingQuotationId || generateId(),
        status: quotationForm.status || 'pending',
        subtotal,
        tax,
        total,
        items,
        createdAt: editingQuotationId ? (quotationForm.createdAt || Date.now()) : Date.now()
      };

      await saveQuotation(quotationData);
      toast.success(isAr ? 'تم حفظ عرض السعر بنجاح' : 'Quotation saved successfully');
      
      // Automatic send to representative if it's a new quotation
      if (!editingQuotationId) {
        const rep = salesReps.find(r => r.name === quotationData.representative);
        if (rep?.email) {
          // Trigger automatic email sending
          // We need to wait for the DOM to update so the hidden print view is available
          setTimeout(() => {
            handleSendEmail(quotationData, rep.email, true);
          }, 1000);
        }
      }

      setView('list');
    } catch (error) {
      console.error('Error saving quotation:', error);
      toast.error(isAr ? 'حدث خطأ أثناء حفظ عرض السعر' : 'Error saving quotation');
    }
  }, [quotationForm, editingQuotationId, saveQuotation, setView, isAr]);

  const filteredQuotations = useMemo(() => {
    return quotations
      .filter(q => {
        const matchesSearch = 
          q.quotationNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
          q.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (q.representative && q.representative.toLowerCase().includes(searchTerm.toLowerCase()));
        
        let matchesStatus = statusFilter === 'all' || q.status === statusFilter;
        if (statusFilter === 'samples') {
          matchesStatus = !!(q.sampleOrderId || operationOrders.some(o => o.quotationId === q.quotationNumber && o.orderType === 'sample'));
        } else if (statusFilter === 'expired') {
          const today = new Date().toISOString().split('T')[0];
          const isNotOrder = !q.orderNumber && q.status !== 'approved' && q.status !== 'accepted' && q.status !== 'produced' && q.status !== 'in_factory';
          matchesStatus = isNotOrder && q.validUntil < today;
        }

        const matchesRep = repFilter === 'all' || q.representative === repFilter;
        
        const matchesDate = (!dateRange.from || q.date >= dateRange.from) && 
                          (!dateRange.to || q.date <= dateRange.to);

        return matchesSearch && matchesStatus && matchesRep && matchesDate;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'date') {
          const timeA = new Date(a.date).getTime();
          const timeB = new Date(b.date).getTime();
          if (timeA === timeB) {
            comparison = (a.createdAt || 0) - (b.createdAt || 0);
          } else {
            comparison = timeA - timeB;
          }
        } else if (sortBy === 'total') {
          comparison = a.total - b.total;
        } else if (sortBy === 'number') {
          comparison = a.quotationNumber.localeCompare(b.quotationNumber);
        }
        if (sortOrder === null) return 0;
        return sortOrder === 'asc' ? comparison : -comparison;
      });
  }, [quotations, searchTerm, statusFilter, sortBy, sortOrder, dateRange, repFilter]);

  const totalValue = useMemo(() => {
    return totalSum;
  }, [totalSum]);

  const getStatusColor = (status: Quotation['status']) => {
    return getStatusColorClass(status);
  };

  const getRowColor = (status: Quotation['status']) => {
    switch (status) {
      case 'approved':
      case 'accepted': return 'bg-emerald-50/60 hover:bg-emerald-100/80';
      case 'sent':
      case 'in_factory': return 'bg-blue-50/60 hover:bg-blue-100/80';
      case 'rejected': return 'bg-red-50/60 hover:bg-red-100/80';
      case 'expired': return 'bg-orange-50/60 hover:bg-orange-100/80';
      case 'produced': return 'bg-purple-50/60 hover:bg-purple-100/80';
      case 'pending': return 'bg-amber-50/60 hover:bg-amber-100/80';
      default: return 'hover:bg-gray-50';
    }
  };

  const getStatusIcon = (status: Quotation['status']) => {
    switch (status) {
      case 'approved':
      case 'accepted': return <CheckCircle2 size={14} />;
      case 'sent': return <Send size={14} />;
      case 'rejected': return <XCircle size={14} />;
      case 'expired': return <AlertCircle size={14} />;
      case 'in_factory': return <Factory size={14} />;
      case 'produced': return <Package size={14} />;
      default: return <Clock size={14} />;
    }
  };

  const handleShowStatusDetails = (q: Quotation, type: 'order' | 'sample') => {
    let order: OperationOrder | undefined;
    if (type === 'order') {
      order = operationOrders.find(o => o.orderNumber === q.orderNumber || (o.quotationId === q.quotationNumber && o.orderType === 'order'));
    } else {
      order = operationOrders.find(o => o.id === q.sampleOrderId || (o.quotationId === q.quotationNumber && o.orderType === 'sample'));
    }

    if (order) {
      setSelectedOrderForStatus(order);
      setStatusModalTitle(isAr ? (type === 'order' ? 'حالة الطلبية' : 'حالة العينة') : (type === 'order' ? 'Order Status' : 'Sample Status'));
      setStatusModalOpen(true);
    } else {
      toast.error(isAr ? 'لا يوجد بيانات تشغيل متاحة' : 'No operation data available');
    }
  };

  const handlePreview = (q: Quotation) => {
    setPreviewData({
      title: `${isAr ? 'عرض سعر' : 'Quotation'} #${q.quotationNumber} - ${q.clientName}`,
      type: 'quotation',
      data: q,
      previousTab: 'quotations',
      forceQuotation: true
    });
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: isAr ? 'حذف عرض السعر' : 'Delete Quotation',
      message: isAr ? 'هل أنت متأكد من حذف عرض السعر؟' : 'Are you sure you want to delete this quotation?',
      type: 'danger'
    });

    if (confirmed) {
      try {
        await deleteQuotation(id);
        toast.success(isAr ? 'تم حذف عرض السعر بنجاح' : 'Quotation deleted successfully');
      } catch (error) {
        console.error('Delete error:', error);
        toast.error(isAr ? 'حدث خطأ أثناء الحذف' : 'Error deleting quotation');
      }
    }
  };

  return (
    <div className="space-y-4 w-full h-full mx-0 px-0 pt-0">
      {view === 'list' ? (
        <div className="space-y-4">
          {viewMode === 'table' ? (
            <div className="bg-white overflow-auto custom-scrollbar w-full h-full rounded-none border-none p-0 relative"
              style={{ maxHeight: `calc(100vh - var(--top-bar-size) - var(--filter-bar-size) - var(--title-bar-size) - 80px)` }}
            >
              <table
                className="quotation-list-table w-full text-right border-collapse"
                data-app-table-filtered-total={totalRecords}
                data-app-table-row-start={(currentPage - 1) * quotationsLimit}
              >
                <thead className="sticky top-0 z-40 shadow-sm">
                    <tr className="bg-blue-700 border-b border-blue-800 h-6">
                      {qcv('number') && <th rowSpan={2} className="px-2 py-1 text-[11px] font-black text-white uppercase tracking-tight text-right border-l border-blue-800/30 sticky top-0 bg-blue-700">{isAr ? 'رقم العرض' : 'Quotation #'}</th>}
                      {qcv('client') && <th rowSpan={2} className="px-2 py-1 text-[11px] font-black text-white uppercase tracking-tight text-right border-l border-blue-800/30 sticky top-0 bg-blue-700">{isAr ? 'العميل' : 'Client'}</th>}
                      {qcv('rep') && <th rowSpan={2} className="px-2 py-1 text-[11px] font-black text-white uppercase tracking-tight text-right border-l border-blue-800/30 sticky top-0 bg-blue-700">{isAr ? 'المندوب' : 'Representative'}</th>}
                      {qcv('date') && <th rowSpan={2} className="px-2 py-1 text-[11px] font-black text-white uppercase tracking-tight text-right border-l border-blue-800/30 sticky top-0 bg-blue-700">{isAr ? 'التاريخ' : 'Date'}</th>}
                      {qcv('total') && <th rowSpan={2} className="p-0 text-[11px] font-black text-white uppercase tracking-tight text-center border-l border-blue-800/30 sticky top-0 bg-blue-700 min-w-[120px]">
                        <div className="flex flex-col h-full">
                          <div className="h-6 flex items-center justify-center border-b border-blue-800/50 px-2">
                            {isAr ? 'الإجمالي' : 'Total'}
                          </div>
                          <div className="h-6 flex items-center justify-center bg-blue-800/20 px-2 text-[10px] font-black text-blue-50">
                            {totalSum.toLocaleString()} {settings.currency}
                          </div>
                        </div>
                      </th>}
                      {qcv('status') && <th rowSpan={2} className="px-2 py-1 text-[11px] font-black text-white uppercase tracking-tight text-right border-l border-blue-800/30 sticky top-0 bg-blue-700">{isAr ? 'الحالة' : 'Status'}</th>}
                      {qcv('samples') && <th colSpan={2} className="px-2 py-1 text-[11px] font-black text-white uppercase tracking-tight text-center border-l border-blue-800/30 sticky top-0 bg-blue-700">{isAr ? 'عينات' : 'Samples'}</th>}
                      {qcv('actions') && <th rowSpan={2} className="px-2 py-1 text-[11px] font-black text-white uppercase tracking-tight text-right border-l border-blue-800/30 sticky top-0 bg-blue-700">{isAr ? 'إجراءات' : 'Actions'}</th>}
                    </tr>
                  <tr className="bg-blue-600 border-b border-blue-800 h-6">
                    {qcv('samples') && <><th className="px-2 py-1 text-[10px] font-black text-blue-50 uppercase text-center border-l border-blue-800/30 sticky top-[36px] bg-blue-600">{isAr ? 'طلب' : 'Request'}</th>
                    <th className="px-2 py-1 text-[10px] font-black text-blue-50 uppercase text-center border-l border-blue-800/30 sticky top-[36px] bg-blue-600">{isAr ? 'حالة العينة' : 'Sample Status'}</th></>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginatedQuotations.map(q => {
                    const sampleOrder = q.sampleOrderId ? operationOrders.find(o => o.id === q.sampleOrderId) : operationOrders.find(o => o.quotationId === q.quotationNumber && o.orderType === 'sample');
                    const mainOrder = q.orderNumber ? operationOrders.find(o => o.orderNumber === q.orderNumber) : operationOrders.find(o => o.quotationId === q.quotationNumber && o.orderType === 'order');
                    
                    // Auto-update status based on main order
                    let displayStatus = q.status;
                    if (mainOrder) {
                      if (mainOrder.status === 'completed' || mainOrder.status === 'delivered') {
                        displayStatus = 'produced';
                      } else if (mainOrder.status === 'in_progress' || mainOrder.status === 'pending') {
                        displayStatus = 'in_factory';
                      }
                    }

                    return (
                      <tr key={q.id} className={`border border-gray-100 transition-all hover:bg-blue-50/30 h-10 ${getRowColor(displayStatus)}`}>
                        {qcv('number') && <td className="px-2 py-1 text-[10px] font-black text-gray-800 border border-gray-100">#{q.quotationNumber}</td>}
                        {qcv('client') && <td className="px-2 py-1 text-[10px] font-bold text-gray-700 border border-gray-100">{q.clientName}</td>}
                        {qcv('rep') && <td className="px-2 py-1 text-[10px] font-bold text-gray-600 border border-gray-100">{q.representative}</td>}
                        {qcv('date') && <td className="px-2 py-1 text-[10px] font-bold text-gray-500 border border-gray-100">{q.date}</td>}
                        {qcv('total') && <td className="px-2 py-1 text-[10px] font-black text-[#001f3f] border border-gray-100">{q.total.toLocaleString()} {settings.currency}</td>}
                        {qcv('status') && <td className="px-2 py-1 border border-gray-100">
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={() => mainOrder && handleShowStatusDetails(q, 'order')}
                              disabled={!mainOrder}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[8px] font-black shadow-sm transition-all ${getStatusColor(displayStatus)} ${mainOrder ? 'hover:scale-105 active:scale-95 cursor-pointer' : 'cursor-default opacity-80'}`}
                            >
                              {getStatusIcon(displayStatus)}
                              {statusOptions.find(opt => opt.id === displayStatus)?.label || displayStatus}
                              {mainOrder && <Info size={10} className="ml-1 opacity-60" />}
                            </button>
                          </div>
                        </td>}
                        {qcv('samples') && <><td className="px-2 py-1 border border-gray-100 text-center">
                          <button 
                            onClick={() => handleRequestSample(q)}
                            className="p-1 text-purple-500 hover:text-purple-700 transition-all hover:scale-110"
                            title={isAr ? 'طلب عينة' : 'Request Sample'}
                          >
                            <PlusCircle size={12} />
                          </button>
                        </td>
                        <td className="px-2 py-1 border border-gray-100 text-center">
                          {sampleOrder ? (
                            <div className="flex items-center justify-center gap-2">
                              <button 
                                onClick={() => handleShowStatusDetails(q, 'sample')}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[8px] font-bold transition-all hover:scale-105 active:scale-95 ${getStatusColorClass(sampleOrder.status)}`}
                              >
                                {isAr ? (
                                  sampleOrder.status === 'pending' ? 'قيد الانتظار' :
                                  sampleOrder.status === 'in_progress' ? 'قيد التنفيذ' :
                                  sampleOrder.status === 'completed' ? 'تم الانتهاء' :
                                  sampleOrder.status === 'delivered' ? 'تم التسليم' :
                                  sampleOrder.status === 'delayed' ? 'متأخر' : sampleOrder.status
                                ) : sampleOrder.status}
                                <Info size={10} className="ml-1 opacity-60" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-gray-300">-</span>
                          )}
                        </td></>}
                        {qcv('actions') && <td className="px-2 py-1 border border-gray-100">
                          <div className="flex items-center justify-end gap-1">
                            {q.orderNumber && (
                              <button 
                                onClick={() => handleViewOrder(q)}
                                className="p-1 text-blue-500 hover:text-blue-700 transition-all hover:scale-110"
                                title={isAr ? 'عرض أمر التشغيل' : 'View Operation Order'}
                              >
                                <Factory size={12} />
                              </button>
                            )}
                            {!q.orderNumber && q.status !== 'produced' && (
                              <button 
                                onClick={() => handleSendToProduction(q)} 
                                className="p-1 text-orange-500 hover:text-orange-700 transition-all hover:scale-110"
                                title={isAr ? 'تعميد' : 'Approve'}
                              >
                                <CheckSquare size={12} />
                              </button>
                            )}
                            <button 
                              onClick={() => handleSendEmail(q)}
                              className="p-1 text-indigo-500 hover:text-indigo-700 transition-all hover:scale-110"
                              title={isAr ? 'إرسال بالايميل' : 'Send via Email'}
                            >
                              <Mail size={12} />
                            </button>
                            <button onClick={() => handlePreview(q)} className="p-1 text-gray-400 hover:text-blue-600 transition-all hover:scale-110"><Eye size={12} /></button>
                            <button onClick={() => handleEdit(q)} className="p-1 text-gray-400 hover:text-blue-600 transition-all hover:scale-110"><Edit size={12} /></button>
                            <button 
                              onClick={() => !mainOrder && handleDelete(q.id)}
                              disabled={!!mainOrder}
                              className={`p-1 transition-all ${mainOrder ? 'text-gray-300 cursor-not-allowed' : 'text-red-400 hover:text-red-600 hover:scale-110'}`}
                              title={mainOrder ? (isAr ? 'لا يمكن حذف عرض سعر معتمد' : 'Cannot delete approved quotation') : (isAr ? 'حذف' : 'Delete')}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : viewMode === 'icon' ? (
            <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-4">
              {paginatedQuotations.map(q => (
                <motion.button
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  key={q.id}
                  onClick={() => handlePreview(q)}
                  className="flex flex-col items-center gap-2 p-3 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all group"
                >
                  <div className={`p-3 rounded-xl transition-all ${getStatusColor(q.status)}`}>
                    <FileText size={24} />
                  </div>
                  <span className="text-[10px] font-bold text-gray-700 truncate w-full text-center">#{q.quotationNumber}</span>
                </motion.button>
              ))}
            </div>
          ) : (
            <div className={
              viewMode === 'standard' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6' :
              viewMode === 'compact' ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4' :
              'space-y-4'
            }>
              {paginatedQuotations.map((q) => {
                const mainOrder = q.orderNumber ? operationOrders.find(o => o.orderNumber === q.orderNumber) : operationOrders.find(o => o.quotationId === q.quotationNumber && o.orderType === 'order');
                
                return (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={q.id}
                    className={`bg-white rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all group overflow-hidden ${viewMode === 'list' ? 'flex items-center p-4' : ''}`}
                  >
                  {/* Quotation Card Header/Side */}
                  <div className={`${viewMode !== 'list' ? 'p-3 border-b border-gray-50' : 'w-16 flex flex-col items-center justify-center border-l border-gray-50 ml-4'}`}>
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-3">
                        <div className={`${viewMode === 'compact' ? 'p-1.5' : 'p-2.5'} bg-blue-50 text-blue-600 rounded-2xl`}>
                          <FileText size={viewMode === 'compact' ? 16 : 20} />
                        </div>
                        {viewMode !== 'list' && (
                          <div>
                            <h4 className={`${viewMode === 'compact' ? 'text-xs' : 'text-sm'} font-black text-gray-800`}>#{q.quotationNumber}</h4>
                            {viewMode !== 'compact' && <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{q.date}</p>}
                          </div>
                        )}
                      </div>
                      {viewMode !== 'list' && (
                        <div className="flex items-center gap-2">
                          <div className={`${viewMode === 'compact' ? 'p-1' : 'px-2.5 py-1'} rounded-full border text-[10px] font-black flex items-center gap-1.5 ${getStatusColor(q.status)}`}>
                            {getStatusIcon(q.status)}
                            {viewMode !== 'compact' && (statusOptions.find(opt => opt.id === q.status)?.label || q.status)}
                          </div>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              handleShowStatusDetails(q, 'order');
                            }}
                            className="p-1.5 bg-gray-50 text-gray-400 hover:text-blue-600 rounded-xl transition-all"
                            title={isAr ? 'تفاصيل الحالة' : 'Status Details'}
                          >
                            <Info size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quotation Card Body */}
                  <div className={`flex-1 ${viewMode !== 'list' ? 'p-3' : 'px-4 flex items-center justify-between'}`}>
                    <div className={viewMode !== 'list' ? 'space-y-2' : 'flex items-center gap-8'}>
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-gray-50 text-gray-400 rounded-lg">
                          <User size={16} />
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-gray-400 uppercase">{isAr ? 'العميل' : 'Client'}</p>
                          <p className={`${viewMode === 'compact' ? 'text-xs' : 'text-sm'} font-bold text-gray-700 truncate max-w-[120px]`}>{q.clientName}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-gray-50 text-gray-400 rounded-lg">
                          <User size={16} className="text-blue-400" />
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-gray-400 uppercase">{isAr ? 'المندوب' : 'Representative'}</p>
                          <p className={`${viewMode === 'compact' ? 'text-xs' : 'text-sm'} font-bold text-gray-700 truncate max-w-[120px]`}>{q.representative}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-gray-50 text-gray-400 rounded-lg">
                          <DollarSign size={16} />
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-gray-400 uppercase">{isAr ? 'الإجمالي' : 'Total'}</p>
                          <p className={`${viewMode === 'compact' ? 'text-xs' : 'text-sm'} font-black text-blue-600`}>{q.total.toLocaleString()} {settings.currency}</p>
                        </div>
                      </div>

                      {viewMode === 'list' && (
                        <div className="flex items-center gap-2">
                          <div className={`px-3 py-1 rounded-full border text-[10px] font-black flex items-center gap-1.5 ${getStatusColor(q.status)}`}>
                            {getStatusIcon(q.status)}
                            {statusOptions.find(opt => opt.id === q.status)?.label || q.status}
                          </div>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              handleShowStatusDetails(q, 'order');
                            }}
                            className="p-2 bg-gray-50 text-gray-400 hover:text-blue-600 rounded-xl transition-all"
                            title={isAr ? 'تفاصيل الحالة' : 'Status Details'}
                          >
                            <Info size={16} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className={`flex items-center gap-2 ${viewMode !== 'list' ? 'mt-3 pt-2 border-t border-gray-50' : ''}`}>
                      {q.orderNumber && (
                        <button 
                          onClick={() => handleViewOrder(q)}
                          className="p-2 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-all hover:scale-110"
                          title={isAr ? 'عرض أمر التشغيل' : 'View Operation Order'}
                        >
                          <Factory size={16} />
                        </button>
                      )}
                      {!q.orderNumber && q.status !== 'produced' && (
                        <button 
                          onClick={() => handleSendToProduction(q)}
                          className="p-2 bg-orange-50 text-orange-600 rounded-xl hover:bg-orange-100 transition-all hover:scale-110"
                          title={isAr ? 'تعميد' : 'Approve'}
                        >
                          <CheckSquare size={16} />
                        </button>
                      )}
                      <button 
                        onClick={() => handleSendEmail(q)}
                        className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition-all hover:scale-110"
                        title={isAr ? 'إرسال بالايميل' : 'Send via Email'}
                      >
                        <Mail size={16} />
                      </button>
                      <button 
                        onClick={() => handlePreview(q)}
                        className="flex-1 flex items-center justify-center gap-2 py-2 bg-gray-50 text-gray-600 rounded-xl hover:bg-gray-100 transition-all text-xs font-bold"
                      >
                        <Eye size={14} />
                        {viewMode !== 'compact' && (isAr ? 'معاينة' : 'Preview')}
                      </button>
                      <div className="relative group/menu">
                        <button className="p-2 bg-gray-50 text-gray-600 rounded-xl hover:bg-gray-100 transition-all">
                          <MoreVertical size={16} />
                        </button>
                        <div className={`absolute bottom-full mb-2 ${isAr ? 'left-0' : 'right-0'} w-40 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 opacity-0 invisible group-hover/menu:opacity-100 group-hover/menu:visible transition-all z-20`}>
                          <button 
                            onClick={() => handleEdit(q)}
                            className="w-full flex items-center gap-3 px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
                          >
                            <Edit size={14} />
                            {isAr ? 'تعديل' : 'Edit'}
                          </button>
                          <button 
                            onClick={() => handleSendEmail(q)}
                            className="w-full flex items-center gap-3 px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
                          >
                            <Mail size={14} />
                            {isAr ? 'إرسال بالايميل' : 'Send via Email'}
                          </button>
                          <div className="h-px bg-gray-50 my-1" />
                          <button 
                            onClick={() => !mainOrder && handleDelete(q.id)}
                            disabled={!!mainOrder}
                            className={`w-full flex items-center gap-3 px-4 py-2 text-xs font-bold transition-all ${mainOrder ? 'text-gray-300 cursor-not-allowed' : 'text-red-600 hover:bg-red-50'}`}
                            title={mainOrder ? (isAr ? 'لا يمكن حذف عرض سعر معتمد' : 'Cannot delete approved quotation') : (isAr ? 'حذف' : 'Delete')}
                          >
                            <Trash2 size={14} />
                            {isAr ? 'حذف' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <QuotationForm 
          isAr={isAr}
          view={view as 'add' | 'edit'}
          setView={setView}
          quotationForm={quotationForm}
          setQuotationForm={setQuotationForm}
          formErrors={formErrors}
          setFormErrors={setFormErrors}
          handleSaveQuotation={handleSaveQuotation}
          handleSendToProduction={handleSendToProduction}
          isSampleMode={isSampleMode}
          permission={currentUser?.permissions.quotations || 'none'}
          formViewMode={formViewMode}
          setFormViewMode={setFormViewMode}
        />
      )}

      {/* Hidden container for PDF rendering */}
      <div className="fixed -left-[9999px] top-0 opacity-0 pointer-events-none">
        {quotations.map(q => (
          <div key={`quotation-print-${q.id}`} id={`quotation-print-${q.id}`}>
            <PrintView isAr={isAr} data={q} type="quotation" />
          </div>
        ))}
      </div>

      <QuotationStatusModal 
        isOpen={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        isAr={isAr}
        order={selectedOrderForStatus}
        title={statusModalTitle}
      />
    </div>
  );
};

export default Quotations;
