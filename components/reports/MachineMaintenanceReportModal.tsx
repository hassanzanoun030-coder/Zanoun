import React, { useMemo, useState } from 'react';
import { ClipboardList, Edit3, Plus, Save, X } from 'lucide-react';
import { toast } from 'sonner';
import { generateId } from '../../utils';
import { Machine, MaintenanceRequest } from '../../types';
import Portal from '../common/Portal';

interface MachineReportTarget extends Machine {
  section: string;
}

interface MachineMaintenanceReportModalProps {
  machine: MachineReportTarget;
  records: MaintenanceRequest[];
  isAr: boolean;
  onClose: () => void;
  onSave: (request: MaintenanceRequest) => Promise<void>;
}

type MaintenanceForm = Pick<
  MaintenanceRequest,
  'date' | 'endDate' | 'maintenanceType' | 'issue' | 'workPerformed' | 'issueCause' |
  'materialsUsed' | 'performedBy' | 'receivedBy' | 'priority' | 'status'
>;

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const dateInputValue = (value?: string) => {
  if (!value) return '';
  const isoDate = value.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (isoDate) return isoDate;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const emptyForm = (): MaintenanceForm => ({
  date: today(),
  endDate: '',
  maintenanceType: '',
  issue: '',
  workPerformed: '',
  issueCause: '',
  materialsUsed: '',
  performedBy: '',
  receivedBy: '',
  priority: 'medium',
  status: 'fixed',
});

const MachineMaintenanceReportModal: React.FC<MachineMaintenanceReportModalProps> = ({
  machine,
  records,
  isAr,
  onClose,
  onSave,
}) => {
  const [editingRecord, setEditingRecord] = useState<MaintenanceRequest | null>(null);
  const [form, setForm] = useState<MaintenanceForm>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);

  const sortedRecords = useMemo(
    () => [...records].sort((a, b) => dateInputValue(b.date).localeCompare(dateInputValue(a.date))),
    [records],
  );

  const startNewRecord = () => {
    setEditingRecord(null);
    setForm(emptyForm());
  };

  const startEditingRecord = (record: MaintenanceRequest) => {
    setEditingRecord(record);
    setForm({
      date: dateInputValue(record.date),
      endDate: dateInputValue(record.endDate),
      maintenanceType: record.maintenanceType || '',
      issue: record.issue || '',
      workPerformed: record.workPerformed || '',
      issueCause: record.issueCause || '',
      materialsUsed: record.materialsUsed || '',
      performedBy: record.performedBy || '',
      receivedBy: record.receivedBy || '',
      priority: record.priority || 'medium',
      status: record.status || 'fixed',
    });
  };

  const updateField = <K extends keyof MaintenanceForm>(key: K, value: MaintenanceForm[K]) => {
    setForm(previous => ({ ...previous, [key]: value }));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.date || !form.issue.trim()) {
      toast.error(isAr ? 'يرجى إدخال تاريخ الصيانة وسببها أو عنوانها' : 'Enter a maintenance date and issue or title');
      return;
    }

    const request: MaintenanceRequest = {
      ...editingRecord,
      ...form,
      id: editingRecord?.id || `M-${generateId()}`,
      machineId: machine.id,
      department: machine.section,
      machineName: machine.name,
      date: form.date,
      endDate: form.endDate || undefined,
      issue: form.issue.trim(),
      maintenanceType: form.maintenanceType?.trim() || undefined,
      workPerformed: form.workPerformed?.trim() || undefined,
      issueCause: form.issueCause?.trim() || undefined,
      materialsUsed: form.materialsUsed?.trim() || undefined,
      performedBy: form.performedBy?.trim() || undefined,
      receivedBy: form.receivedBy?.trim() || undefined,
      isCompleted: form.status === 'fixed',
      isSeenBySection: editingRecord?.isSeenBySection ?? true,
      isNew: editingRecord?.isNew ?? false,
    };

    setIsSaving(true);
    try {
      await onSave(request);
      toast.success(isAr ? 'تم حفظ سجل الصيانة' : 'Maintenance record saved');
      startNewRecord();
    } catch (error) {
      console.error('Failed to save machine maintenance record:', error);
      toast.error(isAr ? 'تعذر حفظ سجل الصيانة' : 'Failed to save maintenance record');
    } finally {
      setIsSaving(false);
    }
  };

  const label = (ar: string, en: string) => isAr ? ar : en;
  const fieldClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-400';
  const inputField = (
    key: keyof MaintenanceForm,
    title: string,
    type: 'text' | 'date' = 'text',
  ) => (
    <label className="space-y-1 text-xs font-bold text-slate-600">
      <span>{title}</span>
      <input
        type={type}
        value={String(form[key] || '')}
        onChange={event => updateField(key, event.target.value as MaintenanceForm[typeof key])}
        className={fieldClass}
      />
    </label>
  );
  const textAreaField = (key: keyof MaintenanceForm, title: string) => (
    <label className="space-y-1 text-xs font-bold text-slate-600">
      <span>{title}</span>
      <textarea
        rows={2}
        value={String(form[key] || '')}
        onChange={event => updateField(key, event.target.value as MaintenanceForm[typeof key])}
        className={`${fieldClass} resize-y`}
      />
    </label>
  );

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3" dir={isAr ? 'rtl' : 'ltr'}>
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="machine-maintenance-report-title"
          className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <ClipboardList className="text-blue-600" size={22} />
            <div>
              <h2 id="machine-maintenance-report-title" className="font-black text-slate-800">
                {label('سجل صيانة الجهاز', 'Machine Maintenance Report')}
              </h2>
              <p className="text-xs text-slate-500">{machine.name} · {machine.section}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={label('إغلاق', 'Close')}>
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-black text-slate-700">{label('سجل الصيانات', 'Maintenance history')} ({records.length})</h3>
            <button type="button" onClick={startNewRecord} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-700">
              <Plus size={16} /> {label('إضافة صيانة', 'Add maintenance')}
            </button>
          </div>

          {sortedRecords.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm font-bold text-slate-400">
              {label('لا توجد سجلات صيانة لهذا الجهاز', 'No maintenance records for this device')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[850px] text-right text-xs [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300" dir={isAr ? 'rtl' : 'ltr'}>
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-2">{label('التاريخ', 'Date')}</th>
                    <th className="p-2">{label('الصيانة / المشكلة', 'Maintenance / issue')}</th>
                    <th className="p-2">{label('الأجزاء المستبدلة', 'Replaced parts')}</th>
                    <th className="p-2">{label('المهندس المختص', 'Technician')}</th>
                    <th className="p-2">{label('المستلم', 'Received by')}</th>
                    <th className="p-2">{label('الحالة', 'Status')}</th>
                    <th className="p-2">{label('إجراءات', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRecords.map(record => (
                    <tr key={record.id} className="border-t border-slate-100 align-top">
                      <td className="whitespace-nowrap p-2">
                        {record.date || '-'}
                        {record.endDate && <div className="mt-1 text-slate-400">{label('الإنهاء:', 'Completed:')} {record.endDate}</div>}
                      </td>
                      <td className="max-w-xs p-2">
                        {record.maintenanceType && <div className="font-bold">{record.maintenanceType}</div>}
                        <div>{record.issue || '-'}</div>
                        {record.workPerformed && <div className="mt-1 whitespace-pre-wrap text-slate-500">{record.workPerformed}</div>}
                        {record.issueCause && <div className="mt-1 whitespace-pre-wrap text-slate-400">{label('السبب:', 'Cause:')} {record.issueCause}</div>}
                      </td>
                      <td className="max-w-xs whitespace-pre-wrap p-2">{record.materialsUsed || '-'}</td>
                      <td className="p-2">{record.performedBy || '-'}</td>
                      <td className="p-2">{record.receivedBy || '-'}</td>
                      <td className="p-2">{label(record.status === 'fixed' ? 'تمت' : record.status === 'rejected' ? 'مرفوضة' : 'معلقة', record.status === 'fixed' ? 'Completed' : record.status === 'rejected' ? 'Rejected' : 'Pending')}</td>
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() => startEditingRecord(record)}
                          className="inline-flex items-center gap-1 rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                          title={label('تعديل السجل', 'Edit record')}
                        >
                          <Edit3 size={14} /> {label('تعديل', 'Edit')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-black text-slate-700">
                {editingRecord ? label('تعديل بيانات الصيانة', 'Edit maintenance record') : label('إضافة بيانات صيانة', 'Add maintenance record')}
              </h3>
              {editingRecord && (
                <button type="button" onClick={startNewRecord} className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-white">
                  {label('إلغاء التعديل', 'Cancel edit')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {inputField('date', label('تاريخ الصيانة', 'Maintenance date'), 'date')}
              {inputField('endDate', label('تاريخ الانتهاء', 'Completion date'), 'date')}
              {inputField('maintenanceType', label('نوع الصيانة', 'Maintenance type'))}
              {inputField('performedBy', label('المهندس المختص', 'Responsible technician'))}
              {inputField('receivedBy', label('المستلم بعد الصيانة', 'Received by'))}
              <label className="space-y-1 text-xs font-bold text-slate-600">
                <span>{label('الأولوية', 'Priority')}</span>
                <select value={form.priority} onChange={event => updateField('priority', event.target.value as MaintenanceForm['priority'])} className={fieldClass}>
                  <option value="low">{label('منخفضة', 'Low')}</option>
                  <option value="medium">{label('متوسطة', 'Medium')}</option>
                  <option value="high">{label('عالية', 'High')}</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-bold text-slate-600">
                <span>{label('الحالة', 'Status')}</span>
                <select value={form.status} onChange={event => updateField('status', event.target.value as MaintenanceForm['status'])} className={fieldClass}>
                  <option value="pending">{label('معلقة', 'Pending')}</option>
                  <option value="fixed">{label('تمت الصيانة', 'Completed')}</option>
                  <option value="rejected">{label('مرفوضة', 'Rejected')}</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {textAreaField('issue', label('سبب / عنوان الصيانة', 'Maintenance issue / title'))}
              {textAreaField('workPerformed', label('تفاصيل الأعمال المنفذة', 'Work performed details'))}
              {textAreaField('issueCause', label('سبب العطل', 'Failure cause'))}
              {textAreaField('materialsUsed', label('الأجزاء والمواد المستبدلة', 'Replaced parts and materials'))}
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                <Save size={16} /> {isSaving ? label('جارٍ الحفظ...', 'Saving...') : label('حفظ السجل', 'Save record')}
              </button>
            </div>
          </form>
        </div>
        </section>
      </div>
    </Portal>
  );
};

export default MachineMaintenanceReportModal;
