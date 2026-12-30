import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowRight, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  Circle,
  Save,
  X,
  ClipboardList,
  Target,
  Layers,
  Info,
  ChevronRight
} from 'lucide-react';
import { soundService } from '../../soundService';

interface Task {
  task: string;
  quantity: number;
  completed?: boolean;
}

interface SectionTasksViewProps {
  isAr: boolean;
  sectionName: string;
  orderForm: any;
  setOrderForm: (val: any) => void;
  onBack: () => void;
  getSectionDisplayName: (name: string) => string;
  embedded?: boolean;
}

export const SectionTasksView: React.FC<SectionTasksViewProps> = ({
  isAr,
  sectionName,
  orderForm,
  setOrderForm,
  onBack,
  getSectionDisplayName,
  embedded = false
}) => {
  const tasks = orderForm.sectionTasks?.[sectionName] || [{ task: '', quantity: 1 }];

  // Extract all unique technical specs and measurements from order items
  const allSpecs = useMemo(() => {
    const specs: { task: string; quantity: number }[] = [];
    orderForm.items?.forEach((item: any) => {
      if (item.technicalSpecs) {
        item.technicalSpecs.split('\n').forEach((line: string) => {
          if (line.trim()) {
            const parts = line.split(' | ');
            const qty = parts.length > 1 ? parseInt(parts[0]) || 1 : 1;
            const text = parts.length > 1 ? parts.slice(1).join(' | ') : line;
            if (text.trim()) {
              specs.push({ task: text.trim(), quantity: qty });
            }
          }
        });
      }
      // Also add item name as a potential task
      if (item.itemName) {
        specs.push({ task: item.itemName.trim(), quantity: item.quantity || 1 });
      }
    });
    // Deduplicate identical task+quantity pairs
    return specs.filter((v, i, a) => a.findIndex(t => (t.task === v.task && t.quantity === v.quantity)) === i);
  }, [orderForm.items]);

  const handleAddTask = () => {
    const newTasks = [...tasks, { task: '', quantity: 1 }];
    setOrderForm({
      ...orderForm,
      sectionTasks: {
        ...orderForm.sectionTasks,
        [sectionName]: newTasks
      }
    });
    soundService.playActive();
  };

  const handleRemoveTask = (index: number) => {
    const newTasks = tasks.filter((_: any, i: number) => i !== index);
    setOrderForm({
      ...orderForm,
      sectionTasks: {
        ...orderForm.sectionTasks,
        [sectionName]: newTasks.length > 0 ? newTasks : [{ task: '', quantity: 1 }]
      }
    });
    soundService.playInactive();
  };

  const handleUpdateTask = (index: number, field: keyof Task, value: any) => {
    const newTasks = [...tasks];
    newTasks[index] = { ...newTasks[index], [field]: value };
    
    // Auto-add new field if typing in the last one and it's not empty
    if (index === tasks.length - 1 && field === 'task' && value.trim() !== '') {
      newTasks.push({ task: '', quantity: 1 });
    }

    setOrderForm({
      ...orderForm,
      sectionTasks: {
        ...orderForm.sectionTasks,
        [sectionName]: newTasks
      }
    });
  };

  const handleSelectSpec = (specObj: { task: string; quantity: number }) => {
    // Check if spec is already in tasks
    if (tasks.some((t: Task) => t.task === specObj.task)) return;

    // Find first empty task or add new one
    const emptyIndex = tasks.findIndex((t: Task) => !t.task.trim());
    
    if (emptyIndex !== -1) {
      const newTasks = [...tasks];
      newTasks[emptyIndex] = { ...specObj, completed: false };
      
      // Auto-add new field if it was the last one
      if (emptyIndex === tasks.length - 1) {
        newTasks.push({ task: '', quantity: 1 });
      }

      setOrderForm({
        ...orderForm,
        sectionTasks: {
          ...orderForm.sectionTasks,
          [sectionName]: newTasks
        }
      });
    } else {
      const newTasks = [...tasks, { ...specObj, completed: false }, { task: '', quantity: 1 }];
      setOrderForm({
        ...orderForm,
        sectionTasks: {
          ...orderForm.sectionTasks,
          [sectionName]: newTasks
        }
      });
    }
    soundService.playActive();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className={embedded
        ? 'mt-3 flex flex-col overflow-hidden rounded-2xl border border-blue-100 bg-white/80 shadow-[0_8px_24px_rgba(30,64,175,0.08)]'
        : 'flex h-full flex-col overflow-hidden rounded-3xl border border-white/40 bg-gray-50/50 p-4 md:p-8'}
    >
      {/* Header */}
      <div className={embedded
        ? 'flex shrink-0 items-center justify-between border-b border-blue-700 bg-blue-600 px-3 py-1.5'
        : 'flex shrink-0 items-center justify-between border-b border-gray-100 bg-white p-6'}>
        <div className="flex items-center gap-4">
          <div className={embedded
            ? 'flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white shadow-sm'
            : 'rounded-2xl bg-emerald-50 p-3 text-emerald-600'}>
            <Layers size={embedded ? 14 : 24} />
          </div>
          <div>
            <h2 className={embedded ? 'text-xs font-black leading-4 !text-white' : 'text-xl font-black text-gray-900'}>
              {isAr ? `مهام قسم: ${getSectionDisplayName(sectionName)}` : `Tasks for: ${getSectionDisplayName(sectionName)}`}
            </h2>
            <p className={embedded ? 'text-[8px] font-bold leading-3 !text-white' : 'text-xs font-bold uppercase tracking-widest text-gray-500'}>
              {isAr ? 'تحديد المهام والكميات المطلوبة للقسم' : 'Define tasks and quantities for this section'}
            </p>
          </div>
        </div>

        <button
          onClick={() => { onBack(); soundService.playClose(); }}
          className={embedded
            ? 'flex h-7 w-7 items-center justify-center rounded-lg bg-white text-blue-600 shadow-sm transition-all hover:bg-red-50 hover:text-red-500'
            : 'rounded-2xl p-3 text-gray-400 transition-all neu-button hover:text-red-500'}
          title={isAr ? 'إخفاء جدول المهام' : 'Hide task table'}
        >
          <X size={embedded ? 15 : 20} />
        </button>
      </div>

      {/* Content */}
      <div className={embedded
        ? 'flex max-h-[360px] min-h-[190px] flex-col overflow-hidden lg:flex-row'
        : 'flex flex-1 flex-col overflow-hidden lg:flex-row'}>
        {/* Suggestions Sidebar */}
        {allSpecs.length > 0 && (
          <div className={`w-full ${embedded ? 'p-3 lg:w-64' : 'p-6 lg:w-80'} flex flex-col gap-3 overflow-hidden bg-white/50 border-b ${isAr ? 'lg:border-l' : 'lg:border-r'} border-gray-100 lg:border-b-0`}>
            <div className="flex items-center gap-2 text-blue-600">
              <Info size={18} />
              <h3 className="text-sm font-black uppercase tracking-tight">
                {isAr ? 'المواصفات الفنية' : 'Technical Specs'}
              </h3>
            </div>
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
              {isAr ? 'اختر من المواصفات لإضافتها كمهام' : 'Select from specs to add as tasks'}
            </p>
            
            <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar pr-2">
              {allSpecs.map((spec, idx) => {
                const isSelected = tasks.some((t: Task) => t.task === spec.task);
                return (
                  <button
                    key={`all-spec-${idx}`}
                    onClick={() => handleSelectSpec(spec)}
                    disabled={isSelected}
                    className={`w-full text-right p-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between gap-3 ${
                      isSelected 
                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-100 opacity-60 cursor-not-allowed' 
                        : 'bg-white text-gray-600 border border-gray-100 hover:border-blue-200 hover:text-blue-600 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex flex-col items-start flex-1 min-w-0 text-right">
                      <span className="w-full truncate">{spec.task}</span>
                      <span className="text-[9px] text-blue-500 font-black">
                        {isAr ? `الكمية: ${spec.quantity}` : `Qty: ${spec.quantity}`}
                      </span>
                    </div>
                    {isSelected ? <CheckCircle2 size={14} /> : <Plus size={14} className="text-blue-400" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tasks List */}
        <div className={embedded ? 'flex-1 overflow-y-auto p-3 custom-scrollbar' : 'flex-1 overflow-y-auto p-4 custom-scrollbar'}>
          <div className="max-w-5xl mx-auto space-y-1.5">
            {/* Table Header */}
            <div className="mb-2 flex items-center gap-3 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-[9px] font-black uppercase tracking-widest text-blue-700">
              <div className="w-8 text-center shrink-0">#</div>
              <div className="flex-1 text-start">{isAr ? 'وصف المهمة' : 'Task Description'}</div>
              <div className="w-24 text-center shrink-0">{isAr ? 'الكمية' : 'Quantity'}</div>
              <div className="w-8 shrink-0"></div>
            </div>

            <AnimatePresence mode="popLayout">
              {tasks.map((task: Task, index: number) => (
                <motion.div
                  key={`task-${index}`}
                  layout
                  initial={{ opacity: 0, x: isAr ? 20 : -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className={`flex items-center gap-3 p-0.5 bg-white rounded-lg border border-gray-100 shadow-sm hover:shadow-md hover:border-emerald-100 transition-all group relative`}
                >
                  {/* Index */}
                  <div className="w-7 h-7 flex items-center justify-center text-[9px] font-black text-gray-300 bg-gray-50 rounded-md shrink-0">
                    {index + 1}
                  </div>

                  {/* Task Description */}
                  <div className="flex-1 relative">
                    <ClipboardList className={`absolute ${isAr ? 'right-2' : 'left-2'} top-1/2 -translate-y-1/2 text-gray-300 pointer-events-none`} size={10} />
                    <input
                      type="text"
                      value={task.task}
                      onChange={(e) => handleUpdateTask(index, 'task', e.target.value)}
                      placeholder={isAr ? 'وصف المهمة...' : 'Task description...'}
                      className={`w-full ${isAr ? 'pr-7 pl-2 text-right' : 'pl-7 pr-2 text-left'} py-1 bg-transparent border-none rounded-md text-[11px] font-bold focus:ring-2 focus:ring-emerald-500/10 transition-all text-gray-700`}
                    />
                  </div>

                  {/* Quantity */}
                  <div className="w-24 relative shrink-0">
                    <Target className={`absolute ${isAr ? 'right-2' : 'left-2'} top-1/2 -translate-y-1/2 text-gray-300 pointer-events-none`} size={10} />
                    <input
                      type="number"
                      value={task.quantity}
                      onChange={(e) => handleUpdateTask(index, 'quantity', parseInt(e.target.value) || 0)}
                      className={`w-full ${isAr ? 'pr-7 pl-2 text-center' : 'pl-7 pr-2 text-center'} py-1 bg-emerald-50/30 border-none rounded-md text-[11px] font-black text-emerald-600 focus:ring-2 focus:ring-emerald-500/10 transition-all`}
                    />
                  </div>

                  {/* Actions */}
                  <div className="w-8 flex justify-center shrink-0">
                    <button
                      onClick={() => handleRemoveTask(index)}
                      className="p-1 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-md transition-all opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Add Task Row Button */}
            <button
              onClick={handleAddTask}
              className={`w-full p-2 mt-2 bg-emerald-50/50 border-2 border-dashed border-emerald-100 rounded-xl flex items-center justify-center gap-2 text-emerald-600 hover:bg-emerald-100 hover:border-emerald-200 transition-all group`}
            >
              <Plus size={14} className="group-hover:rotate-90 transition-transform" />
              <span className="text-[10px] font-black uppercase tracking-widest">
                {isAr ? 'إضافة مهمة جديدة' : 'Add New Task'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className={embedded
        ? 'flex shrink-0 items-center justify-end gap-2 border-t border-blue-100 bg-white px-3 py-2'
        : 'flex shrink-0 items-center justify-end gap-3 border-t border-gray-100 bg-white p-6'}>
        <button
          onClick={() => { onBack(); soundService.playActive(); }}
          className={embedded
            ? 'flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[10px] font-black text-white shadow-sm transition-all hover:bg-blue-700'
            : 'flex items-center gap-2 rounded-2xl bg-emerald-600 px-8 py-3 text-sm font-black text-white shadow-lg shadow-emerald-200 transition-all hover:scale-105 hover:bg-emerald-700 active:scale-95'}
        >
          <Save size={embedded ? 13 : 18} />
          {isAr ? (embedded ? 'إغلاق الجدول' : 'حفظ والعودة') : (embedded ? 'Close table' : 'Save & Back')}
        </button>
      </div>
    </motion.div>
  );
};
