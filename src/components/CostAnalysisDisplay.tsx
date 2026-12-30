import React, { useMemo } from 'react';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend 
} from 'recharts';
import { motion } from 'framer-motion';
import { DollarSign, Package, Activity, PieChart as PieIcon, ArrowUpRight } from 'lucide-react';
import { CostSheet } from '@/types';

interface CostAnalysisDisplayProps {
  costSheet: CostSheet;
  isAr?: boolean;
  currency: string;
}

export const CostAnalysisDisplay: React.FC<CostAnalysisDisplayProps> = ({ costSheet, isAr = true, currency }) => {
  // تحضير بيانات المخطط الدائري (التوزيع العام)
  const pieData = useMemo(() => [
    { name: isAr ? 'المواد الخام' : 'Raw Materials', value: costSheet.materialCost || 0, color: '#702638' },
    { name: isAr ? 'تكاليف الإنتاج' : 'Production', value: costSheet.productionCost || 0, color: '#10b981' },
  ], [costSheet, isAr]);

  // تحضير بيانات تكاليف الأقسام
  const sectionData = useMemo(() => 
    (costSheet.details?.production || []).map(p => ({
      name: p.sectionName,
      cost: p.cost
    })).sort((a, b) => b.cost - a.cost)
  , [costSheet]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat(isAr ? 'ar-SA' : 'en-US', {
      style: 'currency',
      currency,
    }).format(val);
  };

  return (
    <div className={`space-y-6 ${isAr ? 'rtl' : 'ltr'}`} dir={isAr ? 'rtl' : 'ltr'}>
      {/* بطاقات الإحصائيات السريعة */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: isAr ? 'إجمالي المواد' : 'Material Cost', value: costSheet.materialCost || 0, icon: Package, color: 'text-blue-500', bg: 'bg-blue-50' },
          { label: isAr ? 'إجمالي التشغيل' : 'Production Cost', value: costSheet.productionCost || 0, icon: Activity, color: 'text-emerald-500', bg: 'bg-emerald-50' },
          { label: isAr ? 'صافي التكلفة' : 'Net Cost', value: costSheet.netCost || 0, icon: DollarSign, color: 'text-purple-500', bg: 'bg-purple-50' },
          { label: isAr ? 'الإجمالي (بالضريبة)' : 'Total (w/ Tax)', value: costSheet.total || 0, icon: ArrowUpRight, color: 'text-orange-500', bg: 'bg-orange-50' },
        ].map((stat, i) => (
          <motion.div
            key={`stat-${stat.label || 'stat'}-${i}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.1 }}
            className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm"
          >
            <div className="flex justify-between items-start mb-2">
              <div className={`p-2 rounded-lg ${stat.bg} ${stat.color}`}>
                <stat.icon size={20} />
              </div>
            </div>
            <p className="text-sm text-gray-500 font-medium">{stat.label}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(stat.value)}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* مخطط توزيع التكلفة */}
        <motion.div 
          initial={{ opacity: 0, x: isAr ? 20 : -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-1 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm"
        >
          <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
            <PieIcon size={20} className="text-blue-500" />
            {isAr ? 'توزيع التكلفة' : 'Cost Breakdown'}
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height={256}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={8}
                  dataKey="value"
                >
                  {pieData.map((entry, i) => (
                    <Cell key={`cell-${entry.name || i}-${i}`} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  formatter={(val: number) => formatCurrency(val)} 
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 space-y-2">
            {pieData.map((item, i) => (
              <div key={`pie-${item.name || i}-${i}`} className="flex justify-between items-center text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-gray-600">{item.name}</span>
                </div>
                <span className="font-bold">{((item.value / (costSheet.netCost || 1)) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* مخطط تكاليف الأقسام */}
        <motion.div 
          initial={{ opacity: 0, x: isAr ? -20 : 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-2 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm"
        >
          <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
            <Activity size={20} className="text-emerald-500" />
            {isAr ? 'تكاليف أقسام الإنتاج' : 'Production Section Costs'}
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height={256}>
              <BarChart data={sectionData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#6b7280', fontSize: 12 }} 
                />
                <YAxis hide />
                <Tooltip 
                  cursor={{ fill: '#f9fafb' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  formatter={(val: number) => formatCurrency(val)}
                />
                <Bar dataKey="cost" fill="#10b981" radius={[6, 6, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      {costSheet.details?.production && costSheet.details.production.length > 0 && (
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
          <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Activity size={20} className="text-emerald-500" />
            {isAr ? 'وقت تشغيل كل ماكينة في القسم' : 'Machine Runtime by Section'}
          </h3>
          <div className="space-y-5">
            {costSheet.details.production.map(section => (
              <div key={`runtime-${section.sectionName}`} className="rounded-2xl border border-gray-100 bg-slate-50 p-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-700">{section.sectionName}</p>
                    <p className="text-xs text-gray-500">{isAr ? 'التكلفة الإجمالية للقسم' : 'Section total cost'}: {formatCurrency(section.cost)}</p>
                  </div>
                  <p className="text-xs text-gray-500">{isAr ? 'ساعات التشغيل' : 'Total hours'}: {section.hours.toFixed(2)}</p>
                </div>
                {section.machineRuntimes && section.machineRuntimes.length > 0 ? (
                  <div className="space-y-2">
                    {section.machineRuntimes.map(machine => (
                      <div key={`${section.sectionName}-${machine.machineId}`} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-700">
                        <span className="font-semibold col-span-2">{machine.machineName || machine.machineId}</span>
                        <span>{isAr ? 'دقائق' : 'Minutes'}: {machine.workMinutes.toFixed(1)}</span>
                        <span>{isAr ? 'التكلفة' : 'Cost'}: {formatCurrency(machine.cost)}</span>
                        <span>{isAr ? 'الحالة' : 'Status'}: {machine.status || '-'}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">{isAr ? 'لا يوجد بيانات لتشغيل الماكينات لهذا القسم' : 'No machine runtime data for this section.'}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* تفاصيل المواد (عرض رسومي مبسط) */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <h3 className="text-lg font-bold mb-4">{isAr ? 'أعلى المواد من حيث التكلفة' : 'Top Material Costs'}</h3>
        <div className="space-y-4">
          {(costSheet.details?.materials || []).slice(0, 5).map((mat, i) => (
            <div key={`mat-${mat.name || i}-${i}`} className="group">
              <div className="flex justify-between items-center mb-1">
                <span className="text-sm font-medium text-gray-700">{mat.name}</span>
                <span className="text-sm font-bold text-gray-900">{formatCurrency(mat.totalCost)}</span>
              </div>
              <div className="w-full bg-gray-50 h-2 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${(mat.totalCost / (costSheet.materialCost || 1)) * 100}%` }}
                  className="bg-blue-500 h-full group-hover:bg-blue-600 transition-colors"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};