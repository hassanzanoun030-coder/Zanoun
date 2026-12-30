import React, { useState, useEffect } from 'react';
import { OperationOrder, CostSheet } from '@/types';
import { useApp } from '../../AppContext';
import { costService } from '../services/costService';
import { CostAnalysisDisplay } from './CostAnalysisDisplay';
import { Loader2, AlertCircle, RefreshCw, Calculator, DatabaseZap } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';

interface OrderCostAnalysisSectionProps {
  order: OperationOrder;
  isAr?: boolean;
}

export const OrderCostAnalysisSection: React.FC<OrderCostAnalysisSectionProps> = ({ order, isAr = true }) => {
  const { settings } = useApp();
  const [costSheet, setCostSheet] = useState<CostSheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const fetchCostData = async () => {
    try {
      setLoading(true);
      setError(null);
      // حساب التكلفة بناءً على البيانات الحقيقية الحالية للأمر
      const data = await costService.calculateOrderCost(order);
      setCostSheet(data);
    } catch (err) {
      console.error('Error fetching cost analysis:', err);
      setError(isAr ? 'حدث خطأ أثناء تحليل تكاليف الطلب' : 'Error analyzing order costs');
    } finally {
      setLoading(false);
    }
  };

  const handleSyncPrices = async () => {
    try {
      setIsSyncing(true);
      // مزامنة أسعار المنتجات مع أسعار المواد الخام المحدثة في المخزن
      const protectionAlerts = await costService.syncProductPricesWithMaterials();

      // إظهار تنبيهات حماية الخسارة إن وجدت
      if (protectionAlerts && protectionAlerts.length > 0) {
        toast.warning(isAr ? 'حماية الخسارة مفعلة' : 'Loss Protection Active', {
          description: isAr 
            ? `تم تعديل هامش الربح تلقائياً للأصناف: ${protectionAlerts.join(', ')} لضمان عدم البيع بأقل من التكلفة.`
            : `Profit margin adjusted automatically for: ${protectionAlerts.join(', ')} to prevent selling below cost.`,
          duration: 8000
        });
      }

      // إعادة حساب التكاليف فوراً بناءً على الأسعار الجديدة
      await fetchCostData();
      toast.success(isAr ? 'تم تحديث الأسعار من المخزن بنجاح' : 'Prices synced from warehouse successfully');
    } catch (err) {
      toast.error(isAr ? 'فشل تحديث الأسعار' : 'Failed to sync prices');
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    fetchCostData();
    // تحسين الأداء: نعتمد على تاريخ التحديث أو طول القائمة بدلاً من تحويل الكائن الكامل لنص
  }, [order.id, order.items.length, (order as any).updatedAt]); 

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-white rounded-3xl border border-gray-100 shadow-sm">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin mb-4" />
        <p className="text-sm font-bold text-gray-500">{isAr ? 'جاري تحليل التكاليف الحقيقية...' : 'Analyzing real-time costs...'}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 rounded-2xl border border-red-100 flex flex-col items-center gap-3 text-center">
        <AlertCircle className="text-red-500" size={24} />
        <p className="text-sm font-bold text-red-700">{error}</p>
        <button onClick={fetchCostData} className="flex items-center gap-2 text-xs font-black text-red-600 hover:underline">
          <RefreshCw size={14} /> {isAr ? 'إعادة المحاولة' : 'Try Again'}
        </button>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pt-6 border-t border-gray-100">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><Calculator size={18} /></div>
          <h3 className="text-lg font-black text-gray-700">{isAr ? 'التحليل المالي المباشر للطلب' : 'Live Order Financial Analysis'}</h3>
        </div>
        
        <button
          onClick={handleSyncPrices}
          disabled={isSyncing}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-all text-xs font-black shadow-sm disabled:opacity-50"
        >
          {isSyncing ? <RefreshCw size={14} className="animate-spin" /> : <DatabaseZap size={14} />}
          {isAr ? 'تحديث الأسعار من المخزن' : 'Update Prices from Store'}
        </button>
      </div>

      <AnimatePresence>
        {costSheet?.varianceAlerts && costSheet.varianceAlerts.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="mx-2 p-4 bg-amber-50 border-2 border-amber-200 rounded-2xl flex items-start gap-3"
          >
            <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={18} />
            <div className="space-y-1">
              <p className="text-xs font-black text-amber-900">{isAr ? 'تنبيه: تفاوت في أسعار المواد' : 'Alert: Material Price Variance'}</p>
              <div className="text-[10px] font-bold text-amber-700 space-y-0.5">
                {costSheet.varianceAlerts.map((alert, i) => <p key={`variance-${i}`}>• {alert}</p>)}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {costSheet && <CostAnalysisDisplay costSheet={costSheet} isAr={isAr} currency={settings.currency} />}
    </motion.div>
  );
};