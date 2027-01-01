import React, { useMemo, useRef, useState } from 'react';
import { Trash, Settings, Eye, Edit3, ClipboardList } from 'lucide-react';
import ConfirmDialog from '../ConfirmDialog';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../AppContext';
import MachineMaintenanceReportModal from './MachineMaintenanceReportModal';
import { MaintenanceRequest } from '../../types';
import { dbService } from '../../dbService';
import { toast } from 'sonner';
import { useTableToolbar } from '../common/TableToolbar';

interface MachineReportTableProps {
  isAr: boolean;
  sections: any[];
  maintenanceRequests: any[];
  operationOrders: any[];
  startDate?: string;
  endDate?: string;
  machineSectionFilter?: string;
  machineSearchQuery?: string;
  machineDateRange?: { from?: string; to?: string };
  onSendEmail?: (data: any) => void;
  onViewMachine?: (machine: any) => void;
  onEditMachine?: (machine: any) => void;
  onImageClick?: (payload: { image: string; index: number; images: string[]; machineName: string; machineId: string }) => void;
}

const MachineReportTable: React.FC<MachineReportTableProps> = ({
  isAr,
  sections,
  maintenanceRequests,
  operationOrders,
  startDate,
  endDate,
  machineSectionFilter,
  machineSearchQuery,
  machineDateRange,
  onSendEmail,
  onViewMachine,
  onEditMachine,
  onImageClick
}) => {
  const { t } = useTranslation();
  const { saveSection, refreshMaintenanceRequests, emitDataUpdated } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmMachine, setConfirmMachine] = useState<any | null>(null);
  const [reportMachine, setReportMachine] = useState<any | null>(null);

  // دالة للحصول على ألوان الحالة
  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'working':
        return 'bg-green-100 text-green-800 border-green-300';
      case 'maintenance':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'not_working':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const machines = useMemo(() => {
    const machinesByAssignmentKey = new Map<string, any[]>();
    for (const section of sections) {
      for (const machine of section.machines || []) {
        for (const alias of new Set([machine.id, machine.name].filter(Boolean))) {
          const key = `${section.id}\u0000${alias}`;
          const matches = machinesByAssignmentKey.get(key) || [];
          matches.push(machine);
          machinesByAssignmentKey.set(key, matches);
        }
      }
    }

    const workMinutesByMachine = new Map<string, number>();
    for (const order of operationOrders) {
      for (const item of order.items || []) {
        const assignmentsBySection = item.machineAssignmentsPerSection;
        if (!assignmentsBySection) continue;

        for (const [sectionId, sectionAssignments] of Object.entries(assignmentsBySection) as [string, Record<string, any>][]) {
          const timestamp = item.actualEndTimestampPerSection?.[sectionId]
            || item.actualStartTimestampPerSection?.[sectionId]
            || order.registrationTimestamp;
          if (startDate && endDate && timestamp) {
            const recordDate = new Date(timestamp).toISOString().split('T')[0];
            if (recordDate < startDate || recordDate > endDate) continue;
          }

          for (const [machineKey, assignment] of Object.entries(sectionAssignments || {})) {
            if (!assignment || typeof assignment !== 'object') continue;
            const workMinutes = Number(assignment.workMinutes);
            if (!Number.isFinite(workMinutes) || workMinutes <= 0) continue;

            for (const machine of machinesByAssignmentKey.get(`${sectionId}\u0000${machineKey}`) || []) {
              if (machineKey === machine.name && machine.id && sectionAssignments[machine.id]) continue;
              const key = `${sectionId}\u0000${machine.id || machine.name}`;
              workMinutesByMachine.set(key, (workMinutesByMachine.get(key) || 0) + workMinutes);
            }
          }
        }
      }
    }

    const machinesWithPendingMaintenance = new Set(
      maintenanceRequests
        .filter(request => request.status === 'pending')
        .map(request => `${request.department}\u0000${request.machineName}`)
    );

    return sections.flatMap(section => (section.machines || []).map((machine: any) => {
      const workMinutes = workMinutesByMachine.get(`${section.id}\u0000${machine.id || machine.name}`) || 0;
      return {
        ...machine,
        sectionId: section.id,
        section: section.name,
        status: machinesWithPendingMaintenance.has(`${section.name}\u0000${machine.name}`)
          ? 'maintenance'
          : machine.status,
        totalWorkHours: workMinutes / 60
      };
    }));
  }, [sections, maintenanceRequests, operationOrders, startDate, endDate]);

  const filteredMachines = useMemo(() => {
    const query = (machineSearchQuery || '').trim().toLowerCase();
    const from = machineDateRange?.from || '';
    const to = machineDateRange?.to || '';

    return machines.filter((machine) => {
      if (machineSectionFilter && machineSectionFilter !== 'all' && machine.sectionId !== machineSectionFilter) return false;
      if (query && !(machine.name || '').toLowerCase().includes(query)) return false;

      const receiptDate = machine.receiptDate || machine.date || '';
      if (from && receiptDate && receiptDate < from) return false;
      if (to && receiptDate && receiptDate > to) return false;

      return true;
    });
  }, [machines, machineSectionFilter, machineSearchQuery, machineDateRange]);

  const sortedMachines = useMemo(() => {
    const arr = [...filteredMachines];
    const sectionOrder = new Map(sections.map((section, index) => [section.id, index]));
    const nameCollator = new Intl.Collator(isAr ? 'ar' : 'en', {
      sensitivity: 'base',
      numeric: true
    });

    arr.sort((a, b) => {
      const sectionDifference =
        (sectionOrder.get(a.sectionId) ?? Number.MAX_SAFE_INTEGER) -
        (sectionOrder.get(b.sectionId) ?? Number.MAX_SAFE_INTEGER);
      return sectionDifference || nameCollator.compare(String(a.name || ''), String(b.name || ''));
    });

    return arr;
  }, [filteredMachines, sections, isAr]);

  const tableRef = useRef<HTMLTableElement>(null);
  const toolbar = useTableToolbar({
    storageKey: 'report-machines',
    total: sortedMachines.length,
    tableRef,
    resetKey: `${machineSectionFilter}-${machineSearchQuery}`,
  });
  const pagedMachines = toolbar.slice(sortedMachines);

  const sectionGroups = useMemo(() => {
    const groups = new Map<string, any[]>();

    pagedMachines.forEach((machine) => {
      const key = machine.section || 'Unknown';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)?.push(machine);
    });

    return Array.from(groups.entries()).map(([section, items]) => ({
      section,
      items
    }));
  }, [pagedMachines]);

  const machineImageData = useMemo(() => {
    const images: string[] = [];
    const indexByMachine = new Map<any, number>();
    filteredMachines.forEach((machine) => {
      if (!machine.image) return;
      indexByMachine.set(machine, images.length);
      images.push(machine.image);
    });
    return { images, indexByMachine };
  }, [filteredMachines]);

  const rowNumbers = useMemo(() => new Map(
    sortedMachines.map((machine, index) => [
      machine,
      index + 1
    ])
  ), [sortedMachines]);

  return (
    <>
      <div className="w-full h-full">
        <div className="overflow-x-auto w-full h-full">
      <table ref={tableRef} data-app-table-has-serial="true" className="machine-report-table w-full min-w-max text-right border-collapse print:text-[8px] [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300" dir={isAr ? "rtl" : "ltr"}>
        <thead className="bg-purple-600/10 sticky top-0 z-20 shadow-sm border-b border-purple-200">
        <tr>
          <th
            className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10"
            title={isAr ? 'إجمالي عدد الماكينات المعروضة' : 'Total number of displayed machines'}
          >
            # ({filteredMachines.length})
          </th>
          <th className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10">{isAr ? "صورة الماكينة" : "Machine Image"}</th>
          <th className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10">{isAr ? "اسم الماكينة" : "Machine Name"}</th>
          <th className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10">{isAr ? "السعر" : "Price"}</th>
          <th className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10">{isAr ? "الحالة" : "Status"}</th>
          <th className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10">{isAr ? "إجمالي ساعات العمل" : "Total Work Hours"}</th>
          <th className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10 print:hidden">{isAr ? "إجراءات" : "Actions"}</th>
          <th className="border border-gray-200 p-2 text-purple-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-purple-600/10">{isAr ? "القسم" : "Section"}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {sectionGroups.length === 0 && (
          <tr>
            <td colSpan={8} className="p-12 text-center text-gray-400 font-bold uppercase italic border border-gray-200">
              {isAr ? "لا توجد بيانات ماكينات" : "No machine data"}
            </td>
          </tr>
        )}

        {sectionGroups.map(({ section, items }) => {
          return items.map((machine, rowInSection) => {
            const rowKey = `${machine.sectionId}-${machine.id || machine.name || rowInSection}`;
            const imageIndex = machineImageData.indexByMachine.get(machine) ?? -1;
            const isSectionFirstRow = rowInSection === 0;

            return (
              <tr key={rowKey} className="hover:bg-purple-50 transition-colors">
                <td className="border border-gray-200 px-2 py-0 text-center font-black text-[11px]">{rowNumbers.get(machine) ?? '-'}</td>
                <td className="border border-gray-200 px-2 py-0 text-center">
                  {machine.image ? (
                    <button
                      type="button"
                      onClick={() => imageIndex >= 0 && onImageClick?.({
                        image: machine.image,
                        index: imageIndex,
                        images: machineImageData.images,
                        machineName: machine.name,
                        machineId: machine.id || machine.name || ''
                      })}
                      className="inline-flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-gray-100 hover:shadow-lg transition-shadow"
                      title={isAr ? 'عرض الصورة بحجم كبير' : 'View larger image'}
                    >
                      <img 
                        src={machine.image} 
                        alt={machine.name} 
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover" 
                        referrerPolicy="no-referrer" 
                      />
                    </button>
                  ) : (
                    <div className="w-12 h-12 bg-gray-50 rounded-lg flex items-center justify-center mx-auto border border-gray-100">
                      <Settings size={16} className="text-gray-300" />
                    </div>
                  )}
                </td>
                <td className="border border-gray-200 px-2 py-0 font-bold text-gray-700 text-[11px]">{machine.name}</td>
                <td className="border border-gray-200 px-2 py-0 text-gray-700 text-[11px]">{machine.price != null ? Number(machine.price).toFixed(2) : '-'}</td>
                <td className="border border-gray-200 px-2 py-0">
                  <select
                    value={machine.status}
                    onChange={async (e) => {
                      const newStatus = e.target.value;
                      if (newStatus === machine.status) return;
                      try {
                        const sourceSection = sections.find(s => s.id === machine.sectionId);
                        if (!sourceSection) return;
                        const updatedMachine = { ...machine, status: newStatus };
                        const updatedMachines = (sourceSection.machines || []).map((m: any) => m.id === machine.id ? updatedMachine : m);
                        await saveSection({ ...sourceSection, machines: updatedMachines });
                        toast.success(isAr ? 'تم تغيير حالة الماكينة' : 'Machine status updated');
                      } catch (err) {
                        toast.error(isAr ? 'فشل تغيير حالة الماكينة' : 'Failed to update machine status');
                      }
                    }}
                    className={`w-full px-2 py-1 rounded-lg text-[9px] font-black border transition-all ${getStatusStyle(machine.status)}`}
                  >
                    <option value="working">{isAr ? 'تعمل' : 'Working'}</option>
                    <option value="maintenance">{isAr ? 'صيانة' : 'Maintenance'}</option>
                    <option value="not_working">{isAr ? 'لا تعمل' : 'Not Working'}</option>
                  </select>
                </td>
                <td className="border border-gray-200 px-2 py-0 font-black text-blue-600 text-[11px]">{machine.totalWorkHours?.toFixed(1) || "0.0"}</td>
                <td className="border border-gray-200 px-2 py-0 text-center print:hidden">
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReportMachine(machine)}
                      className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      title={isAr ? 'عرض سجل صيانة الماكينة' : 'View machine maintenance report'}
                    >
                      <ClipboardList size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewMachine?.(machine)}
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      title={isAr ? 'عرض تفاصيل الماكينة' : 'View machine details'}
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMachine?.(machine)}
                      className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                      title={isAr ? 'تعديل الماكينة' : 'Edit machine'}
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmMachine(machine);
                        setConfirmOpen(true);
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title={isAr ? "حذف الماكينة" : "Delete machine"}
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </td>
                {isSectionFirstRow ? (
                  <td rowSpan={items.length} className="border border-gray-200 px-2 py-0 text-center font-black text-[11px] text-gray-700 bg-purple-50/60 align-middle">
                    {section}
                  </td>
                ) : null}
              </tr>
            );
          });
        })}
      </tbody>
    </table>
        </div>
      </div>

      {reportMachine && (
        <MachineMaintenanceReportModal
          machine={reportMachine}
          records={maintenanceRequests.filter((request: MaintenanceRequest) =>
            (request.machineId && reportMachine.id)
              ? request.machineId === reportMachine.id
              : !request.machineId &&
                request.machineName === reportMachine.name &&
                request.department === reportMachine.section
          )}
          isAr={isAr}
          onClose={() => setReportMachine(null)}
          onSave={async (request) => {
            await dbService.saveMaintenanceRequest(request);
            await refreshMaintenanceRequests();
            emitDataUpdated('maintenanceRequests', request);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        title={confirmMachine ? (isAr ? 'تأكيد حذف الماكينة' : 'Confirm delete machine') : (isAr ? 'تأكيد' : 'Confirm')}
        message={confirmMachine ? (isAr ? `هل أنت متأكد من حذف الماكينة: ${confirmMachine.name}?` : `Are you sure you want to delete machine: ${confirmMachine.name}?`) : ''}
        onConfirm={async () => {
          try {
            if (!confirmMachine) return;
            const sourceSection = sections.find(s => s.id === confirmMachine.sectionId);
            if (!sourceSection) return;
            const updatedMachines = (sourceSection.machines || []).filter((m: any) => m.id !== confirmMachine.id && m.name !== confirmMachine.name);
            await saveSection({ ...sourceSection, machines: updatedMachines });
            toast.success(isAr ? 'تم حذف الماكينة' : 'Machine deleted');
          } catch (err) {
            toast.error(isAr ? 'فشل حذف الماكينة' : 'Failed to delete machine');
          } finally {
            setConfirmOpen(false);
            setConfirmMachine(null);
          }
        }}
        onCancel={() => { setConfirmOpen(false); setConfirmMachine(null); }}
        confirmText={isAr ? 'حذف' : 'Delete'}
        cancelText={isAr ? 'إلغاء' : 'Cancel'}
        isAr={isAr}
        type="danger"
      />
    </>
  );
};

export default MachineReportTable;
