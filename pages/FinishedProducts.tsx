
import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { createPortal } from 'react-dom';
import { useApp, useAppData } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { soundService } from '../soundService';
import { 
  Plus, 
  Edit2, 
  Trash2, 
  Package, 
  Search, 
  List, 
  FileText,
  Settings,
  Clock,
  Layers,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Info,
  XCircle,
  DollarSign,
  Cpu,
  Eye,
  ImagePlus,
  Upload
} from 'lucide-react';
// removed deprecated xlsx import — using reportingService (exceljs) instead
import { FinishedProduct, OperationOrder, Section } from '../types';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { reportingService } from '../services/reportingService';
import { pdfService } from '../services/pdfService';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { NumberedSpecsInput } from '../components/orders/OrderInputs';
import { useTableToolbar, TableColumnOption } from '../components/common/TableToolbar';
import { normalizeFinishedProductName } from '../src/lib/finishedProducts';
import { compressImageToDataUrl } from '../utils/imageCompression';

const ProductImagePlaceholder: React.FC<{ isAr: boolean; className?: string }> = ({ isAr, className = '' }) => (
  <div
    role="img"
    aria-label={isAr ? 'لا توجد صورة للمنتج' : 'No product image'}
    className={`flex items-center justify-center bg-[var(--bg)] text-blue-500 ${className}`}
  >
    <CircleHelp size={30} strokeWidth={1.8} />
  </div>
);

const collectProductImages = (product: Pick<FinishedProduct, 'name' | 'image' | 'images'>, products: FinishedProduct[], orders: OperationOrder[]) => {
  const normalizedName = normalizeFinishedProductName(product.name);
  const productImages = [
    ...(product.images || []),
    product.image || '',
    ...products
      .filter(candidate => normalizeFinishedProductName(candidate.name) === normalizedName)
      .flatMap(candidate => [...(candidate.images || []), candidate.image || ''])
  ];
  const orderImages = orders.flatMap(order => (order.items || [])
    .filter(item => item.autoAddToProducts !== false && normalizeFinishedProductName(item.itemName) === normalizedName)
    .flatMap(item => [item.image || '', ...(item.images || [])]));

  return Array.from(new Set([...productImages, ...orderImages]
    .filter((image): image is string => typeof image === 'string' && image.trim().length > 0)
    .map(image => image.trim())));
};

const getElapsedCalendarDays = (value?: string) => {
  if (!value) return null;

  const isoDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  let entryDate: Date;
  if (isoDate) {
    entryDate = new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
  } else {
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) return null;
    const parsedDate = new Date(timestamp);
    entryDate = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate());
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.floor((today.getTime() - entryDate.getTime()) / 86400000);
};

const FinishedProducts: React.FC = () => {
  const { refreshFinishedProducts, settings, machines, user, confirm, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, emitNewFinishedProduct, emitDataUpdated, saveFinishedProduct, setActiveTab, setOrderToEditId } = useApp();
  const { finishedProducts, operationOrders, sections, products: rawMaterials, materialPrices, employees, clients, salesReps } = useAppData();
  const { t } = useTranslation();

  const [viewMode, setViewMode] = useState<'standard' | 'compact' | 'list' | 'table' | 'icon'>('table');
  const [activeSubTab, setActiveSubTab] = useState<'list' | 'new' | 'preview'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [priceFilterOpen, setPriceFilterOpen] = useState(false);
  const [priceFilterPosition, setPriceFilterPosition] = useState<{ top: number; left: number } | null>(null);
  const [priceFilterMode, setPriceFilterMode] = useState<'exact' | 'range'>('exact');
  const [exactPrice, setExactPrice] = useState('');
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [productListResetVersion, setProductListResetVersion] = useState(0);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<FinishedProduct> | null>(null);
  const [previewProduct, setPreviewProduct] = useState<FinishedProduct | null>(null);
  const [storedOperationOrders, setStoredOperationOrders] = useState<OperationOrder[]>([]);
  const [showCostSummary, setShowCostSummary] = useState(false);
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const [showImageUrlInput, setShowImageUrlInput] = useState(false);
  const [isProductNameFocused, setIsProductNameFocused] = useState(false);
  const [activeProductNameSuggestion, setActiveProductNameSuggestion] = useState(0);
  const [galleryProductId, setGalleryProductId] = useState<string | null>(null);
  const [galleryClientName, setGalleryClientName] = useState('');
  const [galleryImageIndex, setGalleryImageIndex] = useState(0);
  const [galleryImagesOverride, setGalleryImagesOverride] = useState<string[] | null>(null);
  const [galleryImageZoom, setGalleryImageZoom] = useState(1);
  const [galleryImagePan, setGalleryImagePan] = useState({ x: 0, y: 0 });
  const [galleryImageIsDragging, setGalleryImageIsDragging] = useState(false);
  const galleryImageDrag = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const productTableRef = useRef<HTMLDivElement>(null);
  const productImageInputRef = useRef<HTMLInputElement>(null);
  const productNameInputRef = useRef<HTMLInputElement>(null);
  const priceFilterButtonRef = useRef<HTMLButtonElement>(null);
  
  const [focusedMaterialIdx, setFocusedMaterialIdx] = useState<number | null>(null);
  
  const isAr = settings.language === 'ar';
  useEffect(() => {
    let active = true;
    dbService.getOperationOrders()
      .then(orders => {
        if (active) setStoredOperationOrders(orders);
      })
      .catch(error => console.warn('Could not load work-order images for finished products:', error));

    return () => { active = false; };
  }, []);

  const productOperationOrders = useMemo(() => {
    const ordersById = new Map<string, OperationOrder>(storedOperationOrders.map(order => [order.id, order]));

    operationOrders.forEach(currentOrder => {
      const storedOrder = ordersById.get(currentOrder.id);
      if (!storedOrder) {
        ordersById.set(currentOrder.id, currentOrder);
        return;
      }

      const storedItems = new Map((storedOrder.items || []).map((item, index) => [item.id || String(index), item]));
      const items = (currentOrder.items || []).map((item, index) => {
        const storedItem = storedItems.get(item.id || String(index));
        if (!storedItem) return item;
        return {
          ...storedItem,
          ...item,
          image: item.image !== undefined ? item.image : storedItem.image,
          images: item.images !== undefined ? item.images : storedItem.images,
        };
      });

      ordersById.set(currentOrder.id, { ...storedOrder, ...currentOrder, items });
    });

    return Array.from(ordersById.values());
  }, [storedOperationOrders, operationOrders]);

  const isPriceFilterActive = priceFilterMode === 'exact'
    ? exactPrice.trim() !== ''
    : minimumPrice.trim() !== '' || maximumPrice.trim() !== '';

  const togglePriceFilter = () => {
    if (priceFilterOpen) {
      setPriceFilterOpen(false);
      return;
    }
    const buttonRect = priceFilterButtonRef.current?.getBoundingClientRect();
    if (!buttonRect) return;
    const menuWidth = Math.min(256, window.innerWidth - 16);
    const preferredLeft = isAr ? buttonRect.right - menuWidth : buttonRect.left;
    setPriceFilterPosition({
      top: buttonRect.bottom + 8,
      left: Math.max(8, Math.min(preferredLeft, window.innerWidth - menuWidth - 8))
    });
    setPriceFilterOpen(true);
  };

  useEffect(() => {
    if (!priceFilterOpen) return;
    const closeOnViewportChange = () => setPriceFilterOpen(false);
    window.addEventListener('resize', closeOnViewportChange);
    window.addEventListener('scroll', closeOnViewportChange, true);
    return () => {
      window.removeEventListener('resize', closeOnViewportChange);
      window.removeEventListener('scroll', closeOnViewportChange, true);
    };
  }, [priceFilterOpen]);

  useEffect(() => {
    if (!expandedProductId) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const expandedRows = productTableRef.current?.querySelectorAll<HTMLTableRowElement>('[data-expanded-product-group]') || [];
      const clickedInsideExpandedGroup = Array.from(expandedRows).some(row => row.contains(target));
      if (!clickedInsideExpandedGroup) {
        setExpandedProductId(null);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [expandedProductId]);

  const createBlankMachineEntry = () => ({ id: generateId(), machineId: '', hours: 0 });
  const createBlankRawMaterial = () => ({ id: generateId(), itemName: '', quantity: 0, unit: 'حبة', pricePerUnit: 0, isPercentage: false });
  const createBlankSection = () => ({ id: generateId(), sectionName: '', minutes: 0, workersCount: 1, machinesCount: 1, machines: [createBlankMachineEntry()] });

  const normalizeEditingProduct = (product: Partial<FinishedProduct>) => ({
    ...product,
    rawMaterials: (product.rawMaterials || []).map(rm => ({ id: rm.id || generateId(), unit: rm.unit || 'حبة', isPercentage: rm.isPercentage || false, pricePerUnit: rm.pricePerUnit || 0, quantity: rm.quantity || 0, itemName: rm.itemName || '' })),
    sections: (product.sections || []).map(sec => ({
      id: sec.id || generateId(),
      sectionName: sec.sectionName || '',
      minutes: sec.minutes || 0,
      workersCount: sec.workersCount || 1,
      machinesCount: sec.machinesCount || 1,
      machines: (sec.machines && sec.machines.length > 0)
        ? sec.machines.map(m => ({ id: m.id || generateId(), machineId: m.machineId || '', hours: m.hours || 0 }))
        : [createBlankMachineEntry()]
    }))
  });

  const productSpecsSuggestions = useMemo(() => {
    const specs = new Set<string>();
    (finishedProducts || []).forEach(p => {
      if (p.technicalSpecs) {
        p.technicalSpecs.split('\n').forEach(line => {
          const trimmed = line.trim();
          if (trimmed) {
            const text = trimmed.includes(' | ') ? trimmed.split(' | ')[1] : trimmed;
            if (text) specs.add(text);
          }
        });
      }
    });
    return Array.from(specs);
  }, [finishedProducts]);

  const productNameSuggestions = useMemo(() => {
    const search = normalizeFinishedProductName(editingProduct?.name);
    if (!search) return [];

    const uniqueProducts = new Map<string, FinishedProduct>();
    finishedProducts.forEach(product => {
      if (product.id === editingProduct?.id) return;
      const normalizedName = normalizeFinishedProductName(product.name);
      if (normalizedName.includes(search) && !uniqueProducts.has(normalizedName)) {
        uniqueProducts.set(normalizedName, product);
      }
    });

    const collator = new Intl.Collator(isAr ? 'ar' : 'en', { sensitivity: 'base', numeric: true });
    return Array.from(uniqueProducts.values())
      .sort((first, second) => collator.compare(first.name, second.name))
      .slice(0, 8);
  }, [editingProduct?.id, editingProduct?.name, finishedProducts, isAr]);

  const editingProductImages = useMemo(() => {
    if (!editingProduct) return [];
    return Array.from(new Set([
      editingProduct.image || '',
      ...(editingProduct.images || [])
    ].filter(image => image.trim().length > 0)));
  }, [editingProduct?.image, editingProduct?.images]);

  const averageHourlyRate = useMemo(() => {
    if (employees.length === 0) return 0;
    const totalSalaries = employees.reduce((sum, emp) => sum + (emp.salary || 0), 0);
    const avgMonthly = totalSalaries / employees.length;
    // Assume 26 days, 8 hours
    return avgMonthly / (26 * 8);
  }, [employees]);

  const getSectionAvgHourlyRate = (sectionId: string) => {
    const sectionEmployees = employees.filter(emp => emp.sectionId === sectionId);
    if (sectionEmployees.length === 0) return averageHourlyRate;
    const totalSalaries = sectionEmployees.reduce((sum, emp) => sum + (emp.salary || 0), 0);
    const avgMonthly = totalSalaries / sectionEmployees.length;
    return avgMonthly / (26 * 8);
  };

  const calculatedCosts = useMemo(() => {
    if (!editingProduct) return { materials: 0, labor: 0, operating: 0, total: 0 };

    const materialsCost = (editingProduct.rawMaterials || []).reduce((sum, rm) => {
      let price = rm.pricePerUnit || 0;
      if (price === 0) {
        const mp = materialPrices.find(p => p.materialName.toLowerCase() === rm.itemName.toLowerCase());
        if (mp) price = mp.price;
      }
      const qty = rm.quantity || 0;
      const itemCost = rm.isPercentage ? (qty / 100) * price : qty * price;
      return sum + itemCost;
    }, 0);

    const laborCost = (editingProduct.sections || []).reduce((sum, s) => {
      const section = sections.find(sec => sec.name === s.sectionName);
      if (!section) return sum;
      const sectionAvgHourlyRate = getSectionAvgHourlyRate(section.id);
      const workers = s.workersCount || 0;
      const mins = s.minutes || 0;
      return sum + (mins / 60) * sectionAvgHourlyRate * workers;
    }, 0);

    const operatingCost = (editingProduct.sections || []).reduce((sum, s) => {
      const section = sections.find(sec => sec.name === s.sectionName);
      if (!section) return sum;

      const machineCost = (s.machines || []).reduce((machineSum, m) => {
        const machine = machines.find(mac => mac.id === m.machineId);
        return machineSum + ((machine?.operatingCostPerHour || 0) * (m.hours || 0));
      }, 0);

      if ((s.machines || []).some(m => m.machineId)) {
        return sum + machineCost;
      }

      const machinesCount = s.machinesCount || 1;
      const totalMachines = (section.machines || []).length || 1;
      const avgMachineCost = (section.operatingCostPerHour || 0) / totalMachines;
      const opCostPerHour = avgMachineCost * machinesCount;
      const mins = s.minutes || 0;
      return sum + (mins / 60) * opCostPerHour;
    }, 0);

    const total = materialsCost + laborCost + operatingCost;
    return { materials: materialsCost, labor: laborCost, operating: operatingCost, total };
  }, [editingProduct, sections, averageHourlyRate, materialPrices, employees, machines]);

  // Memoize header content to avoid unnecessary re-renders
  const pageTitle = useMemo(() => (
    <div className="fc-page-tabs flex items-center gap-1 bg-white/40 p-1 rounded-2xl neu-inset border border-white/20">
      <button 
        onClick={() => { setActiveSubTab('list'); soundService.playActive(); }}
        className={`px-4 py-2 rounded-xl text-[10px] font-black transition-all flex items-center gap-2 relative overflow-hidden ${activeSubTab === 'list' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-blue-400'}`}
      >
        {activeSubTab === 'list' && (
          <motion.div 
            layoutId="product-tab-indicator"
            className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-4 bg-blue-500 rounded-full`}
          />
        )}
        <List size={14} className={activeSubTab === 'list' ? (isAr ? 'mr-1.5' : 'ml-1.5') : ''} />
        {t('productsStore')}
      </button>
      <SubHeaderAddButton
        type="button"
        onClick={async () => {
          soundService.playActive();
          const nextCode = await dbService.getNextFinishedProductCode();
          setEditingProduct(normalizeEditingProduct({
            code: nextCode,
            name: '',
            date: new Date().toISOString().slice(0, 10),
            technicalSpecs: '',
            rawMaterials: [],
            sections: [],
            minQuantity: 0,
            stock: 0,
            sellingPrice: 0
          }));
          setActiveSubTab('new');
        }}
        className={`fc-filter-add-button neu-button rounded-xl relative overflow-hidden transition-all ${activeSubTab === 'new' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-blue-400'}`}
        title={t('newProduct')}
        aria-label={t('newProduct')}
      >
        {activeSubTab === 'new' && (
          <motion.div 
            layoutId="product-tab-indicator"
            className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-4 bg-blue-500 rounded-full`}
          />
        )}
        <Plus size={14} />
      </SubHeaderAddButton>
      {activeSubTab === 'preview' && (
        <button 
          className="px-4 py-2 rounded-xl text-[10px] font-black transition-all flex items-center gap-2 relative overflow-hidden bg-white text-blue-600 shadow-sm"
        >
          <motion.div 
            layoutId="product-tab-indicator"
            className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-4 bg-blue-500 rounded-full`}
          />
          <Eye size={14} className={isAr ? 'mr-1.5' : 'ml-1.5'} />
          {isAr ? `معاينة: ${previewProduct?.name || 'المواصفات والتكاليف'}` : `Preview: ${previewProduct?.name || 'Specs & Costs'}`}
        </button>
      )}
    </div>
  ), [activeSubTab, t, previewProduct, isAr]);

  const subHeader = useMemo(() => (
    <div className="flex flex-wrap items-center gap-4 flex-1">
      <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={isAr ? "بحث بالاسم أو الكود..." : "Search by name or code..."} />
      
      <button
        ref={priceFilterButtonRef}
        type="button"
        onClick={togglePriceFilter}
        className={`relative shrink-0 rounded-xl p-2 transition-all ${isPriceFilterActive ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-200' : priceFilterOpen ? 'neu-button text-indigo-600' : 'neu-button text-gray-500 hover:text-indigo-600'}`}
        title={isAr ? (isPriceFilterActive ? 'فلتر السعر مفعل' : 'فلترة حسب السعر') : (isPriceFilterActive ? 'Price filter active' : 'Filter by price')}
        aria-label={isAr ? (isPriceFilterActive ? 'فلتر السعر مفعل' : 'فلترة حسب السعر') : (isPriceFilterActive ? 'Price filter active' : 'Filter by price')}
        aria-expanded={priceFilterOpen}
      >
        <DollarSign size={16} />
        {isPriceFilterActive && <span aria-hidden="true" className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-white" />}
      </button>
      {priceFilterOpen && priceFilterPosition && createPortal(
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setPriceFilterOpen(false)} />
          <div
            className="fixed z-[9999] w-64 rounded-xl border border-slate-200 bg-white p-3 text-gray-700 shadow-xl"
            style={{ top: priceFilterPosition.top, left: priceFilterPosition.left }}
            onClick={event => event.stopPropagation()}
          >
              <div className="mb-3 flex gap-1 rounded-lg bg-slate-100 p-1">
                <button type="button" onClick={() => setPriceFilterMode('exact')} className={`flex-1 rounded-md px-2 py-1.5 text-[10px] font-black ${priceFilterMode === 'exact' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500'}`}>
                  {isAr ? 'سعر محدد' : 'Exact price'}
                </button>
                <button type="button" onClick={() => setPriceFilterMode('range')} className={`flex-1 rounded-md px-2 py-1.5 text-[10px] font-black ${priceFilterMode === 'range' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500'}`}>
                  {isAr ? 'نطاق سعري' : 'Price range'}
                </button>
              </div>
              {priceFilterMode === 'exact' ? (
                <label className="block space-y-1 text-[10px] font-bold text-gray-500">
                  {isAr ? 'السعر' : 'Price'}
                  <input type="number" min="0" step="any" value={exactPrice} onChange={event => setExactPrice(event.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-sm font-bold text-gray-700 outline-none focus:border-indigo-400" />
                </label>
              ) : (
                <div className="flex gap-2">
                  <label className="min-w-0 flex-1 space-y-1 text-[10px] font-bold text-gray-500">
                    {isAr ? 'من' : 'From'}
                    <input type="number" min="0" step="any" value={minimumPrice} onChange={event => setMinimumPrice(event.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-sm font-bold text-gray-700 outline-none focus:border-indigo-400" />
                  </label>
                  <label className="min-w-0 flex-1 space-y-1 text-[10px] font-bold text-gray-500">
                    {isAr ? 'إلى' : 'To'}
                    <input type="number" min="0" step="any" value={maximumPrice} onChange={event => setMaximumPrice(event.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-sm font-bold text-gray-700 outline-none focus:border-indigo-400" />
                  </label>
                </div>
              )}
              <button type="button" onClick={() => { setExactPrice(''); setMinimumPrice(''); setMaximumPrice(''); }} className="mt-3 w-full rounded-lg px-2 py-1.5 text-[10px] font-black text-red-500 transition-colors hover:bg-red-50">
                {isAr ? 'مسح فلتر السعر' : 'Clear price filter'}
              </button>
          </div>
        </>,
        document.body
      )}
    </div>
  ), [isAr, searchTerm, priceFilterOpen, priceFilterPosition, priceFilterMode, exactPrice, minimumPrice, maximumPrice, isPriceFilterActive]);

  const subHeaderActionsObj = useMemo(() => ({
    onExportExcel: () => {
      const wsData = finishedProducts.map(p => ({
        [isAr ? 'الكود' : 'Code']: p.code,
        [isAr ? 'الاسم' : 'Name']: p.name,
        [isAr ? 'الحد الأدنى' : 'Min Qty']: p.minQuantity,
        [isAr ? 'التكلفة' : 'Cost']: p.totalCost
      }));

      reportingService.exportGenericToExcel(
        wsData, 
        "Products", 
        "Finished_Products.xlsx", 
        settings.companyName, 
        [15, 30, 15, 15], 
        isAr,
        user?.username
      );
    },
    onExportPDF: async () => {
      const element = document.getElementById('finished-products-table');
      if (element) {
        await pdfService.generateFromElement(element, isAr ? 'المنتجات النهائية' : 'Finished Products', false, user?.username);
      }
    }
  }), [isAr, finishedProducts, settings.companyName, user?.username]);

  useEffect(() => {
    setPageTitleContent(pageTitle);
    return () => setPageTitleContent(null);
  }, [pageTitle, setPageTitleContent]);

  useEffect(() => {
    setSubHeaderContent(subHeader);
    return () => setSubHeaderContent(null);
  }, [subHeader, setSubHeaderContent]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActionsObj);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActionsObj, setSubHeaderActions]);

  const handleProductImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    if (!files.length) return;

    try {
      const imageFiles = files.filter(file => file.type.startsWith('image/'));
      if (imageFiles.length !== files.length) {
        toast.error(isAr ? 'يرجى اختيار ملفات صور فقط' : 'Please select image files only');
      }
      if (imageFiles.length === 0) return;

      const uploadedImages = await Promise.all(imageFiles.map(file => compressImageToDataUrl(file)));
      setEditingProduct(previous => {
        if (!previous) return previous;
        const existingImages = [
          previous.image || '',
          ...(previous.images || [])
        ].filter(image => image.trim().length > 0);
        const images = Array.from(new Set([...existingImages, ...uploadedImages]));
        return {
          ...previous,
          images,
          image: previous.image || images[0] || ''
        };
      });
    } catch (error) {
      console.error('Failed to upload finished product images:', error);
      toast.error(isAr ? 'تعذر تحميل الصور المحددة' : 'Could not upload the selected images');
    } finally {
      input.value = '';
    }
  };

  const handleRemoveProductImage = (imageIndex: number) => {
    setEditingProduct(previous => {
      if (!previous) return previous;
      const images = editingProductImages.filter((_, index) => index !== imageIndex);
      return { ...previous, images, image: images[0] || '' };
    });
  };

  const handleSetPrimaryProductImage = (imageIndex: number) => {
    setEditingProduct(previous => {
      if (!previous) return previous;
      const image = editingProductImages[imageIndex];
      if (!image) return previous;
      const images = [image, ...editingProductImages.filter((_, index) => index !== imageIndex)];
      return { ...previous, images, image };
    });
  };

  const selectProductNameSuggestion = (product: FinishedProduct) => {
    setEditingProduct(previous => previous ? { ...previous, name: product.name } : previous);
    setActiveProductNameSuggestion(0);
    requestAnimationFrame(() => {
      const input = productNameInputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  };

  const handleProductNameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isProductNameFocused || productNameSuggestions.length === 0) {
      if (event.key === 'Escape') setIsProductNameFocused(false);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveProductNameSuggestion(index => (index + 1) % productNameSuggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveProductNameSuggestion(index => (index - 1 + productNameSuggestions.length) % productNameSuggestions.length);
    } else if (event.key === 'Enter' && productNameSuggestions[activeProductNameSuggestion]) {
      event.preventDefault();
      selectProductNameSuggestion(productNameSuggestions[activeProductNameSuggestion]);
    } else if (event.key === 'Escape') {
      setIsProductNameFocused(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct?.name?.trim() || !editingProduct?.code || isSavingProduct) return;

    const productToSave: FinishedProduct = {
      id: editingProduct.id || generateId(),
      code: editingProduct.code,
      name: editingProduct.name.trim(),
      clientName: editingProduct.clientName?.trim() || '',
      representative: editingProduct.representative?.trim() || '',
      date: editingProduct.date || '',
      quotationNumber: editingProduct.quotationNumber?.trim() || '',
      image: editingProductImages[0] || '',
      images: editingProductImages,
      technicalSpecs: editingProduct.technicalSpecs || '',
      rawMaterials: (editingProduct.rawMaterials || []).filter(rm => (rm.itemName || '').trim() !== ''),
      sections: (editingProduct.sections || []).filter(s => (s.sectionName || '').trim() !== '').map(s => ({
        ...s,
        machines: (s.machines || []).filter(m => m.machineId)
      })),
      minQuantity: editingProduct.minQuantity || 0,
      stock: editingProduct.stock || 0,
      totalCost: calculatedCosts.total,
      sellingPrice: editingProduct.sellingPrice ?? editingProduct.orderHistory?.[0]?.unitPrice ?? 0,
      isNew: editingProduct.isNew ?? !editingProduct.id
    };

    setIsSavingProduct(true);
    try {
      await saveFinishedProduct(productToSave);

      setEditingProduct(null);
      setActiveSubTab('list');
      setSearchTerm('');
      setPriceFilterMode('exact');
      setExactPrice('');
      setMinimumPrice('');
      setMaximumPrice('');
      setProductListResetVersion(version => version + 1);
      setShowImageUrlInput(false);
      setIsProductNameFocused(false);
      toast.success(isAr ? 'تم حفظ المنتج بنجاح' : 'Product saved successfully');
    } catch (error) {
      console.error('Failed to save finished product from form:', error);
      toast.error(isAr ? 'تعذر حفظ المنتج. بقيت البيانات في النموذج؛ حاول مرة أخرى.' : 'Could not save the product. Your form data is still available; please try again.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: isAr ? 'حذف منتج' : 'Delete Product',
      message: isAr ? 'هل أنت متأكد من حذف هذا المنتج؟' : 'Are you sure you want to delete this product?',
      type: 'danger'
    });

    if (confirmed) {
      await dbService.deleteFinishedProduct(id);
      await refreshFinishedProducts();
      toast.success(isAr ? 'تم حذف المنتج' : 'Product deleted');
    }
  };

  const filteredProducts = useMemo(() => {
    const collator = new Intl.Collator(isAr ? 'ar' : 'en', { sensitivity: 'base', numeric: true });
    return finishedProducts
      .filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.code.includes(searchTerm)
      )
      .sort((first, second) => collator.compare(first.name.trim(), second.name.trim()));
  }, [finishedProducts, searchTerm, isAr]);

  const matchesPriceFilter = (price: number) => {
    if (priceFilterMode === 'exact' && exactPrice.trim() !== '') {
      return Math.abs(price - Number(exactPrice)) < 0.005;
    }
    if (priceFilterMode === 'range') {
      if (minimumPrice.trim() !== '' && price < Number(minimumPrice)) return false;
      if (maximumPrice.trim() !== '' && price > Number(maximumPrice)) return false;
    }
    return true;
  };

  const getProductClientName = (product: FinishedProduct) => {
    const productName = normalizeFinishedProductName(product.name);
    const latestOrder = productOperationOrders
      .filter(order => (order.items || []).some(item => normalizeFinishedProductName(item.itemName) === productName))
      .reduce<(typeof productOperationOrders)[number] | undefined>((latest, order) => {
        const orderTime = order.registrationTimestamp ?? (Date.parse(order.registrationDate) || 0);
        const latestTime = latest ? latest.registrationTimestamp ?? (Date.parse(latest.registrationDate) || 0) : -1;
        return orderTime > latestTime ? order : latest;
      }, undefined);
    return latestOrder?.clientName || product.orderHistory?.[0]?.clientName || '';
  };

  const openProductGallery = (productId: string, clientName?: string, imageIndex = 0, images?: string[]) => {
    const product = filteredProducts.find(item => item.id === productId) || finishedProducts.find(item => item.id === productId);
    setGalleryClientName(clientName || (product ? getProductClientName(product) : ''));
    setGalleryImageIndex(imageIndex);
    setGalleryImagesOverride(images ?? null);
    setGalleryProductId(productId);
  };

  const closeProductGallery = () => {
    setGalleryProductId(null);
    setGalleryClientName('');
    setGalleryImagesOverride(null);
  };

  const markFinishedProductAsSeen = async (product: FinishedProduct) => {
    if (!product.isNew) return;

    try {
      const updatedProduct = {
        ...product,
        isNew: false,
        catalogIsNew: product.catalogIsNew ?? (collectProductImages(product, finishedProducts, productOperationOrders).length > 0)
      };
      await dbService.saveFinishedProduct(updatedProduct);
      emitDataUpdated('finishedProducts', updatedProduct);
      await refreshFinishedProducts();
    } catch (error) {
      console.error('Failed to mark finished product as seen:', error);
      toast.error(isAr ? 'تعذر تحديث علامة المنتج الجديد' : 'Could not update the new product indicator');
    }
  };

  useEffect(() => {
    setGalleryImageZoom(1);
    setGalleryImagePan({ x: 0, y: 0 });
    setGalleryImageIsDragging(false);
    galleryImageDrag.current = null;
  }, [galleryProductId, galleryImageIndex]);

  const handleGalleryImageWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const cursorX = event.clientX - rect.left - rect.width / 2;
    const cursorY = event.clientY - rect.top - rect.height / 2;
    const nextZoom = Math.min(5, Math.max(0.5, galleryImageZoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15)));
    const scaleRatio = nextZoom / galleryImageZoom;
    setGalleryImageZoom(nextZoom);
    setGalleryImagePan(nextZoom <= 1 ? { x: 0, y: 0 } : {
      x: cursorX - (cursorX - galleryImagePan.x) * scaleRatio,
      y: cursorY - (cursorY - galleryImagePan.y) * scaleRatio
    });
  };

  const handleGalleryImagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || galleryImageZoom <= 1 || (event.target as HTMLElement).closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    galleryImageDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setGalleryImageIsDragging(true);
  };

  const handleGalleryImagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = galleryImageDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setGalleryImagePan(currentPan => ({
      x: currentPan.x + event.clientX - drag.x,
      y: currentPan.y + event.clientY - drag.y
    }));
    galleryImageDrag.current = { ...drag, x: event.clientX, y: event.clientY };
  };

  const handleGalleryImagePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (galleryImageDrag.current?.pointerId !== event.pointerId) return;
    galleryImageDrag.current = null;
    setGalleryImageIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const priceFilteredProducts = useMemo(
    () => filteredProducts.filter(product => matchesPriceFilter(product.sellingPrice ?? 0)),
    [filteredProducts, priceFilterMode, exactPrice, minimumPrice, maximumPrice]
  );

  const galleryProductIndex = filteredProducts.findIndex(product => product.id === galleryProductId);
  const galleryProduct = galleryProductIndex >= 0 ? filteredProducts[galleryProductIndex] : null;
  const galleryImages = useMemo(
    () => galleryImagesOverride ?? (galleryProduct ? collectProductImages(galleryProduct, finishedProducts, productOperationOrders) : []),
    [galleryImagesOverride, galleryProduct, finishedProducts, productOperationOrders]
  );

  const navigateProductGallery = (direction: -1 | 1) => {
    if (filteredProducts.length < 1) return;
    const startIndex = galleryProductIndex >= 0 ? galleryProductIndex : 0;
    const nextIndex = (startIndex + direction + filteredProducts.length) % filteredProducts.length;
    const nextProduct = filteredProducts[nextIndex];
    setGalleryClientName(getProductClientName(nextProduct));
    setGalleryImageIndex(0);
    setGalleryImagesOverride(null);
    setGalleryProductId(nextProduct.id);
  };

  useEffect(() => {
    if (!galleryProduct) return;
    const handleGalleryKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeProductGallery();
      if (event.key === (isAr ? 'ArrowLeft' : 'ArrowRight')) {
        if (galleryImagesOverride !== null) setGalleryImageIndex(index => galleryImages.length ? (index + 1) % galleryImages.length : 0);
        else navigateProductGallery(1);
      }
      if (event.key === (isAr ? 'ArrowRight' : 'ArrowLeft')) {
        if (galleryImagesOverride !== null) setGalleryImageIndex(index => galleryImages.length ? (index - 1 + galleryImages.length) % galleryImages.length : 0);
        else navigateProductGallery(-1);
      }
    };
    window.addEventListener('keydown', handleGalleryKeyDown);
    return () => window.removeEventListener('keydown', handleGalleryKeyDown);
  }, [galleryProduct, galleryProductIndex, filteredProducts, galleryImagesOverride, galleryImages, isAr]);

  const productGroups = useMemo(() => {
    const groups = new Map<string, FinishedProduct[]>();
    filteredProducts.forEach(product => {
      const normalizedName = normalizeFinishedProductName(product.name);
      const groupKey = normalizedName || `id:${product.id}`;
      groups.set(groupKey, [...(groups.get(groupKey) || []), product]);
    });

    return Array.from(groups, ([key, groupProducts]) => {
      const rows: {
        product: FinishedProduct;
        entry: NonNullable<FinishedProduct['orderHistory']>[number] | undefined;
        images: string[];
        orderIndex: number;
      }[] = [];

      productOperationOrders.forEach((order, orderIndex) => {
        (order.items || []).forEach((item, itemIndex) => {
          if (normalizeFinishedProductName(item.itemName) !== key) return;
          const product = groupProducts.find(candidate =>
            candidate.orderHistory?.some(history => history.orderId === order.id && history.quotationNumber === order.quotationId)
          ) || groupProducts[0];
          const parsedDate = Date.parse(order.registrationDate);
          const images = Array.from(new Set([item.image || '', ...(item.images || [])]
            .filter(image => image.trim().length > 0)
            .map(image => image.trim())));
          rows.push({
            product,
            images,
            entry: {
              orderId: order.id,
              orderNumber: order.orderNumber,
              quotationNumber: order.quotationId,
              clientName: order.clientName,
              representative: order.representative,
              date: order.registrationDate,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              createdAt: order.registrationTimestamp ?? (Number.isFinite(parsedDate) ? parsedDate : 0),
            },
            orderIndex: orderIndex * 10000 + itemIndex,
          });
        });
      });

      if (rows.length === 0) {
        groupProducts.forEach(product => {
          const productImages = Array.from(new Set([...(product.images || []), product.image || ''].filter(Boolean)));
          const history = product.orderHistory || [];
          if (history.length === 0) {
            rows.push({ product, entry: undefined, images: productImages, orderIndex: rows.length });
          } else {
            history.forEach(entry => rows.push({ product, entry, images: productImages, orderIndex: rows.length }));
          }
        });
      } else {
        groupProducts.forEach(product => {
          if (rows.some(row => row.product.id === product.id)) return;
          const productImages = Array.from(new Set([...(product.images || []), product.image || ''].filter(Boolean)));
          rows.push({ product, entry: undefined, images: productImages, orderIndex: rows.length });
        });
      }

      rows.sort((a, b) =>
        (b.entry?.createdAt ?? Number.MAX_SAFE_INTEGER) - (a.entry?.createdAt ?? Number.MAX_SAFE_INTEGER) ||
        b.orderIndex - a.orderIndex
      );
      const priceFilteredRows = rows.filter(row => matchesPriceFilter(row.entry ? row.entry.unitPrice ?? 0 : row.product.sellingPrice ?? 0));
      return {
        key,
        products: groupProducts,
        rows: priceFilteredRows,
        latestProduct: (priceFilteredRows[0] || rows[0]).product
      };
    }).filter(group => group.rows.length > 0);
  }, [filteredProducts, finishedProducts, productOperationOrders, priceFilterMode, exactPrice, minimumPrice, maximumPrice]);

  const blankRawMaterial = useMemo(() => createBlankRawMaterial(), []);
  const blankSection = useMemo(() => createBlankSection(), []);

  const removeRawMaterial = (index: number) => {
    const current = [...(editingProduct?.rawMaterials || [])];
    current.splice(index, 1);
    setEditingProduct({ ...editingProduct, rawMaterials: current });
  };

  const updateRawMaterial = (index: number, field: string, value: any) => {
    const current = [...(editingProduct?.rawMaterials || [])];
    current[index] = { ...current[index], [field]: value };
    
    if (field === 'itemName' && (!current[index].pricePerUnit || current[index].pricePerUnit === 0)) {
      const mp = materialPrices.find(p => p.materialName.toLowerCase() === value.toLowerCase());
      if (mp) {
        current[index].pricePerUnit = mp.price;
      }
    }
    
    setEditingProduct({ ...editingProduct, rawMaterials: current });
  };

  const addMachineToSection = (sectionIndex: number) => {
    const current = [...(editingProduct?.sections || [])];
    const section = current[sectionIndex];
    if (!section) return;
    const machines = [...(section.machines || []), createBlankMachineEntry()];
    current[sectionIndex] = { ...section, machines };
    setEditingProduct({ ...editingProduct, sections: current });
  };

  const removeMachineFromSection = (sectionIndex: number, machineIndex: number) => {
    const current = [...(editingProduct?.sections || [])];
    const section = current[sectionIndex];
    if (!section) return;
    const machines = [...(section.machines || [])];
    machines.splice(machineIndex, 1);
    current[sectionIndex] = { ...section, machines };
    setEditingProduct({ ...editingProduct, sections: current });
  };

  const updateSectionMachine = (sectionIndex: number, machineIndex: number, field: 'machineId' | 'hours', value: any) => {
    const current = [...(editingProduct?.sections || [])];
    const section = current[sectionIndex];
    if (!section) return;
    const machines = [...(section.machines || [])];
    machines[machineIndex] = { ...machines[machineIndex], [field]: value };
    current[sectionIndex] = { ...section, machines };
    setEditingProduct({ ...editingProduct, sections: current });
  };

  const removeSection = (index: number) => {
    const current = [...(editingProduct?.sections || [])];
    current.splice(index, 1);
    setEditingProduct({ ...editingProduct, sections: current });
  };

  const updateSection = (index: number, field: string, value: any) => {
    const current = [...(editingProduct?.sections || [])];
    current[index] = { ...current[index], [field]: value };
    setEditingProduct({ ...editingProduct, sections: current });
  };

  useEffect(() => {
    if (!editingProduct) return;

    const currentRawMaterials = editingProduct.rawMaterials || [];
    const currentSections = editingProduct.sections || [];

    const shouldAddRawMaterial = currentRawMaterials.length === 0 || (currentRawMaterials[currentRawMaterials.length - 1]?.itemName || '').trim() !== '';
    const shouldAddSection = currentSections.length === 0 || (currentSections[currentSections.length - 1]?.sectionName || '').trim() !== '';

    if (shouldAddRawMaterial || shouldAddSection) {
      setEditingProduct({
        ...editingProduct,
        rawMaterials: shouldAddRawMaterial ? [...currentRawMaterials, createBlankRawMaterial()] : currentRawMaterials,
        sections: shouldAddSection ? [...currentSections, createBlankSection()] : currentSections
      });
    }
  }, [editingProduct, blankRawMaterial, blankSection]);

  const productColumnOptions = useMemo<TableColumnOption[]>(() => [
    { key: 'no', label: isAr ? 'الإجمالي' : 'Total' },
    { key: 'product', label: isAr ? 'المنتج' : 'Product' },
    { key: 'image', label: isAr ? 'الصورة' : 'Image' },
    { key: 'client', label: isAr ? 'العميل' : 'Client' },
    { key: 'rep', label: isAr ? 'المندوب' : 'Representative' },
    { key: 'date', label: isAr ? 'التاريخ' : 'Date' },
    { key: 'quotation', label: isAr ? 'رقم العرض' : 'Quotation' },
    { key: 'price', label: isAr ? 'السعر' : 'Price' },
    { key: 'actions', label: isAr ? 'الإجراءات' : 'Actions' }
  ], [isAr]);
  const productToolbar = useTableToolbar({
    storageKey: 'finished-products',
    total: viewMode === 'table' ? productGroups.length : priceFilteredProducts.length,
    columns: viewMode === 'table' ? productColumnOptions : undefined,
    enabled: activeSubTab === 'list',
    defaultPageSize: -1,
    allowAllRows: true,
    resetKey: `${viewMode}-${searchTerm}-${priceFilterMode}-${exactPrice}-${minimumPrice}-${maximumPrice}-${productListResetVersion}`
  });
  const fpv = productToolbar.isVisible;
  const pagedProductGroups = useMemo(() => productToolbar.slice(productGroups), [productToolbar.slice, productGroups]);
  const pagedProducts = useMemo(() => productToolbar.slice(priceFilteredProducts), [productToolbar.slice, priceFilteredProducts]);
  const productPageOffset = (productToolbar.page - 1) * productToolbar.pageSize;

  return (
    <div className="space-y-6" dir={isAr ? 'rtl' : 'ltr'}>
      {activeSubTab === 'list' ? (
        <>
          {/* View Modes Rendering */}
          {viewMode === 'table' ? (
            <div className="w-full" id="finished-products-table">
              <div ref={productTableRef} className="overflow-x-auto">
                <table data-app-table-has-serial={fpv('no') ? 'true' : undefined} className="w-full min-w-[980px] table-fixed text-right border-collapse text-[10px]">
                  <thead><tr className="h-8 bg-[var(--zanoun-primary)] text-white">
                    {fpv('no') && <th className="w-[5%] border border-slate-300 px-1 py-1 text-center text-[9px] font-black uppercase tracking-wide">{isAr ? 'الإجمالي' : 'Total'}<span className="block tabular-nums">{productGroups.length}</span></th>}
                    {fpv('product') && <th className="w-[20%] border border-slate-300 px-2 py-1 text-[9px] font-black uppercase tracking-wide">{isAr ? 'المنتج' : 'Product'}</th>}
                    {fpv('image') && <th className="w-[8%] border border-slate-300 px-1 py-1 text-center text-[9px] font-black uppercase tracking-wide">{isAr ? 'الصورة' : 'Image'}</th>}
                    {fpv('client') && <th className="w-[16%] border border-slate-300 px-2 py-1 text-[9px] font-black uppercase tracking-wide">{isAr ? 'العميل' : 'Client'}</th>}
                    {fpv('rep') && <th className="w-[15%] border border-slate-300 px-2 py-1 text-[9px] font-black uppercase tracking-wide">{isAr ? 'المندوب' : 'Representative'}</th>}
                    {fpv('date') && <th className="w-[10%] border border-slate-300 px-1 py-1 text-[9px] font-black uppercase tracking-wide">{isAr ? 'التاريخ' : 'Date'}</th>}
                    {fpv('quotation') && <th className="w-[9%] border border-slate-300 px-1 py-1 text-[9px] font-black uppercase tracking-wide">{isAr ? 'رقم العرض' : 'Quotation'}</th>}
                    {fpv('price') && <th className="w-[8%] border border-slate-300 px-1 py-1 text-[9px] font-black uppercase tracking-wide">{isAr ? 'السعر' : 'Price'}</th>}
                    {fpv('actions') && <th className="w-[9%] border border-slate-300 px-1 py-1 text-center text-[9px] font-black uppercase tracking-wide">{isAr ? 'الإجراءات' : 'Actions'}</th>}
                  </tr></thead>
                  <tbody>
                    {pagedProductGroups.map((group, groupIndex) => {
                      const isExpanded = expandedProductId === group.key;
                      const visibleRows = isExpanded ? group.rows : [group.rows[0]];
                      const rowSpan = visibleRows.length;
                      const latestProduct = group.latestProduct;
                      const groupOrderCount = group.rows.length;

                      return visibleRows.map((row, rowIndex) => (
                        <tr key={`${group.key}-${row.product.id}-${row.entry?.orderId || 'no-order'}-${row.entry?.createdAt || rowIndex}-${rowIndex}`} data-expanded-product-group={isExpanded ? group.key : undefined} onClickCapture={() => { void markFinishedProductAsSeen(latestProduct); }} className="h-12 bg-[var(--bg)] hover:bg-blue-50 transition-colors">
                          {fpv('no') && rowIndex === 0 && (
                            <td rowSpan={rowSpan} className="border border-slate-200 px-1 py-1 text-center align-middle font-bold tabular-nums text-slate-600">
                              {productPageOffset + groupIndex + 1}
                            </td>
                          )}
                          {fpv('product') && rowIndex === 0 && (
                            <td rowSpan={rowSpan} className="border border-slate-200 px-2 py-1 align-middle">
                              <div className="flex w-full min-w-0 items-center gap-1">
                                <div className="min-w-0 flex-1">
                                  <span className="flex items-center gap-1 truncate font-black text-slate-700">
                                    <span className="truncate">{latestProduct.name}</span>
                                    {latestProduct.isNew && (
                                      <span className="shrink-0 rounded bg-emerald-500 px-1 py-0.5 text-[8px] font-black text-white">
                                        {t('inventory.new')}
                                      </span>
                                    )}
                                  </span>
                                  <span className="font-mono text-[9px] font-bold text-indigo-500">#{latestProduct.code}{group.products.length > 1 ? ` +${group.products.length - 1}` : ''}</span>
                                </div>
                                {groupOrderCount > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedProductId(isExpanded ? null : group.key)}
                                    className="ms-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-lg neu-button text-blue-600"
                                    aria-label={isExpanded ? (isAr ? 'طي سجلات المنتج' : 'Collapse product history') : (isAr ? 'عرض كل سجلات المنتج' : 'Show product history')}
                                    aria-expanded={isExpanded}
                                    title={isExpanded ? (isAr ? 'طي السجلات' : 'Collapse history') : (isAr ? `عرض ${groupOrderCount} طلبات` : `Show ${groupOrderCount} orders`)}
                                  >
                                    {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                          {fpv('image') && <td className="border border-slate-200 px-2 py-1 text-center align-middle">
                            <div className="flex items-center justify-center gap-1">
                              {row.images.length > 0 ? row.images.slice(0, 3).map((image, imageIndex) => (
                                <button key={`${imageIndex}-${image.slice(0, 24)}`} type="button" onClick={() => openProductGallery(row.product.id, row.entry?.clientName, imageIndex, row.images)} className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-slate-300" title={isAr ? `عرض الصورة ${imageIndex + 1} من أمر التشغيل` : `View work order image ${imageIndex + 1}`}>
                                  <img loading="lazy" decoding="async" src={image} className="h-full w-full object-cover" alt={`${row.product.name} ${imageIndex + 1}`} />
                                </button>
                              )) : (
                                <button type="button" onClick={() => openProductGallery(row.product.id, row.entry?.clientName, 0, row.images)} className="h-9 w-9 overflow-hidden rounded-md border border-slate-300" title={isAr ? `لا توجد صورة محفوظة لهذا الأمر` : 'No image saved for this order'}>
                                  <ProductImagePlaceholder isAr={isAr} className="h-full w-full" />
                                </button>
                              )}
                              {row.images.length > 3 && <span className="text-[9px] font-black text-slate-500">+{row.images.length - 3}</span>}
                            </div>
                          </td>}
                          {fpv('client') && <td className="border border-slate-200 px-2 py-1">
                            <span className="block truncate font-bold text-slate-700">{row.entry?.clientName || row.product.clientName || '-'}</span>
                            {!isExpanded && <span className="text-[9px] font-bold text-slate-400">{isAr ? 'آخر طلب' : 'Latest order'}</span>}
                          </td>}
                          {fpv('rep') && <td className="border border-slate-200 px-2 py-1 truncate font-bold text-slate-600">{row.entry?.representative || row.product.representative || '-'}</td>}
                          {fpv('date') && <td className="border border-slate-200 px-1 py-1 text-[9px] font-bold text-slate-500">
                            <span className="block truncate">{row.entry?.date || row.product.date || '-'}</span>
                            {(row.entry?.date || row.product.date) && (() => {
                              const elapsedDays = getElapsedCalendarDays(row.entry?.date || row.product.date);
                              if (elapsedDays === null) return null;
                              const days = new Intl.NumberFormat(isAr ? 'ar' : 'en').format(Math.abs(elapsedDays));
                              return <span className="block whitespace-nowrap text-[8px] font-semibold text-slate-400">{isAr ? (elapsedDays < 0 ? `بعد ${days} يوم` : elapsedDays === 0 ? 'اليوم' : `منذ ${days} يوم`) : (elapsedDays < 0 ? `in ${days} days` : elapsedDays === 0 ? 'Today' : `${days} days ago`)}</span>;
                            })()}
                          </td>}
                          {fpv('quotation') && <td className="border border-slate-200 px-1 py-1 truncate font-mono text-[9px] font-black text-indigo-600">{row.entry?.quotationNumber || row.product.quotationNumber || '-'}</td>}
                          {fpv('price') && <td className="border border-slate-200 px-1 py-1 whitespace-nowrap font-black text-emerald-600">{row.entry ? (row.entry.unitPrice ?? 0) : (row.product.sellingPrice ?? 0)} {settings.currency}</td>}
                          {fpv('actions') && (
                            <td className="border border-slate-200 px-1 py-1 align-middle">
                              <div className="flex justify-center gap-1">
                                <button onClick={() => { setPreviewProduct(row.product); setActiveSubTab('preview'); soundService.playActive(); }} className="rounded-md border border-slate-200 bg-white p-1.5 text-emerald-500 shadow-sm" title={isAr ? 'معاينة' : 'Preview'}><Eye size={12} /></button>
                                <button onClick={() => {
                                  if (row.entry?.orderId) {
                                    setOrderToEditId(row.entry.orderId);
                                    setActiveTab('orders');
                                    return;
                                  }
                                  setEditingProduct(normalizeEditingProduct(row.product));
                                  setActiveSubTab('new');
                                }} className="rounded-md border border-slate-200 bg-white p-1.5 text-blue-500 shadow-sm" title={isAr ? 'تعديل' : 'Edit'}><Edit2 size={12} /></button>
                                <button onClick={() => handleDelete(row.product.id)} className="rounded-md border border-slate-200 bg-white p-1.5 text-red-500 shadow-sm" title={isAr ? 'حذف' : 'Delete'}><Trash2 size={12} /></button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className={`grid gap-6 ${
              viewMode === 'standard' ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3' :
              viewMode === 'compact' ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4' :
              viewMode === 'icon' ? 'grid-cols-3 md:grid-cols-5 lg:grid-cols-8' :
              'grid-cols-1'
            }`}>
              {pagedProducts.map(product => (
                <motion.div 
                  layout
                  key={product.id}
                  onClickCapture={() => { void markFinishedProductAsSeen(product); }}
                  className={`neu-flat rounded-[32px] overflow-hidden group relative ${viewMode === 'icon' ? 'p-2' : 'p-4'}`}
                >
                  {viewMode === 'icon' ? (
                    <div className="flex flex-col items-center gap-2">
                      <button type="button" onClick={() => openProductGallery(product.id)} className="w-full aspect-square overflow-hidden rounded-2xl neu-inset" title={isAr ? `عرض صورة ${product.name}` : `View ${product.name} image`}>
                        {product.image ? <img loading="lazy" decoding="async" src={product.image} className="h-full w-full rounded-2xl object-cover" alt={product.name} /> : <ProductImagePlaceholder isAr={isAr} className="h-full w-full rounded-2xl" />}
                      </button>
                      <span className="flex w-full items-center justify-center gap-1 truncate text-[8px] font-black text-gray-700">
                        <span className="truncate">{product.name}</span>
                        {product.isNew && (
                          <span className="shrink-0 rounded bg-emerald-500 px-1 py-0.5 text-white">
                            {t('inventory.new')}
                          </span>
                        )}
                      </span>
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-2xl bg-indigo-600/90 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100">
                        <button onClick={() => { setPreviewProduct(product); setActiveSubTab('preview'); soundService.playActive(); }} className="p-1.5 bg-white rounded-lg text-emerald-600"><Eye size={12} /></button>
                        <button onClick={() => { setEditingProduct(normalizeEditingProduct(product)); setActiveSubTab('new'); }} className="p-1.5 bg-white rounded-lg text-indigo-600"><Edit2 size={12} /></button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="relative aspect-video overflow-hidden rounded-2xl neu-inset">
                        <button type="button" onClick={() => openProductGallery(product.id)} className="absolute inset-0 h-full w-full" title={isAr ? `عرض صورة ${product.name}` : `View ${product.name} image`}>
                          {product.image ? <img loading="lazy" decoding="async" src={product.image} className="h-full w-full object-cover" alt={product.name} /> : <ProductImagePlaceholder isAr={isAr} className="h-full w-full" />}
                        </button>
                        <div className="absolute top-2 right-2 px-2 py-1 bg-white/90 backdrop-blur-sm rounded-lg text-[10px] font-black text-indigo-600 shadow-sm">
                          #{product.code}
                        </div>
                        <div className="absolute bottom-2 left-2 px-2 py-1 bg-emerald-500/90 backdrop-blur-sm rounded-lg text-[10px] font-black text-white shadow-sm">
                          {product.sellingPrice || 0} {settings.currency}
                        </div>
                      </div>
                      
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="flex items-center gap-2 font-black text-gray-700 text-sm">
                            {product.name}
                            {product.isNew && (
                              <span className="shrink-0 rounded bg-emerald-500 px-1.5 py-0.5 text-[8px] font-black text-white">
                                {t('inventory.new')}
                              </span>
                            )}
                          </h3>
                          <p className="text-[10px] text-gray-400 font-bold line-clamp-1">{product.technicalSpecs}</p>
                        </div>
                      </div>
    
                      <div className="flex gap-2 pt-2">
                        <button onClick={() => { setPreviewProduct(product); setActiveSubTab('preview'); soundService.playActive(); }} className="p-2 neu-button rounded-xl text-emerald-500" title={isAr ? 'معاينة' : 'Preview'}>
                          <Eye size={12} />
                        </button>
                        <button onClick={() => { setEditingProduct(normalizeEditingProduct(product)); setActiveSubTab('new'); }} className="flex-1 py-2 neu-button rounded-xl text-indigo-600 font-black text-[10px] flex items-center justify-center gap-2">
                          <Edit2 size={12} /> {isAr ? 'تعديل' : 'Edit'}
                        </button>
                        <button onClick={() => handleDelete(product.id)} className="p-2 neu-button rounded-xl text-red-500">
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </>
      ) : activeSubTab === 'preview' && previewProduct ? (
        <div className="w-full rounded-3xl border border-white/60 bg-[var(--bg)] p-4 shadow-sm md:p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-300/70 pb-5">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl neu-button text-emerald-600">
                <Eye size={22} />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-black text-gray-800 md:text-xl">{isAr ? 'معاينة المواصفات والتكاليف' : 'Specs & Costs Preview'}</h2>
                <p className="mt-1 truncate text-xs font-bold text-gray-500">{previewProduct.name}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button 
                onClick={() => { setEditingProduct(previewProduct); setActiveSubTab('new'); soundService.playActive(); }}
                className="inline-flex items-center gap-2 rounded-xl neu-button px-4 py-2.5 text-xs font-black text-blue-600 transition-colors hover:text-blue-700"
              >
                <Edit2 size={14} /> {isAr ? 'تعديل المنتج' : 'Edit product'}
              </button>
              <button 
                onClick={() => { setActiveSubTab('list'); setPreviewProduct(null); soundService.playActive(); }}
                className="inline-flex items-center gap-2 rounded-xl neu-button px-4 py-2.5 text-xs font-black text-gray-600 transition-colors hover:text-gray-800"
              >
                <ArrowRight className={isAr ? '' : 'rotate-180'} size={16} /> {isAr ? 'عودة' : 'Back'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left Column - Image & Basic Info */}
            <div className="space-y-4 xl:col-span-4">
              <div className="aspect-[4/3] overflow-hidden rounded-2xl neu-inset p-2">
                <button type="button" onClick={() => openProductGallery(previewProduct.id)} className="h-full w-full overflow-hidden rounded-xl" title={isAr ? 'عرض الصورة والتنقل بين المنتجات' : 'View image and browse products'}>
                  {collectProductImages(previewProduct, finishedProducts, productOperationOrders)[0] ? <img loading="lazy" decoding="async" src={collectProductImages(previewProduct, finishedProducts, productOperationOrders)[0]} className="h-full w-full object-cover" alt={previewProduct.name} /> : <ProductImagePlaceholder isAr={isAr} className="h-full w-full" />}
                </button>
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: isAr ? 'كود المنتج' : 'Product Code', value: `#${previewProduct.code}`, color: 'text-indigo-600' },
                  { label: isAr ? 'الحد الأدنى' : 'Min Quantity', value: previewProduct.minQuantity, color: 'text-red-500' },
                  { label: isAr ? 'المخزون الحالي' : 'Current Stock', value: previewProduct.stock, color: 'text-emerald-600' },
                  { label: isAr ? 'سعر البيع' : 'Selling Price', value: `${previewProduct.sellingPrice || 0} ${settings.currency}`, color: 'text-blue-600' },
                ].map((item) => (
                  <div key={item.label} className="min-w-0 rounded-xl neu-inset p-3">
                    <p className="truncate text-[9px] font-bold text-gray-500">{item.label}</p>
                    <p className={`mt-1 truncate text-sm font-black ${item.color}`}>{item.value}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl neu-inset p-4">
                <h3 className="mb-3 flex items-center gap-2 text-xs font-black text-gray-700">
                  <Info size={14} className="text-blue-600" /> {isAr ? 'المواصفات الفنية' : 'Technical Specs'}
                </h3>
                <div className="space-y-2">
                  {(previewProduct.technicalSpecs || '').split('\n').map((line, i) => {
                    if (!line.trim()) return null;
                    const parts = line.split(' | ');
                    const qty = parts.length > 1 ? parts[0] : '';
                    const text = parts.length > 1 ? parts.slice(1).join(' | ') : line;
                    return (
                      <div key={`techspec-${i}-${text.slice(0,20).replace(/\s+/g,'-')}`} className="flex items-start gap-2 text-[11px] font-bold text-gray-600">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[8px] text-blue-700">{i + 1}</span>
                        {qty && <span className="shrink-0 font-black text-blue-700">[{qty}]</span>}
                        <span className="min-w-0 leading-relaxed">{text}</span>
                      </div>
                    );
                  })}
                  {!previewProduct.technicalSpecs && (
                    <p className="text-xs font-medium text-gray-500">{isAr ? 'لا توجد مواصفات فنية مسجلة' : 'No technical specs recorded'}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column - Costs & Details */}
            <div className="space-y-4 xl:col-span-8 prod-right-frame">
              {/* Cost Summary Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl neu-inset p-4">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">{isAr ? 'إجمالي التكلفة' : 'Total Cost'}</p>
                  <p className="text-xl font-black text-emerald-700">{previewProduct.totalCost?.toFixed(2)} <span className="text-xs">{settings.currency}</span></p>
                </div>
                <div className="rounded-2xl neu-inset p-4">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">{isAr ? 'عدد الخامات' : 'Materials Count'}</p>
                  <p className="text-xl font-black text-blue-700">{previewProduct.rawMaterials.length}</p>
                </div>
                <div className="rounded-2xl neu-inset p-4">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">{isAr ? 'عدد الأقسام' : 'Sections Count'}</p>
                  <p className="text-xl font-black text-orange-700">{previewProduct.sections.length}</p>
                </div>
              </div>

              {/* Materials Table */}
              <div className="space-y-4 rounded-2xl border border-slate-300/70 bg-[var(--bg)] p-4">
                <h3 className="flex items-center gap-2 text-sm font-black text-gray-800">
                  <Layers className="text-blue-500" /> {isAr ? 'تفاصيل الخامات' : 'Materials Details'}
                </h3>
                <div className="overflow-x-auto rounded-xl">
                  <table className="w-full min-w-[480px] text-right text-xs">
                    <thead>
                      <tr className="border-b border-slate-300/70 text-[10px] font-black text-gray-500">
                        <th className="px-3 py-2.5">{isAr ? 'الخامة' : 'Material'}</th>
                        <th className="px-3 py-2.5 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
                        <th className="px-3 py-2.5 text-center">{isAr ? 'السعر' : 'Price'}</th>
                        <th className="px-3 py-2.5 text-left">{isAr ? 'الإجمالي' : 'Total'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300/50">
                      {previewProduct.rawMaterials.map((rm, idx) => (
                        <tr key={`rm-${rm.itemName}-${idx}`} className="font-bold text-gray-700 transition-colors hover:bg-white/30">
                          <td className="px-3 py-3">{rm.itemName}</td>
                          <td className="px-3 py-3 text-center">{rm.quantity} {rm.isPercentage ? '%' : ''}</td>
                          <td className="px-3 py-3 text-center">{rm.pricePerUnit}</td>
                          <td className="px-3 py-3 text-left font-black text-emerald-700">
                            {(rm.isPercentage ? (rm.quantity / 100 * (rm.pricePerUnit || 0)) : (rm.quantity * (rm.pricePerUnit || 0))).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                      {previewProduct.rawMaterials.length === 0 && (
                        <tr><td colSpan={4} className="px-3 py-5 text-center text-xs font-medium text-gray-500">{isAr ? 'لا توجد خامات مسجلة' : 'No materials recorded'}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sections Table */}
              <div className="space-y-4 rounded-2xl border border-slate-300/70 bg-[var(--bg)] p-4">
                <h3 className="flex items-center gap-2 text-sm font-black text-gray-800">
                  <Settings className="text-orange-500" /> {isAr ? 'تفاصيل الأقسام' : 'Sections Details'}
                </h3>
                <div className="overflow-x-auto rounded-xl">
                  <table className="w-full min-w-[580px] text-right text-xs">
                    <thead>
                      <tr className="border-b border-slate-300/70 text-[10px] font-black text-gray-500">
                        <th className="px-3 py-2.5">{isAr ? 'القسم' : 'Section'}</th>
                        <th className="px-3 py-2.5">{isAr ? 'الماكينات' : 'Machines'}</th>
                        <th className="px-3 py-2.5 text-center">{isAr ? 'الوقت' : 'Time'}</th>
                        <th className="px-3 py-2.5 text-center">{isAr ? 'العمال' : 'Workers'}</th>
                        <th className="px-3 py-2.5 text-left">{isAr ? 'التكلفة' : 'Cost'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300/50">
                      {previewProduct.sections.map((s, idx) => {
                        const section = sections.find(sec => sec.name === s.sectionName);
                        const machineCost = (s.machines || []).reduce((machineSum, m) => {
                          const machine = machines.find(mac => mac.id === m.machineId);
                          return machineSum + ((machine?.operatingCostPerHour || 0) * (m.hours || 0));
                        }, 0);
                        const opCost = (section?.operatingCostPerHour || 0) * ((s.minutes || 0) / 60);
                        const sectionAvgHourlyRate = section ? getSectionAvgHourlyRate(section.id) : averageHourlyRate;
                        const laborCost = sectionAvgHourlyRate * ((s.minutes || 0) / 60) * (s.workersCount || 0);
                        return (
                          <tr key={s.id || `preview-section-${idx}`} className="font-bold text-gray-700 transition-colors hover:bg-white/30">
                            <td className="px-3 py-3">{s.sectionName}</td>
                            <td className="px-3 py-3">
                              {(s.machines || []).filter(m => m.machineId).map((m, machineIdx) => {
                                const machine = machines.find(mac => mac.id === m.machineId);
                                return (
                                  <div key={m.id || machineIdx} className="text-[9px] text-gray-500">
                                      {(machine?.name || (isAr ? 'ماكينة' : 'Machine'))} - {m.hours || 0} {isAr ? 'ساعة' : 'Hrs'}
                                  </div>
                                );
                              })}
                            </td>
                            <td className="px-3 py-3 text-center">{(s.minutes / 60).toFixed(1)} {isAr ? 'ساعة' : 'Hrs'}</td>
                            <td className="px-3 py-3 text-center">{s.workersCount}</td>
                            <td className="px-3 py-3 text-left font-black text-orange-700">
                              {(opCost + laborCost + machineCost).toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                      {previewProduct.sections.length === 0 && (
                        <tr><td colSpan={5} className="px-3 py-5 text-center text-xs font-medium text-gray-500">{isAr ? 'لا توجد أقسام مرتبطة بالمنتج' : 'No sections assigned to this product'}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full rounded-3xl border border-white/60 bg-[var(--bg)] p-4 shadow-sm md:p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-300/70 pb-5">
            <h2 className="flex items-center gap-3 text-lg font-black text-gray-800 md:text-xl">
              <Package className="text-blue-600" size={21} />
              {editingProduct?.id ? (isAr ? 'تعديل منتج' : 'Edit Product') : (isAr ? 'إضافة منتج جديد' : 'New Product')}
            </h2>
            <div className="rounded-xl neu-inset px-3 py-2 font-mono text-xs font-black text-blue-700">
              #{editingProduct?.code}
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-6">
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,2fr)]">
              <section className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
                <h3 className="bg-[var(--zanoun-primary)] px-3 py-2 text-[10px] font-black text-white">
                  {isAr ? 'صور المنتج' : 'Product Images'}
                </h3>
                <div className="space-y-3 p-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (editingProduct?.id && editingProductImages.length) {
                        openProductGallery(editingProduct.id, undefined, 0, editingProductImages);
                      }
                    }}
                    className="block w-full overflow-hidden rounded-lg border border-slate-300 bg-[var(--bg)]"
                    title={isAr ? 'عرض الصور' : 'View images'}
                  >
                    {editingProductImages[0]
                      ? <img loading="lazy" decoding="async" src={editingProductImages[0]} className="h-48 w-full object-contain md:h-56" alt={editingProduct.name || ''} />
                      : <ProductImagePlaceholder isAr={isAr} className="h-48 w-full md:h-56" />}
                  </button>
                  <input
                    ref={productImageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleProductImageUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => productImageInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-[10px] font-black text-white shadow-sm transition hover:bg-blue-700"
                    >
                      <ImagePlus size={14} />
                      {isAr ? 'اختيار صور من الجهاز' : 'Choose images from device'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowImageUrlInput(previous => !previous)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[10px] font-black text-slate-700 transition hover:bg-slate-50"
                    >
                      <Upload size={13} />
                      {isAr ? 'إدخال رابط' : 'Enter URL'}
                    </button>
                  </div>
                  {showImageUrlInput && (
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={editingProduct?.image || ''}
                        onChange={event => {
                          const image = event.target.value;
                          setEditingProduct(previous => {
                            if (!previous) return previous;
                            const images = image
                              ? [image, ...(previous.images || []).filter(existing => existing !== previous.image && existing !== image)]
                              : (previous.images || []).filter(existing => existing !== previous.image);
                            return { ...previous, image, images };
                          });
                        }}
                        placeholder={isAr ? 'رابط الصورة (اختياري)' : 'Image URL (optional)'}
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                      <button type="button" onClick={() => setShowImageUrlInput(false)} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-black text-white">
                        {isAr ? 'تم' : 'Done'}
                      </button>
                    </div>
                  )}
                  {editingProductImages.length > 0 && (
                    <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                      {editingProductImages.map((image, index) => (
                        <div key={`${index}-${image.slice(0, 40)}`} className={`relative h-14 w-14 overflow-hidden rounded-md border-2 ${index === 0 ? 'border-blue-600' : 'border-slate-300'}`}>
                          <button
                            type="button"
                            onClick={() => handleSetPrimaryProductImage(index)}
                            className="h-full w-full"
                            title={index === 0 ? (isAr ? 'الصورة الرئيسية' : 'Primary image') : (isAr ? 'تعيين كصورة رئيسية' : 'Set as primary image')}
                          >
                            <img src={image} alt="" className="h-full w-full object-cover" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveProductImage(index)}
                            className="absolute right-0.5 top-0.5 rounded bg-white/95 px-1 text-[10px] font-black text-red-600 shadow"
                            aria-label={isAr ? 'حذف الصورة' : 'Remove image'}
                            title={isAr ? 'حذف الصورة' : 'Remove image'}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-slate-500">
                    {isAr ? 'يمكن تحديد عدة صور من الجهاز، والصورة الأولى هي التي تظهر في الجدول.' : 'Select multiple images from your device; the first image is shown in the table.'}
                  </p>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="relative space-y-2 rounded-xl border border-slate-300 bg-white p-3 shadow-sm">
                  <label className="block border-b border-slate-200 pb-2 text-[10px] font-black text-slate-600">{isAr ? 'اسم المنتج' : 'Product Name'}</label>
                  <input
                    ref={productNameInputRef}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    value={editingProduct?.name || ''}
                    onFocus={() => setIsProductNameFocused(true)}
                    onBlur={() => window.setTimeout(() => setIsProductNameFocused(false), 120)}
                    onKeyDown={handleProductNameKeyDown}
                    onChange={event => {
                      setActiveProductNameSuggestion(0);
                      setIsProductNameFocused(true);
                      setEditingProduct({ ...editingProduct, name: event.target.value });
                    }}
                    autoComplete="off"
                    required
                  />
                  {isProductNameFocused && productNameSuggestions.length > 0 && (
                    <div role="listbox" className="absolute inset-x-3 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-300 bg-white py-1 shadow-xl">
                      {productNameSuggestions.map((product, index) => (
                        <button
                          key={product.id}
                          type="button"
                          role="option"
                          aria-selected={index === activeProductNameSuggestion}
                          onMouseDown={event => event.preventDefault()}
                          onMouseEnter={() => setActiveProductNameSuggestion(index)}
                          onClick={() => selectProductNameSuggestion(product)}
                          className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-xs font-bold transition ${index === activeProductNameSuggestion ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}
                        >
                          <span className="truncate">{product.name}</span>
                          <span className="shrink-0 font-mono text-[10px] text-indigo-500">#{product.code}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2 rounded-2xl neu-inset p-4 md:col-span-2">
                  <label className="px-1 text-[10px] font-black text-gray-500">{isAr ? 'المواصفات الفنية' : 'Technical Specs'}</label>
                  <NumberedSpecsInput 
                    value={editingProduct?.technicalSpecs || ''}
                    onChange={val => setEditingProduct({...editingProduct, technicalSpecs: val})}
                    isAr={isAr}
                    suggestions={productSpecsSuggestions}
                  />
                </div>

                <div className="space-y-2 rounded-2xl neu-inset p-4">
                  <label className="px-1 text-[10px] font-black text-gray-500">{isAr ? 'الحد الأدنى' : 'Min Qty'}</label>
                  <input 
                    type="number"
                    min="0"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-black text-red-600 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    value={editingProduct?.minQuantity || 0}
                    onChange={e => setEditingProduct({...editingProduct, minQuantity: parseInt(e.target.value)})}
                  />
                </div>
              </div>
            </div>

            <section className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
              <h3 className="bg-[var(--zanoun-primary)] px-4 py-2.5 text-xs font-black text-white">
                {isAr ? 'بيانات جدول مخزن المنتجات' : 'Product Store Table Details'}
              </h3>
              <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 xl:grid-cols-5">
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-slate-600">{isAr ? 'العميل' : 'Client'}</label>
                  <input
                    list="finished-product-client-options"
                    value={editingProduct?.clientName ?? editingProduct?.orderHistory?.[0]?.clientName ?? ''}
                    onChange={event => setEditingProduct({ ...editingProduct, clientName: event.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder={isAr ? 'اسم العميل' : 'Client name'}
                  />
                  <datalist id="finished-product-client-options">
                    {clients.filter(client => client.type === 'customer').map(client => (
                      <option key={client.id} value={client.name} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-slate-600">{isAr ? 'المندوب' : 'Representative'}</label>
                  <input
                    list="finished-product-representative-options"
                    value={editingProduct?.representative ?? editingProduct?.orderHistory?.[0]?.representative ?? ''}
                    onChange={event => setEditingProduct({ ...editingProduct, representative: event.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder={isAr ? 'اسم المندوب' : 'Representative name'}
                  />
                  <datalist id="finished-product-representative-options">
                    {salesReps.map(rep => <option key={rep.id} value={rep.name} />)}
                  </datalist>
                </div>
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-slate-600">{isAr ? 'التاريخ' : 'Date'}</label>
                  <input
                    type="date"
                    value={editingProduct?.date ?? editingProduct?.orderHistory?.[0]?.date ?? ''}
                    onChange={event => setEditingProduct({ ...editingProduct, date: event.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-slate-600">{isAr ? 'رقم العرض' : 'Quotation Number'}</label>
                  <input
                    value={editingProduct?.quotationNumber ?? editingProduct?.orderHistory?.[0]?.quotationNumber ?? ''}
                    onChange={event => setEditingProduct({ ...editingProduct, quotationNumber: event.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder={isAr ? 'رقم العرض' : 'Quotation number'}
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-slate-600">{isAr ? 'السعر' : 'Price'}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingProduct?.sellingPrice ?? editingProduct?.orderHistory?.[0]?.unitPrice ?? ''}
                    onChange={event => setEditingProduct({ ...editingProduct, sellingPrice: Number(event.target.value) })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-black text-emerald-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <p className="px-4 pb-3 text-[10px] text-slate-500">
                {isAr
                  ? 'إجمالي السجلات والإجراءات في الجدول تُحسب تلقائيًا، وكود المنتج مُنشأ تلقائيًا.'
                  : 'The table total and actions are generated automatically; the product code is generated automatically.'}
              </p>
            </section>

            <div className="space-y-8">
              <div className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <Layers size={16} className="text-blue-600" />
                  <h3 className="text-sm font-black text-gray-800">{isAr ? 'الخامات المستهلكة وتكلفتها' : 'Raw Materials & Cost'}</h3>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-300/70 bg-[var(--bg)]">
                  <table className="w-full text-right text-[11px] text-gray-600">
                    <thead>
                      <tr className="bg-slate-200/70 text-gray-600 text-[10px]">
                        <th className="px-4 py-3 text-left">{isAr ? 'اسم الخامة' : 'Material'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'السعر / الوحدة' : 'Price / Unit'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'الكمية' : 'Quantity'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'الوحدة' : 'Unit'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'الإجمالي' : 'Subtotal'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'إجراء' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300/60">
                      {editingProduct?.rawMaterials?.map((rm, idx) => (
                        <tr key={rm.id || idx} className="transition-colors hover:bg-white/30">
                          <td className="px-4 py-3">
                            <input
                              className="w-full p-2 rounded-2xl border border-gray-200 bg-white text-xs font-bold outline-none"
                              value={rm.itemName}
                              onChange={e => updateRawMaterial(idx, 'itemName', e.target.value)}
                              placeholder={isAr ? 'اسم الخامة' : 'Material name'}
                            />
                          </td>
                          <td className="px-4 py-3 text-center">
                            <input
                              type="number"
                              className="w-full p-2 rounded-2xl border border-gray-200 bg-white text-xs font-black outline-none text-indigo-600"
                              value={rm.pricePerUnit || ''}
                              onChange={e => updateRawMaterial(idx, 'pricePerUnit', parseFloat(e.target.value))}
                            />
                          </td>
                          <td className="px-4 py-3 text-center">
                            <input
                              type="number"
                              className="w-full p-2 rounded-2xl border border-gray-200 bg-white text-xs font-black outline-none"
                              value={rm.quantity || ''}
                              onChange={e => updateRawMaterial(idx, 'quantity', parseFloat(e.target.value))}
                            />
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => updateRawMaterial(idx, 'isPercentage', !rm.isPercentage)}
                              className={`px-3 py-2 rounded-2xl text-[10px] font-black transition-all ${rm.isPercentage ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}
                            >
                              %
                            </button>
                          </td>
                          <td className="px-4 py-3 text-center font-black text-emerald-600">
                            {rm.isPercentage ? ((rm.quantity || 0) / 100 * (rm.pricePerUnit || 0)).toFixed(2) : ((rm.quantity || 0) * (rm.pricePerUnit || 0)).toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button type="button" onClick={() => removeRawMaterial(idx)} className="p-2 rounded-2xl bg-red-50 text-red-500 transition-colors hover:bg-red-100">
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <Settings size={16} className="text-orange-600" />
                  <h3 className="text-sm font-black text-gray-800">{isAr ? 'تكلفة تشغيل الأقسام' : 'Departments Operating Cost'}</h3>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-300/70 bg-[var(--bg)]">
                  <table className="w-full text-right text-[11px] text-gray-600">
                    <thead>
                      <tr className="bg-slate-200/70 text-gray-600 text-[10px]">
                        <th className="px-4 py-3 text-left">{isAr ? 'القسم' : 'Section'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'الماكينات' : 'Machines'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'الوقت (ساعة)' : 'Time (Hrs)'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'العمال' : 'Workers'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'تكلفة التشغيل' : 'Operating Cost'}</th>
                        <th className="px-4 py-3 text-center">{isAr ? 'إجراء' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300/60">
                      {editingProduct?.sections?.map((s, idx) => (
                        <tr key={s.id || idx} className="transition-colors hover:bg-white/30">
                          <td className="px-4 py-3">
                            <select 
                              className="w-full p-2 rounded-2xl border border-gray-200 bg-white text-xs font-black outline-none"
                              value={s.sectionName}
                              onChange={e => updateSection(idx, 'sectionName', e.target.value)}
                            >
                              <option value="">{isAr ? 'اختر قسم...' : 'Select section...'}</option>
                              {sections.map(sec => <option key={sec.id} value={sec.name}>{sec.name}</option>)}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <div className="space-y-2">
                              {(s.machines || []).map((m, machineIdx) => (
                                <div key={m.id || machineIdx} className="flex items-center gap-2">
                                  <select
                                    className="flex-1 p-2 rounded-2xl border border-gray-200 bg-white text-xs font-black outline-none"
                                    value={m.machineId}
                                    onChange={e => updateSectionMachine(idx, machineIdx, 'machineId', e.target.value)}
                                  >
                                    <option value="">{isAr ? 'اختر ماكينة' : 'Select machine'}</option>
                                    {machines.map(machine => (
                                      <option key={machine.id} value={machine.id}>{machine.name}</option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    step="0.1"
                                    className="w-20 p-2 rounded-2xl border border-gray-200 bg-white text-xs font-black outline-none"
                                    value={m.hours || ''}
                                    onChange={e => updateSectionMachine(idx, machineIdx, 'hours', parseFloat(e.target.value))}
                                    placeholder={isAr ? 'ساعة' : 'Hrs'}
                                  />
                                  <button type="button" onClick={() => removeMachineFromSection(idx, machineIdx)} className="p-2 rounded-2xl bg-red-50 text-red-500 transition-colors hover:bg-red-100">
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              ))}
                              <button type="button" onClick={() => addMachineToSection(idx)} className="w-full py-2 rounded-2xl bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-widest">
                                {isAr ? 'إضافة ماكينة' : 'Add Machine'}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <input
                              type="number"
                              step="0.1"
                              className="w-full p-2 rounded-2xl border border-gray-200 bg-white text-xs font-black outline-none"
                              value={s.minutes ? (s.minutes / 60).toFixed(1) : ''}
                              onChange={e => updateSection(idx, 'minutes', Math.round(parseFloat(e.target.value) * 60))}
                            />
                          </td>
                          <td className="px-4 py-3 text-center">
                            <input
                              type="number"
                              className="w-full p-2 rounded-2xl border border-gray-200 bg-white text-xs font-black outline-none"
                              value={s.workersCount || ''}
                              onChange={e => updateSection(idx, 'workersCount', parseInt(e.target.value))}
                            />
                          </td>
                          <td className="px-4 py-3 text-center font-black text-orange-600">
                            {(() => {
                              const section = sections.find(sec => sec.name === s.sectionName);
                                  const machineCost = (s.machines || []).reduce((machineSum, m) => {
                                    const machine = machines.find(mac => mac.id === m.machineId);
                                    return machineSum + ((machine?.operatingCostPerHour || 0) * (m.hours || 0));
                                  }, 0);
                                  const opCost = (section?.operatingCostPerHour || 0) * ((s.minutes || 0) / 60);
                                  const sectionAvgHourlyRate = section ? getSectionAvgHourlyRate(section.id) : averageHourlyRate;
                                  const laborCost = sectionAvgHourlyRate * ((s.minutes || 0) / 60) * (s.workersCount || 0);
                                  return (opCost + laborCost + machineCost).toFixed(2);
                            })()}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button type="button" onClick={() => removeSection(idx)} className="p-2 rounded-2xl bg-red-50 text-red-500 transition-colors hover:bg-red-100">
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-slate-300/70 pt-5">
              {/* Cost Summary Bar */}
              <div className="flex items-center justify-between gap-4 rounded-2xl neu-inset p-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                    <Package size={18} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1">
                      {isAr ? 'إجمالي تكلفة المنتج' : 'Total Product Cost'}
                    </p>
                    <p className="text-lg font-black text-emerald-700 leading-none">
                      {calculatedCosts.total.toFixed(2)} <span className="text-xs">{settings.currency}</span>
                    </p>
                  </div>
                </div>
                
                <button 
                  type="button"
                  onClick={() => setShowCostSummary(!showCostSummary)}
                  className={`p-3 neu-button rounded-2xl transition-all ${showCostSummary ? 'text-indigo-600 rotate-180' : 'text-gray-400'}`}
                >
                  <ArrowRight size={20} className="-rotate-90" />
                </button>
              </div>

              {/* Expandable Cost Breakdown */}
              <AnimatePresence>
                {showCostSummary && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-1 gap-3 rounded-2xl neu-inset p-4 md:grid-cols-3">
                      <div className="space-y-1">
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تكلفة الخامات' : 'Materials Cost'}</p>
                        <p className="text-sm font-black text-gray-700">{calculatedCosts.materials.toFixed(2)} {settings.currency}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تكلفة العمالة' : 'Labor Cost'}</p>
                        <p className="text-sm font-black text-gray-700">{calculatedCosts.labor.toFixed(2)} {settings.currency}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تكلفة التشغيل' : 'Operating Cost'}</p>
                        <p className="text-sm font-black text-gray-700">{calculatedCosts.operating.toFixed(2)} {settings.currency}</p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setActiveSubTab('list')} className="rounded-xl neu-button px-5 py-2.5 text-sm font-black text-gray-600 transition-colors hover:text-gray-900">
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" disabled={isSavingProduct} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-black text-white shadow-sm transition-colors hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60">
                  <Plus size={16} /> {isSavingProduct ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ المنتج' : 'Save product')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {createPortal(
        <AnimatePresence>
          {galleryProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm md:p-8"
            onClick={closeProductGallery}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              role="dialog"
              aria-modal="true"
              aria-label={isAr ? `صورة المنتج ${galleryProduct.name}` : `${galleryProduct.name} product image`}
              className="w-full max-w-5xl overflow-hidden rounded-2xl border border-white/20 bg-[var(--bg)] p-3 shadow-2xl md:p-5"
              onClick={event => event.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="rounded-lg neu-inset px-3 py-1.5 text-[10px] font-bold text-gray-600">
                  {galleryImagesOverride !== null ? `${galleryImageIndex + 1} / ${galleryImages.length}` : `${galleryProductIndex + 1} / ${filteredProducts.length}`}
                </span>
                <button
                  type="button"
                  onClick={closeProductGallery}
                  className="flex h-9 w-9 items-center justify-center rounded-xl neu-button text-gray-600 transition-colors hover:text-red-600"
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                  title={isAr ? 'إغلاق' : 'Close'}
                >
                  <XCircle size={18} />
                </button>
              </div>

              <div
                className={`relative flex h-[min(68vh,680px)] min-h-[260px] items-center justify-center overflow-hidden rounded-xl neu-inset p-3 md:min-h-[400px] ${galleryImages.length > 0 ? galleryImageZoom > 1 ? (galleryImageIsDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in' : ''}`}
                onWheel={handleGalleryImageWheel}
                onPointerDown={handleGalleryImagePointerDown}
                onPointerMove={handleGalleryImagePointerMove}
                onPointerUp={handleGalleryImagePointerUp}
                onPointerCancel={handleGalleryImagePointerUp}
                onDragStart={event => event.preventDefault()}
                title={isAr ? 'استخدم عجلة الماوس لتكبير أو تصغير الصورة' : 'Use the mouse wheel to zoom the image'}
                style={{ touchAction: 'none' }}
              >
                {galleryImages.length > 0 ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={galleryImages[Math.min(galleryImageIndex, galleryImages.length - 1)]}
                    className="h-full w-full select-none object-contain"
                    style={{
                      transform: `translate(${galleryImagePan.x}px, ${galleryImagePan.y}px) scale(${galleryImageZoom})`,
                      transformOrigin: 'center center',
                      transition: galleryImageIsDragging ? 'none' : 'transform 120ms ease-out'
                    }}
                    alt={`${galleryProduct.name} ${galleryImageIndex + 1}`}
                    draggable={false}
                  />
                ) : (
                  <ProductImagePlaceholder isAr={isAr} className="h-full w-full rounded-lg" />
                )}
                {galleryImages.length > 0 && galleryImageZoom !== 1 && (
                  <span className="absolute bottom-3 left-3 rounded-lg bg-slate-900/75 px-2 py-1 text-xs font-bold text-white" aria-live="polite">
                    {Math.round(galleryImageZoom * 100)}%
                  </span>
                )}
                {(galleryImagesOverride !== null ? galleryImages.length > 1 : filteredProducts.length > 1) && (
                  <>
                    <button
                      type="button"
                      onClick={() => galleryImagesOverride !== null ? setGalleryImageIndex(index => (index - 1 + galleryImages.length) % galleryImages.length) : navigateProductGallery(-1)}
                      className={`absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-gray-800 shadow-lg transition hover:bg-white ${isAr ? 'right-3' : 'left-3'}`}
                      aria-label={galleryImagesOverride !== null ? (isAr ? 'الصورة السابقة' : 'Previous image') : (isAr ? 'المنتج السابق' : 'Previous product')}
                      title={galleryImagesOverride !== null ? (isAr ? 'الصورة السابقة' : 'Previous image') : (isAr ? 'السابق' : 'Previous')}
                    >
                      {isAr ? <ChevronRight size={22} /> : <ChevronLeft size={22} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryImagesOverride !== null ? setGalleryImageIndex(index => (index + 1) % galleryImages.length) : navigateProductGallery(1)}
                      className={`absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-gray-800 shadow-lg transition hover:bg-white ${isAr ? 'left-3' : 'right-3'}`}
                      aria-label={galleryImagesOverride !== null ? (isAr ? 'الصورة التالية' : 'Next image') : (isAr ? 'المنتج التالي' : 'Next product')}
                      title={galleryImagesOverride !== null ? (isAr ? 'الصورة التالية' : 'Next image') : (isAr ? 'التالي' : 'Next')}
                    >
                      {isAr ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}
                    </button>
                  </>
                )}
              </div>

              {galleryImages.length > 1 && (
                <div className="mt-3 flex max-w-full gap-2 overflow-x-auto pb-1" role="group" aria-label={isAr ? 'صور المنتج' : 'Product images'}>
                  {galleryImages.map((image, imageIndex) => (
                    <button key={`${imageIndex}-${image.slice(0, 24)}`} type="button" onClick={() => setGalleryImageIndex(imageIndex)} className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${imageIndex === galleryImageIndex ? 'border-blue-600' : 'border-slate-300'}`} aria-label={isAr ? `الصورة ${imageIndex + 1}` : `Image ${imageIndex + 1}`} aria-pressed={imageIndex === galleryImageIndex}>
                      <img loading="lazy" decoding="async" src={image} className="h-full w-full object-cover" alt="" />
                    </button>
                  ))}
                </div>
              )}

              <div className="pt-4 text-center">
                <h2 className="text-base font-black text-gray-800 md:text-lg">{galleryProduct.name}</h2>
                <p className="mt-1 text-sm font-black text-emerald-700">
                  {galleryProduct.sellingPrice || 0} {settings.currency}
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-blue-700">#{galleryProduct.code}</p>
                <p className="mt-1 text-xs font-bold text-slate-500">{isAr ? 'العميل' : 'Client'}: {galleryClientName || '-'}</p>
              </div>
            </motion.div>
          </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Section Picker Modal */}
      <AnimatePresence>
        {showSectionPicker && (
        <div 
          className="fixed bg-white z-[9999] overflow-y-auto scrollbar-right"
          style={{
            top: 'var(--header-height)',
            bottom: 'var(--ticker-height)',
            left: isAr ? '0' : 'var(--sidebar-width)',
            right: isAr ? 'var(--sidebar-width)' : '0',
          }}
        >
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="w-full min-h-full p-8 md:p-12 relative bg-white"
            >
              <div className="flex justify-between items-center mb-8">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 neu-button rounded-2xl flex items-center justify-center text-indigo-600">
                    <Cpu size={24} />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black text-gray-700">{isAr ? 'أقسام الإنتاج' : 'Production Sections'}</h2>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">{isAr ? 'اختر الأقسام وحدد ساعات التشغيل' : 'Select sections and set operating hours'}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowSectionPicker(false)}
                  className="p-3 neu-button rounded-xl text-gray-400 active:scale-95 transition-all"
                >
                  <XCircle size={20} />
                </button>
              </div>

              <div className="space-y-4">
                {sections.map(section => {
                  const existing = editingProduct?.sections?.find(s => s.sectionName === section.name);
                  return (
                    <div key={section.id} className={`neu-inset p-4 rounded-2xl flex items-center justify-between transition-all ${existing ? 'bg-indigo-50/50 border-indigo-200' : ''}`}>
                      <div className="flex items-center gap-4">
                        <input 
                          type="checkbox"
                          className="w-5 h-5 rounded-lg accent-indigo-600 cursor-pointer"
                          checked={!!existing}
                          onChange={(e) => {
                            const current = [...(editingProduct?.sections || [])];
                            if (e.target.checked) {
                              if (!existing) {
                                current.push({ sectionName: section.name, minutes: 0, workersCount: 1, machinesCount: 1 });
                              }
                            } else {
                              const idx = current.findIndex(s => s.sectionName === section.name);
                              if (idx !== -1) current.splice(idx, 1);
                            }
                            setEditingProduct({ ...editingProduct, sections: current });
                          }}
                        />
                        <div>
                          <p className="text-sm font-black text-gray-700">{section.name}</p>
                          <p className="text-[10px] font-bold text-gray-400 uppercase">{isAr ? 'تكلفة الساعة:' : 'Hourly Cost:'} {section.operatingCostPerHour || 0} {settings.currency}</p>
                        </div>
                      </div>

                      {existing && (
                        <div className="flex items-center gap-3">
                          <div className="space-y-1">
                            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest block text-center">{isAr ? 'ساعات التشغيل' : 'Op. Hours'}</label>
                            <input 
                              type="number"
                              step="0.1"
                              className="w-24 p-2 neu-inset rounded-xl outline-none font-black text-indigo-600 text-center text-xs border-none"
                              value={existing.minutes ? (existing.minutes / 60).toFixed(1) : ''}
                              onChange={e => {
                                const current = [...(editingProduct?.sections || [])];
                                const idx = current.findIndex(s => s.sectionName === section.name);
                                if (idx !== -1) {
                                  current[idx] = { ...current[idx], minutes: Math.round(parseFloat(e.target.value || '0') * 60) };
                                  setEditingProduct({ ...editingProduct, sections: current });
                                }
                              }}
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest block text-center">{isAr ? 'عدد الماكينات' : 'Machines'}</label>
                            <input 
                              type="number"
                              className="w-16 p-2 neu-inset rounded-xl outline-none font-black text-indigo-600 text-center text-xs border-none"
                              value={existing.machinesCount || 1}
                              onChange={e => {
                                const current = [...(editingProduct?.sections || [])];
                                const idx = current.findIndex(s => s.sectionName === section.name);
                                if (idx !== -1) {
                                  current[idx] = { ...current[idx], machinesCount: parseInt(e.target.value || '1') };
                                  setEditingProduct({ ...editingProduct, sections: current });
                                }
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-8 pt-6 border-t border-gray-100 flex justify-end">
                <button 
                  onClick={() => setShowSectionPicker(false)}
                  className="px-10 py-3 neu-button rounded-xl text-indigo-600 font-black active:scale-95 transition-all text-xs"
                >
                  {isAr ? 'تم' : 'Done'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default FinishedProducts;
