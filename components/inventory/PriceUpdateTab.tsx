
import React, { useState, useImperativeHandle, forwardRef, useMemo } from 'react';
import { Search, Plus, Edit2, Trash2, X, Phone, User, Package, DollarSign } from 'lucide-react';
import { dbService } from '../../dbService';
import { MaterialPrice } from '../../types';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useApp, useAppData } from '../../AppContext';
import { FullPageModal } from '../common/FullPageModal';
import { motion, AnimatePresence } from 'framer-motion';
import { ViewMode } from '../common/GenericList';

interface PriceUpdateTabProps {
  searchTerm: string;
  viewMode: ViewMode;
}

export interface PriceUpdateTabHandle {
  openAddModal: () => void;
}

const PriceUpdateTab = forwardRef<PriceUpdateTabHandle, PriceUpdateTabProps>(({ searchTerm, viewMode }, ref) => {
  const { t } = useTranslation();
  const { confirm, isAr, refreshMaterialPrices: loadPrices, emitDataUpdated, saveMaterialPrice } = useApp();
  const { materialPrices: prices } = useAppData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPrice, setEditingPrice] = useState<MaterialPrice | null>(null);
  const [formData, setFormData] = useState<Partial<MaterialPrice>>({
    materialName: '',
    price: 0,
    unit: '',
    supplierName: '',
    supplierPhone: '',
    category: ''
  });

  // Expose methods to parent
  useImperativeHandle(ref, () => ({
    openAddModal: () => {
      setEditingPrice(null);
      setFormData({ materialName: '', price: 0, unit: '', supplierName: '', supplierPhone: '', category: '' });
      setIsModalOpen(true);
    }
  }));

  const handleSave = async () => {
    if (!formData.materialName || !formData.price || !formData.unit) {
      toast.error(t('common.fillAllFields'));
      return;
    }

    const newPrice: MaterialPrice = {
      id: editingPrice?.id || Math.random().toString(36).substr(2, 9),
      materialName: formData.materialName!,
      price: Number(formData.price),
      unit: formData.unit!,
      supplierName: formData.supplierName || '',
      supplierPhone: formData.supplierPhone || '',
      category: formData.category || '',
      lastUpdated: new Date().toISOString()
    };

    await saveMaterialPrice(newPrice);
    toast.success(t('common.savedSuccessfully'));
    setIsModalOpen(false);
    setEditingPrice(null);
    setFormData({
      materialName: '',
      price: 0,
      unit: '',
      supplierName: '',
      supplierPhone: '',
      category: ''
    });
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: t('inventory.deletePriceTitle'),
      message: t('inventory.deletePriceMessage'),
      type: 'danger'
    });

    if (confirmed) {
      await dbService.deleteMaterialPrice(id);
      toast.success(t('common.deletedSuccessfully'));
      await loadPrices();
      emitDataUpdated('materialPrices', { id });
    }
  };

  const openEditModal = (price: MaterialPrice) => {
    setEditingPrice(price);
    setFormData(price);
    setIsModalOpen(true);
  };

  const filteredPrices = useMemo(() => {
    const locale = isAr ? 'ar' : 'en';
    const normalizedSearch = searchTerm.toLocaleLowerCase(locale);
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
    return prices
      .filter(p =>
        p.materialName.toLocaleLowerCase(locale).includes(normalizedSearch) ||
        p.supplierName?.toLocaleLowerCase(locale).includes(normalizedSearch)
      )
      .sort((a, b) => collator.compare(a.materialName, b.materialName));
  }, [prices, searchTerm, isAr]);

  const renderContent = () => {
    if (viewMode === 'table') {
      return (
        <div className="neu-flat rounded-3xl overflow-hidden">
          <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
            <thead>
              <tr className="bg-[#702638] text-white">
                <th className="border border-blue-700/40 p-2 font-black text-xs">{t('inventory.itemImage')}</th>
                <th className="border border-blue-700/40 p-2 font-black text-xs">{t('inventory.itemName')}</th>
                <th className="border border-blue-700/40 p-2 font-black text-xs">{t('inventory.category')}</th>
                <th className="border border-blue-700/40 p-2 font-black text-xs">{t('inventory.price')}</th>
                <th className="border border-blue-700/40 p-2 font-black text-xs">{t('inventory.unit')}</th>
                <th className="border border-blue-700/40 p-2 font-black text-xs">{t('inventory.supplierName')}</th>
                <th className="border border-blue-700/40 p-2 font-black text-xs">{t('inventory.lastUpdated')}</th>
                <th className="border border-blue-700/40 p-2 text-center font-black text-xs">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredPrices.map((item, idx) => (
                <tr key={item.id || `price-row-${idx}`} className="border-b border-slate-300/70 odd:bg-[var(--bg)] even:bg-white/30 hover:bg-blue-50/70 transition-colors">
                  <td className="border-x border-slate-300/70 p-2">
                    <div className="w-8 h-8 rounded-lg overflow-hidden border border-gray-200">
                      <img src={item.materialImage || '/placeholder-image.png'} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                  </td>
                  <td className="border-x border-slate-300/70 p-2 font-bold text-gray-700">{item.materialName}</td>
                  <td className="border-x border-slate-300/70 p-2 text-xs font-bold text-gray-500">{item.category}</td>
                  <td className="border-x border-slate-300/70 p-2 font-black text-blue-700">{item.price}</td>
                  <td className="border-x border-slate-300/70 p-2 text-gray-600">{item.unit}</td>
                  <td className="border-x border-slate-300/70 p-2 text-xs text-gray-600">{item.supplierName || '-'}</td>
                  <td className="border-x border-slate-300/70 p-2 text-xs text-gray-500">{new Date(item.lastUpdated).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</td>
                  <td className="border-x border-slate-300/70 p-2">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEditModal(item)} className="p-2 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(item.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (viewMode === 'list') {
      return (
        <div className="space-y-2">
          {filteredPrices.map((item, idx) => (
            <div key={item.id || `price-card-${idx}`} className="neu-flat p-3 rounded-2xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg neu-inset overflow-hidden border border-gray-200 shrink-0">
                  <img src={item.materialImage || '/placeholder-image.png'} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-700 text-sm">{item.materialName}</h3>
                  <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest">{item.category}</p>
                </div>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-center">
                  <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-1">{t('inventory.price')}</p>
                  <p className="text-sm font-black text-blue-600">{item.price} / {item.unit}</p>
                </div>
                <div className="hidden sm:block text-center">
                  <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-1">{t('inventory.supplierName')}</p>
                  <p className="text-xs font-bold text-gray-500">{item.supplierName || '-'}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => openEditModal(item)} className="neu-button p-2 rounded-lg text-blue-500"><Edit2 size={14} /></button>
                  <button onClick={() => handleDelete(item.id)} className="neu-button p-2 rounded-lg text-red-500"><Trash2 size={14} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (viewMode === 'icon') {
      return (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
          {filteredPrices.map((item, idx) => (
            <div 
              key={item.id || `price-icon-${idx}`} 
              className="group relative aspect-square neu-flat rounded-2xl flex flex-col items-center justify-center p-2 cursor-pointer hover:scale-105 transition-transform"
              onClick={() => openEditModal(item)}
            >
              <div className="w-8 h-8 rounded-lg overflow-hidden border border-gray-200 mb-1">
                <img src={item.materialImage || '/placeholder-image.png'} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              </div>
              <p className="text-[9px] font-bold text-gray-700 text-center truncate w-full px-1">{item.materialName}</p>
              <p className="text-[7px] font-black text-blue-600">{item.price}</p>
              <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                  onClick={(e) => { e.stopPropagation(); handleDelete(item.id); }}
                  className="p-1 bg-white/90 rounded-md text-red-500 shadow-sm"
                >
                  <Trash2 size={8} />
                </button>
              </div>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className={`grid grid-cols-1 ${viewMode === 'standard' ? 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'} gap-4`}>
        {filteredPrices.map((item, idx) => (
          <motion.div 
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            key={item.id || `price-card-${idx}`} 
            className="neu-flat p-3 rounded-2xl space-y-3 relative group"
          >
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg overflow-hidden border border-gray-200 shrink-0">
                  <img src={item.materialImage || '/placeholder-image.png'} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-700">{item.materialName}</h3>
                  <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest">{item.category}</p>
                </div>
              </div>
              <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => openEditModal(item)} className="p-2 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => handleDelete(item.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="neu-inset p-2 rounded-xl text-center">
                <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-1">{t('inventory.price')}</p>
                <p className="font-black text-blue-600 text-sm">{item.price} <span className="text-[8px] font-normal text-gray-400">/ {item.unit}</span></p>
              </div>
              <div className="neu-inset p-2 rounded-xl text-center">
                <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-1">{t('inventory.lastUpdated')}</p>
                <p className="font-bold text-[10px] text-gray-600">{new Date(item.lastUpdated).toLocaleDateString()}</p>
              </div>
            </div>

            {(item.supplierName || item.supplierPhone) && (
              <div className="pt-4 border-t border-gray-100 space-y-2">
                {item.supplierName && (
                  <div className="flex items-center gap-2 text-xs text-gray-500 font-bold">
                    <User className="w-3.5 h-3.5 text-blue-400" />
                    <span>{item.supplierName}</span>
                  </div>
                )}
                {item.supplierPhone && (
                  <div className="flex items-center gap-2 text-xs text-gray-500 font-bold">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{item.supplierPhone}</span>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        ))}
      </div>
    );
  };

  return (
    <div id="price-updates-table" className="space-y-6">
      {renderContent()}

      {isModalOpen && (
        <FullPageModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} contentClassName="max-w-lg overflow-hidden min-h-auto">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="neu-flat w-full rounded-3xl p-8 space-y-6"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-black text-gray-700">{editingPrice ? t('inventory.editPrice') : t('inventory.addPrice')}</h2>
              <button onClick={() => setIsModalOpen(false)} className="p-2 neu-button rounded-full">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t('inventory.itemName')}</label>
                <input
                  type="text"
                  value={formData.materialName || ''}
                  onChange={(e) => setFormData({ ...formData, materialName: e.target.value })}
                  className="w-full px-4 py-3 neu-inset rounded-2xl focus:outline-none font-bold text-gray-700"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t('inventory.category')}</label>
                <input
                  type="text"
                  value={formData.category || ''}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-4 py-3 neu-inset rounded-2xl focus:outline-none font-bold text-gray-700"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t('inventory.price')}</label>
                <input
                  type="number"
                  value={formData.price ?? 0}
                  onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                  className="w-full px-4 py-3 neu-inset rounded-2xl focus:outline-none font-black text-blue-600"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t('inventory.unit')}</label>
                <input
                  type="text"
                  value={formData.unit || ''}
                  onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                  className="w-full px-4 py-3 neu-inset rounded-2xl focus:outline-none font-bold text-gray-700"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t('inventory.supplierName')}</label>
                <input
                  type="text"
                  value={formData.supplierName || ''}
                  onChange={(e) => setFormData({ ...formData, supplierName: e.target.value })}
                  className="w-full px-4 py-3 neu-inset rounded-2xl focus:outline-none font-bold text-gray-700"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t('inventory.supplierPhone')}</label>
                <input
                  type="text"
                  value={formData.supplierPhone || ''}
                  onChange={(e) => setFormData({ ...formData, supplierPhone: e.target.value })}
                  className="w-full px-4 py-3 neu-inset rounded-2xl focus:outline-none font-bold text-gray-700"
                />
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <button
                onClick={() => setIsModalOpen(false)}
                className="flex-1 py-4 neu-button rounded-2xl font-bold text-gray-400"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleSave}
                className="flex-1 py-4 neu-button rounded-2xl font-black text-blue-600"
              >
                {t('common.save')}
              </button>
            </div>
          </motion.div>
        </FullPageModal>
      )}
    </div>
  );
});

export default PriceUpdateTab;
