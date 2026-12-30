
import { OperationOrder, CostSheet, PurchaseRequest, Employee, Section, Product, MaterialPrice } from '../types';

export const calculateOrderAnalysis = (
  order: OperationOrder,
  allPurchaseRequests: PurchaseRequest[],
  allOperationOrders: OperationOrder[],
  allProducts: Product[],
  allMaterialPrices: MaterialPrice[],
  allEmployees: Employee[],
  allCostSheets: CostSheet[],
  allSections: Section[],
  sheet?: CostSheet,
  settings?: any
) => {
  const isHoliday = (dateStr: string) => {
    if (!settings) return false;
    if (!dateStr) return false;
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return false; // invalid date, treat as non-holiday

    const dayIndex = date.getDay();
    const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayIndex];

    // Check weekly holidays
    if (Array.isArray(settings.weeklyHolidays) && settings.weeklyHolidays.includes(dayName)) return true;

    // Check annual holidays
    let dateFormatted = '';
    try {
      dateFormatted = date.toISOString().split('T')[0];
    } catch (e) {
      dateFormatted = '';
    }
    if (dateFormatted && Array.isArray(settings.annualHolidays) && settings.annualHolidays.some((h: any) => h && h.date === dateFormatted)) return true;

    return false;
  };

  const activeSheet = sheet || allCostSheets.find(s => s.orderId === order.id) || {
    orderId: order.id,
    laborHourlyRate: 50,
    overheadFixed: 100,
    manualAdjustments: [],
    notes: ''
  };
  // ensure optional arrays/objects exist to avoid runtime errors
  activeSheet.manualAdjustments = activeSheet.manualAdjustments || [];
  activeSheet.sectionOverrides = activeSheet.sectionOverrides || {};

  // Find if there's a merged sample order
  const mergedSampleOrder = allOperationOrders.find(o => o.mergedIntoId === order.id);

  // 1. Material Cost
  const relatedPurchases = allPurchaseRequests.filter(pr => pr.orderId === order.id);
  const materialItems: {name: string, qty: number, cost: number, tax: number, total: number, isActual: boolean, isFromSample?: boolean}[] = [];
  let materialCost = 0;
  let sampleMaterialCost = 0;

  relatedPurchases.forEach(pr => {
    const isFromSample = pr.notes?.includes('(Sample Order Cost)');
    pr.items.forEach(item => {
      let unitPrice = item.unitPrice || 0;
      let taxAmount = item.tax || 0;
      const itemName = (item.itemName || '').toString();

      // If price is missing, try to fetch from products or material prices
      if (unitPrice === 0) {
        const product = allProducts.find(p => p && (p.name || '').toString().toLowerCase() === itemName.toLowerCase());
        const materialPrice = allMaterialPrices.find(p => (p.materialName || '').toString().toLowerCase() === itemName.toLowerCase());
        unitPrice = materialPrice ? materialPrice.price : (product ? product.cost : 0);

        if (unitPrice > 0 && taxAmount === 0) {
          const taxRate = product ? (product.tax || 0) : 0;
          taxAmount = (unitPrice * (taxRate / 100)) * (item.quantity || 0);
        }
      }

      const itemTotal = item.totalCost || (item.quantity * unitPrice) + taxAmount;
      materialCost += itemTotal;
      if (isFromSample) sampleMaterialCost += itemTotal;

      materialItems.push({
        name: item.itemName,
        qty: item.quantity,
        cost: unitPrice,
        tax: taxAmount,
        total: itemTotal,
        isActual: unitPrice > 0,
        isFromSample
      });
    });
  });

  if (materialItems.length === 0) {
     order.items.forEach(orderItem => {
       const itemName = (orderItem.itemName || '').toString();
       const product = allProducts.find(p => p && (p.name || '').toString() === itemName);
       const materialPrice = allMaterialPrices.find(p => (p.materialName || '').toString().toLowerCase() === itemName.toLowerCase());
       const unitCost = materialPrice ? materialPrice.price : (product ? product.cost : 0);
       
       if (unitCost > 0) {
         const estimated = unitCost * orderItem.quantity;
         materialCost += estimated;
         materialItems.push({
           name: orderItem.itemName,
           qty: orderItem.quantity,
           cost: unitCost,
           tax: 0,
           total: estimated,
           isActual: !!materialPrice
         });
       }
     });
  }

  // 2. Labor Cost
  let totalMinutes = 0;
  let sampleLaborCost = 0;
  const sectionWorkload: Record<string, number> = {};
  const sectionEffectiveMinutes: Record<string, number> = {};
  const sectionOvertimeMinutes: Record<string, number> = {};

  const calculateLaborForOrder = (targetOrder: OperationOrder, isSample: boolean = false) => {
    targetOrder.items.forEach(item => {
      if (item.workMinutesPerSection) {
        Object.entries(item.workMinutesPerSection).forEach(([sect, min]) => {
          const isOvertime = item.isOvertimePerSection?.[sect];
          
          if (!isSample) {
            totalMinutes += (min as number);
            if (isOvertime) {
              sectionOvertimeMinutes[sect] = (sectionOvertimeMinutes[sect] || 0) + (min as number);
            } else {
              sectionWorkload[sect] = (sectionWorkload[sect] || 0) + (min as number);
            }
          }

          // Calculate concurrency adjustment
          const start = item.actualStartTimestampPerSection?.[sect];
          const end = item.actualEndTimestampPerSection?.[sect] || (item.statusPerSection?.[sect] === 'running' ? Date.now() : null);
          
          if (start && end && end > start) {
            let totalOverlapWeight = 0;
            allOperationOrders.forEach(otherOrder => {
              otherOrder.items.forEach(otherItem => {
                if (otherItem.id === item.id) return;
                const oStart = otherItem.actualStartTimestampPerSection?.[sect];
                const oEnd = otherItem.actualEndTimestampPerSection?.[sect] || (otherItem.statusPerSection?.[sect] === 'running' ? Date.now() : null);
                
                if (oStart && oEnd) {
                  const overlapStart = Math.max(start, oStart);
                  const overlapEnd = Math.min(end, oEnd);
                  if (overlapStart < overlapEnd) {
                    totalOverlapWeight += (overlapEnd - overlapStart) / (end - start);
                  }
                }
              });
            });
            const concurrency = 1 + totalOverlapWeight;
            const effective = (min as number) / concurrency;
            if (!isSample) {
              if (isOvertime) {
                sectionOvertimeMinutes[sect] = (sectionOvertimeMinutes[sect] || 0) + effective;
              } else {
                sectionEffectiveMinutes[sect] = (sectionEffectiveMinutes[sect] || 0) + effective;
              }
            } else {
              // Calculate cost for sample labor immediately
              const section = allSections.find(s => s.id === sect || s.name === sect);
              const sectionEmployees = allEmployees.filter(e => e.sectionId === sect);
              
              const deptHourlyRate = section?.operatingCostPerHour ?? activeSheet.laborHourlyRate;
              const deptCost = (effective / 60) * deptHourlyRate;
              
              const techCost = sectionEmployees.reduce((sum, e) => {
                const totalAllowances = (e.allowances || []).reduce((acc, a) => acc + a.amount, 0);
                const totalMonthlyCost = e.salary + totalAllowances + (e.iqamaCost || 0);
                const hourlyRate = totalMonthlyCost / 30 / 8;
                return sum + (effective / 60) * hourlyRate;
              }, 0);
              
              sampleLaborCost += (deptCost + techCost);
            }
          } else {
            if (!isSample) {
              if (isOvertime) {
                sectionOvertimeMinutes[sect] = (sectionOvertimeMinutes[sect] || 0) + (min as number);
              } else {
                sectionEffectiveMinutes[sect] = (sectionEffectiveMinutes[sect] || 0) + (min as number);
              }
            } else {
              // Estimated cost if no actual data
              const section = allSections.find(s => s.id === sect || s.name === sect);
              const deptHourlyRate = section?.operatingCostPerHour ?? activeSheet.laborHourlyRate;
              sampleLaborCost += ((min as number) / 60) * deptHourlyRate;
            }
          }
        });
      }
    });
  };

  calculateLaborForOrder(order);
  if (mergedSampleOrder) {
    calculateLaborForOrder(mergedSampleOrder, true);
  }

  const isHolidayOrder = isHoliday(order.registrationDate);
  const otRate = isHolidayOrder ? (settings?.overtimeRateHoliday || 200) / 100 : (settings?.overtimeRateRegular || 150) / 100;

  const allSectIds = Array.from(new Set([...Object.keys(sectionWorkload), ...Object.keys(sectionOvertimeMinutes)]));

  const laborInsights = allSectIds.map((sectId) => {
    const section = allSections.find(s => s.id === sectId || s.name === sectId);
    const sectionEmployees = allEmployees.filter(e => e.sectionId === sectId);
    const selectedTechnicianIds = new Set<string>();
    order.items.forEach(item => {
      (item.technicianIdsPerSection?.[sectId] || item.technicianIdsPerSection?.[section?.name || ''] || []).forEach(id => selectedTechnicianIds.add(id));
    });
    const costEmployees = selectedTechnicianIds.size > 0
      ? sectionEmployees.filter(employee => selectedTechnicianIds.has(employee.id))
      : sectionEmployees;
    
    const override = activeSheet.sectionOverrides?.[sectId];
    const mins = sectionWorkload[sectId] || 0;
    const otMins = sectionOvertimeMinutes[sectId] || 0;

    const finalMins = override?.minutes !== undefined ? override.minutes : (mins + otMins);
    const effectiveMins = override?.minutes !== undefined ? override.minutes : (sectionEffectiveMinutes[sectId] || mins);
    const effectiveOtMins = otMins; // We don't have override for OT separately yet, so we use actual

    const finalWorkers = override?.workers !== undefined ? override.workers : costEmployees.length;
    
    // 1. Dept Cost (Machine Cost)
    const machineMinutes: Record<string, number> = {};
    const machineOtMinutes: Record<string, number> = {};

    order.items.forEach(item => {
      const assignments = item.machineAssignmentsPerSection?.[sectId] || item.machineAssignmentsPerSection?.[section?.name || ''] || {};
      const isOvertime = item.isOvertimePerSection?.[sectId];
      
      Object.entries(assignments).forEach(([mId, a]) => {
        if (isOvertime) {
          machineOtMinutes[mId] = (machineOtMinutes[mId] || 0) + (a.workMinutes || 0);
        } else {
          machineMinutes[mId] = (machineMinutes[mId] || 0) + (a.workMinutes || 0);
        }
      });
    });

    const hasMachineData = Object.keys(machineMinutes).length > 0 || Object.keys(machineOtMinutes).length > 0;
    let deptCost = 0;
    let otDeptCost = 0;
    
    if (hasMachineData && override?.minutes === undefined) {
      Object.entries(machineMinutes).forEach(([mId, m_mins]) => {
        const machine = section?.machines?.find(m => m.id === mId);
        const mCostPerHour = machine?.operatingCostPerHour || 0;
        deptCost += (m_mins / 60) * mCostPerHour;
      });
      Object.entries(machineOtMinutes).forEach(([mId, m_mins]) => {
        const machine = section?.machines?.find(m => m.id === mId);
        const mCostPerHour = machine?.operatingCostPerHour || 0;
        otDeptCost += (m_mins / 60) * mCostPerHour * otRate;
      });
    } else {
      const deptHourlyRate = section?.operatingCostPerHour ?? activeSheet.laborHourlyRate;
      // If override is used, we assume it's regular unless we add more logic. 
      // For now, let's split the override proportional to actual if both exist, or just use it as regular.
      if (override?.minutes !== undefined) {
        deptCost = (finalMins / 60) * deptHourlyRate;
      } else {
        deptCost = (effectiveMins / 60) * deptHourlyRate;
        otDeptCost = (effectiveOtMins / 60) * deptHourlyRate * otRate;
      }
    }
    
    // 2. Tech Cost
    const calculateEmpHourlyRate = (e: Employee) => {
      const totalAllowances = (e.allowances || []).reduce((acc, a) => acc + a.amount, 0);
      const totalMonthlyCost = e.salary + totalAllowances + (e.iqamaCost || 0);
      return totalMonthlyCost / 30 / 8;
    };

    let techCost = 0;
    let otTechCost = 0;

    if (override?.workers !== undefined) {
      const avgHourlyRate = costEmployees.length > 0 
        ? costEmployees.reduce((sum, e) => sum + calculateEmpHourlyRate(e), 0) / costEmployees.length
        : (activeSheet.laborHourlyRate / 2); // fallback
      
      if (override.workers <= costEmployees.length) {
        techCost = (effectiveMins / 60) * avgHourlyRate * override.workers;
        otTechCost = (effectiveOtMins / 60) * avgHourlyRate * override.workers * otRate;
      } else {
        const existingTechCost = costEmployees.reduce((sum, e) => sum + (effectiveMins / 60) * calculateEmpHourlyRate(e), 0);
        const existingOtTechCost = costEmployees.reduce((sum, e) => sum + (effectiveOtMins / 60) * calculateEmpHourlyRate(e) * otRate, 0);
        
        const addedSalaries = override.addedWorkersSalaries || [];
        const addedTechCost = addedSalaries.reduce((sum, s) => sum + (effectiveMins / 60) * (s / 30 / 8), 0);
        const addedOtTechCost = addedSalaries.reduce((sum, s) => sum + (effectiveOtMins / 60) * (s / 30 / 8) * otRate, 0);
        
        techCost = existingTechCost + addedTechCost;
        otTechCost = existingOtTechCost + addedOtTechCost;
      }
    } else {
      techCost = costEmployees.reduce((sum, e) => sum + (effectiveMins / 60) * calculateEmpHourlyRate(e), 0);
      otTechCost = costEmployees.reduce((sum, e) => sum + (effectiveOtMins / 60) * calculateEmpHourlyRate(e) * otRate, 0);
    }
    
    return {
      section: section?.name || sectId,
      sectionId: sectId,
      minutes: finalMins,
      effectiveMins,
      effectiveOtMins,
      deptCost,
      otDeptCost,
      techCost,
      otTechCost,
      workers: finalWorkers,
      calcCost: deptCost + techCost + otDeptCost + otTechCost
    };
  });

  const laborCost = laborInsights.reduce((sum, insight) => sum + insight.deptCost + insight.techCost, 0);
  const overtimeLaborCost = laborInsights.reduce((sum, insight) => sum + insight.otTechCost, 0);
  const overtimeDeptCost = laborInsights.reduce((sum, insight) => sum + insight.otDeptCost, 0);
  const totalDeptCost = laborInsights.reduce((sum, insight) => sum + insight.deptCost, 0);
  const adjustmentsCost = activeSheet.manualAdjustments.reduce((sum, adj) => sum + adj.amount, 0);
  
  const totalSampleCost = sampleMaterialCost + sampleLaborCost;
  const saleValue = order.totalPrice || order.items.reduce((sum, item) => {
    const product = allProducts.find(p => p && p.name === item.itemName);
    const price = product?.price || 150;
    const taxRate = product?.tax || 0;
    const totalWithTax = price * (1 + taxRate / 100);
    return sum + (item.quantity * totalWithTax);
  }, 0);

  const invoiceTotal = order.quotationTotal != null
    ? order.quotationTotal
    : (order.totalPrice != null ? order.totalPrice : saleValue);

  const fixedOverhead = parseFloat((invoiceTotal * 0.05).toFixed(2));
  const totalCost = materialCost + laborCost + overtimeLaborCost + overtimeDeptCost + fixedOverhead + adjustmentsCost + sampleLaborCost;

  return {
    materialItems,
    materialCost,
    laborCost,
    overtimeLaborCost,
    overtimeDeptCost,
    totalDeptCost,
    laborInsights,
    totalMinutes,
    adjustmentsCost,
    totalCost,
    saleValue,
    overheadFixed: fixedOverhead,
    profit: saleValue - totalCost,
    margin: saleValue > 0 ? ((saleValue - totalCost) / saleValue) * 100 : 0,
    sampleMaterialCost,
    sampleLaborCost,
    totalSampleCost,
    hasSample: !!mergedSampleOrder
  };
};
