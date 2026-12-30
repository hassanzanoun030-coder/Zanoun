import React, { useState, useMemo, useEffect } from 'react';
import { 
  DndContext, 
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  defaultDropAnimationSideEffects,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  DropAnimation
} from '@dnd-kit/core';
import { snapCenterToCursor } from '@dnd-kit/modifiers';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Section, Employee, AttendanceRecord, OperationOrder, SalesRep } from '../../types';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, 
  X, 
  GripVertical, 
  ArrowRightLeft, 
  UserCheck, 
  UserCheck as UserCheckIcon,
  UserMinus, 
  ChevronLeft, 
  Plus,
  Box,
  Hammer,
  Truck,
  Cpu,
  Activity,
  Image as ImageIcon,
  FileText,
  Clock,
  LayoutGrid
} from 'lucide-react';
import { dbService } from '../../dbService';
import { soundService } from '../../soundService';
import { useApp } from '../../AppContext';
import { isTimeInRange } from '../../utils';
import { getEmployeeWorkPeriodState } from '../../src/utils/employeeUtils';

interface EmployeesDistributionViewProps {
  sections: Section[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  operationOrders: OperationOrder[];
  confirm: (options: { title: string; message: string; type?: 'info' | 'warning' | 'danger' | 'success' }) => Promise<boolean>;
  isAr: boolean;
  stopSectionOrders: (sectionName: string) => Promise<void>;
  refreshAttendance: () => Promise<void>;
  refreshSections: () => Promise<void>;
  emitDataUpdated?: (type: string, data?: any) => void;
  onBack: () => void;
  onAssignWorker?: (sectionName: string) => void;
  onNavigateToSection?: (sectionName: string) => void;
  searchTerm?: string;
  sectionFilter?: string | null;
  viewMode?: 'standard' | 'compact' | 'list' | 'table' | 'icon';
  getSectionDisplayName: (name: string) => string;
}

interface SortableEmployeeItemProps {
  employee: Employee;
  id: string;
  isAr: boolean;
  viewMode?: string;
  sectionName?: string;
  onSectionClick?: (name: string) => void;
  repPhoto?: string;
  repName?: string;
  isOvertime?: boolean;
  getSectionDisplayName: (name: string) => string;
}

const SortableEmployeeItem: React.FC<SortableEmployeeItemProps> = ({ 
  employee, 
  id, 
  isAr, 
  viewMode,
  sectionName,
  onSectionClick,
  repPhoto,
  repName,
  isOvertime,
  getSectionDisplayName
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const isCompact = viewMode === 'compact' || viewMode === 'icon';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 ${isCompact ? 'p-1 mb-1' : 'p-2 mb-2'} neu-flat rounded-xl border border-white/40 shadow-sm group hover:shadow-md transition-all ${isDragging ? 'z-50 scale-105 shadow-xl border-blue-400 bg-white' : 'bg-white/60'}`}
    >
      <div {...attributes} {...listeners} className={`cursor-grab active:cursor-grabbing text-gray-400 hover:text-blue-500 ${isCompact ? 'p-0.5' : 'p-1'} neu-button rounded-lg`}>
        <GripVertical size={isCompact ? 10 : 12} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <p className={`${isCompact ? 'text-[8px]' : 'text-[10px]'} font-black text-gray-700 truncate`}>{employee.name}</p>
          {isOvertime && (
            <span className="text-[6px] font-black px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-600 whitespace-nowrap border border-orange-200">
              {isAr ? 'إضافي' : 'OT'}
            </span>
          )}
        </div>
        {!isCompact && (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1 truncate">
              <p className="text-[8px] text-gray-400 font-bold uppercase tracking-tight">{employee.position}</p>
              {sectionName && onSectionClick && (
                <>
                  <span className="text-[8px] text-gray-300">•</span>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      onSectionClick(sectionName);
                    }}
                    className="text-[8px] text-blue-500 font-black hover:underline hover:text-blue-700 transition-colors"
                  >
                    {getSectionDisplayName(sectionName)}
                  </button>
                </>
              )}
            </div>
            {repName && (
              <div className="flex items-center gap-1">
                <span className="text-[7px] text-emerald-500 font-black uppercase tracking-tighter bg-emerald-50 px-1 rounded">
                  {isAr ? 'المندوب:' : 'Rep:'} {repName}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1">
        {repPhoto && !isCompact && (
          <div className="w-6 h-6 rounded-lg neu-inset flex items-center justify-center text-emerald-600 shadow-inner overflow-hidden border border-emerald-100" title={repName}>
            <img loading="lazy" decoding="async" 
              src={repPhoto} 
              alt={repName} 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
        <div className={`${isCompact ? 'w-4 h-4' : 'w-6 h-6'} rounded-lg neu-inset flex items-center justify-center text-blue-600 shadow-inner overflow-hidden`}>
          {employee.photo ? (
            <img loading="lazy" decoding="async" 
              src={employee.photo} 
              alt={employee.name} 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <Users size={isCompact ? 8 : 12} />
          )}
        </div>
      </div>
    </div>
  );
};

interface SectionColumnProps {
  section: Section;
  employees: Employee[];
  isAr: boolean;
  id: string;
  viewMode?: string;
  onSectionClick?: (name: string) => void;
  isIdleColumn?: boolean;
  attendance?: AttendanceRecord[];
  repPhoto?: string;
  repName?: string;
  getSectionDisplayName: (name: string) => string;
  onAssignWorker?: (sectionName: string) => void;
  statusInfo?: { text: string; color: string; bg: string; activeRunning: number };
  isCurrentTimeInShift?: boolean;
}

const SectionColumn: React.FC<SectionColumnProps> = ({ 
  section, 
  employees, 
  isAr, 
  id, 
  viewMode, 
  onSectionClick, 
  isIdleColumn, 
  attendance,
  repPhoto,
  repName,
  getSectionDisplayName,
  onAssignWorker,
  statusInfo,
  isCurrentTimeInShift
}) => {
  const { setNodeRef } = useSortable({ id });
  const isCompact = viewMode === 'compact' || viewMode === 'icon';

  const getIcon = (iconName: string) => {
    const iconSize = isCompact ? 12 : 16;
    switch (iconName) {
      case 'Box': return <Box size={iconSize} />;
      case 'Hammer': return <Hammer size={iconSize} />;
      case 'Truck': return <Truck size={iconSize} />;
      case 'Cpu': return <Cpu size={iconSize} />;
      case 'Users': return <Users size={iconSize} />;
      case 'Activity': return <Activity size={iconSize} />;
      case 'ImageIcon': return <ImageIcon size={iconSize} />;
      case 'FileText': return <FileText size={iconSize} />;
      case 'Clock': return <Clock size={iconSize} />;
      default: return <LayoutGrid size={iconSize} />;
    }
  };

  return (
    <div 
      ref={setNodeRef}
      className={`flex flex-col h-full neu-flat ${isCompact ? 'rounded-2xl' : 'rounded-[30px]'} border border-white/40 shadow-md overflow-hidden bg-white/30 backdrop-blur-sm transition-all hover:shadow-lg`}
    >
      <div className={`${isCompact ? 'p-2' : 'p-3'} border-b border-white/40 bg-white/40 flex items-center justify-between`}>
        <div className="flex items-center gap-2">
          <div className="flex flex-col items-center gap-1">
            <div className={`${isCompact ? 'w-6 h-6' : 'w-10 h-10'} neu-button rounded-lg flex items-center justify-center transition-all ${
              statusInfo?.activeRunning && statusInfo.activeRunning > 0 ? 'bg-green-500 text-white' : 'text-blue-600'
            } shadow-sm`}>
              {isIdleColumn ? <Users size={isCompact ? 10 : 16} /> : getIcon(section.icon)}
            </div>
            {statusInfo && (
              <span className={`text-[6px] font-black px-1 py-0.5 rounded-full ${statusInfo.bg} ${statusInfo.color} border border-current/10 whitespace-nowrap`}>
                {statusInfo.text}
              </span>
            )}
          </div>
          <div className="text-right">
            <h3 className={`${isCompact ? 'text-[8px]' : 'text-[10px]'} font-black text-gray-800 tracking-tight leading-tight`}>
              {section.id === 'idle' ? section.name : (isAr ? section.nameAr || section.name : section.nameEn || section.name)}
            </h3>
            {!isCompact && (
              <div className="flex items-center justify-end gap-1 mt-0.5">
                <div className={`w-1 h-1 rounded-full ${employees.length > 0 ? 'bg-green-500 shadow-[0_0_2px_#22c55e]' : 'bg-gray-400'}`} />
                <p className="flex items-baseline gap-1 font-black text-gray-500">
                  <span className="text-[12px] leading-none tabular-nums text-blue-600">{employees.length}</span>
                  <span className="text-[8px] uppercase tracking-wide">
                    {isAr ? 'موظف' : 'Employees'}
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>

        {section.id !== 'idle' && onAssignWorker && (
          <button 
            onClick={() => onAssignWorker(section.name)}
            className={`${isCompact ? 'w-6 h-6' : 'w-8 h-8'} rounded-lg neu-button flex items-center justify-center text-emerald-600 hover:text-emerald-700 hover:scale-110 active:scale-95 transition-all shadow-sm`}
            title={isAr ? 'إضافة موظف للقسم' : 'Add employee to section'}
          >
            <Plus size={isCompact ? 12 : 16} />
          </button>
        )}
      </div>
      
      <div className={`flex-1 ${isCompact ? 'p-1' : 'p-2'} min-h-[100px] bg-gray-50/5`}>
        <SortableContext items={employees.map(e => e.id)} strategy={verticalListSortingStrategy}>
          {employees.length > 0 ? (
            employees.map(emp => (
              <SortableEmployeeItem 
                key={emp.id} 
                employee={emp} 
                id={emp.id} 
                isAr={isAr} 
                viewMode={viewMode}
                sectionName={isIdleColumn ? attendance?.find(a => a.employeeId === emp.id && a.date === new Date().toISOString().split('T')[0])?.assignedSectionId : undefined}
                onSectionClick={onSectionClick}
                repPhoto={repPhoto}
                repName={repName}
                isOvertime={!isCurrentTimeInShift}
                getSectionDisplayName={getSectionDisplayName}
              />
            ))
          ) : (
            <div className={`flex flex-col items-center justify-center opacity-20 ${isCompact ? 'py-2' : 'py-4'}`}>
              <div className={`${isCompact ? 'w-6 h-6' : 'w-8 h-8'} rounded-full bg-gray-200 flex items-center justify-center mb-1`}>
                <Users size={isCompact ? 12 : 16} />
              </div>
              <p className="text-[7px] font-black uppercase tracking-widest">{isAr ? 'لا يوجد موظفين' : 'No Employees'}</p>
            </div>
          )}
        </SortableContext>
      </div>
    </div>
  );
};

export const EmployeesDistributionView: React.FC<EmployeesDistributionViewProps> = ({
  sections,
  employees,
  attendance,
  operationOrders,
  confirm,
  isAr,
  stopSectionOrders,
  refreshAttendance,
  refreshSections,
  emitDataUpdated,
  onBack,
  onAssignWorker,
  onNavigateToSection,
  searchTerm = '',
  sectionFilter = null,
  viewMode = 'standard',
  getSectionDisplayName
}) => {
  const { addNotification, saveAttendance, saveSection, settings } = useApp();
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Check if current time is within work shift
  const isCurrentTimeInShift = useMemo(() => {
    const now = new Date();
    const currentHour = String(now.getHours()).padStart(2, '0');
    const currentMinute = String(now.getMinutes()).padStart(2, '0');
    const currentTime = `${currentHour}:${currentMinute}`;

    const shiftStart = settings?.globalShiftStart || '08:00';
    const shiftEnd = settings?.globalShiftEnd || '17:00';
    const breakStart = settings?.globalBreakStart || '12:00';
    const breakEnd = settings?.globalBreakEnd || '13:00';

    const withinShift = isTimeInRange(currentTime, shiftStart, shiftEnd);
    const withinBreak = settings?.globalBreakStart && settings?.globalBreakEnd
      ? isTimeInRange(currentTime, breakStart, breakEnd)
      : false;

    return withinShift && !withinBreak;
  }, [settings]);

  const employeesById = useMemo(
    () => new Map(employees.map(employee => [employee.id, employee])),
    [employees]
  );

  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);

  useEffect(() => {
    const fetchReps = async () => {
      const reps = await dbService.getSalesReps();
      setSalesReps(reps);
    };
    void fetchReps();
  }, []);

  const sectionActivity = useMemo(() => {
    const activeSections = new Set<string>();
    const sectionReps: Record<string, { name: string; photo?: string }> = {};
    const sectionStats: Record<string, { totalActive: number; activeRunning: number; waiting: number; completed: number }> = {};
    const salesRepByName = new Map<string, SalesRep>();
    salesReps.forEach(rep => {
      if (!salesRepByName.has(rep.name)) salesRepByName.set(rep.name, rep);
    });

    sections.forEach(section => {
      if (section?.name) {
        sectionStats[section.name] = { totalActive: 0, activeRunning: 0, waiting: 0, completed: 0 };
      }
    });

    operationOrders.forEach(order => {
      const orderSections = new Map<string, { completed: boolean; running: boolean }>();
      (order.items || []).forEach(item => {
        Object.entries(item.statusPerSection || {}).forEach(([sectionName, status]) => {
          if (status === 'running') {
            activeSections.add(sectionName);
            const rep = salesRepByName.get(order.representative);
            sectionReps[sectionName] = {
              name: order.representative,
              photo: rep?.photo
            };
          }
        });

        new Set(item.sections || []).forEach(sectionName => {
          if (!sectionStats[sectionName]) return;
          const sectionStatus = orderSections.get(sectionName) || { completed: true, running: false };
          const status = item.statusPerSection?.[sectionName];
          sectionStatus.completed = sectionStatus.completed && status === 'completed';
          sectionStatus.running = sectionStatus.running || status === 'running';
          orderSections.set(sectionName, sectionStatus);
        });
      });

      orderSections.forEach((sectionStatus, sectionName) => {
        const stats = sectionStats[sectionName];
        if (sectionStatus.completed) {
          stats.completed += 1;
        } else {
          stats.totalActive += 1;
          if (sectionStatus.running) stats.activeRunning += 1;
          else stats.waiting += 1;
        }
      });
    });

    return { activeSections, sectionReps, sectionStats };
  }, [sections, operationOrders, salesReps]);

  const employeesBySection = useMemo(() => {
    const map: Record<string, Employee[]> = {};
    
    // Filter sections based on sectionFilter
    const filteredSections = sectionFilter 
      ? (sections || []).filter(s => s && s.name === sectionFilter)
      : (sections || []).filter(s => s && s.name);

    // Initialize with filtered sections
    filteredSections.forEach(s => {
      if (s && s.name) map[s.name] = [];
    });
    
    // Add "Idle" section if no filter or if it matches
    if (!sectionFilter || sectionFilter === 'idle') {
      map['idle'] = [];
    }

    const activeSections = sectionActivity.activeSections;

    const normalizedSearchTerm = searchTerm?.trim().toLocaleLowerCase() || '';
    const todayAttendance = attendance.filter(a => a.date === today && a.status === 'present');
    
    // Only process employees who are present today and still active
    todayAttendance.forEach(record => {
      const emp = employeesById.get(record.employeeId);
      if (!emp) return;
      const { isActive } = getEmployeeWorkPeriodState(emp);
      if (!isActive) return;

      // Outside the regular shift, employees registered for overtime appear in their overtime section;
      // all other present employees stay in their assigned section.
      const visibleSection = !isCurrentTimeInShift && record.overtimeStartTime && record.overtimeSectionId
        ? record.overtimeSectionId
        : record.assignedSectionId;
      if (!visibleSection) return;

      // Apply search filter
      if (normalizedSearchTerm && !emp.name.toLocaleLowerCase().includes(normalizedSearchTerm)) {
        return;
      }

      if (visibleSection) {
        if (activeSections.has(visibleSection)) {
          if (map[visibleSection]) {
            map[visibleSection].push(emp);
          } else if (!sectionFilter) {
            // If section doesn't exist anymore and no filter, treat as idle
            if (map['idle']) map['idle'].push(emp);
          }
        } else {
          // Assigned but section is idle
          if (map['idle']) map['idle'].push(emp);
        }
      } else {
        // No assigned section, treat as idle
        if (map['idle']) map['idle'].push(emp);
      }
    });

    return map;
  }, [sections, employeesById, attendance, today, sectionFilter, searchTerm, sectionActivity, isCurrentTimeInShift]);

  const sectionByEmployeeId = useMemo(() => {
    const map = new Map<string, string>();
    Object.entries(employeesBySection).forEach(([sectionName, sectionEmployees]) => {
      sectionEmployees.forEach(employee => {
        if (!map.has(employee.id)) map.set(employee.id, sectionName);
      });
    });
    return map;
  }, [employeesBySection]);

  const { sectionReps, sectionStats } = sectionActivity;

  const getSectionStatusInfo = (stats: any) => {
    if (!stats) return null;
    if (stats.activeRunning > 0) return { 
      text: isAr ? 'جاري التشغيل' : 'Running', 
      color: 'text-green-600',
      bg: 'bg-green-50',
      activeRunning: stats.activeRunning
    };
    if (stats.waiting > 0) return { 
      text: isAr ? 'انتظار' : 'Waiting', 
      color: 'text-amber-600',
      bg: 'bg-amber-50',
      activeRunning: 0
    };
    return { 
      text: isAr ? 'لا يوجد أوامر تشغيل' : 'No Orders', 
      color: 'text-gray-400',
      bg: 'bg-gray-50',
      activeRunning: 0
    };
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
    soundService.playActive();
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over) return;

    const empId = active.id as string;
    const overId = over.id as string;

    const sourceSection = sectionByEmployeeId.get(empId) || '';

    // Find target section
    let targetSection = '';
    if (sections.some(s => s.name === overId) || overId === 'idle') {
      targetSection = overId;
    } else {
      targetSection = sectionByEmployeeId.get(overId) || '';
    }

    if (!targetSection || sourceSection === targetSection) return;

    // Confirmation logic
    const employee = employeesById.get(empId);
    if (!employee) return;

    const confirmed = await confirm({
      title: isAr ? 'تأكيد نقل موظف' : 'Confirm Employee Transfer',
      message: isAr 
        ? `هل أنت متأكد من نقل الموظف "${employee.name}" من قسم "${getSectionDisplayName(sourceSection)}" إلى قسم "${getSectionDisplayName(targetSection)}"؟`
        : `Are you sure you want to move "${employee.name}" from "${getSectionDisplayName(sourceSection)}" to "${getSectionDisplayName(targetSection)}"?`,
      type: 'warning'
    });

    if (!confirmed) return;

    // Check if source section will become empty and has running orders
    if (sourceSection !== 'idle') {
      const workersInSource = employeesBySection[sourceSection];
      if (workersInSource.length === 1) {
        const activeOrdersInSource = operationOrders.filter(order => 
          order.items.some(item => (item.statusPerSection || {})[sourceSection] === 'running')
        );

        if (activeOrdersInSource.length > 0) {
          const stopConfirmed = await confirm({
            title: isAr ? 'تحذير توقف العمل' : 'Work Stop Warning',
            message: isAr 
              ? `هذا هو آخر موظف في قسم "${getSectionDisplayName(sourceSection)}". سيتم توقف جميع أوامر التشغيل الجارية في هذا القسم تلقائياً.`
              : `This is the last employee in "${getSectionDisplayName(sourceSection)}". All running operation orders in this section will be stopped automatically.`,
            type: 'danger'
          });

          if (!stopConfirmed) return;
          await stopSectionOrders(sourceSection);
        }
      }
    }

    // Update attendance
    const todayRecords = await dbService.getAttendance();
    let recordIdx = todayRecords.findIndex(r => r.employeeId === empId && r.date === today);
    
    // If moving to 'idle', we don't change the assignedSectionId if they already have one, 
    // but if they were unassigned, we can't move them to 'idle' without a section.
    // Actually, dropping into 'idle' should probably be disabled or handle moving back to their "original" section if we tracked it.
    // For now, let's treat 'idle' as 'unassigned' if they are moved there, or just keep their section if they were already in one.
    
    let newSectionId: string | undefined = undefined;
    if (targetSection === 'idle') {
      newSectionId = undefined;
    } else {
      newSectionId = targetSection;
    }

    if (recordIdx === -1) {
      const newRecord: AttendanceRecord = {
        id: Math.random().toString(36).substr(2, 9),
        employeeId: empId,
        date: today,
        status: 'present',
        overtimeHours: 0,
        assignedSectionId: newSectionId
      };
      todayRecords.push(newRecord);
    } else {
      todayRecords[recordIdx].assignedSectionId = newSectionId;
    }

    await saveAttendance(todayRecords);
    
    // Update section worker counts
    if (sourceSection !== 'idle') {
      const s = sections.find(sec => sec.name === sourceSection);
      if (s) {
        const count = todayRecords.filter(r => r.date === today && r.assignedSectionId === sourceSection).length;
        await saveSection({ ...s, workersCount: count });
      }
    }
    if (targetSection !== 'idle') {
      const s = sections.find(sec => sec.name === targetSection);
      if (s) {
        const count = todayRecords.filter(r => r.date === today && r.assignedSectionId === targetSection).length;
        await saveSection({ ...s, workersCount: count });
      }
    }

    await refreshSections();
    await refreshAttendance();
    
    if (emitDataUpdated) {
      emitDataUpdated('attendance');
      emitDataUpdated('sections');
    }
    
    soundService.playSuccess();
  };

  const activeEmployee = useMemo(() => 
    activeId ? employees.find(e => e.id === activeId) : null
  , [activeId, employees]);

  const isCompact = viewMode === 'compact' || viewMode === 'icon';

  return (
    <div className="flex flex-col min-h-full p-4 md:p-8">
      {/* Content */}
      <div className="flex-1 pb-20">
        <DndContext 
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className={`grid grid-cols-1 ${isCompact ? 'sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 2xl:grid-cols-10' : 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'} gap-4`}>
            {/* Idle Column */}
            {(!sectionFilter || sectionFilter === 'idle') && (
              <SectionColumn 
                id="idle"
                section={{ id: 'idle', name: isAr ? 'بدون مهام' : 'Idle Employees', icon: 'user-check' }}
                employees={employeesBySection['idle'] || []}
                isAr={isAr}
                viewMode={viewMode}
                onSectionClick={onNavigateToSection}
                isIdleColumn={true}
                attendance={attendance}
                getSectionDisplayName={getSectionDisplayName}
                onAssignWorker={onAssignWorker}
                isCurrentTimeInShift={isCurrentTimeInShift}
              />
            )}

            {/* Section Columns */}
            {(sections || [])
              .filter(s => s && s.name && (!sectionFilter || s.name === sectionFilter))
              .map(section => (
                <SectionColumn 
                  key={section.id}
                  id={section.name}
                  section={section}
                  employees={employeesBySection[section.name] || []}
                  isAr={isAr}
                  viewMode={viewMode}
                  repPhoto={sectionReps[section.name]?.photo}
                  repName={sectionReps[section.name]?.name}
                  getSectionDisplayName={getSectionDisplayName}
                  onAssignWorker={onAssignWorker}
                  statusInfo={getSectionStatusInfo(sectionStats[section.name])}
                  isCurrentTimeInShift={isCurrentTimeInShift}
                />
              ))}
          </div>

          <DragOverlay 
            dropAnimation={dropAnimationConfig}
            modifiers={[snapCenterToCursor]}
          >
            {activeEmployee ? (
              <div className={`flex items-center gap-3 ${isCompact ? 'p-2' : 'p-3'} bg-white rounded-2xl border-2 border-blue-500 shadow-2xl ${isCompact ? 'w-[180px]' : 'w-[250px]'} opacity-90 cursor-grabbing scale-105 pointer-events-none`}>
                <div className="text-blue-500 p-1.5 neu-button rounded-lg">
                  <GripVertical size={isCompact ? 10 : 14} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`${isCompact ? 'text-[10px]' : 'text-xs'} font-black text-gray-700 truncate`}>{activeEmployee.name}</p>
                  {!isCompact && <p className="text-[9px] text-gray-400 font-bold truncate uppercase tracking-tight">{activeEmployee.position}</p>}
                </div>
                <div className={`${isCompact ? 'w-6 h-6' : 'w-8 h-8'} rounded-xl neu-inset flex items-center justify-center text-blue-600 shadow-inner`}>
                  {activeEmployee.photo ? (
                    <img loading="lazy" decoding="async" 
                      src={activeEmployee.photo} 
                      alt={activeEmployee.name} 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Users size={isCompact ? 10 : 14} />
                  )}
                </div>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* Footer Info */}
      <div className="mt-auto py-4 px-8 neu-flat rounded-[25px] border border-white/40 flex items-center justify-center gap-8 bg-white/40 backdrop-blur-sm shadow-lg">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" />
          <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">
            {isAr ? 'موظف متاح' : 'Available'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(112,38,56,0.4)]" />
          <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">
            {isAr ? 'موظف معين' : 'Assigned'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]" />
          <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">
            {isAr ? 'تأكيد مطلوب' : 'Confirm Req'}
          </span>
        </div>
      </div>
    </div>
  );
};


const dropAnimationConfig: DropAnimation = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.5',
      },
    },
  }),
};
