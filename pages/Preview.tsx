
import React from 'react';
import { useApp } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { FilePreview } from '../components/FilePreview';
import { motion, AnimatePresence } from 'framer-motion';
import { EyeOff, ArrowLeft, ArrowRight, Download, Mail, FileText, X, Printer, Save, Maximize2, Minimize2, ZoomIn, ZoomOut, RotateCcw, ChevronLeft, ChevronRight, Palette, Check } from 'lucide-react';
import { PrintView } from '../components/PrintViews';
import { createQuotationPdfFileName, pdfService } from '../services/pdfService';
import { reportService } from '../services/reportService';
import { getPrintPageDimensions, PrintPageOptions } from '../services/printPagination';
import printJS from 'print-js';
import { canUserExport, canUserPrint } from '../src/utils/actionPermissionService';
import { toast } from 'sonner';

import { DEFAULT_PRINT_STYLES } from '../src/constants/printStyles';

type QuotationTemplateId = number | string;

const Preview: React.FC<{ overlayMode?: boolean }> = ({ overlayMode = false }) => {
  const {
    previewData,
    setPreviewData,
    setActiveTab,
    activeTab,
    isAr,
    addNotification,
    setPageTitleContent,
    setIsFiltersBarHidden,
    setIsHeaderHidden,
    settings,
    updateSettings,
    user,
    documentTemplates,
    setDefaultDocumentTemplate,
    clearDefaultDocumentTemplate
  } = useApp();
  const { t } = useTranslation();

  const isDetachedPreview = overlayMode && Boolean(previewData?.type) && previewData?.type !== 'image' && activeTab !== 'preview';
  const printViewType = previewData?.type && previewData.type !== 'image' ? previewData.type : 'order';
  const [pageHtml, setPageHtml] = React.useState<string[]>([]);
  const [selectedPage, setSelectedPage] = React.useState(0);
  const [zoom, setZoom] = React.useState(100);
  const [orientation, setOrientation] = React.useState<PrintPageOptions['orientation']>('portrait');
  const [margins, setMargins] = React.useState<PrintPageOptions['margins']>({ top: 10, right: 10, bottom: 10, left: 10 });
  const [paperSize, setPaperSize] = React.useState<'A3' | 'A4' | 'A5' | 'Letter' | 'Legal' | 'Tabloid'>('A4');
  const [copies, setCopies] = React.useState(1);
  const [printColor, setPrintColor] = React.useState(true);
  const [duplexMode, setDuplexMode] = React.useState<'simplex' | 'shortEdge' | 'longEdge'>('simplex');
  const [printers, setPrinters] = React.useState<Array<{ name: string; displayName: string; description: string; isDefault: boolean; status: number }>>([]);
  const [selectedPrinter, setSelectedPrinter] = React.useState('');
  const [printerError, setPrinterError] = React.useState('');
  const [isLoadingPrinters, setIsLoadingPrinters] = React.useState(false);
  const [isPrinting, setIsPrinting] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);
  const [isMaximized, setIsMaximized] = React.useState(true);
  const [quotationTemplateDraft, setQuotationTemplateDraft] = React.useState<QuotationTemplateId | null>(null);
  const [isQuotationTemplatePickerOpen, setIsQuotationTemplatePickerOpen] = React.useState(false);
  const printSourceRef = React.useRef<HTMLDivElement>(null);
  const exportInProgressRef = React.useRef(false);
  const printOptions = React.useMemo<PrintPageOptions>(() => ({ orientation, margins, paperSize }), [orientation, margins, paperSize]);
  const isElectronPrint = Boolean(window.electronAPI?.getPrinters && window.electronAPI?.printDocument);
  const paperDimensions = React.useMemo(() => getPrintPageDimensions(paperSize, orientation), [orientation, paperSize]);
  const isQuotation = previewData?.type === 'quotation';
  const isInvoice = isQuotation && previewData?.data?.invoiceNumber && !previewData?.forceQuotation;

  const customQuotationTemplates = documentTemplates.filter((template) =>
    template.type === 'quotation'
    && template.status === 'active'
    && template.metadata?.customPdfTemplate === true
  );
  const defaultCustomQuotationTemplate = customQuotationTemplates.find((template) => template.isDefault);
  const quotationTemplates: Array<{ id: QuotationTemplateId; name: string }> = [
    { id: 2, name: isAr ? 'أنيق' : 'Elegant' },
    { id: 6, name: isAr ? 'إبداعي' : 'Creative' },
    { id: 9, name: isAr ? 'زانون' : 'Zanoun' },
    { id: 10, name: isAr ? 'تنفيذي' : 'Executive' },
    { id: 11, name: isAr ? 'دفتر الحسابات' : 'Ledger' },
    { id: 12, name: isAr ? 'مجلس' : 'Majlis' },
    { id: 13, name: isAr ? 'ملكي' : 'Prestige' },
    { id: 14, name: isAr ? 'الأفق' : 'Horizon' },
    { id: 15, name: isAr ? 'تراثي' : 'Heritage' },
    { id: 16, name: isAr ? 'التوقيع' : 'Signature' },
    ...customQuotationTemplates.map((template) => ({ id: template.id, name: template.name }))
  ];

  const invoiceTemplates = [
    { id: 1, name: isAr ? 'عصري' : 'Modern' },
    { id: 2, name: isAr ? 'أنيق' : 'Elegant' },
    { id: 3, name: isAr ? 'احترافي' : 'Professional' },
    { id: 4, name: isAr ? 'بسيط' : 'Minimal' },
    { id: 5, name: isAr ? 'بارز' : 'Bold' },
    { id: 6, name: isAr ? 'إبداعي' : 'Creative' },
    { id: 7, name: isAr ? 'كلاسيكي' : 'Classic' },
    { id: 8, name: isAr ? 'مدمج' : 'Compact' },
    { id: 9, name: isAr ? 'زانون' : 'Zanoun' },
    { id: 10, name: isAr ? 'تنفيذي' : 'Executive' },
  ];

  const selectedQuotationTemplate = quotationTemplateDraft ?? defaultCustomQuotationTemplate?.id ?? settings.quotationTemplate;
  const selectedQuotationTemplateIndex = Math.max(0, quotationTemplates.findIndex((template) => template.id === selectedQuotationTemplate));
  const selectedQuotationTemplateName = quotationTemplates[selectedQuotationTemplateIndex]?.name || quotationTemplates[0].name;

  const handleTemplateChange = (id: QuotationTemplateId) => {
    if (isInvoice) {
      if (typeof id === 'number') updateSettings({ proFormaTemplate: id });
    } else {
      setQuotationTemplateDraft(id);
    }
  };

  const closeQuotationTemplatePicker = React.useCallback(() => {
    setQuotationTemplateDraft(null);
    setIsQuotationTemplatePickerOpen(false);
  }, []);

  React.useEffect(() => {
    closeQuotationTemplatePicker();
  }, [previewData?.type, previewData?.data?.id, closeQuotationTemplatePicker]);

  const applyQuotationTemplate = async () => {
    try {
      if (typeof selectedQuotationTemplate === 'string') {
        await setDefaultDocumentTemplate(selectedQuotationTemplate);
      } else {
        await clearDefaultDocumentTemplate('quotation');
        await updateSettings({ quotationTemplate: selectedQuotationTemplate });
      }
      closeQuotationTemplatePicker();
    } catch (error) {
      console.error('Could not apply quotation template', error);
      toast.error(isAr ? 'تعذر اعتماد قالب عرض السعر' : 'Could not apply the quotation template');
    }
  };

  const moveQuotationTemplate = (direction: -1 | 1) => {
    setQuotationTemplateDraft((current) => {
      const currentId = current ?? defaultCustomQuotationTemplate?.id ?? settings.quotationTemplate;
      const currentIndex = quotationTemplates.findIndex((template) => template.id === currentId);
      const nextIndex = (Math.max(0, currentIndex) + direction + quotationTemplates.length) % quotationTemplates.length;
      return quotationTemplates[nextIndex].id;
    });
  };

  const handleBack = React.useCallback(() => {
    closeQuotationTemplatePicker();
    if (isDetachedPreview) {
      setPreviewData(null);
      return;
    }
    if (previewData?.previousTab) {
      setActiveTab(previewData.previousTab);
    } else {
      setActiveTab('sales');
    }
    setPreviewData(null);
  }, [closeQuotationTemplatePicker, isDetachedPreview, previewData?.previousTab, setActiveTab, setPreviewData]);

  const handlePrint = React.useCallback(async () => {
    if (!canUserPrint()) return;

    if (previewData?.onPrint) {
      previewData.onPrint();
      return;
    }

    if (isDetachedPreview && window.electronAPI?.printDocument) {
      if (!selectedPrinter) {
        addNotification({
          title: { ar: t('error'), en: 'Error' },
          message: { ar: 'يرجى اختيار طابعة قبل الطباعة', en: 'Select a printer before printing' },
          type: 'error'
        });
        return;
      }

      const printStyle = document.createElement('style');
      printStyle.textContent = `
        @page { size: ${paperSize} ${orientation}; margin: 0; }
        body.print-preview-document * { visibility: hidden !important; }
        body.print-preview-document #printable-content,
        body.print-preview-document #printable-content * { visibility: visible !important; }
        body.print-preview-document #printable-content {
          position: fixed !important; inset: 0 auto auto 0 !important;
          left: 0 !important; width: ${paperDimensions.width}mm !important; opacity: 1 !important;
        }
        body.print-preview-document #printable-content .a4-page:not(.custom-template-page),
        body.print-preview-document #printable-content .pdf-page {
          width: ${paperDimensions.width}mm !important;
          height: ${paperDimensions.height}mm !important;
          min-height: ${paperDimensions.height}mm !important;
          box-sizing: border-box !important; margin: 0 !important;
          padding: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm !important;
          overflow: visible !important; box-shadow: none !important;
          page-break-after: always; break-after: page;
        }
        body.print-preview-document #printable-content .custom-template-page { page-break-after: always; break-after: page; }
        body.print-preview-document #printable-content .custom-template-page:last-child { page-break-after: auto; break-after: auto; }
        body.print-preview-document .no-print { display: none !important; }
        body.print-preview-document .only-print { display: inline !important; }
        body.print-preview-document #printable-content .a4-page:not(.custom-template-page):last-child { page-break-after: auto; break-after: auto; }
      `;
      document.head.appendChild(printStyle);
      document.body.classList.add('print-preview-document');
      setIsPrinting(true);
      try {
        await document.fonts?.ready;
        const result = await window.electronAPI.printDocument({
          deviceName: selectedPrinter,
          orientation,
          paperSize,
          copies,
          color: printColor,
          duplexMode,
        });
        if (!result.success) throw new Error(result.error || 'The printer could not complete the job');
        addNotification({
          title: { ar: 'تم إرسال الطباعة', en: 'Print job sent' },
          message: { ar: 'تم إرسال المستند إلى الطابعة المحددة', en: 'The document was sent to the selected printer' },
          type: 'success'
        });
      } catch (error) {
        console.error('Failed to print preview document:', error);
        addNotification({
          title: { ar: t('error'), en: 'Error' },
          message: {
            ar: `تعذرت الطباعة: ${error instanceof Error ? error.message : String(error)}`,
            en: `Printing failed: ${error instanceof Error ? error.message : String(error)}`
          },
          type: 'error'
        });
      } finally {
        document.body.classList.remove('print-preview-document');
        printStyle.remove();
        setIsPrinting(false);
      }
      return;
    }

    if (isDetachedPreview && window.electronAPI?.printPreview) {
      const result = await window.electronAPI.printPreview();
      if (!result.success) {
        addNotification({
          title: { ar: t('error'), en: 'Error' },
          message: { ar: result.error || 'تعذر فتح معاينة الطباعة', en: result.error || 'Could not open print preview' },
          type: 'error'
        });
      }
      return;
    }

    printJS({
      printable: 'printable-content',
      type: 'html',
      targetStyles: ['*'],
      style: `${DEFAULT_PRINT_STYLES}\n@page { size: ${paperSize} ${orientation}; margin: 0; }\n.preview-print-source { position: static !important; left: auto !important; width: ${paperDimensions.width}mm !important; }\n.a4-page:not(.custom-template-page), .pdf-page { width: ${paperDimensions.width}mm !important; min-height: ${paperDimensions.height}mm !important; box-sizing: border-box !important; margin: 0 auto !important; padding: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm !important; overflow: visible !important; box-shadow: none !important; page-break-after: always; break-after: page; }\n.custom-template-page { page-break-after: always; break-after: page; }\n.custom-template-page:last-child { page-break-after: auto; break-after: auto; }\n.a4-page:not(.custom-template-page):last-child, .pdf-page:last-child { page-break-after: auto; break-after: auto; }\n.no-print { display: none !important; }.only-print { display: inline !important; }`
    });
  }, [
    previewData?.onPrint, isDetachedPreview, orientation, margins, paperSize, paperDimensions,
    selectedPrinter, copies, printColor, duplexMode, addNotification, t
  ]);

  const handleDownload = React.useCallback(async () => {
    if (!canUserExport()) {
      addNotification({
        title: { ar: t('error'), en: 'Error' },
        message: { ar: 'ليس لديك صلاحية التصدير', en: 'You do not have permission to export' },
        type: 'error'
      });
      return;
    }

    if (exportInProgressRef.current) return;
    exportInProgressRef.current = true;
    setIsExporting(true);
    try {
      if (previewData?.type === 'report' && previewData.data) {
        try {
          const report = previewData.data;
          const blob = await reportService.generateGenericReport(
            report.title,
            report.subtitle,
            report.columns,
            report.rows,
            report.summary || null,
            settings,
            isAr,
            user || undefined,
            printOptions
          );
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Report_${activeTab}_${new Date().toISOString().slice(0, 10)}.pdf`;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          addNotification({
            title: { ar: t('downloaded'), en: 'Downloaded' },
            message: { ar: t('downloadSuccess'), en: 'Download successful' },
            type: 'success'
          });
        } catch (error) {
          console.error('Report PDF export failed:', error);
          addNotification({
            title: { ar: t('error'), en: 'Error' },
            message: {
              ar: `تعذر تصدير PDF: ${error instanceof Error ? error.message : String(error)}`,
              en: `PDF export failed: ${error instanceof Error ? error.message : String(error)}`
            },
            type: 'error'
          });
        }
        return;
      }
      if (previewData?.onDownload) {
        await previewData.onDownload();
        return;
      }

      const element = printSourceRef.current ?? document.getElementById('printable-content');
      if (!element) {
        addNotification({
          title: { ar: t('error'), en: 'Error' },
          message: { ar: t('contentNotFound'), en: 'Content not found' },
          type: 'error'
        });
        return;
      }

      const documentId = previewData?.data?.id;
      const documentTitle = previewData?.title || 'document';
      const fileTitle = previewData?.type === 'quotation' && previewData.data
        ? createQuotationPdfFileName(previewData.data, isAr, previewData.forceQuotation)
        : documentId != null && !documentTitle.includes(String(documentId))
          ? `${documentTitle} #${documentId}`
          : documentTitle;
      await pdfService.generateFromElement(
        element,
        fileTitle,
        false,
        user?.username,
        false,
        {
          pageOptions: printOptions,
          includeFooter: false
        }
      );
      addNotification({
        title: { ar: t('downloaded'), en: 'Downloaded' },
        message: { ar: t('downloadSuccess'), en: 'Download successful' },
        type: 'success'
      });
    } catch (error) {
      console.error('Preview PDF export failed:', error);
      addNotification({
        title: { ar: t('error'), en: 'Error' },
        message: {
          ar: `تعذر تصدير PDF: ${error instanceof Error ? error.message : String(error)}`,
          en: `PDF export failed: ${error instanceof Error ? error.message : String(error)}`
        },
        type: 'error'
      });
    } finally {
      exportInProgressRef.current = false;
      setIsExporting(false);
    }
  }, [previewData, addNotification, t, settings, isAr, user, printOptions, activeTab]);

  const handleSaveData = React.useCallback(() => {
    try {
      const serializedData = JSON.stringify(previewData?.data, null, 2);
      if (serializedData === undefined) throw new Error('Preview data is not serializable');
      const blob = new Blob([serializedData], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const documentId = previewData?.data?.id;
      const documentName = previewData?.type || 'document';
      link.download = `${documentName}${documentId == null ? '' : `-${documentId}`}-data.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error('Failed to save preview data:', error);
      addNotification({
        title: { ar: t('error'), en: 'Error' },
        message: { ar: 'تعذر حفظ بيانات المعاينة', en: 'Could not save preview data' },
        type: 'error'
      });
    }
  }, [previewData, addNotification, t]);

  React.useEffect(() => {
    if (isDetachedPreview) return;
    if (!previewData) {
      setPageTitleContent(null);
      return;
    }

    const BackIcon = isAr ? ArrowRight : ArrowLeft;

    const titleContent = (
      <div className="flex items-center justify-between w-full gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={handleBack}
            className="neu-button p-2 rounded-xl text-gray-500 hover:text-blue-600 transition-all active:scale-95 group"
            title={t('back')}
          >
            <BackIcon size={18} className="group-hover:-translate-x-1 rtl:group-hover:translate-x-1 transition-transform" />
          </button>
          <div className="flex flex-col">
            <h2 className="text-sm font-black text-gray-800 leading-none mb-1">{previewData.title}</h2>
            <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest">{t('preview_mode')}</p>
          </div>
        </div>

          <div className="flex items-center gap-2">
          {previewData.onEmail && (
            <button
              onClick={previewData.onEmail}
              className="neu-button px-3 py-2 rounded-xl text-emerald-600 font-black text-xs flex items-center gap-2 hover:scale-105 transition-all active:scale-95"
            >
              <Mail size={14} />
              <span className="hidden md:inline">{t('sendByEmail')}</span>
            </button>
          )}
          {previewData.onExportExcel && (
            <button
              onClick={previewData.onExportExcel}
              className="neu-button px-3 py-2 rounded-xl text-gray-700 font-black text-xs flex items-center gap-2 hover:scale-105 transition-all active:scale-95"
            >
              <FileText size={14} />
              <span className="hidden md:inline">{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
            </button>
          )}
          <button
            onClick={handleDownload}
            className="neu-button px-3 py-2 rounded-xl text-blue-600 font-black text-xs flex items-center gap-2 hover:scale-105 transition-all active:scale-95"
          >
            <Download size={14} />
            <span className="hidden md:inline">{t('download')}</span>
          </button>
        </div>
      </div>
    );

    setPageTitleContent(titleContent);
    setIsFiltersBarHidden(true);
    setIsHeaderHidden(true);

    return () => {
      setPageTitleContent(null);
      setIsFiltersBarHidden(false);
      setIsHeaderHidden(false);
    };
  }, [previewData, isDetachedPreview, isAr, t, handleBack, handleDownload, handlePrint, setPageTitleContent, setIsFiltersBarHidden, setIsHeaderHidden]);

  React.useEffect(() => {
    if (!isDetachedPreview) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isQuotationTemplatePickerOpen) {
        closeQuotationTemplatePicker();
      } else {
        handleBack();
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isDetachedPreview, isQuotationTemplatePickerOpen, closeQuotationTemplatePicker, handleBack]);

  React.useEffect(() => {
    if (!isDetachedPreview) {
      setPageHtml([]);
      setSelectedPage(0);
      return;
    }

    const capturePages = () => {
      const pages = Array.from(printSourceRef.current?.querySelectorAll<HTMLElement>('.a4-page, .pdf-page') || [])
        .filter((page) => !page.parentElement?.closest('.a4-page, .pdf-page'));
      if (pages.length === 0) return false;
      setPageHtml(pages.map((page) => page.outerHTML));
      setSelectedPage((current) => Math.min(current, pages.length - 1));
      return true;
    };

    const initialCapture = window.requestAnimationFrame(capturePages);
    const observer = new MutationObserver(capturePages);
    if (printSourceRef.current) observer.observe(printSourceRef.current, { childList: true, subtree: true });
    return () => {
      window.cancelAnimationFrame(initialCapture);
      observer.disconnect();
    };
  }, [isDetachedPreview, previewData, orientation, margins, paperDimensions]);

  React.useEffect(() => {
    if (!isDetachedPreview || !isElectronPrint || !window.electronAPI?.getPrinters) return;
    let active = true;
    setIsLoadingPrinters(true);
    setPrinterError('');
    window.electronAPI.getPrinters().then(result => {
      if (!active) return;
      if (!result.success) throw new Error(result.error || 'Unable to load installed printers');
      const availablePrinters = result.printers || [];
      setPrinters(availablePrinters);
      const preferred = availablePrinters.find(printer => printer.isDefault) || availablePrinters[0];
      setSelectedPrinter(preferred?.name || '');
      if (availablePrinters.length === 0) setPrinterError(isAr ? 'لا توجد طابعات مثبتة' : 'No installed printers were found');
    }).catch(error => {
      if (!active) return;
      const message = error instanceof Error ? error.message : String(error);
      setPrinterError(message);
      setPrinters([]);
    }).finally(() => {
      if (active) setIsLoadingPrinters(false);
    });
    return () => { active = false; };
  }, [isDetachedPreview, isElectronPrint, previewData?.type, isAr]);

  if (!previewData) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-100px)] text-gray-400 space-y-4">
        <div className="neu-inset p-8 rounded-full">
          <EyeOff size={64} className="opacity-20" />
        </div>
        <div className="text-center">
          <h3 className="text-xl font-black text-gray-500">{t('noResults')}</h3>
          <p className="text-sm font-bold">{t('noFileSelected')}</p>
        </div>
      </div>
    );
  }

  if (isDetachedPreview) {
    const paperStyle = {
      '--preview-paper-width': `${paperDimensions.width}mm`,
      '--preview-paper-height': `${paperDimensions.height}mm`,
      '--preview-margin-top': `${margins.top}mm`,
      '--preview-margin-right': `${margins.right}mm`,
      '--preview-margin-bottom': `${margins.bottom}mm`,
      '--preview-margin-left': `${margins.left}mm`,
      '--preview-zoom': zoom / 100
    } as React.CSSProperties;

    return (
      <AnimatePresence>
        <motion.div
          key="document-preview-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={`order-preview-overlay ${isMaximized ? '' : 'preview-window-restored'}`}
          style={paperStyle}
          dir={isAr ? 'rtl' : 'ltr'}
          role="dialog"
          aria-modal="true"
          aria-label={previewData.title}
        >
          <div className="order-preview-overlay-toolbar">
            <div className="preview-toolbar-title">
              <h2>{previewData.title}</h2>
              <p>{isAr ? 'معاينة مستند A4 متعددة الصفحات' : 'Multi-page A4 document preview'}</p>
            </div>
            <div className="preview-settings-bar">
              <div className="preview-page-controls">
                <button type="button" onClick={() => setSelectedPage((page) => Math.max(0, page - 1))} disabled={selectedPage === 0} aria-label={isAr ? 'الصفحة السابقة' : 'Previous page'}>
                  {isAr ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                </button>
                <select value={selectedPage} onChange={(event) => setSelectedPage(Number(event.target.value))} aria-label={isAr ? 'اختيار الصفحة' : 'Select page'}>
                  {pageHtml.map((_, index) => <option key={index} value={index}>{index + 1}</option>)}
                </select>
                <span>{isAr ? `من ${pageHtml.length || 1}` : `of ${pageHtml.length || 1}`}</span>
                <button type="button" onClick={() => setSelectedPage((page) => Math.min(pageHtml.length - 1, page + 1))} disabled={selectedPage >= pageHtml.length - 1} aria-label={isAr ? 'الصفحة التالية' : 'Next page'}>
                  {isAr ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                </button>
              </div>
              <div className="preview-settings-controls">
                <button type="button" className={orientation === 'portrait' ? 'active' : ''} onClick={() => setOrientation('portrait')}>{isAr ? 'عمودي' : 'Portrait'}</button>
                <button type="button" className={orientation === 'landscape' ? 'active' : ''} onClick={() => setOrientation('landscape')}>{isAr ? 'أفقي' : 'Landscape'}</button>
                {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                  <label key={side}>
                    <span>{isAr ? ({ top: 'أعلى', right: 'يمين', bottom: 'أسفل', left: 'يسار' }[side]) : side}</span>
                    <input type="number" min="0" max="40" value={margins[side]} onChange={(event) => setMargins((current) => ({ ...current, [side]: Math.max(0, Math.min(40, Number(event.target.value))) }))} />
                  </label>
                ))}
                <label>
                  <span>{isAr ? 'الورق' : 'Paper'}</span>
                  <select value={paperSize} onChange={event => setPaperSize(event.target.value as typeof paperSize)} aria-label={isAr ? 'حجم الورق' : 'Paper size'}>
                    {(['A3', 'A4', 'A5', 'Letter', 'Legal', 'Tabloid'] as const).map(size => <option key={size} value={size}>{size}</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => setZoom((value) => Math.max(30, value - 10))} aria-label={isAr ? 'تصغير' : 'Zoom out'}><ZoomOut size={15} /></button>
                <span className="preview-zoom-value">{zoom}%</span>
                <button type="button" onClick={() => setZoom((value) => Math.min(200, value + 10))} aria-label={isAr ? 'تكبير' : 'Zoom in'}><ZoomIn size={15} /></button>
                <button type="button" onClick={() => { setZoom(100); setMargins({ top: 10, right: 10, bottom: 10, left: 10 }); setOrientation('portrait'); }} aria-label={isAr ? 'إعادة الضبط' : 'Reset settings'}><RotateCcw size={15} /></button>
              </div>
            </div>
            <div className="preview-toolbar-actions">
              {isQuotation && isInvoice && (
                <select
                  className="preview-template-select"
                  value={settings.proFormaTemplate}
                  onChange={(event) => handleTemplateChange(Number(event.target.value))}
                  aria-label={isAr ? 'قالب المستند' : 'Document template'}
                >
                  {invoiceTemplates.map((template) => (
                    <option key={template.id} value={template.id}>{template.name}</option>
                  ))}
                </select>
              )}
              {isQuotation && !isInvoice && (
                <button
                  type="button"
                  className="order-preview-toolbar-button quotation-template-trigger"
                  onClick={() => {
                    if (isQuotationTemplatePickerOpen) {
                      closeQuotationTemplatePicker();
                    } else {
                      setQuotationTemplateDraft(defaultCustomQuotationTemplate?.id ?? settings.quotationTemplate);
                      setIsQuotationTemplatePickerOpen(true);
                    }
                  }}
                  aria-label={isAr ? 'تغيير قالب عرض السعر' : 'Change quotation template'}
                  aria-expanded={isQuotationTemplatePickerOpen}
                  title={isAr ? 'معاينة قوالب عروض الأسعار' : 'Preview quotation templates'}
                >
                  <Palette size={16} />
                  <span>{isAr ? 'القوالب' : 'Templates'}</span>
                </button>
              )}
              <button type="button" onClick={handleSaveData} className="order-preview-toolbar-button save">
                <Save size={16} />
                <span>{isAr ? 'حفظ البيانات' : 'Save data'}</span>
              </button>
              {previewData.onEmail && (
                <button type="button" onClick={previewData.onEmail} className="order-preview-toolbar-button">
                  <Mail size={16} />
                  <span>{t('sendByEmail')}</span>
                </button>
              )}
              {previewData.onExportExcel && (
                <button type="button" onClick={previewData.onExportExcel} className="order-preview-toolbar-button">
                  <FileText size={16} />
                  <span>{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
                </button>
              )}
              <button type="button" onClick={handleDownload} disabled={isExporting} aria-label={isAr ? 'تصدير PDF' : 'Export PDF'} className="order-preview-toolbar-button primary export">
                <Download size={16} />
                <span>{isExporting ? (isAr ? 'جارٍ التصدير...' : 'Exporting...') : (isAr ? 'تصدير PDF' : 'Export PDF')}</span>
              </button>
              <button type="button" onClick={handlePrint} disabled={isPrinting || (isElectronPrint && !selectedPrinter)} className="order-preview-toolbar-button print">
                <Printer size={16} />
                <span>{isPrinting ? (isAr ? 'جارٍ الإرسال...' : 'Sending...') : (isAr ? 'طباعة' : 'Print')}</span>
              </button>
              <button type="button" onClick={() => setIsMaximized((value) => !value)} className="order-preview-close" aria-label={isMaximized ? (isAr ? 'استعادة النافذة' : 'Restore window') : (isAr ? 'تكبير النافذة' : 'Maximize window')}>
                {isMaximized ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
              <button
                type="button"
                onClick={handleBack}
                className="order-preview-close"
                aria-label={isAr ? 'إغلاق المعاينة' : 'Close preview'}
                title={isAr ? 'إغلاق المعاينة' : 'Close preview'}
              >
                <X size={20} />
              </button>
            </div>
          </div>
          {isQuotationTemplatePickerOpen && isQuotation && !isInvoice && (
            <div className="preview-template-picker" role="dialog" aria-modal="false" aria-label={isAr ? 'معاينة قوالب عروض الأسعار' : 'Quotation template preview'}>
              <div className="preview-template-picker-heading">
                <div>
                  <strong>{isAr ? 'معاينة قوالب عروض الأسعار' : 'Quotation template preview'}</strong>
                  <span>{isAr ? 'تنقل بين القوالب، ثم اعتمد اختيارك' : 'Browse templates, then apply your choice'}</span>
                </div>
                <button type="button" onClick={closeQuotationTemplatePicker} aria-label={isAr ? 'إغلاق' : 'Close'}>
                  <X size={16} />
                </button>
              </div>
              <div className="preview-template-picker-navigation">
                <button
                  type="button"
                  onClick={() => moveQuotationTemplate(-1)}
                  aria-label={isAr ? 'القالب السابق' : 'Previous template'}
                >
                  {isAr ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
                </button>
                <div aria-live="polite">
                  <span>{isAr ? `قالب ${selectedQuotationTemplateIndex + 1} من ${quotationTemplates.length}` : `Template ${selectedQuotationTemplateIndex + 1} of ${quotationTemplates.length}`}</span>
                  <strong>{selectedQuotationTemplateName}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => moveQuotationTemplate(1)}
                  aria-label={isAr ? 'القالب التالي' : 'Next template'}
                >
                  {isAr ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
                </button>
              </div>
              <p className="preview-template-picker-hint">
                {isAr ? 'المعاينة مؤقتة ولن يُحفظ القالب حتى تضغط «استخدام هذا القالب».' : 'This is a temporary preview. The template is saved only when you choose “Use this template”.'}
              </p>
              <div className="preview-template-picker-actions">
                <button type="button" className="preview-template-picker-cancel" onClick={closeQuotationTemplatePicker}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="button" className="preview-template-picker-apply" onClick={applyQuotationTemplate}>
                  <Check size={15} />
                  {isAr ? 'استخدام هذا القالب' : 'Use this template'}
                </button>
              </div>
            </div>
          )}
          <div className="preview-workspace">
            {isElectronPrint && (
              <aside className="preview-printer-panel">
                <div className="preview-printer-panel-heading">
                  <span className="preview-printer-icon"><Printer size={18} /></span>
                  <div>
                    <h3>{isAr ? 'إعدادات الطباعة' : 'Print settings'}</h3>
                    <p>{isAr ? 'الطباعة مباشرة إلى Windows' : 'Print directly to Windows'}</p>
                  </div>
                </div>
                <label className="preview-printer-field">
                  <span>{isAr ? 'الطابعة' : 'Printer'}</span>
                  <select value={selectedPrinter} onChange={event => setSelectedPrinter(event.target.value)} disabled={isLoadingPrinters || printers.length === 0}>
                    {printers.length === 0 && <option value="">{isLoadingPrinters ? (isAr ? 'جارٍ البحث...' : 'Loading...') : (isAr ? 'لا توجد طابعات' : 'No printers found')}</option>}
                    {printers.map(printer => <option key={printer.name} value={printer.name}>{printer.displayName || printer.name}{printer.isDefault ? (isAr ? ' (افتراضية)' : ' (Default)') : ''}</option>)}
                  </select>
                </label>
                {printerError && <p className="preview-printer-error">{printerError}</p>}
                <label className="preview-printer-field">
                  <span>{isAr ? 'عدد النسخ' : 'Copies'}</span>
                  <input type="number" min="1" max="99" value={copies} onChange={event => setCopies(Math.max(1, Math.min(99, Number(event.target.value) || 1)))} />
                </label>
                <label className="preview-printer-field">
                  <span>{isAr ? 'الطباعة على الوجهين' : 'Duplex'}</span>
                  <select value={duplexMode} onChange={event => setDuplexMode(event.target.value as typeof duplexMode)}>
                    <option value="simplex">{isAr ? 'وجه واحد' : 'One-sided'}</option>
                    <option value="longEdge">{isAr ? 'على الوجهين - حافة طويلة' : 'Two-sided - long edge'}</option>
                    <option value="shortEdge">{isAr ? 'على الوجهين - حافة قصيرة' : 'Two-sided - short edge'}</option>
                  </select>
                </label>
                <label className="preview-printer-color">
                  <input type="checkbox" checked={printColor} onChange={event => setPrintColor(event.target.checked)} />
                  <span>{isAr ? 'طباعة بالألوان' : 'Print in color'}</span>
                </label>
                <div className="preview-printer-summary">
                  <FileText size={15} />
                  <span>{isAr ? `${pageHtml.length} صفحة · ${copies} نسخة` : `${pageHtml.length} pages · ${copies} copies`}</span>
                </div>
                <button type="button" className="preview-printer-submit" onClick={handlePrint} disabled={isPrinting || !selectedPrinter}>
                  <Printer size={16} />
                  {isPrinting ? (isAr ? 'جارٍ الطباعة...' : 'Printing...') : (isAr ? 'طباعة المستند' : 'Print document')}
                </button>
              </aside>
            )}
            <div className={`preview-thumbnails ${orientation}`} aria-label={isAr ? 'مصغرات الصفحات' : 'Page thumbnails'}>
              {pageHtml.map((html, index) => (
                <button type="button" key={index} onClick={() => setSelectedPage(index)} className={selectedPage === index ? 'selected' : ''} aria-label={isAr ? `صفحة ${index + 1}` : `Page ${index + 1}`}>
                  <span className="preview-thumbnail-page" dangerouslySetInnerHTML={{ __html: html }} />
                  <span className="preview-thumbnail-number">{index + 1}</span>
                </button>
              ))}
            </div>
            <div className="preview-selected-page">
              {pageHtml[selectedPage] ? (
                <div className="preview-page-scale" dangerouslySetInnerHTML={{ __html: pageHtml[selectedPage] }} />
              ) : (
                <div className="preview-loading">{isAr ? 'جارٍ تجهيز المعاينة...' : 'Preparing preview...'}</div>
              )}
            </div>
          </div>
          <div id="printable-content" className="preview-print-source" ref={printSourceRef} aria-hidden="true">
            <div className="a4-container">
              <PrintView
                type={printViewType}
                data={previewData.data}
                isAr={isAr}
                forceQuotation={previewData.forceQuotation}
                quotationTemplateOverride={isQuotation && !isInvoice ? quotationTemplateDraft ?? undefined : undefined}
                printOptions={printOptions}
              />
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <div className="flex w-full h-full relative overflow-hidden">
        {isQuotation && (
          <motion.div
            initial={{ x: isAr ? 200 : -200, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className={`fixed ${isAr ? 'right-0' : 'left-0'} top-0 bottom-0 w-64 neu-flat z-[100] p-6 overflow-y-auto border-x border-gray-100 bg-white/90 backdrop-blur-xl shadow-2xl`}
          >
            <div className="flex flex-col h-full">
              <div className="mb-8">
                <h3 className="text-sm font-black text-blue-600 uppercase mb-2 tracking-widest flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                  {isInvoice ? (isAr ? 'قوالب الفواتير' : 'Invoice Templates') : (isAr ? 'قوالب عروض السعر' : 'Quotation Templates')}
                </h3>
                <p className="text-[10px] text-gray-400 font-medium leading-relaxed">
                  {isAr ? 'اختر المظهر المناسب للمستند الخاص بك' : 'Choose the perfect look for your document'}
                </p>
              </div>

              <div className="space-y-4 flex-1">
                {(isInvoice ? invoiceTemplates : quotationTemplates).map((tpl) => {
                  const isActive = isInvoice ? settings.proFormaTemplate === tpl.id : selectedQuotationTemplate === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      onClick={() => handleTemplateChange(tpl.id)}
                      className={`w-full p-4 rounded-2xl text-sm font-bold transition-all duration-300 flex flex-col gap-2 group relative overflow-hidden ${
                        isActive
                          ? 'neu-inset text-blue-700 bg-blue-50/80 border-blue-200'
                          : 'neu-button text-gray-500 hover:text-blue-600 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full relative z-10">
                        <span>{tpl.name}</span>
                        {isActive && (
                          <motion.div 
                            layoutId="active-indicator"
                            className="w-2 h-2 rounded-full bg-blue-600 shadow-lg shadow-blue-300" 
                          />
                        )}
                      </div>
                      <div className={`h-1 w-full rounded-full overflow-hidden bg-gray-100 relative z-10`}>
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: isActive ? '100%' : '0%' }}
                          className="h-full bg-blue-500"
                        />
                      </div>
                      {isActive && (
                        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent pointer-events-none" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 pt-6 border-t border-gray-100">
                {!isInvoice && quotationTemplateDraft !== null && (
                  <div className="mb-4 space-y-2">
                    <p className="text-[10px] text-gray-500 text-center">
                      {isAr ? 'هذه معاينة مؤقتة للقالب المحدد.' : 'This is a temporary preview of the selected template.'}
                    </p>
                    <button
                      type="button"
                      onClick={applyQuotationTemplate}
                      className="w-full p-3 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-all flex items-center justify-center gap-2 font-bold text-xs"
                    >
                      <Check size={15} />
                      {isAr ? 'استخدام هذا القالب' : 'Use this template'}
                    </button>
                    <button
                      type="button"
                      onClick={closeQuotationTemplatePicker}
                      className="w-full p-2 rounded-xl neu-button text-gray-500 hover:text-red-500 transition-all font-bold text-xs"
                    >
                      {isAr ? 'إلغاء المعاينة' : 'Cancel preview'}
                    </button>
                  </div>
                )}
                <button
                  onClick={handleBack}
                  className="w-full p-4 rounded-2xl neu-button text-gray-400 hover:text-red-500 transition-all flex items-center justify-center gap-2 font-bold text-xs"
                >
                  <ArrowLeft size={16} className={isAr ? 'rotate-180' : ''} />
                  {t('common.back')}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        <div className={`flex-1 h-full overflow-hidden transition-all duration-500 ${isQuotation ? (isAr ? 'pr-64' : 'pl-64') : ''}`}>
          <FilePreview isAr={isAr}>
            {previewData.type === 'image' ? (
              <div className="flex items-center justify-center h-full p-6">
                <img
                  src={previewData.data?.image}
                  alt={previewData.title || 'Preview'}
                  className="max-h-full max-w-full object-contain mx-auto"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : previewData.type ? (
              <div id="printable-content" ref={printSourceRef}>
                <PrintView
                  type={previewData.type}
                  data={previewData.data}
                  isAr={isAr}
                  forceQuotation={previewData.forceQuotation}
                  quotationTemplateOverride={isQuotation && !isInvoice ? quotationTemplateDraft ?? undefined : undefined}
                />
              </div>
            ) : (
              previewData.content
            )}
          </FilePreview>
        </div>
      </div>
    </AnimatePresence>
  );
};

export default Preview;
