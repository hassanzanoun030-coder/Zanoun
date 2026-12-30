import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock3,
  Grid2X2,
  Grid3X3,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  List,
  Maximize2,
  Pencil,
  Pause,
  Play,
  Plus,
  ScanText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { useApp, useAppData } from '../AppContext';
import type { OperationOrder, ProductCatalogImage } from '../types';
import { generateId } from '../utils';
import { dbService } from '../dbService';
import { compressImageToDataUrl } from '../utils/imageCompression';
import { normalizeFinishedProductName } from '../src/lib/finishedProducts';
import { catalogImageTextMatches, normalizeCatalogSearchText, recognizeCatalogImageText, setCatalogOcrProgressListener } from '../src/utils/catalogImageOcr';
import ExpandableSearch from '../components/common/ExpandableSearch';
import { useTableToolbar } from '../components/common/TableToolbar';
import { reportingService } from '../services/reportingService';
import { pdfService } from '../services/pdfService';
import type { FinishedProduct } from '../types';

type CatalogView = 'automatic' | 'manual' | null;
type CatalogLayout = 'grid' | 'compact' | 'dense' | 'list' | 'photos';

const CATALOG_PAGE_SIZES = [10, 25, 50, 100, 200, 300];

interface CatalogDisplayImage extends ProductCatalogImage {
  image: string;
  productId: string;
  productName: string;
  description: string;
  isNew: boolean;
  sourceImage?: string;
}

interface CatalogForm {
  name: string;
  description: string;
  date: string;
  images: string[];
}

interface CatalogImageDeletionChange {
  original: FinishedProduct;
  removedManualEntries: Array<{ entry: ProductCatalogImage; index: number }>;
  addedExcludedKeys: string[];
}

const today = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const catalogDate = (value?: string) => /^\d{4}-\d{2}-\d{2}/.exec(value || '')?.[0] || today();

const imageKey = (value: string) => {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  return `${value.length}-${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`;
};

const formatDate = (value: string, isAr: boolean) => {
  const parsed = new Date(`${value}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(isAr ? 'ar' : 'en', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(parsed);
};

const catalogCardKey = (item: CatalogDisplayImage) => `${item.productId}:${item.id}`;

const normalizeExcelImage = (source: string): Promise<string> => {
  const dataMime = /^data:image\/(png|jpe?g);base64,/i.exec(source)?.[1];
  const urlExtension = !source.startsWith('data:')
    ? /\.([a-z0-9]+)$/i.exec(new URL(source, window.location.href).pathname)?.[1]?.toLowerCase()
    : undefined;
  if (dataMime || ['png', 'jpeg'].includes(urlExtension || '')) return Promise.resolve(source);

  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Could not prepare an image for Excel export'));
        return;
      }
      context.drawImage(image, 0, 0);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error('Could not load a catalog image for Excel export'));
    image.src = source;
  });
};

const Catalog: React.FC = () => {
  const { settings, user, confirm, saveFinishedProduct, setPageTitleContent, setSubHeaderContent, setSubHeaderActions, clearSidebarItemNew } = useApp();
  const { finishedProducts, operationOrders } = useAppData();
  const finishedProductsRef = useRef(finishedProducts);
  finishedProductsRef.current = finishedProducts;
  const [storedOperationOrders, setStoredOperationOrders] = useState<OperationOrder[]>([]);
  const isAr = settings.language === 'ar';
  const catalogCollator = useMemo(() => new Intl.Collator(isAr ? 'ar' : 'en', { numeric: true, sensitivity: 'base' }), [isAr]);
  const [view, setView] = useState<CatalogView>(null);
  const [layout, setLayout] = useState<CatalogLayout>('photos');
  const [query, setQuery] = useState('');
  const [searchImageText, setSearchImageText] = useState(false);
  const [recognizedTextByKey, setRecognizedTextByKey] = useState<Record<string, string>>({});
  const [ocrProgress, setOcrProgress] = useState<{ done: number; total: number; stage: 'indexing' | 'complete' | 'error'; detail: string } | null>(null);
  const [selectedCardKey, setSelectedCardKey] = useState<string | null>(null);
  const [selectedCardKeys, setSelectedCardKeys] = useState<string[]>([]);
  const [openImageMenuKey, setOpenImageMenuKey] = useState<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideDuration, setSlideDuration] = useState(5);
  const [repeatSlideshow, setRepeatSlideshow] = useState(true);
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(false);
  const [showSlideshowControls, setShowSlideshowControls] = useState(true);
  const controlsTimeout = useRef<number | null>(null);
  const [editingImage, setEditingImage] = useState<CatalogDisplayImage | null>(null);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const deletingProductIdRef = useRef<string | null>(null);
  const [form, setForm] = useState<CatalogForm>({ name: '', description: '', date: today(), images: [] });

  useEffect(() => {
    let active = true;
    dbService.getOperationOrders()
      .then(orders => {
        if (active) setStoredOperationOrders(orders);
      })
      .catch(error => console.warn('Could not load work-order images for the catalog:', error));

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
  }, [operationOrders, storedOperationOrders]);

  const images = useMemo<CatalogDisplayImage[]>(() => {
    const result: CatalogDisplayImage[] = [];
    for (const product of finishedProducts) {
      if (product.catalogExcluded) continue;
      const savedImages = product.catalogImages || [];
      const normalizedName = normalizeFinishedProductName(product.name);
      const sourceImages = Array.from(new Set([
        ...finishedProducts
          .filter(candidate => !candidate.catalogExcluded && normalizeFinishedProductName(candidate.name) === normalizedName)
          .flatMap(candidate => [candidate.image || '', ...(candidate.images || [])]),
        ...productOperationOrders.flatMap(order => (order.items || [])
          .filter(item => item.autoAddToProducts !== false && normalizeFinishedProductName(item.itemName) === normalizedName)
          .flatMap(item => [item.image || '', ...(item.images || [])])),
      ].filter(Boolean)));
      const excludedImageKeys = new Set(product.catalogExcludedImageKeys || []);
      const visibleSourceImages = sourceImages.filter(image => !excludedImageKeys.has(imageKey(image)));
      const sourceKeys = new Set(sourceImages.map(imageKey));

      visibleSourceImages.forEach((sourceImage, index) => {
        const sourceKey = imageKey(sourceImage);
        const saved = savedImages.find(entry => entry.source === 'product' && entry.sourceKey === sourceKey);
        result.push({
          id: saved?.id || `product-${product.id}-${index}`,
          productId: product.id,
          productName: product.name,
          description: product.catalogDescription || '',
          isNew: product.catalogIsNew ?? !!product.isNew,
          source: 'product',
          sourceKey,
          sourceImage,
          image: saved?.image || sourceImage,
          name: saved?.name || product.name,
          date: saved?.date || catalogDate(product.date),
        });
      });

      for (const saved of savedImages) {
        if (saved.source === 'manual') {
          if (saved.image) {
            result.push({
              ...saved,
              image: saved.image,
              productId: product.id,
              productName: product.name,
              description: product.catalogDescription || '',
              isNew: product.catalogIsNew ?? !!product.isNew,
            });
          }
          continue;
        }

        if (saved.source === 'product' && saved.sourceKey && !excludedImageKeys.has(saved.sourceKey) && !sourceKeys.has(saved.sourceKey) && saved.image) {
          result.push({
            ...saved,
            image: saved.image,
            productId: product.id,
            productName: product.name,
            description: product.catalogDescription || '',
            isNew: product.catalogIsNew ?? !!product.isNew,
          });
        }
      }
    }
    return result.sort((first, second) =>
      catalogCollator.compare(first.name, second.name)
      || catalogCollator.compare(first.productName, second.productName)
      || first.productId.localeCompare(second.productId)
      || first.id.localeCompare(second.id)
    );
  }, [catalogCollator, finishedProducts, productOperationOrders]);

  const ocrKeyByCard = useMemo(() => searchImageText
    ? new Map(images.map(item => [catalogCardKey(item), imageKey(item.image)]))
    : new Map<string, string>(), [images, searchImageText]);
  const uniqueOcrImages = useMemo(() => {
    const uniqueImages = new Map<string, string>();
    images.forEach(item => {
      const key = ocrKeyByCard.get(catalogCardKey(item));
      if (key && !uniqueImages.has(key)) uniqueImages.set(key, item.image);
    });
    return Array.from(uniqueImages.entries());
  }, [images, ocrKeyByCard]);

  const filteredImages = useMemo(() => {
    const normalizedQuery = normalizeCatalogSearchText(query);
    if (!normalizedQuery) return images;
    return images.filter(item => {
      const metadata = normalizeCatalogSearchText(`${item.name} ${item.productName} ${item.description} ${item.date}`);
      const ocrKey = ocrKeyByCard.get(catalogCardKey(item));
      return metadata.includes(normalizedQuery)
        || (searchImageText && catalogImageTextMatches(recognizedTextByKey[ocrKey || ''] || '', query));
    });
  }, [images, ocrKeyByCard, query, recognizedTextByKey, searchImageText]);

  useEffect(() => {
    if (!searchImageText) {
      setOcrProgress(null);
      setCatalogOcrProgressListener(null);
      return;
    }

    let active = true;
    setOcrProgress({ done: 0, total: uniqueOcrImages.length, stage: 'indexing', detail: '' });
    setCatalogOcrProgressListener(({ status }) => {
      if (active) {
        setOcrProgress(current => current ? { ...current, detail: status } : current);
      }
    });

    const indexImages = async () => {
      try {
        let done = 0;
        for (const [key, image] of uniqueOcrImages) {
          if (!active) return;
          const text = await recognizeCatalogImageText(image, key);
          if (!active) return;
          setRecognizedTextByKey(current => current[key] === text ? current : { ...current, [key]: text });
          done += 1;
          setOcrProgress(current => current ? { ...current, done } : current);
        }
        if (active) setOcrProgress(current => current ? { ...current, stage: 'complete', detail: '' } : current);
      } catch (error) {
        console.error('Failed to index catalog images for text search:', error);
        if (active) {
          setOcrProgress(current => current ? { ...current, stage: 'error', detail: '' } : current);
          toast.error(isAr ? 'تعذر فحص نصوص الصور. تحقق من اتصال الإنترنت ثم أعد المحاولة.' : 'Could not scan image text. Check your internet connection and try again.');
        }
      }
    };

    void indexImages();
    return () => {
      active = false;
      setCatalogOcrProgressListener(null);
    };
  }, [isAr, searchImageText, uniqueOcrImages]);

  const catalogToolbar = useTableToolbar({
    storageKey: 'catalog',
    total: filteredImages.length,
    defaultPageSize: 25,
    pageSizes: CATALOG_PAGE_SIZES,
    resetKey: query
  });
  const pagedImages = useMemo(
    () => catalogToolbar.slice(filteredImages),
    [catalogToolbar.slice, filteredImages]
  );
  useEffect(() => {
    clearSidebarItemNew('catalog');
  }, [clearSidebarItemNew]);

  useEffect(() => {
    setSlideIndex(index => Math.min(index, Math.max(0, filteredImages.length - 1)));
  }, [filteredImages.length]);

  useEffect(() => {
    if (selectedCardKey && !pagedImages.some(item => catalogCardKey(item) === selectedCardKey)) {
      setSelectedCardKey(null);
    }
  }, [pagedImages, selectedCardKey]);

  useEffect(() => {
    const visibleKeys = new Set(filteredImages.map(catalogCardKey));
    setSelectedCardKeys(current => {
      const next = current.filter(key => visibleKeys.has(key));
      return next.length === current.length ? current : next;
    });
  }, [filteredImages]);

  useEffect(() => {
    if (view) return;

    const handleCardNavigation = (event: KeyboardEvent) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      const target = event.target;
      if (target instanceof HTMLElement && (
        target.isContentEditable ||
        target.closest('input, textarea, select, [contenteditable="true"]')
      )) return;

      const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-catalog-card]'));
      if (!cards.length) return;
      event.preventDefault();

      const currentCard = cards.find(card => card.dataset.catalogCard === selectedCardKey);
      if (!currentCard) {
        const firstCard = cards.reduce((best, card) => {
          const rect = card.getBoundingClientRect();
          const bestRect = best.getBoundingClientRect();
          const position = event.key === 'ArrowRight' ? rect.left
            : event.key === 'ArrowLeft' ? -rect.right
              : event.key === 'ArrowDown' ? rect.top
                : -rect.bottom;
          const bestPosition = event.key === 'ArrowRight' ? bestRect.left
            : event.key === 'ArrowLeft' ? -bestRect.right
              : event.key === 'ArrowDown' ? bestRect.top
                : -bestRect.bottom;
          return position < bestPosition ? card : best;
        });
        setSelectedCardKey(firstCard.dataset.catalogCard || null);
        firstCard.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }

      const currentRect = currentCard.getBoundingClientRect();
      const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
      const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
      const center = (start: number, end: number) => (start + end) / 2;
      const currentPrimary = horizontal
        ? center(currentRect.left, currentRect.right)
        : center(currentRect.top, currentRect.bottom);
      const currentCrossStart = horizontal ? currentRect.top : currentRect.left;
      const currentCrossEnd = horizontal ? currentRect.bottom : currentRect.right;
      const candidates = cards
        .filter(card => card !== currentCard)
        .map(card => {
          const rect = card.getBoundingClientRect();
          const primary = horizontal ? center(rect.left, rect.right) : center(rect.top, rect.bottom);
          const delta = (primary - currentPrimary) * direction;
          if (delta <= 0) return null;

          const crossStart = horizontal ? rect.top : rect.left;
          const crossEnd = horizontal ? rect.bottom : rect.right;
          const overlaps = crossStart < currentCrossEnd && crossEnd > currentCrossStart;
          const crossDistance = Math.max(0, currentCrossStart - crossEnd, crossStart - currentCrossEnd);
          return { card, overlaps, score: delta + crossDistance * 4 };
        })
        .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null);
      const nextCard = candidates
        .filter(candidate => candidate.overlaps)
        .sort((a, b) => a.score - b.score)[0]?.card
        || candidates.sort((a, b) => a.score - b.score)[0]?.card;
      if (!nextCard) return;

      setSelectedCardKey(nextCard.dataset.catalogCard || null);
      nextCard.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    window.addEventListener('keydown', handleCardNavigation);
    return () => window.removeEventListener('keydown', handleCardNavigation);
  }, [selectedCardKey, view]);

  useEffect(() => {
    if (view !== 'automatic' || !isSlideshowPlaying || filteredImages.length === 0) return;
    const timer = window.setTimeout(() => {
      if (slideIndex + 1 >= filteredImages.length) {
        if (repeatSlideshow) setSlideIndex(0);
        else setIsSlideshowPlaying(false);
      } else {
        setSlideIndex(slideIndex + 1);
      }
    }, slideDuration * 1000);
    return () => window.clearTimeout(timer);
  }, [filteredImages.length, isSlideshowPlaying, repeatSlideshow, slideDuration, slideIndex, view]);

  useEffect(() => {
    if (view !== 'automatic' || !showSlideshowControls) return;
    controlsTimeout.current = window.setTimeout(() => setShowSlideshowControls(false), 3000);
    return () => {
      if (controlsTimeout.current !== null) window.clearTimeout(controlsTimeout.current);
    };
  }, [showSlideshowControls, view]);

  const revealSlideshowControls = useCallback(() => {
    setShowSlideshowControls(true);
    if (controlsTimeout.current !== null) window.clearTimeout(controlsTimeout.current);
    controlsTimeout.current = window.setTimeout(() => setShowSlideshowControls(false), 3000);
  }, []);

  useEffect(() => {
    if (!view) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSlideshowPlaying(false);
        setView(null);
      }
      if (event.key === 'ArrowRight') setSlideIndex(index => (index + 1) % Math.max(1, filteredImages.length));
      if (event.key === 'ArrowLeft') setSlideIndex(index => (index - 1 + filteredImages.length) % Math.max(1, filteredImages.length));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredImages.length, view]);

  const startAddProduct = useCallback(() => {
    setEditingImage(null);
    setForm({ name: '', description: '', date: today(), images: [] });
    setIsAddingProduct(true);
  }, []);

  const startEditImage = (item: CatalogDisplayImage) => {
    setEditingImage(item);
    setForm({ name: item.name, description: item.description, date: item.date, images: [item.image] });
    setIsAddingProduct(false);
  };

  const markCatalogProductAsSeen = useCallback(async (item: CatalogDisplayImage) => {
    if (!item.isNew) return;
    const product = finishedProducts.find(candidate => candidate.id === item.productId);
    if (!product || product.catalogIsNew === false) return;
    try {
      await saveFinishedProduct({ ...product, catalogIsNew: false });
    } catch (error) {
      console.error('Failed to mark catalog product as seen:', error);
      toast.error(isAr ? 'تعذر تحديث علامة المنتج الجديد' : 'Could not update the new product indicator');
    }
  }, [finishedProducts, isAr, saveFinishedProduct]);

  const removeProductFromCatalog = useCallback(async (item: CatalogDisplayImage) => {
    const product = finishedProducts.find(candidate => candidate.id === item.productId);
    if (!product || deletingProductIdRef.current) return;

    const confirmed = await confirm({
      title: isAr ? 'حذف من الكتالوج' : 'Remove from catalog',
      message: isAr
        ? `هل تريد إزالة "${product.name}" من الكتالوج؟ سيبقى المنتج محفوظًا في قائمة المنتجات وأوامر التشغيل.`
        : `Remove "${product.name}" from the catalog? It will remain in the products list and operation orders.`,
      type: 'danger'
    });
    if (!confirmed || deletingProductIdRef.current) return;

    deletingProductIdRef.current = product.id;
    setDeletingProductId(product.id);
    try {
      await saveFinishedProduct({ ...product, catalogExcluded: true, catalogIsNew: false });
      let undoToastId: string | number = '';
      undoToastId = toast.success(isAr ? 'تم حذف المنتج من الكتالوج' : 'Product removed from catalog', {
        duration: 2000,
        action: {
          label: isAr ? 'تراجع' : 'Undo',
          onClick: () => {
            toast.dismiss(undoToastId);
            void (async () => {
              if (deletingProductIdRef.current) return;
              deletingProductIdRef.current = product.id;
              setDeletingProductId(product.id);
              try {
                const current = finishedProductsRef.current.find(candidate => candidate.id === product.id) || product;
                await saveFinishedProduct({
                  ...current,
                  catalogExcluded: product.catalogExcluded,
                  catalogIsNew: product.catalogIsNew,
                });
                toast.success(isAr ? 'تمت استعادة المنتج إلى الكتالوج' : 'Product restored to the catalog');
              } catch (error) {
                console.error('Failed to undo catalog product deletion:', error);
                toast.error(isAr ? 'تعذرت استعادة المنتج إلى الكتالوج' : 'Could not restore the product to the catalog');
              } finally {
                deletingProductIdRef.current = null;
                setDeletingProductId(null);
              }
            })();
          },
        },
      });
    } catch (error) {
      console.error('Failed to remove product from catalog:', error);
      toast.error(isAr ? 'تعذر حذف المنتج من الكتالوج' : 'Could not remove product from catalog');
    } finally {
      deletingProductIdRef.current = null;
      setDeletingProductId(null);
    }
  }, [confirm, finishedProducts, isAr, saveFinishedProduct]);

  const removeCatalogImages = useCallback(async (items: CatalogDisplayImage[]) => {
    const uniqueItems = Array.from(new Map(items.map(item => [catalogCardKey(item), item])).values());
    if (!uniqueItems.length || deletingProductIdRef.current) return;

    const confirmed = await confirm({
      title: isAr ? 'حذف الصور المحددة' : 'Delete selected images',
      message: isAr
        ? `هل تريد حذف ${uniqueItems.length} صورة من الكتالوج؟ ستبقى المنتجات وصورها الأصلية محفوظة.`
        : `Delete ${uniqueItems.length} image${uniqueItems.length === 1 ? '' : 's'} from the catalog? Products and their original images will remain unchanged.`,
      type: 'danger'
    });
    if (!confirmed || deletingProductIdRef.current) return;

    deletingProductIdRef.current = 'catalog-images';
    setDeletingProductId('catalog-images');
    const changes = new Map<string, {
      original: FinishedProduct;
      removedManualEntries: Array<{ entry: ProductCatalogImage; index: number }>;
      removedManualIndexes: Set<number>;
      addedExcludedKeys: string[];
      excludedKeys: Set<string>;
    }>();
    const appliedChanges: CatalogImageDeletionChange[] = [];
    const restoreChange = async (change: CatalogImageDeletionChange) => {
      const current = finishedProductsRef.current.find(product => product.id === change.original.id) || change.original;
      const catalogImages = [...(current.catalogImages || [])];
      for (const { entry, index } of [...change.removedManualEntries].sort((first, second) => first.index - second.index)) {
        if (catalogImages.some(existing => existing.id === entry.id)) continue;
        catalogImages.splice(Math.min(index, catalogImages.length), 0, entry);
      }
      const removedKeys = new Set(change.addedExcludedKeys);
      await saveFinishedProduct({
        ...current,
        ...(change.removedManualEntries.length ? { catalogImages } : {}),
        ...(change.addedExcludedKeys.length ? {
          catalogExcludedImageKeys: (current.catalogExcludedImageKeys || []).filter(key => !removedKeys.has(key)),
        } : {}),
      });
    };
    const deletedCardKeys = new Set<string>();
    try {
      uniqueItems.forEach(item => {
        const product = finishedProducts.find(candidate => candidate.id === item.productId);
        if (!product) return;

        const change = changes.get(product.id) || {
          original: product,
          removedManualEntries: [],
          removedManualIndexes: new Set<number>(),
          addedExcludedKeys: [],
          excludedKeys: new Set(product.catalogExcludedImageKeys || []),
        };
        if (item.source === 'manual') {
          const entries = product.catalogImages || [];
          const index = entries.findIndex((entry, entryIndex) =>
            entry.id === item.id && entry.source === 'manual' && !change.removedManualIndexes.has(entryIndex)
          );
          if (index >= 0) {
            change.removedManualIndexes.add(index);
            change.removedManualEntries.push({ entry: entries[index], index });
            deletedCardKeys.add(catalogCardKey(item));
          }
          changes.set(product.id, change);
          return;
        }

        const sourceKey = item.sourceKey || imageKey(item.sourceImage || item.image);
        if (!change.excludedKeys.has(sourceKey)) {
          change.excludedKeys.add(sourceKey);
          change.addedExcludedKeys.push(sourceKey);
          deletedCardKeys.add(catalogCardKey(item));
        }
        changes.set(product.id, change);
      });

      for (const change of changes.values()) {
        if (!change.removedManualEntries.length && !change.addedExcludedKeys.length) continue;
        const updatedProduct: FinishedProduct = {
          ...change.original,
          ...(change.removedManualEntries.length ? {
            catalogImages: (change.original.catalogImages || []).filter((_, index) => !change.removedManualIndexes.has(index)),
          } : {}),
          ...(change.addedExcludedKeys.length ? {
            catalogExcludedImageKeys: Array.from(change.excludedKeys),
          } : {}),
        };
        await saveFinishedProduct(updatedProduct);
        appliedChanges.push({
          original: change.original,
          removedManualEntries: change.removedManualEntries,
          addedExcludedKeys: change.addedExcludedKeys,
        });
      }

      if (!appliedChanges.length) {
        toast.error(isAr ? 'تعذر العثور على الصور المحددة لحذفها' : 'The selected images could not be found');
        return;
      }
      setSelectedCardKeys(current => current.filter(key => !deletedCardKeys.has(key)));
      setSelectedCardKey(current => current && deletedCardKeys.has(current) ? null : current);
      setOpenImageMenuKey(null);
      let undoToastId: string | number = '';
      undoToastId = toast.success(isAr
        ? `تم حذف ${deletedCardKeys.size} صورة من الكتالوج`
        : `Deleted ${deletedCardKeys.size} image${deletedCardKeys.size === 1 ? '' : 's'} from the catalog`, {
        duration: 2000,
        action: {
          label: isAr ? 'تراجع' : 'Undo',
          onClick: () => {
            toast.dismiss(undoToastId);
            void (async () => {
              if (!appliedChanges.length || deletingProductIdRef.current) return;
              deletingProductIdRef.current = 'catalog-images';
              setDeletingProductId('catalog-images');
              try {
                for (const change of appliedChanges) await restoreChange(change);
                toast.success(isAr ? 'تمت استعادة الصور' : 'Images restored');
              } catch (error) {
                console.error('Failed to undo catalog image deletion:', error);
                toast.error(isAr ? 'تعذرت استعادة بعض الصور' : 'Could not restore some images');
              } finally {
                deletingProductIdRef.current = null;
                setDeletingProductId(null);
              }
            })();
          },
        },
      });
    } catch (error) {
      console.error('Failed to remove catalog images:', error);
      for (const change of appliedChanges.reverse()) {
        try {
          await restoreChange(change);
        } catch (rollbackError) {
          console.error('Failed to roll back a partial catalog image deletion:', rollbackError);
        }
      }
      toast.error(isAr ? 'تعذر حذف الصور المحددة من الكتالوج' : 'Could not remove the selected catalog images');
    } finally {
      deletingProductIdRef.current = null;
      setDeletingProductId(null);
    }
  }, [confirm, finishedProducts, isAr, saveFinishedProduct]);

  const chooseImages = async (files: File[]) => {
    if (!files.length) return;
    const imageFiles = files.filter(file => file.type.startsWith('image/'));
    if (!imageFiles.length || imageFiles.length !== files.length) {
      toast.error(isAr ? 'يرجى اختيار ملفات صور فقط' : 'Please select image files only');
      return;
    }
    try {
      const images = await Promise.all(imageFiles.map(file =>
        compressImageToDataUrl(file, { maxSize: 1440, quality: 0.82 })
      ));
      setForm(current => ({ ...current, images: editingImage ? images.slice(0, 1) : [...current.images, ...images] }));
    } catch (error) {
      console.error('Failed to process catalog product images:', error);
      toast.error(isAr ? 'تعذرت معالجة الصور' : 'Could not process the images');
    }
  };

  const saveImage = async () => {
    const imageList = Array.from(new Set(form.images.filter(Boolean)));
    if (!form.name.trim() || !form.date || !imageList.length) {
      toast.error(isAr ? 'أدخل اسم المنتج وتاريخه وأضف صورة واحدة على الأقل' : 'Enter a product name and date, and add at least one image');
      return;
    }

    setIsSaving(true);
    try {
      if (editingImage) {
        const product = finishedProducts.find(item => item.id === editingImage.productId);
        if (!product) throw new Error('Catalog product no longer exists');
        const entries = [...(product.catalogImages || [])];
        let updatedEntries: ProductCatalogImage[];
        if (editingImage.source === 'manual') {
          updatedEntries = entries.map(entry => entry.id === editingImage.id
            ? { ...entry, image: imageList[0], name: form.name.trim(), date: form.date }
            : entry);
        } else {
          const existing = entries.find(entry => entry.source === 'product' && entry.sourceKey === editingImage.sourceKey);
          const updated: ProductCatalogImage = {
            id: existing?.id || editingImage.id,
            source: 'product',
            sourceKey: editingImage.sourceKey,
            image: imageList[0],
            name: form.name.trim(),
            date: form.date,
          };
          updatedEntries = [...entries.filter(entry => entry.sourceKey !== editingImage.sourceKey), updated];
        }
        await saveFinishedProduct({
          ...product,
          catalogDescription: form.description.trim(),
          catalogImages: updatedEntries,
        });
        toast.success(isAr ? 'تم تحديث صورة الكتالوج' : 'Catalog image updated');
      } else {
        const code = await dbService.getNextFinishedProductCode();
        const product: FinishedProduct = {
          id: generateId(),
          code,
          name: form.name.trim(),
          catalogDescription: form.description.trim(),
          date: form.date,
          image: imageList[0],
          images: imageList,
          technicalSpecs: '',
          rawMaterials: [],
          sections: [],
          minQuantity: 0,
          stock: 0,
        };
        await saveFinishedProduct(product);
        toast.success(isAr ? 'تمت إضافة المنتج إلى الكتالوج' : 'Product added to the catalog');
      }
      setEditingImage(null);
      setIsAddingProduct(false);
    } catch (error) {
      console.error('Failed to save catalog product:', error);
      toast.error(isAr ? 'تعذر حفظ المنتج في الكتالوج' : 'Could not save the catalog product');
    } finally {
      setIsSaving(false);
    }
  };

  const activeImage = filteredImages[slideIndex];
  const modalOpen = isAddingProduct || !!editingImage;

  const handleExportExcel = useCallback(async () => {
    if (!filteredImages.length) {
      toast.error(isAr ? 'لا توجد صور لتصديرها' : 'There are no images to export');
      return;
    }

    try {
      const imageColumn = isAr ? 'الصورة' : 'Image';
      const rows = await Promise.all(filteredImages.map(async item => ({
        [isAr ? 'اسم المنتج' : 'Product']: item.name,
        [isAr ? 'المنتج المرتبط' : 'Linked product']: item.productName,
        [isAr ? 'الوصف' : 'Description']: item.description,
        [isAr ? 'التاريخ' : 'Date']: item.date,
        [imageColumn]: await normalizeExcelImage(item.image),
      })));
      await reportingService.exportGenericToExcel(
        rows,
        isAr ? 'الكتالوج' : 'Catalog',
        `Catalog_${today()}.xlsx`,
        settings.companyName,
        [30, 30, 48, 18, 24],
        isAr,
        user?.username,
        [imageColumn],
      );
    } catch (error) {
      console.error('Failed to export catalog to Excel:', error);
      toast.error(isAr ? 'تعذر تصدير الكتالوج إلى Excel' : 'Could not export the catalog to Excel');
    }
  }, [filteredImages, isAr, settings.companyName, user?.username]);

  const handleExportPDF = useCallback(async () => {
    if (!filteredImages.length) {
      toast.error(isAr ? 'لا توجد صور لتصديرها' : 'There are no images to export');
      return;
    }

    const element = document.getElementById('catalog-gallery');
    if (!element) {
      toast.error(isAr ? 'تعذر تجهيز الكتالوج للتصدير' : 'Could not prepare the catalog for export');
      return;
    }
    try {
      await pdfService.generateFromElement(element, isAr ? 'كتالوج المنتجات' : 'Product Catalog', false, user?.username);
    } catch (error) {
      console.error('Failed to export catalog to PDF:', error);
      toast.error(isAr ? 'تعذر تصدير الكتالوج إلى PDF' : 'Could not export the catalog to PDF');
    }
  }, [filteredImages.length, isAr, user?.username]);

  const pageTitle = useMemo(() => (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex min-w-0 items-center gap-2 pe-2">
        <Images size={19} className="shrink-0 text-blue-600" />
        <h1 className="truncate text-sm font-black text-gray-700">{isAr ? 'الكتالوج' : 'Catalog'}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {layout === 'photos' && selectedCardKeys.length > 0 && (
          <>
            <span className="px-1 text-[10px] font-bold text-blue-700" aria-live="polite">
              {isAr ? `${selectedCardKeys.length} محددة` : `${selectedCardKeys.length} selected`}
            </span>
            <button
              type="button"
              onClick={() => void removeCatalogImages(filteredImages.filter(item => selectedCardKeys.includes(catalogCardKey(item))))}
              disabled={deletingProductId === 'catalog-images'}
              aria-label={isAr ? `حذف ${selectedCardKeys.length} صورة محددة` : `Delete ${selectedCardKeys.length} selected images`}
              title={isAr ? 'حذف الصور المحددة' : 'Delete selected images'}
              className="neu-button flex h-8 items-center gap-1 rounded-xl px-2 text-[10px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 size={15} />
              {deletingProductId === 'catalog-images' ? (isAr ? 'جارٍ الحذف...' : 'Deleting...') : (isAr ? 'حذف المحدد' : 'Delete selected')}
            </button>
            <button
              type="button"
              onClick={() => setSelectedCardKeys([])}
              className="neu-button flex h-8 items-center gap-1 rounded-xl px-2 text-[10px] font-bold text-gray-600 hover:bg-gray-100"
              aria-label={isAr ? 'إلغاء تحديد جميع الصور' : 'Clear image selection'}
              title={isAr ? 'إلغاء تحديد الكل' : 'Clear selection'}
            >
              <X size={14} />
              {isAr ? 'إلغاء التحديد' : 'Clear selection'}
            </button>
          </>
        )}
        <SubHeaderAddButton type="button" onClick={startAddProduct} className="fc-filter-add-button neu-button rounded-xl text-blue-700 hover:bg-blue-50" title={isAr ? 'إضافة منتج إلى الكتالوج' : 'Add product to catalog'} aria-label={isAr ? 'إضافة منتج إلى الكتالوج' : 'Add product to catalog'}>
          <Plus size={15} />
        </SubHeaderAddButton>
        <span className="mx-1 h-6 border-s border-gray-200" />
        <button type="button" onClick={() => setLayout('grid')} aria-label={isAr ? 'عرض شبكي' : 'Grid layout'} title={isAr ? 'عرض شبكي' : 'Grid layout'} className={`neu-button flex h-8 w-8 items-center justify-center rounded-xl ${layout === 'grid' ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'}`}><LayoutGrid size={16} /></button>
        <button type="button" onClick={() => setLayout('compact')} aria-label={isAr ? 'شبكة منتجات بحجم أصغر' : 'Smaller product grid'} title={isAr ? 'شبكة منتجات بحجم أصغر' : 'Smaller product grid'} className={`neu-button flex h-8 w-8 items-center justify-center rounded-xl ${layout === 'compact' ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'}`}><Grid2X2 size={16} /></button>
        <button type="button" onClick={() => setLayout('dense')} aria-label={isAr ? 'شبكة منتجات بحجم صغير جدًا' : 'Extra-small product grid'} title={isAr ? 'شبكة منتجات بحجم صغير جدًا' : 'Extra-small product grid'} className={`neu-button flex h-8 w-8 items-center justify-center rounded-xl ${layout === 'dense' ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'}`}><Grid3X3 size={16} /></button>
        <button type="button" onClick={() => setLayout('list')} aria-label={isAr ? 'عرض قائمة' : 'List layout'} title={isAr ? 'عرض قائمة' : 'List layout'} className={`neu-button flex h-8 w-8 items-center justify-center rounded-xl ${layout === 'list' ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'}`}><List size={16} /></button>
        <button type="button" onClick={() => setLayout('photos')} aria-label={isAr ? 'عرض الصور فقط' : 'Images only'} title={isAr ? 'عرض الصور فقط' : 'Images only'} aria-pressed={layout === 'photos'} className={`neu-button flex h-8 w-8 items-center justify-center rounded-xl ${layout === 'photos' ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'}`}><ImageIcon size={16} /></button>
        <span className="mx-1 h-6 border-s border-gray-200" />
        <button type="button" onClick={() => { setSlideIndex(0); setIsSlideshowPlaying(true); setShowSlideshowControls(true); setView('automatic'); }} disabled={!filteredImages.length} aria-label={isAr ? 'عرض تلقائي بملء الشاشة' : 'Automatic full screen'} title={isAr ? 'عرض تلقائي بملء الشاشة' : 'Automatic full screen'} className={`neu-button flex h-8 w-8 items-center justify-center rounded-xl ${view === 'automatic' ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'} disabled:opacity-40`}><Play size={15} /></button>
        <button type="button" onClick={() => { setIsSlideshowPlaying(false); setView('manual'); }} disabled={!filteredImages.length} aria-label={isAr ? 'عرض يدوي بملء الشاشة' : 'Manual full screen'} title={isAr ? 'عرض يدوي بملء الشاشة' : 'Manual full screen'} className={`neu-button flex h-8 w-8 items-center justify-center rounded-xl ${view === 'manual' ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'} disabled:opacity-40`}><Maximize2 size={15} /></button>
      </div>
    </div>
  ), [deletingProductId, filteredImages, isAr, layout, removeCatalogImages, selectedCardKeys, startAddProduct, view]);

  const subHeader = useMemo(() => (
    <div className="flex w-full max-w-xl min-w-0 items-center gap-2 overflow-hidden">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <ExpandableSearch
          value={query}
          onChange={value => { setQuery(value); setSlideIndex(0); }}
          placeholder={searchImageText
            ? (isAr ? 'ابحث في أسماء المنتجات أو النصوص داخل الصور...' : 'Search product details or text inside images...')
            : (isAr ? 'ابحث باسم المنتج أو الوصف أو التاريخ...' : 'Search by product, description, or date...')}
          defaultExpanded
        />
        <button
          type="button"
          onClick={() => setSearchImageText(enabled => !enabled)}
          aria-pressed={searchImageText}
          aria-label={isAr ? 'البحث عن النصوص داخل الصور' : 'Search text inside images'}
          title={isAr ? 'تُنزل ملفات اللغة عند أول استخدام، وتُعالج الصور محليًا' : 'Language models download on first use; images are processed locally'}
          className={`neu-button flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2 text-[10px] font-bold ${searchImageText ? 'bg-blue-50 text-blue-700' : 'text-gray-500 hover:text-blue-600'}`}
        >
          <ScanText size={16} />
          <span className="hidden sm:inline">{isAr ? 'نص الصور' : 'Image text'}</span>
        </button>
      </div>
      <span
        className="w-20 shrink-0 truncate text-end text-[10px] font-bold text-gray-500"
        role={searchImageText && ocrProgress?.stage === 'indexing' ? 'status' : undefined}
        aria-live={searchImageText && ocrProgress?.stage === 'indexing' ? 'polite' : undefined}
        title={searchImageText && ocrProgress?.stage === 'indexing'
          ? (isAr ? `جارٍ فحص الصور ${ocrProgress.done} من ${ocrProgress.total}${ocrProgress.detail ? ` · ${ocrProgress.detail}` : ''}` : `Scanning images ${ocrProgress.done} of ${ocrProgress.total}${ocrProgress.detail ? ` · ${ocrProgress.detail}` : ''}`)
          : undefined}
      >
        {searchImageText && ocrProgress?.stage === 'indexing'
          ? `${ocrProgress.done}/${ocrProgress.total}`
          : searchImageText && ocrProgress?.stage === 'error'
            ? (isAr ? 'تعذر الفحص' : 'Scan failed')
            : isAr ? `${filteredImages.length} صورة` : `${filteredImages.length} images`}
      </span>
    </div>
  ), [filteredImages.length, isAr, ocrProgress, query, searchImageText]);

  useEffect(() => {
    setPageTitleContent(pageTitle);
    return () => setPageTitleContent(null);
  }, [pageTitle, setPageTitleContent]);

  useEffect(() => {
    setSubHeaderContent(subHeader);
    return () => setSubHeaderContent(null);
  }, [setSubHeaderContent, subHeader]);

  useEffect(() => {
    setSubHeaderActions({ onExportExcel: handleExportExcel, onExportPDF: handleExportPDF });
    return () => setSubHeaderActions(undefined);
  }, [handleExportExcel, handleExportPDF, setSubHeaderActions]);

  return (
    <div className="flex-1 min-h-0 overflow-auto bg-[var(--bg)] px-1.5 pt-1.5 md:px-2 md:pt-2 pb-0" dir={isAr ? 'rtl' : 'ltr'}>
      <div id="catalog-gallery" className="w-full">
        {filteredImages.length ? (
          <div className={layout === 'list'
            ? 'flex flex-col gap-2'
            : layout === 'photos'
              ? 'grid grid-cols-3 gap-1 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 2xl:grid-cols-12'
            : layout === 'dense'
              ? 'grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 2xl:grid-cols-10'
              : layout === 'compact'
                ? 'grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'
                : 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          }>
            {pagedImages.map(item => {
              const cardKey = catalogCardKey(item);
              const isSelected = selectedCardKey === cardKey;
              const isBulkSelected = selectedCardKeys.includes(cardKey);
              return (
              <motion.article
                layout
                key={`${item.productId}-${item.id}`}
                data-catalog-card={cardKey}
                aria-current={isSelected ? 'true' : undefined}
                aria-label={item.name}
                tabIndex={0}
                onClick={() => setSelectedCardKey(cardKey)}
                onKeyDown={event => {
                  if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
                  event.preventDefault();
                  setSelectedCardKey(cardKey);
                }}
                className={`${layout === 'list' ? 'flex flex-row' : 'flex flex-col'} cursor-pointer ${layout === 'photos' ? `relative overflow-visible rounded-lg border border-slate-300 bg-white shadow-sm hover:border-blue-400 ${openImageMenuKey === cardKey ? 'z-30' : ''}` : 'overflow-hidden rounded-2xl border bg-[var(--bg)] shadow-sm'} transition-all ${isSelected || isBulkSelected ? 'border-blue-500 ring-2 ring-blue-500 shadow-lg shadow-blue-500/25' : layout === 'photos' ? '' : 'border-white/60'}`}
              >
                <div className="group relative">
                  <button onClick={() => { void markCatalogProductAsSeen(item); setIsSlideshowPlaying(false); setSlideIndex(filteredImages.findIndex(image => image.id === item.id && image.productId === item.productId)); setView('manual'); }} aria-label={isAr ? `عرض صورة ${item.name}` : `View image ${item.name}`} className={`group relative block shrink-0 overflow-hidden ${layout === 'photos' ? 'aspect-square w-full bg-white' : 'bg-slate-100'} ${layout === 'list' ? 'aspect-square w-28 sm:w-44' : layout === 'dense' || layout === 'photos' ? 'aspect-square w-full' : 'aspect-[4/3] w-full'}`}>
                    <img src={item.image} alt={item.name} className={`h-full w-full transition duration-300 group-hover:scale-[1.02] ${layout === 'photos' ? 'object-contain' : 'object-cover'}`} />
                    {layout !== 'photos' && item.isNew && <span className="absolute start-2 top-2 rounded-md bg-emerald-500 px-2 py-1 text-[10px] font-black text-white shadow">{isAr ? 'جديد' : 'NEW'}</span>}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white transition group-hover:bg-black/20">
                      <Maximize2 size={24} className="opacity-0 transition group-hover:opacity-100" />
                    </span>
                  </button>
                  {layout === 'photos' && (
                    <>
                      <button
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          setSelectedCardKey(cardKey);
                          setOpenImageMenuKey(current => current === cardKey ? null : cardKey);
                        }}
                        aria-label={isAr ? 'خيارات الصورة' : 'Image options'}
                        aria-expanded={openImageMenuKey === cardKey}
                        title={isAr ? 'خيارات الصورة' : 'Image options'}
                        className={`absolute left-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded border border-white/80 bg-white/90 text-slate-700 shadow transition-opacity hover:bg-blue-50 hover:text-blue-700 ${openImageMenuKey === cardKey ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100'}`}
                      >
                        <ChevronDown size={11} />
                      </button>
                      {openImageMenuKey === cardKey && (
                        <div className="absolute left-1 top-full z-20 mt-1 flex min-w-28 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white p-1 text-start shadow-xl" onClick={event => event.stopPropagation()}>
                          <button type="button" onClick={() => { void markCatalogProductAsSeen(item); startEditImage(item); setOpenImageMenuKey(null); }} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700">
                            <Pencil size={14} />{isAr ? 'تعديل الصورة' : 'Edit image'}
                          </button>
                          <button type="button" onClick={() => { void removeCatalogImages([item]); }} disabled={deletingProductId === 'catalog-images'} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50">
                            <Trash2 size={14} />{isAr ? 'حذف الصورة' : 'Delete image'}
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          setSelectedCardKey(cardKey);
                          setSelectedCardKeys(current => current.includes(cardKey)
                            ? current.filter(key => key !== cardKey)
                            : [...current, cardKey]);
                        }}
                        aria-label={isBulkSelected ? (isAr ? 'إلغاء تحديد الصورة' : 'Deselect image') : (isAr ? 'تحديد الصورة للحذف' : 'Select image for deletion')}
                        aria-pressed={isBulkSelected}
                        title={isBulkSelected ? (isAr ? 'إلغاء التحديد' : 'Deselect') : (isAr ? 'تحديد للحذف' : 'Select for deletion')}
                        className={`absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded border shadow transition-opacity ${isBulkSelected ? 'pointer-events-auto border-blue-600 bg-blue-600 text-white opacity-100' : 'pointer-events-none border-slate-400 bg-white/90 text-transparent opacity-0 hover:border-blue-500 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100'}`}
                      >
                        {isBulkSelected && <Check size={10} />}
                      </button>
                    </>
                  )}
                </div>
                {layout !== 'photos' && <div className={`flex min-w-0 flex-1 flex-col items-start gap-1 ${layout === 'dense' ? 'p-1.5' : layout === 'compact' ? 'p-2' : 'p-3'}`}>
                  <div className="w-full min-w-0">
                    <h2 className={`w-full truncate font-bold leading-4 text-gray-800 ${layout === 'dense' ? 'text-[9px]' : layout === 'compact' ? 'text-[10px]' : 'text-[11px]'}`} title={item.name}>{item.name}</h2>
                    {item.description && <p className={`mt-0.5 line-clamp-2 break-words text-gray-600 ${layout === 'dense' ? 'text-[9px] leading-3' : layout === 'compact' ? 'text-[10px] leading-4' : 'text-xs leading-5'}`}>{item.description}</p>}
                    {item.productName !== item.name && <p className={`mt-0.5 line-clamp-1 break-words text-gray-500 ${layout === 'dense' ? 'text-[9px]' : 'text-[10px]'}`}>{item.productName}</p>}
                    <p className={`mt-1 flex items-center gap-1 text-gray-500 ${layout === 'dense' ? 'text-[9px]' : 'text-[10px]'}`}>
                      <CalendarDays size={12} />{formatDate(item.date, isAr)}
                    </p>
                  </div>
                  <div className="flex w-full shrink-0 items-center justify-end gap-1">
                    <button onClick={event => { event.stopPropagation(); void markCatalogProductAsSeen(item); startEditImage(item); }} aria-label={isAr ? 'تعديل الصورة' : 'Edit image'} title={isAr ? 'تعديل المنتج' : 'Edit product'} className="rounded-lg p-2 text-gray-500 transition hover:bg-blue-50 hover:text-blue-600">
                      <Pencil size={17} />
                    </button>
                    <button onClick={event => { event.stopPropagation(); void removeProductFromCatalog(item); }} disabled={deletingProductId === item.productId} aria-label={isAr ? 'حذف المنتج من الكتالوج' : 'Remove product from catalog'} title={isAr ? 'حذف المنتج من الكتالوج' : 'Remove product from catalog'} className="rounded-lg p-2 text-gray-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>}
              </motion.article>
              );
            })}
          </div>
        ) : (
          <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 text-center">
            <Images size={42} className="mb-4 text-blue-500/60" />
            <h2 className="font-bold text-gray-800">{query ? (isAr ? 'لا توجد نتائج مطابقة' : 'No matching images') : (isAr ? 'لا توجد صور في الكتالوج بعد' : 'No catalog images yet')}</h2>
            <p className="mt-2 max-w-md text-sm text-gray-500">
              {isAr ? 'ستظهر صور المنتجات المسجلة تلقائيًا هنا، ويمكنك إضافة منتج جديد مع صورة أو أكثر.' : 'Images from saved products appear here automatically. You can add a product with one or more images.'}
            </p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {modalOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4" onMouseDown={event => { if (event.target === event.currentTarget) { setEditingImage(null); setIsAddingProduct(false); } }}>
            <motion.div initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-lg font-black">{editingImage ? (isAr ? 'تعديل صورة المنتج' : 'Edit product image') : (isAr ? 'إضافة منتج إلى الكتالوج' : 'Add product to catalog')}</h2>
                <button onClick={() => { setEditingImage(null); setIsAddingProduct(false); }} aria-label={isAr ? 'إغلاق' : 'Close'} className="rounded-lg p-2 text-gray-500 hover:bg-black/5"><X size={19} /></button>
              </div>
              <div className="space-y-4">
                <label className="block text-sm font-semibold">
                  {isAr ? 'اسم المنتج' : 'Product name'}
                  <input value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-blue-500" />
                </label>
                <label className="block text-sm font-semibold">
                  {isAr ? 'وصف المنتج' : 'Product description'}
                  <textarea
                    value={form.description}
                    onChange={event => setForm(current => ({ ...current, description: event.target.value }))}
                    rows={3}
                    placeholder={isAr ? 'اكتب وصفًا مختصرًا للمنتج...' : 'Write a short product description...'}
                    className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-blue-500"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  {isAr ? 'التاريخ' : 'Date'}
                  <input type="date" value={form.date} onChange={event => setForm(current => ({ ...current, date: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-blue-500" />
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-3 text-sm font-bold text-blue-700 hover:bg-blue-50">
                  <Upload size={17} />
                  {editingImage
                    ? (isAr ? 'اختيار صورة بديلة' : 'Choose a replacement image')
                    : (isAr ? 'إضافة صورة أو أكثر للمنتج' : 'Add one or more product images')}
                  <input type="file" accept="image/*" multiple={!editingImage} className="hidden" onChange={event => { void chooseImages(Array.from(event.currentTarget.files || [])); event.currentTarget.value = ''; }} />
                </label>
                {form.images.length > 0 && (
                  <div className="grid max-h-56 grid-cols-3 gap-2 overflow-auto">
                    {form.images.map((image, index) => (
                      <div key={`${index}-${image.slice(0, 24)}`} className="group relative aspect-square overflow-hidden rounded-xl bg-slate-100">
                        <img src={image} alt={`${form.name} ${index + 1}`} className="h-full w-full object-cover" />
                        {!editingImage && (
                          <button type="button" onClick={() => setForm(current => ({ ...current, images: current.images.filter((_, imageIndex) => imageIndex !== index) }))} aria-label={isAr ? 'حذف الصورة' : 'Remove image'} className="absolute end-1 top-1 rounded-full bg-black/60 p-1.5 text-white opacity-0 transition group-hover:opacity-100"><X size={14} /></button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {!editingImage && <p className="text-xs text-gray-500">{isAr ? 'يجب إضافة صورة واحدة على الأقل لحفظ المنتج في الكتالوج.' : 'At least one image is required to save this catalog product.'}</p>}
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button onClick={() => { setEditingImage(null); setIsAddingProduct(false); }} className="rounded-xl px-4 py-2 text-sm font-bold text-gray-600 hover:bg-black/5">{isAr ? 'إلغاء' : 'Cancel'}</button>
                <button onClick={() => void saveImage()} disabled={isSaving || (!editingImage && form.images.length === 0)} className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">{isSaving ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ المنتج' : 'Save product')}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {createPortal(
        <AnimatePresence>
          {view && activeImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseMove={view === 'automatic' ? revealSlideshowControls : undefined}
            onTouchStart={view === 'automatic' ? revealSlideshowControls : undefined}
            className="fixed inset-0 z-[2147483647] overflow-hidden bg-black text-white"
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? 'عارض صور الكتالوج' : 'Catalog image viewer'}
            dir={isAr ? 'rtl' : 'ltr'}
          >
            <img src={activeImage.image} alt={activeImage.name} className="absolute inset-0 h-full w-full object-contain" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 px-6 pb-5 pt-10 text-center sm:px-12">
              <h2 className="text-lg font-bold drop-shadow-md sm:text-2xl">{activeImage.name}</h2>
              {activeImage.description && <p className="mx-auto mt-2 max-w-4xl text-sm leading-6 text-white/90 drop-shadow-md sm:text-base">{activeImage.description}</p>}
            </div>

            <div className={`absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent p-3 transition-opacity duration-300 sm:p-5 ${view === 'automatic' && !showSlideshowControls ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-black/45 p-2 text-sm text-white/90 backdrop-blur-sm">
                <span className="px-1">{slideIndex + 1} / {filteredImages.length}</span>
                {view === 'automatic' && (
                  <>
                    <label className="flex items-center gap-2 border-s border-white/20 px-2">
                      <Clock3 size={15} />
                      <span className="text-xs">{isAr ? 'مدة الصورة' : 'Image duration'}</span>
                      <select value={slideDuration} onChange={event => setSlideDuration(Number(event.target.value))} className="rounded-md bg-slate-800 px-2 py-1 text-xs text-white outline-none">
                        {[3, 5, 10, 15, 30].map(seconds => <option key={seconds} value={seconds}>{seconds} {isAr ? 'ثوانٍ' : 'sec'}</option>)}
                      </select>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 border-s border-white/20 px-2 text-xs">
                      <input type="checkbox" checked={repeatSlideshow} onChange={event => setRepeatSlideshow(event.target.checked)} className="accent-blue-500" />
                      {isAr ? 'تكرار العرض' : 'Repeat slideshow'}
                    </label>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {view === 'automatic' && (
                  <button
                    onClick={() => setIsSlideshowPlaying(playing => !playing)}
                    aria-label={isSlideshowPlaying ? (isAr ? 'إيقاف مؤقت' : 'Pause slideshow') : (isAr ? 'استئناف العرض' : 'Resume slideshow')}
                    className="rounded-full bg-black/45 p-3 text-white/90 backdrop-blur-sm transition hover:bg-white/20"
                  >
                    {isSlideshowPlaying ? <Pause size={20} /> : <Play size={20} />}
                  </button>
                )}
                <button onClick={() => { setIsSlideshowPlaying(false); setView(null); }} aria-label={isAr ? 'إغلاق العرض' : 'Close viewer'} className="rounded-full bg-black/45 p-3 text-white/90 backdrop-blur-sm transition hover:bg-white/20"><X size={22} /></button>
              </div>
            </div>
            {filteredImages.length > 1 && (
              <>
                <button onClick={() => setSlideIndex(index => (index - 1 + filteredImages.length) % filteredImages.length)} aria-label={isAr ? 'الصورة السابقة' : 'Previous image'} className={`absolute start-4 top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-3 text-white/90 backdrop-blur-sm transition hover:bg-white/20 ${view === 'automatic' && !showSlideshowControls ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>{isAr ? <ChevronRight size={27} /> : <ChevronLeft size={27} />}</button>
                <button onClick={() => setSlideIndex(index => (index + 1) % filteredImages.length)} aria-label={isAr ? 'الصورة التالية' : 'Next image'} className={`absolute end-4 top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-3 text-white/90 backdrop-blur-sm transition hover:bg-white/20 ${view === 'automatic' && !showSlideshowControls ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>{isAr ? <ChevronLeft size={27} /> : <ChevronRight size={27} />}</button>
              </>
            )}
            {view === 'automatic' && isSlideshowPlaying && showSlideshowControls && (
              <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                <motion.div key={`${slideIndex}-${slideDuration}`} initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: slideDuration, ease: 'linear' }} className="h-full bg-blue-500" />
              </div>
            )}
          </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

export default Catalog;
