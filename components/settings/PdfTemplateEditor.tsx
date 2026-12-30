import React from 'react';
import { ArrowDown, ArrowUp, Check, Grip, Image, Minus, Plus, Save, Square, Trash2, Type, X } from 'lucide-react';
import { getDocumentTemplateFields } from '../../src/services/documentTemplate/fieldRegistry';
import { DocumentTemplate, TemplateElement, TemplateStyle } from '../../src/types/documentTemplate';

interface PdfTemplateEditorProps {
  template: DocumentTemplate;
  isAr: boolean;
  onSave: (template: DocumentTemplate) => Promise<void>;
  onClose: () => void;
}

const createElementId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const itemColumns = ['code', 'name', 'description', 'quantity', 'unitPrice', 'discount', 'tax', 'total'];
const itemColumnLabel = (column: string, isAr: boolean) => ({
  code: isAr ? 'الرمز' : 'Code',
  name: isAr ? 'المنتج' : 'Product',
  description: isAr ? 'التفاصيل' : 'Details',
  quantity: isAr ? 'الكمية' : 'Quantity',
  unitPrice: isAr ? 'سعر الوحدة' : 'Unit price',
  discount: isAr ? 'الخصم' : 'Discount',
  tax: isAr ? 'الضريبة' : 'Tax',
  total: isAr ? 'الإجمالي' : 'Total'
}[column] || column);
const colorInputValue = (value: string | undefined, fallback: string) =>
  value && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
const colorWithOpacity = (color?: string, opacity?: number) => {
  if (!color || color === 'transparent' || opacity === 0) return 'transparent';
  const alpha = Math.max(0, Math.min(100, opacity ?? 100)) / 100;
  const match = /^#([\da-f]{6})$/i.exec(color);
  if (!match || alpha === 1) return color;
  const value = match[1];
  return `rgba(${Number.parseInt(value.slice(0, 2), 16)}, ${Number.parseInt(value.slice(2, 4), 16)}, ${Number.parseInt(value.slice(4, 6), 16)}, ${alpha})`;
};

const PdfTemplateEditor: React.FC<PdfTemplateEditorProps> = ({ template, isAr, onSave, onClose }) => {
  const [name, setName] = React.useState(template.name);
  const [elements, setElements] = React.useState(template.elements);
  const [selectedElementId, setSelectedElementId] = React.useState<string | null>(null);
  const [selectedPageIndex, setSelectedPageIndex] = React.useState(0);
  const [selectedFieldKey, setSelectedFieldKey] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const pageRef = React.useRef<HTMLDivElement>(null);
  const dragStart = React.useRef<{ id: string; pointerX: number; pointerY: number; x: number; y: number } | null>(null);

  const page = template.pages[selectedPageIndex] || template.pages[0];
  const selectedElement = elements.find((element) => element.id === selectedElementId) || null;
  const fields = getDocumentTemplateFields(template.type).filter((field) => !field.repeatable && field.type !== 'array');
  const selectableFields = fields.filter((field) => field.type !== 'image' || field.key === 'company.logo');
  const selectedColumns = Array.isArray(selectedElement?.properties?.columns)
    ? selectedElement.properties.columns.filter((column): column is string => typeof column === 'string')
    : [];
  const columnWidths = Array.isArray(selectedElement?.properties?.columnWidths)
    ? selectedElement.properties.columnWidths.map((width) => Number(width))
    : [];

  React.useEffect(() => {
    if (!selectedFieldKey && selectableFields.length > 0) setSelectedFieldKey(selectableFields[0].key);
  }, [selectedFieldKey, selectableFields]);

  const updateElement = (id: string, patch: Partial<TemplateElement>) => {
    setElements((current) => current.map((element) => element.id === id ? { ...element, ...patch } : element));
  };

  const updateSelectedStyle = (style: Partial<TemplateStyle>) => {
    if (!selectedElement) return;
    updateElement(selectedElement.id, { style: { ...selectedElement.style, ...style } });
  };

  const updateSelectedProperty = (key: string, value: string | number | boolean | null | string[] | number[]) => {
    if (!selectedElement) return;
    updateElement(selectedElement.id, { properties: { ...selectedElement.properties, [key]: value } });
  };

  const addCanvasElement = (element: Omit<TemplateElement, 'id' | 'x' | 'y' | 'zIndex' | 'properties'>) => {
    const pageElements = elements.filter((item) => Number(item.properties?.pageIndex || 0) === selectedPageIndex);
    const width = Math.min(element.width, page.width);
    const height = Math.min(element.height, page.height);
    const next: TemplateElement = {
      ...element,
      id: createElementId(),
      x: Math.min(12, page.width - width),
      y: Math.min(page.height - height, 18 + pageElements.length * 12),
      width,
      height,
      zIndex: elements.length + 1,
      properties: { pageIndex: selectedPageIndex }
    };
    setElements((current) => [...current, next]);
    setSelectedElementId(next.id);
  };

  const addField = (fieldKey = selectedFieldKey) => {
    const field = selectableFields.find((item) => item.key === fieldKey);
    if (!field) return;
    const pageElements = elements.filter((element) => Number(element.properties?.pageIndex || 0) === selectedPageIndex);
    const width = Math.min(field.type === 'image' ? 32 : 72, page.width);
    const height = Math.min(field.type === 'image' ? 22 : 9, page.height);
    const newElement: TemplateElement = {
      id: createElementId(),
      type: field.type === 'image' ? 'image' : 'field',
      x: Math.min(12, page.width - width),
      y: Math.min(page.height - height, 18 + pageElements.length * 12),
      width,
      height,
      zIndex: elements.length + 1,
      binding: { field: field.key },
      style: { fontSize: 11, fontWeight: 700, color: '#302329', textAlign: 'right', direction: isAr ? 'rtl' : 'ltr' },
      properties: { pageIndex: selectedPageIndex, label: isAr ? field.label.ar : field.label.en }
    };
    setElements((current) => [...current, newElement]);
    setSelectedElementId(newElement.id);
  };

  const addText = () => addCanvasElement({
    type: 'text',
    width: Math.min(70, page.width),
    height: 12,
    content: isAr ? 'نص جديد' : 'New text',
    style: { fontSize: 12, fontWeight: 600, color: '#302329', textAlign: 'right', direction: isAr ? 'rtl' : 'ltr' }
  });

  const addShape = () => addCanvasElement({
    type: 'shape',
    width: Math.min(60, page.width),
    height: 20,
    style: { backgroundColor: '#e9e1de', backgroundOpacity: 100, borderColor: '#e5dad2', borderWidth: 0.3 }
  });

  const addLine = () => addCanvasElement({
    type: 'line',
    width: Math.min(80, page.width),
    height: 1,
    style: { borderColor: '#e5dad2', borderWidth: 0.4 }
  });

  const addItemsTable = () => {
    const x = Math.min(10, page.width * 0.05);
    const y = Math.min(95, page.height * 0.32);
    const newElement: TemplateElement = {
      id: createElementId(),
      type: 'itemsTable',
      x,
      y,
      width: page.width - x * 2,
      height: Math.max(1, Math.min(100, page.height - y)),
      zIndex: elements.length + 1,
      binding: { field: 'items', repeat: true },
      style: { fontSize: 9, color: '#302329', textAlign: 'center', direction: isAr ? 'rtl' : 'ltr', borderWidth: 0.2, borderColor: '#e5dad2' },
      properties: {
        pageIndex: selectedPageIndex,
        columns: ['name', 'quantity', 'unitPrice', 'tax', 'total'],
        columnWidths: [40, 15, 20, 15, 10],
        rowsPerPage: 8,
        rowHeight: 8,
        headerHeight: 9,
        headerColor: '#702638',
        headerOpacity: 100,
        headerTextColor: '#ffffff',
        rowColor: '#ffffff',
        rowOpacity: 100,
        alternateRowColor: '#faf8f5',
        alternateRowOpacity: 100
      }
    };
    setElements((current) => [...current, newElement]);
    setSelectedElementId(newElement.id);
  };

  const toggleTableColumn = (column: string, checked: boolean) => {
    if (!selectedElement) return;
    const currentColumns = selectedColumns;
    const currentWidths = columnWidths.length === currentColumns.length
      ? columnWidths
      : currentColumns.map(() => 100 / Math.max(1, currentColumns.length));
    const widthByColumn = new Map(currentColumns.map((item, index) => [item, currentWidths[index]]));
    const nextColumns = checked
      ? [...currentColumns, column]
      : currentColumns.filter((item) => item !== column);
    if (nextColumns.length === 0) return;
    const nextWidths = nextColumns.map((item) => widthByColumn.get(item) || 100 / nextColumns.length);
    updateElement(selectedElement.id, {
      properties: { ...selectedElement.properties, columns: nextColumns, columnWidths: nextWidths }
    });
  };

  const updateColumnWidth = (index: number, value: number) => {
    if (!selectedElement) return;
    const nextWidths = selectedColumns.map((_, columnIndex) =>
      columnIndex === index
        ? Math.max(1, Math.min(100, value))
        : columnWidths[columnIndex] || 100 / Math.max(1, selectedColumns.length)
    );
    updateSelectedProperty('columnWidths', nextWidths);
  };

  const moveTableColumn = (index: number, direction: -1 | 1) => {
    if (!selectedElement) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= selectedColumns.length) return;
    const nextColumns = [...selectedColumns];
    const nextWidths = columnWidths.length === selectedColumns.length
      ? [...columnWidths]
      : selectedColumns.map(() => 100 / selectedColumns.length);
    [nextColumns[index], nextColumns[targetIndex]] = [nextColumns[targetIndex], nextColumns[index]];
    [nextWidths[index], nextWidths[targetIndex]] = [nextWidths[targetIndex], nextWidths[index]];
    updateElement(selectedElement.id, {
      properties: { ...selectedElement.properties, columns: nextColumns, columnWidths: nextWidths }
    });
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>, element: TemplateElement) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedElementId(element.id);
    dragStart.current = { id: element.id, pointerX: event.clientX, pointerY: event.clientY, x: element.x, y: element.y };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    const bounds = pageRef.current?.getBoundingClientRect();
    if (!start || !bounds || bounds.width <= 0 || bounds.height <= 0) return;
    const currentElement = elements.find((element) => element.id === start.id);
    if (!currentElement) return;
    const nextX = Math.max(0, Math.min(page.width - currentElement.width, start.x + (event.clientX - start.pointerX) * page.width / bounds.width));
    const nextY = Math.max(0, Math.min(page.height - currentElement.height, start.y + (event.clientY - start.pointerY) * page.height / bounds.height));
    updateElement(start.id, { x: nextX, y: nextY });
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    try {
      const dataBindings = Array.from(new Map(
        elements.flatMap((element) => element.binding ? [[`${element.binding.field}:${element.binding.format || ''}`, element.binding] as const] : [])
      ).values());
      await onSave({
        ...template,
        name: name.trim(),
        elements,
        dataBindings,
        status: 'active',
        metadata: { ...template.metadata, customPdfTemplate: true }
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-base font-black text-slate-800">{isAr ? 'تخصيص قالب PDF' : 'Customize PDF template'}</h2>
            <p className="text-xs text-slate-500">
              {isAr
                ? 'ملف PDF خلفية فقط؛ أضف الحقول والنصوص والأشكال والجدول، ثم خصص خصائص كل عنصر.'
                : 'The PDF is a background only. Add fields, text, shapes, and tables, then customize each element.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={isAr ? 'إغلاق' : 'Close'}>
            <X size={20} />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-h-0 overflow-auto bg-slate-100 p-4">
            {template.pages.length > 1 && (
              <div className="mx-auto mb-3 flex max-w-[760px] flex-wrap gap-2">
                {template.pages.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedPageIndex(index)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${selectedPageIndex === index ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}
                  >
                    {isAr ? `صفحة ${index + 1}` : `Page ${index + 1}`}
                  </button>
                ))}
              </div>
            )}
            <div
              ref={pageRef}
              className="relative mx-auto w-full max-w-[760px] overflow-hidden bg-white shadow-lg"
              style={{ aspectRatio: `${page.width} / ${page.height}` }}
              onPointerMove={handlePointerMove}
              onPointerUp={() => { dragStart.current = null; }}
              onPointerCancel={() => { dragStart.current = null; }}
            >
              {page.background?.startsWith('data:image/') && (
                <img src={page.background} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill" />
              )}
              {elements.filter((element) => Number(element.properties?.pageIndex || 0) === selectedPageIndex).map((element) => {
                const field = element.binding ? fields.find((item) => item.key === element.binding?.field) : undefined;
                const label = String(element.properties?.label || (element.type === 'itemsTable' ? (isAr ? 'جدول الأصناف' : 'Items table') : field ? (isAr ? field.label.ar : field.label.en) : element.content || ''));
                const active = selectedElementId === element.id;
                return (
                  <div
                    key={element.id}
                    onPointerDown={(event) => handlePointerDown(event, element)}
                    className={`absolute flex cursor-move touch-none items-center overflow-hidden border px-1 text-[9px] ${active ? 'border-blue-600 ring-2 ring-blue-400/50' : 'border-blue-400/70'}`}
                    style={{
                      left: `${element.x / page.width * 100}%`,
                      top: `${element.y / page.height * 100}%`,
                      width: `${element.width / page.width * 100}%`,
                      height: `${element.height / page.height * 100}%`,
                      fontSize: `${Math.max(7, Number(element.style?.fontSize || 10) * 4 / 3)}px`,
                      fontFamily: element.style?.fontFamily || 'Tajawal',
                      fontWeight: element.style?.fontWeight || 600,
                      color: element.style?.color || '#302329',
                      backgroundColor: active
                        ? 'rgba(112, 38, 56, 0.18)'
                        : colorWithOpacity(element.style?.backgroundColor, element.style?.backgroundOpacity),
                      justifyContent: element.type === 'itemsTable' ? 'center' : element.style?.textAlign === 'left' ? 'flex-start' : element.style?.textAlign === 'center' ? 'center' : 'flex-end'
                    }}
                  >
                    {element.type === 'itemsTable' ? <Grip size={12} className="me-1 shrink-0" /> : null}
                    <span className="truncate">{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto border-slate-200 p-4 lg:border-s">
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">{isAr ? 'اسم القالب' : 'Template name'}</span>
              <input value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" maxLength={80} />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-600">{isAr ? 'إضافة حقل' : 'Add field'}</span>
              <select value={selectedFieldKey} onChange={(event) => setSelectedFieldKey(event.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs">
                {selectableFields.map((field) => <option key={field.key} value={field.key}>{isAr ? field.label.ar : field.label.en}</option>)}
              </select>
              <button type="button" onClick={() => addField()} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
                <Plus size={15} />{isAr ? 'إضافة الحقل إلى الصفحة' : 'Add field to page'}
              </button>
              {selectableFields.some((field) => field.key === 'company.logo') && (
                <button type="button" onClick={() => addField('company.logo')} className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700 hover:bg-amber-100">
                  <Image size={15} />{isAr ? 'إضافة شعار الشركة' : 'Add company logo'}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={addText} className="flex items-center justify-center gap-1 rounded-lg bg-violet-50 px-2 py-2 text-[10px] font-bold text-violet-700 hover:bg-violet-100">
                  <Type size={14} />{isAr ? 'إضافة نص' : 'Add text'}
                </button>
                <button type="button" onClick={addShape} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 px-2 py-2 text-[10px] font-bold text-slate-700 hover:bg-slate-200">
                  <Square size={14} />{isAr ? 'إضافة شكل' : 'Add shape'}
                </button>
                <button type="button" onClick={addLine} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 px-2 py-2 text-[10px] font-bold text-slate-700 hover:bg-slate-200">
                  <Minus size={14} />{isAr ? 'إضافة خط' : 'Add line'}
                </button>
                <button type="button" onClick={addItemsTable} className="flex items-center justify-center gap-1 rounded-lg bg-emerald-50 px-2 py-2 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100">
                  <Plus size={14} />{isAr ? 'جدول الأصناف' : 'Items table'}
                </button>
              </div>
            </div>

            {selectedElement && (
              <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                <div className="flex items-center justify-between">
                  <strong className="text-xs text-blue-900">{isAr ? 'خصائص العنصر' : 'Element properties'}</strong>
                  <button type="button" onClick={() => { setElements((current) => current.filter((element) => element.id !== selectedElement.id)); setSelectedElementId(null); }} className="rounded-md p-1 text-red-600 hover:bg-red-50" aria-label={isAr ? 'حذف الحقل' : 'Delete field'}>
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['x', 'y', 'width', 'height'] as const).map((key) => {
                    const minimum = key === 'width' || key === 'height' ? 1 : 0;
                    const maximum = key === 'x'
                      ? Math.max(0, page.width - selectedElement.width)
                      : key === 'y'
                        ? Math.max(0, page.height - selectedElement.height)
                        : key === 'width'
                          ? Math.max(1, page.width - selectedElement.x)
                          : Math.max(1, page.height - selectedElement.y);
                    return (
                      <label key={key} className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-500">{key} (mm)</span>
                      <input
                        type="number"
                        min={minimum}
                        max={maximum}
                        step={1}
                        value={Math.round(selectedElement[key])}
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          const boundedValue = Math.max(minimum, Math.min(maximum, Number.isFinite(value) ? value : minimum));
                          updateElement(selectedElement.id, { [key]: boundedValue } as Partial<TemplateElement>);
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      </label>
                    );
                  })}
                </div>
                {selectedElement.type === 'text' && (
                  <label className="block space-y-1 text-xs font-bold text-slate-600">
                    {isAr ? 'النص' : 'Text'}
                    <textarea
                      value={selectedElement.content || ''}
                      onChange={(event) => updateElement(selectedElement.id, { content: event.target.value })}
                      rows={2}
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </label>
                )}
                {(selectedElement.type === 'text' || selectedElement.type === 'field' || selectedElement.type === 'itemsTable') && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-[10px] font-bold text-slate-600">
                      {isAr ? 'حجم الخط' : 'Font size'}
                      <input
                        type="number"
                        min={5}
                        max={48}
                        value={Number(selectedElement.style?.fontSize || 11)}
                        onChange={(event) => updateSelectedStyle({ fontSize: Math.max(5, Math.min(48, Number(event.target.value) || 5)) })}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
                      />
                    </label>
                    <label className="space-y-1 text-[10px] font-bold text-slate-600">
                      {isAr ? 'لون الخط' : 'Font color'}
                      <input
                        type="color"
                        value={colorInputValue(selectedElement.style?.color, '#302329')}
                        onChange={(event) => updateSelectedStyle({ color: event.target.value })}
                        className="h-8 w-full cursor-pointer rounded-md border border-slate-300 bg-white p-1"
                      />
                    </label>
                    {selectedElement.type !== 'itemsTable' && (
                      <>
                        <label className="space-y-1 text-[10px] font-bold text-slate-600">
                          {isAr ? 'نوع الخط' : 'Font family'}
                          <select
                            value={selectedElement.style?.fontFamily || 'Tajawal'}
                            onChange={(event) => updateSelectedStyle({ fontFamily: event.target.value })}
                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
                          >
                            {['Tajawal', 'Arial', 'Helvetica', 'Times New Roman', 'Courier New'].map((font) => <option key={font} value={font}>{font}</option>)}
                          </select>
                        </label>
                        <label className="space-y-1 text-[10px] font-bold text-slate-600">
                          {isAr ? 'المحاذاة' : 'Alignment'}
                          <select
                            value={selectedElement.style?.textAlign || 'right'}
                            onChange={(event) => updateSelectedStyle({ textAlign: event.target.value })}
                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
                          >
                            <option value="right">{isAr ? 'يمين' : 'Right'}</option>
                            <option value="center">{isAr ? 'وسط' : 'Center'}</option>
                            <option value="left">{isAr ? 'يسار' : 'Left'}</option>
                          </select>
                        </label>
                      </>
                    )}
                    <label className="space-y-1 text-[10px] font-bold text-slate-600">
                      {isAr ? 'سماكة الخط' : 'Font weight'}
                      <select
                        value={String(selectedElement.style?.fontWeight || 600)}
                        onChange={(event) => updateSelectedStyle({ fontWeight: Number(event.target.value) })}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
                      >
                        <option value="400">{isAr ? 'عادي' : 'Regular'}</option>
                        <option value="600">{isAr ? 'متوسط' : 'Medium'}</option>
                        <option value="700">{isAr ? 'غامق' : 'Bold'}</option>
                      </select>
                    </label>
                  </div>
                )}
                {selectedElement.type !== 'line' && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
                    <label className="block space-y-1 text-[10px] font-bold text-slate-600">
                      {isAr ? 'خلفية العنصر' : 'Element background'}
                      <select
                        value={selectedElement.style?.backgroundColor && selectedElement.style.backgroundColor !== 'transparent' && selectedElement.style.backgroundOpacity !== 0 ? 'color' : 'transparent'}
                        onChange={(event) => updateSelectedStyle(event.target.value === 'transparent'
                          ? { backgroundColor: 'transparent', backgroundOpacity: 0 }
                          : { backgroundColor: colorInputValue(selectedElement.style?.backgroundColor, '#ffffff'), backgroundOpacity: 100 })}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
                      >
                        <option value="transparent">{isAr ? 'شفاف / بدون لون' : 'Transparent / no color'}</option>
                        <option value="color">{isAr ? 'لون مخصص' : 'Custom color'}</option>
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-[10px] font-bold text-slate-600">
                        {isAr ? 'اللون' : 'Color'}
                        <input
                          type="color"
                          disabled={!selectedElement.style?.backgroundColor || selectedElement.style.backgroundColor === 'transparent' || selectedElement.style.backgroundOpacity === 0}
                          value={colorInputValue(selectedElement.style?.backgroundColor, '#ffffff')}
                          onChange={(event) => updateSelectedStyle({ backgroundColor: event.target.value })}
                          className="h-8 w-full cursor-pointer rounded-md border border-slate-300 bg-white p-1 disabled:opacity-40"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] font-bold text-slate-600">
                        {isAr ? 'شفافية الخلفية %' : 'Background opacity %'}
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={!selectedElement.style?.backgroundColor || selectedElement.style.backgroundColor === 'transparent'}
                          value={selectedElement.style?.backgroundOpacity ?? 100}
                          onChange={(event) => updateSelectedStyle({ backgroundOpacity: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })}
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 disabled:opacity-40"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-[10px] font-bold text-slate-600">
                        {isAr ? 'لون الإطار' : 'Border color'}
                        <input
                          type="color"
                          value={colorInputValue(selectedElement.style?.borderColor, '#b5a7a0')}
                          onChange={(event) => updateSelectedStyle({ borderColor: event.target.value })}
                          className="h-8 w-full cursor-pointer rounded-md border border-slate-300 bg-white p-1"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] font-bold text-slate-600">
                        {isAr ? 'سمك الإطار (مم)' : 'Border width (mm)'}
                        <input
                          type="number"
                          min={0}
                          max={5}
                          step={0.1}
                          value={selectedElement.style?.borderWidth ?? 0}
                          onChange={(event) => updateSelectedStyle({ borderWidth: Math.max(0, Math.min(5, Number(event.target.value) || 0)) })}
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
                        />
                      </label>
                    </div>
                  </div>
                )}
                {selectedElement.type === 'line' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-[10px] font-bold text-slate-600">
                      {isAr ? 'لون الخط' : 'Line color'}
                      <input
                        type="color"
                        value={colorInputValue(selectedElement.style?.borderColor, '#e5dad2')}
                        onChange={(event) => updateSelectedStyle({ borderColor: event.target.value })}
                        className="h-8 w-full cursor-pointer rounded-md border border-slate-300 bg-white p-1"
                      />
                    </label>
                    <label className="space-y-1 text-[10px] font-bold text-slate-600">
                      {isAr ? 'سمك الخط (مم)' : 'Line width (mm)'}
                      <input
                        type="number"
                        min={0.1}
                        max={5}
                        step={0.1}
                        value={selectedElement.style?.borderWidth ?? 0.4}
                        onChange={(event) => updateSelectedStyle({ borderWidth: Math.max(0.1, Math.min(5, Number(event.target.value) || 0.1)) })}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
                      />
                    </label>
                  </div>
                )}
                {selectedElement.type === 'itemsTable' && (
                  <div className="space-y-3 rounded-lg border border-emerald-200 bg-white p-2">
                    <strong className="block text-[10px] font-black text-emerald-800">{isAr ? 'إعدادات جدول الأصناف' : 'Items table settings'}</strong>
                    <div className="grid grid-cols-2 gap-1">
                      {itemColumns.map((column) => (
                        <label key={column} className="flex items-center gap-1 text-[10px] text-slate-600">
                          <input
                            type="checkbox"
                            checked={selectedColumns.includes(column)}
                            onChange={(event) => toggleTableColumn(column, event.target.checked)}
                          />
                          {column}
                        </label>
                      ))}
                    </div>
                    {selectedColumns.map((column, index) => (
                      <label key={`width-${column}`} className="flex items-center justify-between gap-2 text-[10px] text-slate-600">
                        {isAr ? `عرض ${itemColumnLabel(column, true)} %` : `${itemColumnLabel(column, false)} width %`}
                        <span className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={Math.round(columnWidths[index] || 100 / Math.max(1, selectedColumns.length))}
                            onChange={(event) => updateColumnWidth(index, Number(event.target.value) || 1)}
                            className="w-14 rounded-md border border-slate-300 px-1.5 py-1"
                          />
                          <button type="button" disabled={index === 0} onClick={() => moveTableColumn(index, -1)} className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" aria-label={isAr ? 'تحريك العمود للأعلى' : 'Move column left'}>
                            <ArrowUp size={12} />
                          </button>
                          <button type="button" disabled={index === selectedColumns.length - 1} onClick={() => moveTableColumn(index, 1)} className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" aria-label={isAr ? 'تحريك العمود للأسفل' : 'Move column right'}>
                            <ArrowDown size={12} />
                          </button>
                        </span>
                      </label>
                    ))}
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        ['headerColor', isAr ? 'لون رأس الجدول' : 'Header color', '#702638'],
                        ['headerTextColor', isAr ? 'لون نص الرأس' : 'Header text color', '#ffffff'],
                        ['rowColor', isAr ? 'لون الصفوف' : 'Row color', '#ffffff'],
                        ['alternateRowColor', isAr ? 'لون الصفوف البديلة' : 'Alternate row', '#faf8f5']
                      ].map(([key, label, fallback]) => (
                        <label key={key} className="space-y-1 text-[10px] font-bold text-slate-600">
                          {label}
                          <input
                            type="color"
                            value={colorInputValue(String(selectedElement.properties?.[key] || ''), fallback)}
                            onChange={(event) => updateSelectedProperty(key, event.target.value)}
                            className="h-8 w-full cursor-pointer rounded-md border border-slate-300 bg-white p-1"
                          />
                        </label>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        ['headerOpacity', isAr ? 'شفافية الرأس %' : 'Header opacity %'],
                        ['rowOpacity', isAr ? 'شفافية الصف %' : 'Row opacity %'],
                        ['alternateRowOpacity', isAr ? 'شفافية البديل %' : 'Alt. opacity %']
                      ].map(([key, label]) => (
                        <label key={key} className="space-y-1 text-[9px] font-bold text-slate-600">
                          {label}
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={Number(selectedElement.properties?.[key] ?? 100)}
                            onChange={(event) => updateSelectedProperty(key, Math.max(0, Math.min(100, Number(event.target.value) || 0)))}
                            className="w-full rounded-md border border-slate-300 px-1.5 py-1"
                          />
                        </label>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        ['rowsPerPage', isAr ? 'صفوف/صفحة' : 'Rows/page', 8, 1, 50],
                        ['rowHeight', isAr ? 'ارتفاع الصف' : 'Row height', 8, 2, 30],
                        ['headerHeight', isAr ? 'ارتفاع الرأس' : 'Header height', 9, 2, 30]
                      ].map(([key, label, fallback, min, max]) => (
                        <label key={String(key)} className="space-y-1 text-[9px] font-bold text-slate-600">
                          {label}
                          <input
                            type="number"
                            min={Number(min)}
                            max={Number(max)}
                            value={Number(selectedElement.properties?.[String(key)] ?? fallback)}
                            onChange={(event) => updateSelectedProperty(String(key), Math.max(Number(min), Math.min(Number(max), Number(event.target.value) || Number(min))))}
                            className="w-full rounded-md border border-slate-300 px-1.5 py-1"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-auto flex gap-2 border-t border-slate-200 pt-3">
              <button type="button" onClick={onClose} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="button" onClick={handleSave} disabled={!name.trim() || isSaving} className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                {isSaving ? <span className="animate-spin">…</span> : <><Save size={14} /><Check size={14} /></>}
                {isAr ? 'حفظ القالب' : 'Save template'}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default PdfTemplateEditor;
