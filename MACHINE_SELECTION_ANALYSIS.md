# Machine Selection & Assignment for Production Orders - Analysis

## Overview
This document details all files and code locations where machines are selected, displayed, filtered, and assigned to production operation orders.

---

## 1. **Key Data Structures**

### Location: [types.ts](types.ts#L233-L240)
```typescript
export interface MachineAssignment {
  status: SectionItemStatus;
  lastStartTimestamp?: number;
  workMinutes?: number;
}

export type SectionItemStatus = 'pending' | 'running' | 'paused' | 'waiting_purchases' | 'completed';
```

### Operation Order Item Structure: [types.ts](types.ts#L265-L280)
```typescript
export interface OperationOrderItem {
  id: string;
  itemName: string;
  quantity: number;
  sections: string[];  // Assigned to specific sections
  statusPerSection?: Record<string, SectionItemStatus>;
  workMinutesPerSection?: Record<string, number>;
  machineAssignmentsPerSection?: Record<string, Record<string, MachineAssignment>>;
  // Record<sectionName, Record<machineId, MachineAssignment>>
}
```

### Machine Structure: [types.ts](types.ts#L61-L82)
```typescript
export interface Machine {
  id: string;
  name: string;
  type: string;
  status: 'working' | 'maintenance' | 'not_working';
  productionCapacity: string;
  // ... other fields
}

export interface Section {
  id: string;
  name: string;
  machines?: Machine[];  // Machines registered in this section
  // ... other fields
}
```

---

## 2. **Machine Availability & Filtering - Runtime Display**

### Location: [components/orders/SectionView.tsx](components/orders/SectionView.tsx#L638-L750)

**Purpose**: Displays available machines for a section when viewing active operation orders.

**Key Features**:
- Filters machines by **section** 
- Displays **machine assignment status** (pending, running, paused, completed)
- Shows **real-time status indicator** with color coding:
  - Green (animate-pulse) = running
  - Slate = completed  
  - Orange = paused
  - Gray = pending

**Code Snippet**:
```typescript
// Get machines for current section
{(sections || []).find(s => s && s.name === sectionFilter)?.machines?.map(machine => {
  // Find which item is assigned to this machine
  const assignedItem = items.find(item => 
    item.machineAssignmentsPerSection?.[sectionFilter]?.[machine.id] || 
    item.machineAssignmentsPerSection?.[sectionFilter]?.[machine.name]
  );
  
  // Get machine's current status
  const machineAssignment = 
    assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[machine.id] || 
    assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[machine.name];
  
  const mStatus = machineAssignment?.status || 'pending';
  const mIsRunning = mStatus === 'running';
  const mIsPaused = mStatus === 'paused';
  const mIsCompleted = mStatus === 'completed';

  return (
    <div className={`p-2 rounded-xl border transition-all flex flex-col gap-1 ${
      mIsRunning ? 'bg-emerald-50 border-emerald-200 ring-1 ring-emerald-200' :
      mIsCompleted ? 'bg-slate-50 border-slate-200 opacity-80' :
      mIsPaused ? 'bg-orange-50 border-orange-200 cursor-pointer' :
      'bg-white border-gray-100 hover:border-blue-200 cursor-pointer'
    }`}>
      {/* Machine UI with status buttons */}
    </div>
  );
})}
```

---

## 3. **Machine Status Change Handler**

### Location: [pages/Orders.tsx](pages/Orders.tsx#L2126-L2265)

**Function Name**: `handleMachineStatusChange`

**Purpose**: Handles machine status transitions (pending → running → paused → completed)

**Key Logic**:
- Filters machines by **machineId** or **machineName**
- Checks for **employee attendance** in section before starting
- Updates machine work minutes tracking
- Manages **accumulation** of work minutes during pause/resume cycles
- Validates that **at least one machine is running** during overtime

**Code Snippet**:
```typescript
const handleMachineStatusChange = useCallback(async (
  orderId: string, 
  itemId: string, 
  machineId: string, 
  machineName: string, 
  newStatus: SectionItemStatus
) => {
  if (!sectionFilter) return;

  // Check if there are employees in the section before starting a machine
  if (newStatus === 'running' && presentInThisSection === 0) {
    toast.error(t('orders.registerAttendanceBeforeStart'));
    soundService.playError();
    return;
  }

  const order = operationOrders.find(o => o.id === orderId);
  if (!order) return;

  const updatedOrder = { ...order };
  const now = Date.now();

  updatedOrder.items = updatedOrder.items.map(item => {
    if (item.id === itemId) {
      const currentAssignments = { ...(item.machineAssignmentsPerSection?.[sectionFilter] || {}) };
      
      // Key lookup logic - support both machineId and machineName
      const assignmentKey = currentAssignments[machineId]
        ? machineId
        : currentAssignments[machineName]
          ? machineName
          : machineId;

      const currentMachineAssignment = currentAssignments[assignmentKey] || { 
        status: 'pending', 
        workMinutes: 0, 
        lastStartTimestamp: 0 
      };

      // Calculate accumulated work minutes
      const previousWorkMinutes = currentMachineAssignment.workMinutes || 0;
      const elapsedSinceLastStart = currentMachineAssignment.status === 'running' && 
        currentMachineAssignment.lastStartTimestamp
        ? (now - currentMachineAssignment.lastStartTimestamp) / (1000 * 60)
        : 0;
      const accumulatedMinutes = previousWorkMinutes + elapsedSinceLastStart;

      const updatedMachineAssignment = {
        ...currentMachineAssignment,
        status: newStatus,
        lastStartTimestamp: newStatus === 'running' ? now : 0,
        workMinutes: accumulatedMinutes
      };

      let newAssignments = {
        ...currentAssignments,
        [assignmentKey]: updatedMachineAssignment,
        [machineId]: updatedMachineAssignment
      };

      // Clean up duplicate key if using machineName
      if (assignmentKey === machineName && machineName !== machineId) {
        delete newAssignments[machineName];
      }

      return {
        ...item,
        machineAssignmentsPerSection: {
          ...item.machineAssignmentsPerSection,
          [sectionFilter]: newAssignments
        },
        statusPerSection: { ...item.statusPerSection, [sectionFilter]: itemStatus },
        workMinutesPerSection: { ...item.workMinutesPerSection, [sectionFilter]: itemAccumulatedMinutes }
      };
    }
    return item;
  });

  await saveOperationOrder(updatedOrder);
}, [sectionFilter, operationOrders, presentInThisSection, isAr, saveOperationOrder, addError]);
```

---

## 4. **Machine Assignment Initialization**

### Location: [pages/Orders.tsx](pages/Orders.tsx#L2732-L2745)

**Function**: `addNewItem`

**Purpose**: Initializes new order items with assigned sections

**Current Logic**:
```typescript
const addNewItem = useCallback(() => {
  setOrderForm(prev => ({
    ...prev,
    items: [...(prev.items || []), { 
      id: generateId(), 
      itemName: '', 
      quantity: 1, 
      unit: 'حبة', 
      technicalSpecs: '', 
      sections: globalSections  // Assigned sections, machines initialized per section
    }]
  }));
}, [globalSections]);
```

**Note**: Machine assignments per section are **NOT initialized at creation time**. They are created **on-demand** when:
1. An item's status changes to 'running' in a section
2. A machine is manually assigned to the item
3. The section has registered machines

---

## 5. **Cost Service - Machine Assignment Access**

### Location: [services/costService.ts](services/costService.ts#L233)

**Purpose**: Accesses machine assignments for cost calculations

**Code Snippet**:
```typescript
order.items.forEach(item => {
  // Get assignments for this section (support both section ID and name)
  const assignments = 
    item.machineAssignmentsPerSection?.[sectId] || 
    item.machineAssignmentsPerSection?.[section?.name || ''] || 
    {};
  
  const isOvertime = item.isOvertimePerSection?.[sectId];
  
  // Process each machine's work time
  Object.entries(assignments).forEach(([mId, a]) => {
    if (isOvertime) {
      machineOtMinutes[mId] = (machineOtMinutes[mId] || 0) + (a.workMinutes || 0);
    } else {
      machineMinutes[mId] = (machineMinutes[mId] || 0) + (a.workMinutes || 0);
    }
  });
});
```

---

## 6. **Section Item Status Management**

### Location: [pages/Orders.tsx](pages/Orders.tsx#L2026-L2065)

**Function**: `handleSectionItemStatusChange`

**Purpose**: Handles item status changes and synchronized machine state updates

**Key Features**:
- When **pausing or completing** an item, ALL **running machines** in that section are also paused
- Accumulates work minutes across all machines
- Updates pause logs and completion entries

**Code Snippet**:
```typescript
// If pausing or completing, also pause all machines in this section
let updatedMachineAssignments = { ...item.machineAssignmentsPerSection };
if (isPausing || isFinishing) {
  const currentAssignments = updatedMachineAssignments[sectionFilter] || {};
  const newAssignments = { ...currentAssignments };
  
  Object.keys(newAssignments).forEach(mId => {
    if (newAssignments[mId].status === 'running') {
      let machineMinutes = newAssignments[mId].workMinutes || 0;
      if (newAssignments[mId].lastStartTimestamp) {
        machineMinutes += (now - newAssignments[mId].lastStartTimestamp) / (1000 * 60);
      }
      newAssignments[mId] = {
        ...newAssignments[mId],
        status: 'paused',
        lastStartTimestamp: 0,
        workMinutes: machineMinutes
      };
    }
  });
  updatedMachineAssignments[sectionFilter] = newAssignments;
}
```

---

## 7. **Machine Status Filtering by Section**

### Location: [components/orders/SectionView.tsx](components/orders/SectionView.tsx#L195-L210)

**Purpose**: Initial section-level machine filtering

**Code Snippet**:
```typescript
// Get the current section and its machines
const currentSection = sections.find(s => s.id === sectionFilter);
const sectionHasMachines = currentSection?.machines && currentSection.machines.length > 0;

// Filter machines by section status
const sectionMachines = (sections || []).find(s => s && s.name === sectionFilter)?.machines || [];
```

---

## 8. **Item Status Transitions with Machine Checks**

### Location: [pages/Orders.tsx](pages/Orders.tsx#L2299-L2340)

**Function**: `handleStartItem`

**Purpose**: Validates machine requirements before starting items

**Key Logic**:
- If section **has machines**, at least **ONE machine must be running** 
- If section **has NO machines**, item can start without machine assignment
- Checks for **overtime requirements** (at least one machine must be running)

**Code Snippet**:
```typescript
// Helper to check if at least one machine is running for this item in this section
const checkMachines = () => {
  if (!sectionHasMachines) return true;
  
  const order = operationOrders.find(o => o.id === orderId);
  const item = order?.items.find(i => i.id === itemId);
  const machines = item?.machineAssignmentsPerSection?.[sectionFilter] || {};
  
  return Object.values(machines as Record<string, MachineAssignment>)
    .some(m => m.status === 'running');
};

// 1. If overtime attendance is registered OR overtime session is active
if (hasOvertimeAttendance || (isOvertimeActive && presentInThisSection > 0)) {
  if (!checkMachines()) {
    toast.error(t('orders.startAtLeastOneMachine'));
    soundService.playError();
    return;
  }
  await handleSectionItemStatusChange(orderId, itemId, 'running');
}
```

---

## 9. **Table View Machine Display**

### Location: [components/orders/SectionView.tsx](components/orders/SectionView.tsx#L460-L490)

**Purpose**: Renders machines in table format with inline status controls

**Features**:
- Displays all section machines horizontally
- Shows **machine object status** (working/maintenance/not_working) 
- Shows **assignment status** (pending/running/paused/completed)
- Provides quick status toggle buttons

**Code Snippet**:
```typescript
<td className="px-2 py-1 text-center">
  <div className="flex flex-wrap gap-2 justify-center">
    {sectionMachines.map(m => {
      const assignedItem = items.find(item => 
        item.machineAssignmentsPerSection?.[sectionFilter]?.[m.id] || 
        item.machineAssignmentsPerSection?.[sectionFilter]?.[m.name]
      );
      
      const targetItem = assignedItem || items[0];
      const mAssignment = 
        assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[m.id] || 
        assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[m.name];
      const mStatus = mAssignment?.status || 'pending';

      return (
        <MachineButton
          key={m.id}
          machineId={m.id}
          machineName={m.name}
          machineStatus={mStatus}
          machineObjStatus={m.status}  // working|maintenance|not_working
          lastStartTimestamp={mAssignment?.lastStartTimestamp}
          workMinutes={mAssignment?.workMinutes}
          assignedItemName={targetItem?.itemName}
          onClick={() => targetItem && handleMachineStatusChange?.(
            targetItem._orderId, 
            targetItem.id, 
            m.id, 
            m.name, 
            mStatus === 'running' ? 'paused' : 'running'
          )}
          isAr={isAr}
        />
      );
    })}
  </div>
</td>
```

---

## 10. **Machine Timer Component**

### Location: [components/orders/MachineButton.tsx](components/orders/MachineButton.tsx) (referenced)

**Purpose**: Displays live machine operation time and status

**Features**:
- Real-time elapsed time display
- Status-based styling (running = active, paused = inactive)
- Click handlers for status transitions

---

## Summary of Machine Selection/Filtering

| Feature | File | Location |
|---------|------|----------|
| **Machine Data Structure** | types.ts | Lines 233-240, 265-280 |
| **Section Machine List** | types.ts | Machine[] in Section interface |
| **Available Machines Display** | SectionView.tsx | Lines 638-750 |
| **Machine Status Change** | Orders.tsx | Lines 2126-2265 |
| **Item Status Change (with machine sync)** | Orders.tsx | Lines 2026-2065 |
| **Item Start Validation** | Orders.tsx | Lines 2299-2340 |
| **Machine Cost Calculation** | costService.ts | Line 233 |
| **Table View Rendering** | SectionView.tsx | Lines 460-490 |
| **New Item Initialization** | Orders.tsx | Lines 2732-2745 |

---

## Key Observations

1. **Machines are attached to Sections**: Each section has a `machines` array that contains all machines registered for that section
2. **Dynamic Assignment**: Machine assignments are created on-demand when items transition to running status
3. **Dual Key Support**: Assignments can be keyed by either `machineId` or `machineName` for backwards compatibility
4. **Status-Based Filtering**: Machines are displayed with color-coded status indicators:
   - Pending (gray) = not assigned
   - Running (green/animated) = actively processing
   - Paused (orange) = temporarily stopped
   - Completed (slate/disabled) = finished
5. **Overtime Integration**: Machine assignments must be present during overtime sessions
6. **No Pre-filtering by Machine Status**: The UI displays all section machines regardless of their `status` field (working/maintenance/not_working) - the machine's operational status is shown separately from assignment status
