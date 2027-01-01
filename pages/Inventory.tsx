
import React, { useState, useEffect, useMemo, useCallback, useDeferredValue, useRef } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../AppContext';
import { Plus, Edit2, Trash2, Package, PackagePlus, ArrowDownToLine, ArrowUpToLine, AlertTriangle, Filter, X, LayoutGrid, List, StretchHorizontal, Grid, Image as ImageIcon, Settings as SettingsIcon, Eye, RefreshCw, FileText, History } from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageCompression';
import { soundService } from '../soundService';
import { reportingService } from '../services/reportingService';
import { Product, MaterialPrice } from '../types';
import { dbService } from '../dbService';
import { getProductImageForDisplay, getUserUploadedProductImages, isRawMaterialCategory } from '../utils/productImages';
import { generateId } from '../utils';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { pdfService } from '../services/pdfService';
import PriceUpdateTab, { PriceUpdateTabHandle } from '../components/inventory/PriceUpdateTab';
import { GenericListHeader, GenericListContent, Column, ViewMode } from '../components/common/GenericList';
import Portal from '../components/common/Portal';
import QuickDateFilter from '../components/common/QuickDateFilter';
import DisplayFilterSelect from '../components/common/DisplayFilterSelect';

const getEditingProductImages = (product: Partial<Product>) =>
  isRawMaterialCategory(product.category)
    ? getUserUploadedProductImages(product)
    : product.images?.length
      ? product.images
      : product.image
        ? [product.image]
        : [];

const Inventory: React.FC = () => {
  const { t } = useTranslation();
  const { settings, user, confirm, deleteProduct, saveProduct, refreshProducts, refreshMaterialPrices, savePurchaseOrder, savePurchaseRequest, refreshPurchaseRequests, refreshOperationOrders, emitDataUpdated, setSubHeaderContent, setSubHeaderActions, setPageTitleContent } = useApp();
  const { products, materialPrices, clients } = useAppData();

  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [viewMode, setViewMode] = useState<'standard' | 'compact' | 'list' | 'table' | 'icon'>('table');
  const [priceSearchTerm, setPriceSearchTerm] = useState('');
  const [movementSearchTerm, setMovementSearchTerm] = useState('');
  const [movementSourceFilter, setMovementSourceFilter] = useState<'all' | 'in' | 'out' | 'adjustment'>('all');
  const [movementDateRange, setMovementDateRange] = useState(() => {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const year = today.getFullYear();
    const from = `${year}-${month}-01`;
    const to = `${year}-${month}-${String(new Date(year, today.getMonth() + 1, 0).getDate()).padStart(2, '0')}`;
    return { from, to };
  });
  const [priceViewMode, setPriceViewMode] = useState<'compact' | 'table'>('compact');
  const handlePriceViewModeChange = useCallback((mode: ViewMode) => {
    if (mode === 'compact' || mode === 'table') setPriceViewMode(mode);
  }, []);
  const [stockFilter, setStockFilter] = useState<'all' | 'available' | 'unavailable' | 'low'>('all');
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [activeInventoryTab, setActiveInventoryTab] = useState<'list' | 'prices' | 'movements'>('list');
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const productEditorSessionRef = useRef(0);
  const openProductEditor = useCallback((product: Partial<Product>) => {
    productEditorSessionRef.current += 1;
    setEditingProduct(product);
    setShowModal(true);
  }, []);
  const [receiveData, setReceiveData] = useState({
    itemName: '',
    quantity: 0,
    unit: 'حبة',
    unitPrice: 0,
    tax: settings.defaultTax,
    supplierName: ''
  });
  const [withdrawData, setWithdrawData] = useState({
    itemName: '',
    quantity: 0,
    unit: 'حبة'
  });
  const isAr = settings.language === 'ar';
  const editingProductImages = editingProduct ? getEditingProductImages(editingProduct) : [];
  const previewProductImage = previewProduct
    ? getProductImageForDisplay(previewProduct)
    : undefined;



  const filteredProducts = useMemo(() => {
    const collator = new Intl.Collator(isAr ? 'ar' : 'en', { sensitivity: 'base', numeric: true });
    return products.filter(p => {
      if (!p || !p.name) return false;
      const matchesSearch = p.name.toLowerCase().includes(deferredSearchTerm.toLowerCase());
      const stock = Number(p.stock);
      const stockQuantity = Number.isFinite(stock) ? stock : 0;
      const threshold = Number(settings.lowStockThreshold) || Number(p.minQuantity) || 0;

      let matchesStock = true;
      if (stockFilter === 'available') matchesStock = stockQuantity > 0;
      else if (stockFilter === 'unavailable') matchesStock = stockQuantity <= 0;
      else if (stockFilter === 'low') matchesStock = stockQuantity > 0 && stockQuantity <= threshold;

      return matchesSearch && matchesStock;
    }).sort((first, second) => collator.compare(first.name.trim(), second.name.trim()));
  }, [products, deferredSearchTerm, stockFilter, isAr, settings.lowStockThreshold]);

  const stockFilterCounts = useMemo(() => {
    const counts = { all: 0, available: 0, unavailable: 0, low: 0 };
    const search = deferredSearchTerm.toLowerCase();
    products.forEach(product => {
      if (!product?.name || !product.name.toLowerCase().includes(search)) return;
      counts.all++;

      const stock = Number(product.stock);
      const stockQuantity = Number.isFinite(stock) ? stock : 0;
      const threshold = Number(settings.lowStockThreshold) || Number(product.minQuantity) || 0;
      if (stockQuantity > 0) counts.available++;
      else counts.unavailable++;
      if (stockQuantity > 0 && stockQuantity <= threshold) counts.low++;
    });
    return counts;
  }, [products, deferredSearchTerm, settings.lowStockThreshold]);

  const filteredPriceUpdates = useMemo<MaterialPrice[]>(() => {
    const search = priceSearchTerm.trim().toLocaleLowerCase(isAr ? 'ar' : 'en');
    const collator = new Intl.Collator(isAr ? 'ar' : 'en', { sensitivity: 'base', numeric: true });
    return materialPrices
      .filter(p => !search || p.materialName.toLocaleLowerCase(isAr ? 'ar' : 'en').includes(search) || p.supplierName?.toLocaleLowerCase(isAr ? 'ar' : 'en').includes(search) || p.category?.toLocaleLowerCase(isAr ? 'ar' : 'en').includes(search))
      .sort((a, b) => collator.compare(a.materialName, b.materialName));
  }, [materialPrices, priceSearchTerm, isAr]);

  const filteredMovements = useMemo(() => {
    const search = movementSearchTerm.trim().toLocaleLowerCase(isAr ? 'ar' : 'en');
    return products
      .flatMap(product => (product.inventoryMovements || []).map(movement => ({
        ...movement,
        product,
        productName: movement.productName || product.name,
        unit: movement.unit || product.unit || '',
        unitCost: Number(movement.unitCost) || 0,
        totalCost: Number(movement.totalCost) || 0
      })))
      .filter(movement => {
        const movementDate = new Date(movement.date);
        if (Number.isNaN(movementDate.getTime())) return false;
        const date = `${movementDate.getFullYear()}-${String(movementDate.getMonth() + 1).padStart(2, '0')}-${String(movementDate.getDate()).padStart(2, '0')}`;
        const matchesDate = (!movementDateRange.from || date >= movementDateRange.from) &&
          (!movementDateRange.to || date <= movementDateRange.to);
        const matchesType = movementSourceFilter === 'all' ||
          (movementSourceFilter === 'adjustment'
            ? movement.source === 'adjustment'
            : movement.direction === movementSourceFilter && movement.source !== 'adjustment');
        const searchableText = [
          movement.productName,
          movement.product.barcode,
          movement.product.category,
          movement.supplierName,
          movement.reference,
          movement.notes,
          movement.createdBy
        ].filter(Boolean).join(' ').toLocaleLowerCase(isAr ? 'ar' : 'en');
        return matchesDate && matchesType && (!search || searchableText.includes(search));
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [products, movementSearchTerm, movementDateRange, movementSourceFilter, isAr]);

  const movementSummary = useMemo(() => filteredMovements.reduce((summary, movement) => {
    if (movement.source === 'adjustment') {
      summary.adjustments += 1;
    } else if (movement.direction === 'in') {
      summary.receivedQuantity += movement.quantity;
      summary.receivedValue += movement.totalCost;
    } else if (movement.direction === 'out') {
      summary.issuedQuantity += movement.quantity;
      summary.issuedValue += movement.totalCost;
    }
    summary.totalValue += movement.totalCost;
    return summary;
  }, { receivedQuantity: 0, receivedValue: 0, issuedQuantity: 0, issuedValue: 0, totalValue: 0, adjustments: 0 }), [filteredMovements]);

  const canDelete = user?.role === 'admin';

  const handleDelete = useCallback(async (id: string) => {
    const confirmed = await confirm({
      title: t('inventory.deleteProduct'),
      message: t('inventory.deleteProductConfirm'),
      type: 'danger'
    });

    if (confirmed) {
      await deleteProduct(id);
      toast.success(t('inventory.inventory_delete_success'));
    }
  }, [confirm, deleteProduct, t]);

  const markProductAsSeen = useCallback(async (product: Product) => {
    if (!product.isNew) return product;

    const updatedProduct = { ...product, isNew: false };
    try {
      await dbService.saveProduct(updatedProduct);
      emitDataUpdated('products', updatedProduct);
      await refreshProducts();
      return updatedProduct;
    } catch (error) {
      console.error('Failed to mark inventory product as seen:', error);
      toast.error(isAr ? 'تعذر تحديث علامة الصنف الجديد' : 'Could not update the new item indicator');
      return product;
    }
  }, [emitDataUpdated, isAr, refreshProducts]);

  const handleImageUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    if (!files.length || !editingProduct) return;
    const uploadSession = productEditorSessionRef.current;

    try {
      const uploadedImages = await Promise.all(files.map(file => compressImageToDataUrl(file)));
      setEditingProduct(prev => {
        if (!prev || productEditorSessionRef.current !== uploadSession) return prev;
        const existingImages = getEditingProductImages(prev);
        const images = Array.from(new Set([...existingImages, ...uploadedImages]));
        return { ...prev, images, image: images[0] };
      });
    } catch (error) {
      console.error('Failed to upload inventory product images:', error);
      toast.error(isAr ? 'تعذر تحميل الصور المحددة' : 'Could not upload the selected images');
    } finally {
      input.value = '';
    }
  }, [editingProduct, isAr]);

  const handleRemoveProductImage = useCallback((imageIndex: number) => {
    setEditingProduct(prev => {
      if (!prev) return prev;
      const currentImages = getEditingProductImages(prev);
      const images = currentImages.filter((_, index) => index !== imageIndex);
      return { ...prev, images, image: images[0] };
    });
  }, []);

  const handleSetPrimaryProductImage = useCallback((imageIndex: number) => {
    setEditingProduct(prev => {
      if (!prev) return prev;
      const currentImages = getEditingProductImages(prev);
      const selectedImage = currentImages[imageIndex];
      if (!selectedImage) return prev;
      const images = [selectedImage, ...currentImages.filter((_, index) => index !== imageIndex)];
      return { ...prev, images, image: selectedImage };
    });
  }, []);

  const handleExportExcel = useCallback(() => {
    if (activeInventoryTab === 'prices') {
      const data = filteredPriceUpdates.map(p => ({
        [t('inventory.itemName')]: p.materialName,
        [t('inventory.category')]: p.category || '-',
        [t('inventory.price')]: p.price,
        [t('inventory.unit')]: p.unit || '-',
        [t('inventory.supplierName')]: p.supplierName || '-',
        [t('inventory.supplierPhone')]: p.supplierPhone || '-',
        [t('inventory.lastUpdated')]: p.lastUpdated ? new Date(p.lastUpdated).toLocaleDateString(isAr ? 'ar-EG' : 'en-US') : '-'
      }));

      reportingService.exportGenericToExcel(
        data,
        isAr ? 'تحديثات الأسعار' : 'Price Updates',
        `${isAr ? 'تحديثات_الأسعار' : 'Price_Updates'}_${new Date().toISOString().split('T')[0]}.xlsx`,
        settings.companyName,
        [30, 18, 15, 10, 18, 18, 20],
        isAr,
        user?.username
      );
      return;
    }

    if (activeInventoryTab === 'movements') {
      const data = filteredMovements.map(movement => ({
        [isAr ? 'التاريخ والوقت' : 'Date and time']: new Date(movement.date).toLocaleString(isAr ? 'ar-EG' : 'en-US'),
        [isAr ? 'الصنف' : 'Item']: movement.productName,
        [isAr ? 'الباركود' : 'Barcode']: movement.product.barcode || '-',
        [isAr ? 'التصنيف' : 'Category']: movement.product.category || '-',
        [isAr ? 'الحركة' : 'Movement']: movement.source === 'adjustment'
          ? (isAr ? 'تسوية مخزون' : 'Stock adjustment')
          : movement.direction === 'in' ? (isAr ? 'استلام' : 'Receipt') : (isAr ? 'صرف' : 'Issue'),
        [isAr ? 'المصدر' : 'Source']: movement.source === 'manual'
          ? (isAr ? 'يدوي' : 'Manual')
          : movement.source === 'purchase' ? (isAr ? 'مشتريات' : 'Purchase')
            : movement.source === 'order' ? (isAr ? 'أمر تشغيل' : 'Operation order')
              : (isAr ? 'تسوية' : 'Adjustment'),
        [isAr ? 'الكمية' : 'Quantity']: movement.quantity,
        [isAr ? 'الوحدة' : 'Unit']: movement.unit || '-',
        [isAr ? 'سعر الوحدة' : 'Unit cost']: movement.unitCost,
        [isAr ? 'إجمالي القيمة' : 'Total value']: movement.totalCost,
        [isAr ? 'الرصيد قبل' : 'Stock before']: movement.stockBefore,
        [isAr ? 'الرصيد بعد' : 'Stock after']: movement.stockAfter,
        [isAr ? 'المورد' : 'Supplier']: movement.supplierName || '-',
        [isAr ? 'المرجع' : 'Reference']: movement.reference || '-',
        [isAr ? 'ملاحظات' : 'Notes']: movement.notes || '-',
        [isAr ? 'المستخدم' : 'User']: movement.createdBy || '-'
      }));
      reportingService.exportGenericToExcel(
        data,
        isAr ? 'حركة مخزن الخامات' : 'Raw Material Movements',
        `${isAr ? 'حركة_المخزون' : 'Inventory_Movements'}_${new Date().toISOString().split('T')[0]}.xlsx`,
        settings.companyName,
        [22, 26, 18, 18, 16, 18, 12, 12, 14, 16, 14, 14, 22, 22, 30, 18],
        isAr,
        user?.username
      );
      return;
    }

    const data = filteredProducts.map(p => ({
      [t('inventory.productName')]: p.name,
      [t('inventory.unit')]: p.unit || '-',
      [t('inventory.inventory_cost')]: p.cost,
      [t('inventory.inventory_tax')]: p.tax || 0,
      [t('inventory.sale_price')]: p.price,
      [t('inventory.inventory_stock')]: p.stock,
      [t('inventory.category')]: p.category || '-',
      [t('inventory.supplierName')]: p.supplierName || '-'
    }));

    reportingService.exportGenericToExcel(
      data,
      isAr ? 'قائمة المخزون' : 'Inventory List',
      `${isAr ? 'قائمة_المخزون' : 'Inventory'}_${new Date().toISOString().split('T')[0]}.xlsx`,
      settings.companyName,
      [25, 10, 15, 10, 15, 15, 18, 20],
      isAr,
      user?.username
    );
  }, [activeInventoryTab, filteredProducts, filteredPriceUpdates, filteredMovements, isAr, settings.companyName, t, user?.username]);

  const handleExportPDF = useCallback(async () => {
    const targetId = activeInventoryTab === 'prices'
      ? 'price-updates-table'
      : activeInventoryTab === 'movements' ? 'inventory-movements-table' : 'inventory-table';
    const element = document.getElementById(targetId);
    if (!element) {
      toast.error(isAr ? 'تعذر العثور على محتوى التصدير.' : 'Unable to locate export content.');
      return;
    }

    const title = activeInventoryTab === 'prices'
      ? (isAr ? 'تحديثات الأسعار' : 'Price Updates')
      : activeInventoryTab === 'movements'
        ? (isAr ? 'حركة مخزن الخامات' : 'Raw Material Movements')
        : (isAr ? 'المخزن' : 'Inventory');
    await pdfService.generateFromElement(element, title, false, user?.username);
  }, [activeInventoryTab, isAr, user?.username]);

  const subHeaderActions = useMemo(() => {
    if (showPreviewModal) return undefined;
    return {
      onExportExcel: handleExportExcel,
      onExportPDF: handleExportPDF
    };
  }, [handleExportExcel, handleExportPDF, showPreviewModal]);

  const lastSentTitle = useRef<any>(null);
  const lastSentSubHeader = useRef<any>(null);
  const lastSentActions = useRef<any>(null);

  const pageTitle = useMemo(() => {
    if (showPreviewModal) return null;
    return (
      <div className="fc-page-tabs flex items-center gap-1 bg-white/40 p-1 rounded-2xl neu-inset border border-white/20">
        <button
          onClick={() => { setActiveInventoryTab('list'); soundService.playActive(); }}
          className={`px-4 py-1.5 rounded-xl text-[10px] font-black transition-all ${activeInventoryTab === 'list' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {t('inventory.inventoryList')}
        </button>
        <button
          onClick={() => { setActiveInventoryTab('movements'); soundService.playActive(); }}
          className={`px-4 py-1.5 rounded-xl text-[10px] font-black transition-all flex items-center gap-1.5 ${activeInventoryTab === 'movements' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
        >
          <History size={12} />
          {isAr ? 'حركة المخزون' : 'Stock movements'}
        </button>
        <button
          onClick={() => { setActiveInventoryTab('prices'); soundService.playActive(); }}
          className={`px-4 py-1.5 rounded-xl text-[10px] font-black transition-all flex items-center gap-2 ${activeInventoryTab === 'prices' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {t('inventory.priceUpdates')}
          {activeInventoryTab === 'prices' && (
            <RefreshCw
              size={12}
              className="hover:rotate-180 transition-transform cursor-pointer"
              onClick={async (e) => {
                e.stopPropagation();
                soundService.playActive();
                await refreshMaterialPrices();
                toast.success(t('orders.refreshed'));
              }}
            />
          )}
        </button>
      </div>
    );
  }, [activeInventoryTab, t, showPreviewModal, isAr]);

  useEffect(() => {
    if (lastSentTitle.current !== pageTitle) {
      setPageTitleContent(pageTitle);
      lastSentTitle.current = pageTitle;
    }
    return () => {
      setPageTitleContent(null);
      lastSentTitle.current = null;
    };
  }, [pageTitle, setPageTitleContent]);

  const priceTabRef = useRef<PriceUpdateTabHandle>(null);

  const subHeaderContent = useMemo(() => {
    if (showPreviewModal) return null;

    if (activeInventoryTab === 'prices') {
      return (
        <GenericListHeader
          key={activeInventoryTab}
          searchTerm={priceSearchTerm}
          onSearchChange={setPriceSearchTerm}
          viewMode={priceViewMode}
          onViewModeChange={handlePriceViewModeChange}
          isAr={isAr}
          availableViewModes={['compact', 'table']}
          searchFirst
          searchPlaceholder={t('inventory.searchInPrices')}
          onAdd={() => priceTabRef.current?.openAddModal()}
          addButtonText={t('inventory.addPrice')}
        />
      );
    }

    if (activeInventoryTab === 'movements') {
      const sourceFilters = [
        { id: 'all', label: isAr ? 'كل الحركات' : 'All movements' },
        { id: 'in', label: isAr ? 'استلام' : 'Receipts' },
        { id: 'out', label: isAr ? 'صرف / سحب' : 'Issues' },
        { id: 'adjustment', label: isAr ? 'تسويات' : 'Adjustments' }
      ] as const;
      return (
        <GenericListHeader
          key={activeInventoryTab}
          searchTerm={movementSearchTerm}
          onSearchChange={setMovementSearchTerm}
          viewMode={viewMode}
          isAr={isAr}
          hideViewModeControl
          totalCount={filteredMovements.length}
          searchPlaceholder={isAr ? 'ابحث باسم الصنف أو الباركود أو المرجع...' : 'Search item, barcode, or reference...'}
          extraActions={
            <div className="flex min-w-0 items-center gap-2 overflow-x-auto py-1">
              <QuickDateFilter currentRange={movementDateRange} onChange={setMovementDateRange} />
              <div className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 p-1">
                {sourceFilters.map(filter => (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setMovementSourceFilter(filter.id)}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[9px] font-black transition-colors ${movementSourceFilter === filter.id ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>
          }
        />
      );
    }

    return (
      <GenericListHeader
        key={activeInventoryTab}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        isAr={isAr}
        availableViewModes={[]}
        searchPlaceholder={t('inventory.search')}
        extraActions={
          <div className="flex items-center gap-2 md:gap-4">
            <DisplayFilterSelect
              value={stockFilter}
              onChange={(value) => { setStockFilter(value as typeof stockFilter); soundService.playActive(); }}
              ariaLabel={isAr ? 'فلتر حالة المخزون' : 'Stock status filter'}
              isAr={isAr}
              widthClassName="w-[190px]"
              options={[
                { value: 'all', label: t('inventory.filter_all'), icon: <Filter size={14} />, count: stockFilterCounts.all },
                { value: 'available', label: t('inventory.filter_available'), icon: <PackagePlus size={14} />, count: stockFilterCounts.available },
                { value: 'unavailable', label: t('inventory.filter_unavailable'), icon: <Package size={14} />, count: stockFilterCounts.unavailable },
                { value: 'low', label: t('inventory.filter_low_stock'), icon: <AlertTriangle size={14} />, count: stockFilterCounts.low }
              ]}
            />

            <div className="flex gap-1 md:gap-2 shrink-0">
              <button
                onClick={() => setShowReceiveModal(true)}
                className="neu-button p-1 md:p-1.5 rounded-xl flex items-center gap-1 md:gap-2 text-emerald-600 font-black text-[8px] md:text-[10px] whitespace-nowrap"
              >
                <ArrowDownToLine size={12} /> <span className="hidden sm:inline">{t('inventory.receive')}</span>
              </button>
              <button
                onClick={() => {
                  setWithdrawData({ itemName: '', quantity: 0, unit: 'حبة' });
                  setShowWithdrawModal(true);
                }}
                className="neu-button p-1 md:p-1.5 rounded-xl flex items-center gap-1 md:gap-2 text-orange-600 font-black text-[8px] md:text-[10px] whitespace-nowrap"
              >
                <ArrowUpToLine size={12} /> <span className="hidden sm:inline">{t('inventory.withdraw')}</span>
              </button>
              <SubHeaderAddButton
                type="button"
                onClick={() => openProductEditor({ tax: settings.defaultTax, unit: 'حبة' })}
                className="fc-filter-add-button neu-button rounded-xl text-blue-500 font-black"
                title={t('inventory.add')}
                aria-label={t('inventory.add')}
              >
                <Plus size={14} />
              </SubHeaderAddButton>
            </div>
          </div>
        }
      />
    );
  }, [isAr, searchTerm, viewMode, settings.defaultTax, setShowReceiveModal, setShowModal, activeInventoryTab, priceSearchTerm, priceViewMode, stockFilter, t, handleExportExcel, showPreviewModal, movementSearchTerm, filteredMovements.length, movementDateRange, movementSourceFilter]);

  useEffect(() => {
    if (lastSentSubHeader.current !== subHeaderContent) {
      setSubHeaderContent(subHeaderContent);
      lastSentSubHeader.current = subHeaderContent;
    }
    return () => {
      setSubHeaderContent(null);
      lastSentSubHeader.current = null;
    };
  }, [subHeaderContent, setSubHeaderContent]);

  useEffect(() => {
    if (lastSentActions.current !== subHeaderActions) {
      setSubHeaderActions(subHeaderActions);
      lastSentActions.current = subHeaderActions;
    }
    return () => {
      setSubHeaderActions(undefined);
      lastSentActions.current = null;
    };
  }, [subHeaderActions, setSubHeaderActions]);

  useEffect(() => {
    if (activeInventoryTab !== 'prices') return;

    let isActive = true;

    const refreshPricesOnOpen = async () => {
      try {
        await refreshMaterialPrices();
        if (isActive) {
          toast.success(isAr ? 'تم تحديث قائمة أسعار المواد تلقائياً' : 'Material prices refreshed automatically');
        }
      } catch (error) {
        console.error('Failed to refresh material prices on price tab open:', error);
      }
    };

    refreshPricesOnOpen();

    const intervalId = window.setInterval(async () => {
      if (activeInventoryTab === 'prices') {
        await refreshMaterialPrices();
      }
    }, 1000 * 60 * 30);

    return () => {
      isActive = false;
      window.clearInterval(intervalId);
    };
  }, [activeInventoryTab, refreshMaterialPrices, isAr]);

  const filteredSuggestions = products.filter(p =>
    p && p.name && p.name.toLowerCase().includes(receiveData.itemName.toLowerCase())
  ).slice(0, 5);

  const filteredWithdrawSuggestions = products.filter(p =>
    p && p.name && Number(p.stock) > 0 && p.name.toLowerCase().includes(withdrawData.itemName.trim().toLowerCase())
  ).slice(0, 5);

  const compactHeaderClass = '!px-1 !py-1 text-[9px]';
  const compactCellClass = '!px-1 !py-1 text-[10px] leading-tight';

  const columns = useMemo<Column<Product>[]>(() => [
    {
      header: isAr ? 'م' : 'No.',
      key: 'id',
      headerClassName: `${compactHeaderClass} text-center`,
      className: `${compactCellClass} text-center font-bold`,
      render: (_product, index) => index + 1
    },
    {
      header: t('inventory.inventory_image'),
      key: 'image',
      headerClassName: compactHeaderClass,
      className: compactCellClass,
      render: (product) => {
        const image = getProductImageForDisplay(product);
        return (
          <div className="w-10 h-10 rounded-xl neu-inset overflow-hidden border border-gray-200 flex items-center justify-center">
            {image
              ? <img loading="lazy" decoding="async" src={image} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              : <ImageIcon size={16} className="text-gray-300" />}
          </div>
        );
      }
    },
    {
      header: t('inventory.inventory_product_name'),
      key: 'name',
      headerClassName: compactHeaderClass,
      className: compactCellClass,
      render: (product) => (
        <div className="flex items-center gap-2">
          {product.name}
          {product.isNew && (
            <span className="bg-emerald-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm animate-bounce">
              {t('inventory.new')}
            </span>
          )}
        </div>
      )
    },
    { header: t('inventory.inventory_unit'), key: 'unit', headerClassName: compactHeaderClass, className: compactCellClass },
    {
      header: t('inventory.inventory_cost'),
      key: 'cost',
      headerClassName: compactHeaderClass,
      className: compactCellClass,
      render: (product) => `${product.cost} ${settings.currency}`
    },
    {
      header: t('inventory.inventory_tax'),
      key: 'tax',
      headerClassName: compactHeaderClass,
      className: compactCellClass,
      render: (product) => `${product.tax || 0} ${settings.currency}`
    },
    { header: isAr ? 'المورد' : 'Supplier', key: 'supplierName', headerClassName: compactHeaderClass, className: compactCellClass },
    {
      header: t('inventory.inventory_stock'),
      key: 'stock',
      headerClassName: compactHeaderClass,
      className: compactCellClass,
      render: (product) => (
        <span className={`px-2 py-1 rounded-full text-xs font-bold ${product.stock < 10 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
          {product.stock}
        </span>
      )
    },
    {
      header: t('common.actions'),
      key: 'id',
      headerClassName: compactHeaderClass,
      className: `${compactCellClass} text-center`,
      render: (product) => (
        <div className="flex justify-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPreviewProduct(product);
              setShowPreviewModal(true);
            }}
            className="neu-button p-2 rounded-lg text-gray-500"
            title={t('common.preview')}
          >
            <Eye size={18} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setReceiveData({
                itemName: product.name,
                quantity: 0,
                unit: product.unit || '',
                unitPrice: product.cost || 0,
                tax: product.tax || 0,
                supplierName: product.supplierName || ''
              });
              setShowReceiveModal(true);
            }}
            className="neu-button p-2 rounded-lg text-emerald-600"
            title={t('inventory.receive')}
          >
            <ArrowDownToLine size={18} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setWithdrawData({
                itemName: product.name,
                quantity: 0,
                unit: product.unit || ''
              });
              setShowWithdrawModal(true);
            }}
            className="neu-button p-2 rounded-lg text-orange-600"
            title={t('inventory.withdraw')}
          >
            <ArrowUpToLine size={18} />
          </button>
          <button
            onClick={async (e) => {
              e.stopPropagation();
              const updatedProduct = await markProductAsSeen(product);
              openProductEditor(updatedProduct);
            }}
            className="neu-button p-2 rounded-lg text-blue-500"
          >
            <Edit2 size={18} />
          </button>
          {canDelete && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(product.id);
              }}
              className="neu-button p-2 rounded-lg text-red-500"
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      )
    }
  ], [t, settings.currency, isAr, canDelete, markProductAsSeen]);

  const renderItem = useCallback((product: Product, mode: 'standard' | 'compact' | 'list' | 'icon') => {
    const image = getProductImageForDisplay(product);
    if (mode === 'icon') {
      return (
        <div
          className="group relative aspect-square neu-flat rounded-2xl overflow-hidden cursor-pointer"
          onClick={async () => {
            const updatedProduct = await markProductAsSeen(product);
            openProductEditor(updatedProduct);
          }}
        >
          {image
            ? <img loading="lazy" decoding="async" src={image} alt="" className="w-full h-full object-cover transition-transform group-hover:scale-110" referrerPolicy="no-referrer" />
            : <div className="w-full h-full flex items-center justify-center text-gray-300"><ImageIcon size={32} /></div>}
          <div className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setPreviewProduct(product);
                setShowPreviewModal(true);
              }}
              className="p-1.5 bg-white/90 backdrop-blur-sm rounded-lg text-gray-500 shadow-sm hover:scale-110 transition-transform"
            >
              <Eye size={12} />
            </button>
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2 text-center">
            <p className="text-white text-[10px] font-bold truncate">{product.name}</p>
            <p className="text-white/80 text-[8px] font-black">{product.stock} {product.unit}</p>
          </div>
          {product.stock < 10 && <div className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full shadow-sm" />}
        </div>
      );
    }

    if (mode === 'list') {
      return (
        <div
          className="neu-flat p-2 rounded-2xl flex items-center justify-between gap-2"
          style={{ height: '34px' }}
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl neu-inset overflow-hidden border border-gray-200 shrink-0">
              {image
                ? <img loading="lazy" decoding="async" src={image} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                : <div className="w-full h-full flex items-center justify-center text-gray-300"><ImageIcon size={16} /></div>}
            </div>
            <div>
              <h3 className="font-bold text-gray-700 flex items-center gap-2">
                {product.name}
                {product.isNew && <span className="text-[8px] bg-emerald-500 text-white px-1 py-0.5 rounded">{t('inventory.new')}</span>}
              </h3>
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{product.unit || '-'} {product.supplierName ? `| ${product.supplierName}` : ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-8">
            <div className="text-center">
              <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-0.5">{t('inventory.inventory_stock')}</p>
              <p className={`text-[11px] font-black ${product.stock < 10 ? 'text-red-500' : 'text-emerald-500'}`}>{product.stock}</p>
            </div>
            <div className="text-center">
              <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-0.5">{t('inventory.inventory_price')}</p>
              <p className="text-[11px] font-black text-blue-600">{product.price} {settings.currency}</p>
            </div>
            <div className="flex gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewProduct(product);
                  setShowPreviewModal(true);
                }}
                className="neu-button p-2 rounded-lg text-gray-500"
                title={t('common.preview')}
              >
                <Eye size={14} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setReceiveData({
                    itemName: product.name,
                    quantity: 0,
                    unit: product.unit || '',
                    unitPrice: product.cost || 0,
                    tax: product.tax || 0,
                    supplierName: product.supplierName || ''
                  });
                  setShowReceiveModal(true);
                }}
                className="neu-button p-2 rounded-lg text-emerald-600"
                title={t('inventory.receive')}
              >
                <ArrowDownToLine size={14} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setWithdrawData({
                    itemName: product.name,
                    quantity: 0,
                    unit: product.unit || ''
                  });
                  setShowWithdrawModal(true);
                }}
                className="neu-button p-2 rounded-lg text-orange-600"
                title={t('inventory.withdraw')}
              >
                <ArrowUpToLine size={14} />
              </button>
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  const updatedProduct = await markProductAsSeen(product);
                  openProductEditor(updatedProduct);
                }}
                className="neu-button p-2 rounded-lg text-blue-500"
              >
                <Edit2 size={14} />
              </button>
              {canDelete && <button onClick={(e) => { e.stopPropagation(); handleDelete(product.id); }} className="neu-button p-2 rounded-lg text-red-500"><Trash2 size={14} /></button>}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="neu-flat rounded-[32px] p-4 flex flex-col gap-4 group">
        <div className="relative aspect-square rounded-2xl neu-inset overflow-hidden border border-gray-100">
          {image
            ? <img loading="lazy" decoding="async" src={image} alt="" className="w-full h-full object-cover transition-transform group-hover:scale-110" referrerPolicy="no-referrer" />
            : <div className="w-full h-full flex items-center justify-center text-gray-300"><ImageIcon size={32} /></div>}
          <div className="absolute top-2 right-2 flex flex-col gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setPreviewProduct(product);
                setShowPreviewModal(true);
              }}
              className="p-2 bg-white/90 backdrop-blur-sm rounded-xl text-gray-500 shadow-sm hover:scale-110 transition-transform"
              title={t('common.preview')}
            >
              <Eye size={16} />
            </button>
            <button
              onClick={async (e) => {
                e.stopPropagation();
                const updatedProduct = await markProductAsSeen(product);
                openProductEditor(updatedProduct);
              }}
              className="p-2 bg-white/90 backdrop-blur-sm rounded-xl text-blue-500 shadow-sm hover:scale-110 transition-transform"
            >
              <Edit2 size={16} />
            </button>
            {canDelete && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(product.id);
                }}
                className="p-2 bg-white/90 backdrop-blur-sm rounded-xl text-red-500 shadow-sm hover:scale-110 transition-transform"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
          {product.isNew && (
            <div className="absolute top-2 left-2">
              <span className="bg-emerald-500 text-white text-[8px] font-black px-2 py-1 rounded-lg shadow-lg animate-bounce">
                {t('inventory.new')}
              </span>
            </div>
          )}
          <div className="absolute bottom-2 left-2 right-2 flex justify-between items-center px-3 py-2 bg-white/90 backdrop-blur-sm rounded-2xl shadow-sm translate-y-12 group-hover:translate-y-0 transition-transform duration-300">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setReceiveData({
                  itemName: product.name,
                  quantity: 0,
                  unit: product.unit || '',
                  unitPrice: product.cost || 0,
                  tax: product.tax || 0,
                  supplierName: product.supplierName || ''
                });
                setShowReceiveModal(true);
              }}
              className="flex flex-col items-center gap-1 text-emerald-600 hover:scale-110 transition-transform"
            >
              <ArrowDownToLine size={14} />
              <span className="text-[8px] font-black uppercase">{t('inventory.receive')}</span>
            </button>
            <div className="w-[1px] h-6 bg-gray-200" />
            <button
              onClick={(e) => {
                e.stopPropagation();
                setWithdrawData({
                  itemName: product.name,
                  quantity: 0,
                  unit: product.unit || ''
                });
                setShowWithdrawModal(true);
              }}
              className="flex flex-col items-center gap-1 text-orange-600 hover:scale-110 transition-transform"
            >
              <ArrowUpToLine size={14} />
              <span className="text-[8px] font-black uppercase">{t('inventory.withdraw')}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-start">
            <h3 className="font-black text-gray-700 text-sm group-hover:text-blue-600 transition-colors">{product.name}</h3>
            <span className="text-[10px] font-black text-blue-500 bg-blue-50 px-2 py-0.5 rounded-lg">
              {product.price} {settings.currency}
            </span>
          </div>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{product.unit || '-'} {product.supplierName ? `| ${product.supplierName}` : ''}</p>
        </div>

        <div className="pt-3 border-t border-gray-100 flex justify-between items-center">
          <div className="flex flex-col">
            <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{t('inventory.inventory_stock')}</span>
            <span className={`text-xs font-black ${product.stock < 10 ? 'text-red-500' : 'text-emerald-500'}`}>{product.stock}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{t('inventory.inventory_cost')}</span>
            <span className="text-xs font-black text-gray-600">{product.cost} {settings.currency}</span>
          </div>
        </div>
      </div>
    );
  }, [t, settings.currency, canDelete, handleDelete, markProductAsSeen, isAr]);

  const handleReceiveItems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveData.itemName || receiveData.quantity <= 0) return;

    // 1. Update Inventory
    const product = products.find(p => p && p.name && p.name.toLowerCase() === receiveData.itemName.toLowerCase());
    if (product) {
      const oldCost = (product.cost || 0) * (1 + (product.tax || 0) / 100);
      const newCost = (receiveData.unitPrice || product.cost || 0) * (1 + settings.defaultTax / 100);
      let newPrice = product.price;

      if (newCost !== oldCost && oldCost > 0) {
        const margin = product.price / oldCost;
        newPrice = Number((newCost * margin).toFixed(2));
      } else if (product.price === 0 && newCost > 0) {
        newPrice = Number((newCost * 1.2).toFixed(2));
      }

      const updatedProduct = {
        ...product,
        stock: product.stock + receiveData.quantity,
        unit: receiveData.unit || product.unit,
        cost: receiveData.unitPrice || product.cost,
        tax: settings.defaultTax,
        price: newPrice,
        supplierName: receiveData.supplierName || product.supplierName,
        isNew: true
      };
      await saveProduct(updatedProduct, {
        source: 'manual',
        notes: isAr ? 'استلام يدوي' : 'Manual receipt',
        unitCost: receiveData.unitPrice || product.cost,
        supplierName: receiveData.supplierName || product.supplierName
      });
    } else {
      // Create new product if doesn't exist
      const newCost = (receiveData.unitPrice || 0) * (1 + settings.defaultTax / 100);
      const newProduct: Product = {
        id: generateId(),
        name: receiveData.itemName,
        price: Number((newCost * 1.2).toFixed(2)),
        cost: receiveData.unitPrice,
        tax: settings.defaultTax,
        stock: receiveData.quantity,
        unit: receiveData.unit,
        category: 'General',
        supplierName: receiveData.supplierName,
        isNew: true,
      };
      await saveProduct(newProduct, {
        source: 'manual',
        notes: isAr ? 'استلام يدوي لصنف جديد' : 'Manual receipt of a new item',
        unitCost: receiveData.unitPrice,
        supplierName: receiveData.supplierName
      });
    }

    // Register new supplier if it doesn't exist
    if (receiveData.supplierName) {
      const existingSupplier = clients.find(c => c.name.toLowerCase() === receiveData.supplierName.toLowerCase() && c.type === 'supplier');
      if (!existingSupplier) {
        await dbService.saveClient({
          id: generateId(),
          name: receiveData.supplierName,
          type: 'supplier',
          email: '',
          phone: '',
          address: '',
          isNew: true
        });
        emitDataUpdated('clients');
      }
    }

    await refreshProducts();
    await refreshPurchaseRequests();
    await refreshOperationOrders();
    setShowReceiveModal(false);
    setReceiveData({ itemName: '', quantity: 0, unit: 'حبة', unitPrice: 0, tax: settings.defaultTax, supplierName: '' });
    toast.success(t('inventory.inventory_receive_success'));
  };

  const handleWithdrawItems = async (e: React.FormEvent) => {
    e.preventDefault();
    const itemName = withdrawData.itemName.trim();
    const quantity = Number(withdrawData.quantity);
    if (!itemName || !Number.isFinite(quantity) || quantity <= 0) return;

    const product = products.find(p => p && p.name && p.name.trim().toLowerCase() === itemName.toLowerCase());
    if (product) {
      const currentStock = Number(product.stock) || 0;
      if (currentStock < quantity) {
        toast.error(t('inventory.insufficient_stock') || 'Insufficient stock');
        return;
      }
      const updatedProduct = {
        ...product,
        stock: currentStock - quantity,
        isNew: true
      };
      try {
        await dbService.saveProduct(updatedProduct, {
          source: 'manual',
          notes: isAr ? 'سحب يدوي' : 'Manual withdrawal'
        });
        await refreshProducts();
        emitDataUpdated('products', updatedProduct);
        setShowWithdrawModal(false);
        setWithdrawData({ itemName: '', quantity: 0, unit: 'حبة' });
        toast.success(t('inventory.withdraw_success'));
      } catch (error) {
        console.error('Failed to withdraw inventory item:', error);
        toast.error(isAr ? 'تعذر حفظ عملية السحب. لم يتم تأكيدها.' : 'Could not save the withdrawal. It was not confirmed.');
      }
    } else {
      toast.error(t('inventory.product_not_found') || 'Product not found');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct?.name) return;

    const isNew = !editingProduct.id;
    const productToSave: Product = {
      id: editingProduct.id || generateId(),
      name: editingProduct.name!,
      price: Number(editingProduct.price || 0),
      cost: Number(editingProduct.cost || 0),
      stock: Number(editingProduct.stock || 0),
      tax: settings.defaultTax,
      category: editingProduct.category || 'General',
      barcode: editingProduct.barcode || '',
      image: editingProductImages[0],
      images: editingProductImages,
      unit: editingProduct.unit || '',
      supplierName: editingProduct.supplierName || '',
      isNew: isNew || !!editingProduct.isNew
    };

    await saveProduct(productToSave);
    setShowModal(false);
    setEditingProduct(null);
    productEditorSessionRef.current += 1;
    toast.success(t('inventory.inventory_save_success'));
  };

  return (
    <div className="space-y-8" dir={isAr ? 'rtl' : 'ltr'}>
      <AnimatePresence mode="wait">
        {activeInventoryTab === 'prices' ? (
          <motion.div
            key="prices"
            initial={{ opacity: 0, x: isAr ? -20 : 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: isAr ? 20 : -20 }}
          >
            <PriceUpdateTab
              ref={priceTabRef}
              searchTerm={priceSearchTerm}
              viewMode={priceViewMode}
            />
          </motion.div>
        ) : activeInventoryTab === 'movements' ? (
          <motion.div
            key="movements"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>{isAr ? 'المواد المستلمة' : 'Materials received'}</span>
                  <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><ArrowDownToLine size={16} /></span>
                </div>
                <p className="mt-3 text-2xl font-black tabular-nums text-emerald-600">{movementSummary.receivedQuantity.toLocaleString()}</p>
                <p className="mt-1 text-[11px] font-semibold text-slate-400">{movementSummary.receivedValue.toLocaleString()} {settings.currency}</p>
              </div>
              <div className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>{isAr ? 'المواد المصروفة / المسحوبة' : 'Materials issued / withdrawn'}</span>
                  <span className="rounded-lg bg-orange-50 p-2 text-orange-600"><ArrowUpToLine size={16} /></span>
                </div>
                <p className="mt-3 text-2xl font-black tabular-nums text-orange-600">{movementSummary.issuedQuantity.toLocaleString()}</p>
                <p className="mt-1 text-[11px] font-semibold text-slate-400">{movementSummary.issuedValue.toLocaleString()} {settings.currency}</p>
              </div>
              <div className="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>{isAr ? 'تسويات المخزون' : 'Stock adjustments'}</span>
                  <span className="rounded-lg bg-violet-50 p-2 text-violet-600"><RefreshCw size={16} /></span>
                </div>
                <p className="mt-3 text-2xl font-black tabular-nums text-violet-600">{movementSummary.adjustments.toLocaleString()}</p>
                <p className="mt-1 text-[11px] font-semibold text-slate-400">{isAr ? 'حركة' : 'movements'}</p>
              </div>
              <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>{isAr ? 'عدد الحركات في الفترة' : 'Movements in period'}</span>
                  <span className="rounded-lg bg-blue-50 p-2 text-blue-600"><History size={16} /></span>
                </div>
                <p className="mt-3 text-2xl font-black tabular-nums text-blue-600">{filteredMovements.length.toLocaleString()}</p>
                <p className="mt-1 text-[11px] font-semibold text-slate-400">
                  {movementDateRange.from || movementDateRange.to
                    ? `${movementDateRange.from || '…'} — ${movementDateRange.to || '…'}`
                    : (isAr ? 'كل الفترات' : 'All dates')}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>{isAr ? 'القيمة الإجمالية لحركة المخزون' : 'Total inventory movement value'}</span>
                  <span className="rounded-lg bg-amber-50 p-2 text-amber-600"><PackagePlus size={16} /></span>
                </div>
                <p className="mt-3 text-2xl font-black tabular-nums text-amber-600">{movementSummary.totalValue.toLocaleString()} {settings.currency}</p>
                <p className="mt-1 text-[11px] font-semibold text-slate-400">{isAr ? 'إجمالي قيم الأصناف حسب الفلاتر' : 'Item values matching filters'}</p>
              </div>
            </div>

            <div id="inventory-movements-table" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <div>
                  <h2 className="text-sm font-black text-slate-800">{isAr ? 'سجل حركة الأصناف' : 'Item movement ledger'}</h2>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">
                    {isAr ? 'تتضمن الحركات المسجلة من تاريخ تفعيل السجل' : 'Includes movements recorded since the ledger was enabled'}
                  </p>
                </div>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-black text-slate-600">{filteredMovements.length}</span>
              </div>
              {filteredMovements.length ? (
                <div className="max-h-[65vh] overflow-auto">
                  <table className="min-w-[1500px] w-full border-collapse text-right text-xs" dir={isAr ? 'rtl' : 'ltr'}>
                    <thead className="sticky top-0 z-10 bg-slate-800 text-white">
                      <tr>
                        {[
                          isAr ? 'التاريخ والوقت' : 'Date & time',
                          isAr ? 'نوع الحركة / المصدر' : 'Movement / source',
                          isAr ? 'بيانات الصنف' : 'Item details',
                          isAr ? 'الكمية' : 'Quantity',
                          isAr ? 'سعر الوحدة' : 'Unit cost',
                          isAr ? 'القيمة الإجمالية' : 'Total value',
                          isAr ? 'الرصيد قبل / بعد' : 'Stock before / after',
                          isAr ? 'المورد' : 'Supplier',
                          isAr ? 'المرجع والملاحظات' : 'Reference & notes',
                          isAr ? 'المستخدم' : 'User'
                        ].map(heading => <th key={heading} className="whitespace-nowrap px-4 py-3 text-[10px] font-black">{heading}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMovements.map(movement => {
                        const isReceipt = movement.direction === 'in';
                        const movementLabel = movement.source === 'adjustment'
                          ? (isAr ? 'تسوية مخزون' : 'Stock adjustment')
                          : isReceipt ? (isAr ? 'استلام' : 'Receipt') : (isAr ? 'صرف / سحب' : 'Issue / withdrawal');
                        const sourceLabel = movement.source === 'manual'
                          ? (isAr ? 'يدوي' : 'Manual')
                          : movement.source === 'purchase' ? (isAr ? 'مشتريات' : 'Purchase')
                            : movement.source === 'order' ? (isAr ? 'أمر تشغيل' : 'Operation order')
                              : (isAr ? 'تسوية' : 'Adjustment');
                        return (
                          <tr key={movement.id} className="hover:bg-blue-50/50">
                            <td className="whitespace-nowrap px-4 py-3 text-slate-600">{new Date(movement.date).toLocaleString(isAr ? 'ar-EG' : 'en-US')}</td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-black ${movement.source === 'adjustment' ? 'bg-violet-50 text-violet-700' : isReceipt ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-700'}`}>{movementLabel}</span>
                              <div className="mt-1 text-[10px] font-semibold text-slate-400">{sourceLabel}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-black text-slate-800">{movement.productName}</div>
                              <div className="mt-1 text-[10px] text-slate-400">
                                {[movement.product.barcode, movement.product.category, movement.unit].filter(Boolean).join(' · ') || '-'}
                              </div>
                            </td>
                            <td className={`whitespace-nowrap px-4 py-3 font-black tabular-nums ${isReceipt ? 'text-emerald-600' : 'text-orange-600'}`}>
                              {isReceipt ? '+' : '-'}{movement.quantity.toLocaleString()} {movement.unit}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{movement.unitCost.toLocaleString()} {settings.currency}</td>
                            <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums text-slate-700">{movement.totalCost.toLocaleString()} {settings.currency}</td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{movement.stockBefore.toLocaleString()} <span className="text-slate-300">→</span> {movement.stockAfter.toLocaleString()}</td>
                            <td className="px-4 py-3 text-slate-600">{movement.supplierName || '-'}</td>
                            <td className="max-w-64 px-4 py-3">
                              <div className="truncate font-semibold text-slate-700">{movement.reference || '-'}</div>
                              {movement.notes && <div className="mt-1 truncate text-[10px] text-slate-400">{movement.notes}</div>}
                            </td>
                            <td className="px-4 py-3 text-slate-500">{movement.createdBy || '-'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <div className="rounded-2xl bg-slate-50 p-4 text-slate-400"><History size={26} /></div>
                  <p className="mt-4 text-sm font-black text-slate-700">{isAr ? 'لا توجد حركات مطابقة' : 'No matching movements'}</p>
                  <p className="mt-1 max-w-lg text-xs leading-6 text-slate-400">
                    {isAr ? 'سجلات الحركة تبدأ من تاريخ تفعيلها. استخدم الاستلام أو السحب أو عمليات المشتريات وأوامر التشغيل لتسجيل الحركات القادمة.' : 'The movement ledger starts from today. Use receiving, withdrawal, purchasing, or operation-order workflows to record future movements.'}
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <GenericListContent
            id="inventory-table"
            storageKey="inventory"
            resetKey={stockFilter}
            data={filteredProducts}
            viewMode={viewMode}
            columns={columns}
            renderItem={renderItem}
            isAr={isAr}
            tableHeaderVariant="blue"
            preserveDataOrder
            tableContainerClassName="inventory-stock-list col-span-full overflow-x-auto"
            keyExtractor={(p) => p.id}
            onRowClick={async (product) => {
              await markProductAsSeen(product);
              setPreviewProduct(product);
              setShowPreviewModal(true);
            }}
            containerClassName={
              viewMode === 'standard' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6' :
              viewMode === 'compact' ? 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-6' :
              viewMode === 'icon' ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4' :
              'grid-cols-1 space-y-4'
            }
          />
        )}
      </AnimatePresence>

      {showModal && (
        <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto pt-10">
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: -20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="neu-flat w-full max-w-4xl rounded-3xl p-8 bg-white mb-10"
          >
            <h2 className="text-2xl font-bold text-gray-700 mb-6">
              {editingProduct?.id ? t('inventory.editProduct') : t('inventory.addNewProduct')}
            </h2>
            <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-3 gap-6" dir={isAr ? 'rtl' : 'ltr'}>
              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.productName')}</label>
                <input
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold"
                  value={editingProduct?.name ?? ''}
                  onChange={e => setEditingProduct({...editingProduct, name: e.target.value})}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.quantity')}</label>
                <input
                  type="number"
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold"
                  value={editingProduct?.stock ?? ''}
                  onChange={e => setEditingProduct({...editingProduct, stock: Number(e.target.value)})}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.unit')}</label>
                <input
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold"
                  value={editingProduct?.unit ?? ''}
                  onChange={e => setEditingProduct({...editingProduct, unit: e.target.value})}
                  placeholder={t('inventory.inventory_unit_placeholder')}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.unitPrice')}</label>
                <input
                  type="number"
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold"
                  value={editingProduct?.cost ?? ''}
                  onChange={e => {
                    const newCost = Number(e.target.value);
                    const currentTax = settings.defaultTax;
                    const oldTotalCost = (editingProduct?.cost || 0) * (1 + currentTax / 100);
                    const newTotalCost = newCost * (1 + currentTax / 100);
                    let newPrice = editingProduct?.price || 0;

                    if (oldTotalCost > 0 && newPrice > 0) {
                      const margin = newPrice / oldTotalCost;
                      newPrice = Number((newTotalCost * margin).toFixed(2));
                    } else if (newPrice === 0 && newTotalCost > 0) {
                      newPrice = Number((newTotalCost * 1.2).toFixed(2));
                    }

                    setEditingProduct({...editingProduct, cost: newCost, price: newPrice});
                  }}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.inventory_tax')}</label>
                <input
                  type="number"
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-400 bg-gray-100/50 cursor-not-allowed"
                  value={settings.defaultTax}
                  readOnly
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.total')}</label>
                <div className="w-full p-3 neu-inset rounded-xl bg-gray-50 font-black text-blue-600">
                  {((editingProduct?.cost || 0) * (1 + settings.defaultTax / 100)) * (editingProduct?.stock || 0)} {settings.currency}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.sale_price')}</label>
                <input
                  type="number"
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold"
                  value={editingProduct?.price ?? ''}
                  onChange={e => setEditingProduct({...editingProduct, price: Number(e.target.value)})}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.category')}</label>
                <input
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold"
                  value={editingProduct?.category ?? ''}
                  onChange={e => setEditingProduct({...editingProduct, category: e.target.value})}
                />
              </div>

              <div className="space-y-3 md:col-span-3">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'صور الصنف' : 'Item Images'}</label>
                <div className="flex flex-col md:flex-row gap-4 items-start">
                  <div className="w-32 h-32 shrink-0 rounded-3xl overflow-hidden border border-gray-200 bg-gray-50 flex items-center justify-center">
                    {editingProductImages[0] ? (
                      <img
                        loading="lazy"
                        decoding="async"
                        src={editingProductImages[0]}
                        alt={editingProduct?.name || (isAr ? 'صورة الصنف' : 'Item image')}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <ImageIcon size={28} className="text-gray-300" />
                    )}
                  </div>
                  <div className="flex-1 space-y-3">
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImageUpload}
                      className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                    <p className="text-[11px] text-gray-400">
                      {isAr
                        ? 'يمكنك اختيار عدة صور من جهازك دفعة واحدة. اضغط على صورة لتعيينها كصورة رئيسية.'
                        : 'Select multiple images from your device at once. Click an image to make it the primary image.'}
                    </p>
                    {editingProductImages.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {editingProductImages.map((image, index) => (
                          <div
                            key={`${index}-${image.slice(0, 40)}`}
                            className={`relative w-20 h-20 rounded-xl overflow-hidden border-2 ${index === 0 ? 'border-blue-500' : 'border-gray-200'}`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryProductImage(index)}
                              className="w-full h-full"
                              title={index === 0
                                ? (isAr ? 'الصورة الرئيسية' : 'Primary image')
                                : (isAr ? 'تعيين كصورة رئيسية' : 'Set as primary image')}
                            >
                              <img src={image} alt="" className="w-full h-full object-cover" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveProductImage(index)}
                              className="absolute top-1 right-1 p-1 rounded-full bg-white/90 text-red-600 shadow"
                              title={isAr ? 'حذف الصورة' : 'Remove image'}
                              aria-label={isAr ? 'حذف الصورة' : 'Remove image'}
                            >
                              <X size={12} />
                            </button>
                            {index === 0 && (
                              <span className="absolute bottom-0 inset-x-0 bg-blue-600/90 text-white text-[9px] text-center font-bold">
                                {isAr ? 'رئيسية' : 'Primary'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2 relative">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'اسم المورد' : 'Supplier Name'}</label>
                <input
                  type="text"
                  className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold"
                  placeholder={isAr ? 'ابحث عن مورد...' : 'Search for supplier...'}
                  value={editingProduct?.supplierName ?? ''}
                  onChange={e => setEditingProduct({...editingProduct, supplierName: e.target.value})}
                />
                {editingProduct?.supplierName && clients.filter(c => c.type === 'supplier' && c.name.toLowerCase().includes(editingProduct.supplierName!.toLowerCase()) && c.name.toLowerCase() !== editingProduct.supplierName!.toLowerCase()).length > 0 && (
                  <div className="absolute z-50 w-full mt-2 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden max-h-48 overflow-y-auto">
                    {clients
                      .filter(c => c.type === 'supplier' && c.name.toLowerCase().includes(editingProduct.supplierName!.toLowerCase()) && c.name.toLowerCase() !== editingProduct.supplierName!.toLowerCase())
                      .map(s => (
                        <button
                          key={s.id}
                          type="button"
                          className="w-full p-4 text-right hover:bg-gray-50 font-bold text-gray-700 border-b border-gray-50 last:border-none transition-colors"
                          onClick={() => setEditingProduct({ ...editingProduct, supplierName: s.name })}
                        >
                          {s.name}
                        </button>
                      ))
                    }
                  </div>
                )}
              </div>

              <div className="md:col-span-3 flex gap-4 mt-6">
                <button
                  type="submit"
                  className="flex-1 p-4 neu-button rounded-xl text-blue-600 font-bold"
                >
                  {t('common.save')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    productEditorSessionRef.current += 1;
                    setShowModal(false);
                    setEditingProduct(null);
                  }}
                  className="flex-1 p-4 neu-button rounded-xl text-gray-500 font-bold"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {showReceiveModal && (
        <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto pt-10">
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: -20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="neu-flat w-full max-w-2xl rounded-3xl p-8 bg-white mb-10"
          >
            <h2 className="text-2xl font-bold text-gray-700 mb-6 flex items-center gap-3">
              <ArrowDownToLine className="text-emerald-500" />
              {t('inventory.inventory_receive_items')}
            </h2>
            <form onSubmit={handleReceiveItems} className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2 relative md:col-span-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.productName')}</label>
                <input
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  value={receiveData.itemName || ''}
                  onChange={e => setReceiveData({...receiveData, itemName: e.target.value})}
                  placeholder={t('inventory.searchPlaceholder')}
                  required
                />
                {receiveData.itemName && filteredSuggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 neu-flat rounded-2xl overflow-hidden z-10 bg-white">
                    {filteredSuggestions.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setReceiveData({
                          ...receiveData,
                          itemName: p.name,
                          unit: p.unit || '',
                          unitPrice: p.cost || 0,
                          tax: p.tax || 0
                        })}
                        className="w-full p-3 text-right hover:bg-emerald-50 font-bold text-gray-600 border-b border-gray-50 last:border-none"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.inventory_received_quantity')}</label>
                <input
                  type="number"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-black text-blue-600 text-xl text-center"
                  value={receiveData.quantity || ''}
                  onChange={e => setReceiveData({...receiveData, quantity: Number(e.target.value)})}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.unit')}</label>
                <input
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  value={receiveData.unit || ''}
                  onChange={e => setReceiveData({...receiveData, unit: e.target.value})}
                  placeholder={t('inventory.inventory_unit_placeholder')}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.unitPrice')}</label>
                <input
                  type="number"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  value={receiveData.unitPrice || ''}
                  onChange={e => setReceiveData({...receiveData, unitPrice: Number(e.target.value)})}
                />
              </div>

              <div className="space-y-2 relative">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'اسم المورد (اختياري)' : 'Supplier Name (Optional)'}</label>
                <input
                  type="text"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  placeholder={isAr ? 'ابحث عن مورد...' : 'Search for supplier...'}
                  value={receiveData.supplierName || ''}
                  onChange={e => setReceiveData({...receiveData, supplierName: e.target.value})}
                />
                {receiveData.supplierName && clients.filter(c => c.type === 'supplier' && c.name.toLowerCase().includes(receiveData.supplierName.toLowerCase()) && c.name.toLowerCase() !== receiveData.supplierName.toLowerCase()).length > 0 && (
                  <div className="absolute z-50 w-full mt-2 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden max-h-48 overflow-y-auto">
                    {clients
                      .filter(c => c.type === 'supplier' && c.name.toLowerCase().includes(receiveData.supplierName.toLowerCase()) && c.name.toLowerCase() !== receiveData.supplierName.toLowerCase())
                      .map(s => (
                        <button
                          key={s.id}
                          type="button"
                          className="w-full p-4 text-right hover:bg-gray-50 font-bold text-gray-700 border-b border-gray-50 last:border-none transition-colors"
                          onClick={() => setReceiveData({ ...receiveData, supplierName: s.name })}
                        >
                          {s.name}
                        </button>
                      ))
                    }
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.inventory_tax')}</label>
                <input
                  type="number"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-400 bg-gray-100/50 cursor-not-allowed"
                  value={settings.defaultTax}
                  readOnly
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.total')}</label>
                <div className="w-full p-4 neu-inset rounded-2xl bg-gray-50 font-black text-blue-600 text-center text-xl">
                  {((receiveData.unitPrice || 0) * (receiveData.quantity || 0) * (1 + (receiveData.tax || 0) / 100)).toFixed(2)} {settings.currency}
                </div>
              </div>

              <div className="flex gap-4 pt-4 md:col-span-2">
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-emerald-600 font-black text-lg">
                  {t('inventory.confirmReceipt')}
                </button>
                <button type="button" onClick={() => setShowReceiveModal(false)} className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-bold">
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {showWithdrawModal && (
        <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto pt-10">
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: -20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="neu-flat w-full max-w-2xl rounded-3xl p-8 bg-white mb-10"
          >
            <h2 className="text-2xl font-bold text-gray-700 mb-6 flex items-center gap-3">
              <ArrowUpToLine className="text-orange-500" />
              {t('inventory.withdraw_items')}
            </h2>
            <form onSubmit={handleWithdrawItems} className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2 relative md:col-span-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.productName')}</label>
                <input
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  value={withdrawData.itemName || ''}
                  onChange={e => setWithdrawData({...withdrawData, itemName: e.target.value})}
                  placeholder={t('inventory.searchPlaceholder')}
                  required
                />
                {withdrawData.itemName && filteredWithdrawSuggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 neu-flat rounded-2xl overflow-hidden z-10 bg-white">
                    {filteredWithdrawSuggestions.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setWithdrawData({
                          ...withdrawData,
                          itemName: p.name,
                          unit: p.unit || ''
                        })}
                        className="w-full p-3 text-right hover:bg-orange-50 font-bold text-gray-600 border-b border-gray-50 last:border-none"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.quantity')}</label>
                <input
                  type="number"
                  step="any"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-black text-orange-600 text-xl text-center"
                  value={withdrawData.quantity || ''}
                  onChange={e => setWithdrawData({...withdrawData, quantity: Number(e.target.value)})}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{t('inventory.unit')}</label>
                <input
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  value={withdrawData.unit || ''}
                  readOnly
                  placeholder={t('inventory.inventory_unit_placeholder')}
                />
              </div>

              <div className="flex gap-4 pt-4 md:col-span-2">
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-orange-600 font-black text-lg">
                  {t('inventory.confirmWithdraw')}
                </button>
                <button type="button" onClick={() => setShowWithdrawModal(false)} className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-bold">
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {showPreviewModal && previewProduct && (
        <Portal>
          <div
            className="fixed inset-0 z-[2147483647] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 backdrop-blur-sm md:p-6"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowPreviewModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              onClick={event => event.stopPropagation()}
              className="relative max-h-[calc(100vh-1.5rem)] w-full max-w-6xl overflow-y-auto rounded-3xl bg-white shadow-2xl md:max-h-[calc(100vh-3rem)]"
            >
              <div className="w-full p-4 md:p-8 relative">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="absolute top-4 right-4 p-2 neu-button rounded-full text-gray-500 z-10 hover:text-red-500 transition-colors md:top-6 md:right-6"
                  title={isAr ? 'إغلاق التفاصيل' : 'Close details'}
                  aria-label={isAr ? 'إغلاق التفاصيل' : 'Close details'}
                >
                  <X size={20} />
                </button>

            <div className="max-w-6xl mx-auto">
              <div className="flex flex-col md:flex-row gap-8 md:gap-16 items-start">
                {/* Image Section - Smaller and Sticky-ish */}
                <div className="w-full md:w-[380px] shrink-0">
                  <div className="aspect-square rounded-[40px] neu-inset overflow-hidden border border-gray-100 bg-gray-50">
                    {previewProductImage ? (
                      <img loading="lazy" decoding="async"
                        src={previewProductImage}
                        alt={previewProduct.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-300">
                        <ImageIcon size={80} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Info Section - Organized and Consistent */}
                <div className="flex-1 space-y-10">
                  {/* Header Info */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="px-4 py-1.5 rounded-full bg-blue-50 text-blue-600 text-[11px] font-black uppercase tracking-widest border border-blue-100/50">
                        {previewProduct.category || (isAr ? 'عام' : 'General')}
                      </span>
                      {previewProduct.barcode && (
                        <span className="px-4 py-1.5 rounded-full bg-gray-50 text-gray-500 text-[11px] font-black uppercase tracking-widest border border-gray-100">
                          {previewProduct.barcode}
                        </span>
                      )}
                    </div>
                    <h2 className="text-4xl md:text-5xl font-black text-gray-800 leading-tight tracking-tight">
                      {previewProduct.name}
                    </h2>
                  </div>

                  {/* Stats Grid - Consistent Sizing */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Stock Card */}
                    <div className="neu-inset p-6 rounded-[32px] bg-white/50">
                      <div className="text-[10px] text-gray-400 font-black uppercase mb-3 tracking-widest flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {t('inventory.inventory_stock')}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <p className={`text-4xl font-black ${previewProduct.stock < (previewProduct.minQuantity || 20) ? 'text-red-500' : 'text-emerald-600'}`}>
                          {previewProduct.stock}
                        </p>
                        <span className="text-sm text-gray-400 font-bold">{previewProduct.unit}</span>
                      </div>
                    </div>

                    {/* Price Card */}
                    <div className="neu-inset p-6 rounded-[32px] bg-white/50">
                      <div className="text-[10px] text-gray-400 font-black uppercase mb-3 tracking-widest flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        {t('inventory.sale_price')}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-4xl font-black text-blue-600">
                          {previewProduct.price}
                        </p>
                        <span className="text-sm text-gray-400 font-bold">{settings.currency}</span>
                      </div>
                    </div>

                    {/* Cost Card */}
                    <div className="neu-inset p-6 rounded-[32px] bg-white/50">
                      <div className="text-[10px] text-gray-400 font-black uppercase mb-3 tracking-widest flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        {t('inventory.inventory_cost')}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-3xl font-black text-gray-700">
                          {previewProduct.cost}
                        </p>
                        <span className="text-sm text-gray-400 font-bold">{settings.currency}</span>
                      </div>
                    </div>

                    {/* Tax Card */}
                    <div className="neu-inset p-6 rounded-[32px] bg-white/50">
                      <div className="text-[10px] text-gray-400 font-black uppercase mb-3 tracking-widest flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                        {t('inventory.inventory_tax')}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-3xl font-black text-gray-700">
                          {previewProduct.tax || 0}
                        </p>
                        <span className="text-sm text-gray-400 font-bold">{settings.currency}</span>
                      </div>
                    </div>

                    {/* Min Quantity Card */}
                    <div className="neu-inset p-6 rounded-[32px] bg-white/50">
                      <div className="text-[10px] text-gray-400 font-black uppercase mb-3 tracking-widest flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        {isAr ? 'الحد الأدنى' : 'Min Quantity'}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-3xl font-black text-gray-700">
                          {previewProduct.minQuantity || 0}
                        </p>
                        <span className="text-sm text-gray-400 font-bold">{previewProduct.unit}</span>
                      </div>
                    </div>
                  </div>

                  {/* Description Section */}
                  {previewProduct.description && (
                    <div className="neu-inset p-8 rounded-[32px] bg-gray-50/30">
                      <p className="text-[10px] text-gray-400 font-black uppercase mb-4 tracking-widest">
                        {isAr ? 'الوصف' : 'Description'}
                      </p>
                      <p className="text-gray-600 font-medium leading-relaxed text-lg">
                        {previewProduct.description}
                      </p>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row gap-4 pt-4">
                    <button
                      onClick={async () => {
                        const updatedProduct = await markProductAsSeen(previewProduct);
                        setShowPreviewModal(false);
                        openProductEditor(updatedProduct);
                      }}
                      className="flex-1 p-6 neu-button rounded-[24px] text-blue-600 font-black text-xl flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98] transition-all"
                    >
                      <Edit2 size={24} />
                      {t('common.edit')}
                    </button>
                    <button
                      onClick={() => setShowPreviewModal(false)}
                      className="px-10 p-6 neu-button rounded-[24px] text-gray-400 font-black text-xl hover:text-gray-600 transition-all"
                    >
                      {t('common.close')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
              </div>
            </motion.div>
          </div>
        </Portal>
      )}
    </div>
  );
};

export default Inventory;
