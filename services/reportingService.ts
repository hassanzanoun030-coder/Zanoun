
import type { Workbook, Worksheet } from 'exceljs';
import { Employee, EmployeeMonthlyReportItem } from '../types';
import soundService from '../soundService';
import { pdfService } from './pdfService';
import { canUserExport } from '../src/utils/actionPermissionService';

const headerStyle = {
  fill: { fgColor: { rgb: "203764" } },
  font: { color: { rgb: "FFFFFF" }, bold: true, sz: 12 },
  alignment: { horizontal: "center", vertical: "center" },
  border: {
    top: { style: "thin", color: { rgb: "000000" } },
    bottom: { style: "thin", color: { rgb: "000000" } },
    left: { style: "thin", color: { rgb: "000000" } },
    right: { style: "thin", color: { rgb: "000000" } }
  }
};

const STYLES = {
  companyHeader: {
    fill: { fgColor: { rgb: "FFFFFF" } },
    font: { color: { rgb: "000000" }, bold: true, sz: 14 },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "AAAAAA" } },
      bottom: { style: "thin", color: { rgb: "AAAAAA" } },
      left: { style: "thin", color: { rgb: "AAAAAA" } },
      right: { style: "thin", color: { rgb: "AAAAAA" } }
    }
  },
  footer: {
    font: { color: { rgb: "888888" }, sz: 9, italic: true },
    alignment: { horizontal: "left", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "EEEEEE" } }
    }
  },
  dataHeader: {
    fill: { fgColor: { rgb: "203764" } },
    font: { color: { rgb: "FFFFFF" }, bold: true, sz: 12 },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "AAAAAA" } },
      bottom: { style: "thin", color: { rgb: "AAAAAA" } },
      left: { style: "thin", color: { rgb: "AAAAAA" } },
      right: { style: "thin", color: { rgb: "AAAAAA" } }
    }
  },
  rowEven: {
    fill: { fgColor: { rgb: "F2F2F2" } },
    font: { color: { rgb: "000000" }, sz: 11 },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "AAAAAA" } },
      bottom: { style: "thin", color: { rgb: "AAAAAA" } },
      left: { style: "thin", color: { rgb: "AAAAAA" } },
      right: { style: "thin", color: { rgb: "AAAAAA" } }
    }
  },
  rowOdd: {
    fill: { fgColor: { rgb: "FFFFFF" } },
    font: { color: { rgb: "000000" }, sz: 11 },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "AAAAAA" } },
      bottom: { style: "thin", color: { rgb: "AAAAAA" } },
      left: { style: "thin", color: { rgb: "AAAAAA" } },
      right: { style: "thin", color: { rgb: "AAAAAA" } }
    }
  }
};

const toARGB = (rgb?: string) => (rgb ? `FF${rgb}` : undefined);

const resolveImagePayload = async (value: any): Promise<{ data: string | Uint8Array; extension: string; isBase64: boolean } | null> => {
  if (!value || typeof value !== 'string') return null;
  if (value.startsWith('data:image/')) {
    const [meta, base64] = value.split(',');
    const mimeMatch = meta.match(/data:image\/(.+);base64/);
    const extension = mimeMatch ? mimeMatch[1] : 'png';
    return { data: base64, extension, isBase64: true };
  }

  try {
    const response = await fetch(value);
    const arrayBuffer = await response.arrayBuffer();
    const extension = value.split('.').pop()?.split('?')[0] || 'png';
    return { data: new Uint8Array(arrayBuffer), extension, isBase64: false };
  } catch {
    return null;
  }
};

const applyProfessionalStyle = (ws: Worksheet, startRow: number, endRow: number, colCount: number, colWidths?: number[], isAr?: boolean, hasFooter?: boolean) => {
  if (colWidths) {
    ws.columns = colWidths.map(w => ({ width: w }));
  }

  const isLargeDataset = (endRow - startRow) > 2000;

  for (let R = startRow; R <= endRow; ++R) {
    const isCompanyHeader = R === startRow;
    const isDataHeader = R === startRow + 1;
    const isFooterRow = hasFooter && R === endRow && R > startRow + 1;

    if (isLargeDataset && R > startRow + 1) continue;

    const row = ws.getRow(R);
    for (let C = 1; C <= colCount; ++C) {
      const cell = row.getCell(C);
      if (!cell) continue;

      if (isCompanyHeader) {
        cell.font = { bold: true, size: 14, color: { argb: toARGB(STYLES.companyHeader.font.color.rgb) } } as any;
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true } as any;
      } else if (isDataHeader) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toARGB(STYLES.dataHeader.fill.fgColor.rgb) } } as any;
        cell.font = { bold: true, size: 12, color: { argb: toARGB(STYLES.dataHeader.font.color.rgb) } } as any;
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true } as any;
      } else if (isFooterRow) {
        cell.font = { italic: true, size: 9, color: { argb: toARGB(STYLES.footer.font.color.rgb) } } as any;
        cell.alignment = { horizontal: 'left', vertical: 'middle' } as any;
      } else {
        const isEven = R % 2 === 0;
        const style = isEven ? STYLES.rowEven : STYLES.rowOdd;
        if (style.fill && style.fill.fgColor) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toARGB(style.fill.fgColor.rgb) } } as any;
        }
        cell.font = { size: (style.font && style.font.sz) || 11, color: { argb: toARGB(style.font.color.rgb) } } as any;
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: !!style.alignment?.wrapText } as any;
      }
    }
  }
};

const generateExcelWithBranding = async (data: any[], sheetName: string, fileName: string, companyName: string, colWidths: number[], isAr: boolean = false, username?: string, imageColumns?: string[], mergeRanges?: Array<{start:{row:number,col:number},end:{row:number,col:number}}>) => {
  if (!canUserExport()) return;

  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet(sheetName);

  const headers = data.length > 0 ? Array.from(new Set(data.flatMap(item => Object.keys(item)))) : [];
  const maxCols = headers.length || 1;
  // Apply merge ranges if provided. mergeRanges refer to absolute excel rows/cols.
  if (mergeRanges && Array.isArray(mergeRanges)) {
    for (const m of mergeRanges) {
      try {
        ws.mergeCells(m.start.row, m.start.col, m.end.row, m.end.col);
      } catch (e) {
        // ignore invalid merges
        // console.warn('Invalid merge range', m, e);
      }
    }
  }

  const calculateAutoWidths = () => {
    const widths = Array(maxCols).fill(12);

    if (headers.length > 0) {
      headers.forEach((header, index) => {
        widths[index] = Math.max(widths[index], Math.min(40, header.toString().length + 5));
      });
      data.forEach(item => {
        headers.forEach((header, index) => {
          const cellValue = item[header] != null ? item[header].toString() : '';
          widths[index] = Math.max(widths[index], Math.min(40, cellValue.length + 3));
        });
      });
    }

    return widths;
  };

  const finalColWidths = colWidths && colWidths.length === maxCols ? colWidths : calculateAutoWidths();
  ws.columns = finalColWidths.map(w => ({ width: w }));

  // Company header
  ws.addRow([companyName]);
  ws.mergeCells(1, 1, 1, maxCols);

  // Data header
  if (data.length > 0) {
    ws.addRow(headers);
    // Add data rows
    data.forEach(item => {
      const row = headers.map(h => item[h]);
      ws.addRow(row);
    });

    if (imageColumns && imageColumns.length > 0) {
      for (let rowIndex = 0; rowIndex < data.length; rowIndex += 1) {
        const rowData = data[rowIndex];
        for (const columnKey of imageColumns) {
          const imageValue = rowData[columnKey];
          if (!imageValue) continue;
          const imagePayload = await resolveImagePayload(imageValue);
          if (!imagePayload) continue;

          const headersRow = Object.keys(data[0]);
          const columnIndex = headersRow.indexOf(columnKey);
          if (columnIndex === -1) continue;

          const imageId = workbook.addImage({
            ...(imagePayload.isBase64 ? { base64: imagePayload.data as string } : { buffer: imagePayload.data as Uint8Array }),
            extension: imagePayload.extension as any
          });
          const excelRow = rowIndex + 3; // row 1 = company, row 2 = headers
          const col = columnIndex + 1;
          ws.addImage(imageId, {
            tl: { col: col - 1, row: excelRow - 1 } as any,
            br: { col, row: excelRow } as any,
            editAs: 'oneCell' as any
          });
          ws.getRow(excelRow).height = 70;
          ws.getColumn(col).width = Math.max((ws.getColumn(col).width as number) || 18, 18);
          ws.getCell(excelRow, col).value = '';
        }
      }
    }
  }

  // Footer / generated by + export timestamp
  const nowStr = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
  const footerLabel = username
    ? isAr
      ? `تم الإنشاء بواسطة: ${username} | تاريخ التصدير: ${nowStr}`
      : `Generated by: ${username} | Exported: ${nowStr}`
    : isAr
      ? `تاريخ التصدير: ${nowStr}`
      : `Exported: ${nowStr}`;

  const footerRowIdx = ws.rowCount + 1;
  ws.addRow([footerLabel]);
  ws.mergeCells(footerRowIdx, 1, footerRowIdx, maxCols);

  applyProfessionalStyle(ws, 1, ws.rowCount, maxCols, finalColWidths, isAr, !!username);

  if (data.length > 0) {
    ws.views = isAr ? [{ state: 'frozen', ySplit: 2, rightToLeft: true }] : [{ state: 'frozen', ySplit: 2 }];
    ws.autoFilter = {
      from: { row: 2, column: 1 },
      to: { row: 2, column: maxCols }
    };
  }

  // In browser environment, exceljs cannot use Node streams. Use writeBuffer and trigger download.
  try {
    if (typeof window !== 'undefined' && workbook.xlsx && typeof workbook.xlsx.writeBuffer === 'function') {
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } else {
      await workbook.xlsx.writeFile(fileName);
    }
  } catch (err) {
    // Fallback to node writeFile if available, otherwise rethrow
    if (typeof (workbook as any).xlsx.writeFile === 'function') {
      await (workbook as any).xlsx.writeFile(fileName);
    } else {
      throw err;
    }
  }
};

const buildStatusLabel = (isAr: boolean, present: boolean) => {
  if (isAr) return present ? 'حاضر' : 'غير متواجد';
  return present ? 'Present' : 'Absent';
};

export const reportingService = {
  exportEmployeesToExcel: async (employees: Employee[], t: any, isAr: boolean, companyName: string, username?: string, currency = 'SAR') => {
    const data = employees.map(e => {
      const lastPeriod = e.workPeriods && e.workPeriods.length > 0 ? e.workPeriods[e.workPeriods.length - 1] : null;
      const isPresent = lastPeriod && lastPeriod.startDate && !lastPeriod.stopDate;
      return {
        [t('employeeName')]: e.name,
        [t('position')]: e.position,
        [t('salary')]: e.salary,
        [t('status')]: buildStatusLabel(isAr, !!isPresent),
        [t('monthlyExpenses')]: `${e.monthlyExpenses || 0} ${currency}`,
        [t('phone')]: e.phone || '-'
      };
    });
    await generateExcelWithBranding(
      data,
      "Employees",
      `Employees_${new Date().toISOString().split('T')[0]}.xlsx`,
      companyName,
      [25, 20, 15, 18, 20, 18],
      isAr,
      username
    );
    soundService.playActive();
  },

  exportMonthlyReportToExcel: async (
    report: EmployeeMonthlyReportItem[],
    reportMonth: string,
    isAr: boolean,
    companyName: string,
    username?: string,
    summary?: {
      report: EmployeeMonthlyReportItem[];
      totalBasicSalaries: number;
      totalOTCost: number;
      totalAllowancesCost: number;
      totalDeductionsCost: number;
      totalDueAll: number;
    },
    employees?: Employee[]
  ) => {
    const summaryLabel = isAr ? 'المؤشر' : 'Metric';
    const summaryValue = isAr ? 'القيمة' : 'Value';
    const data: any[] = [];

    const appendSummary = (label: string, value: string | number) => {
      data.push({ [summaryLabel]: label, [summaryValue]: value });
    };

    appendSummary(isAr ? 'الشهر' : 'Month', reportMonth);
    appendSummary(isAr ? 'إجمالي الموظفين' : 'Total Employees', summary?.report?.length ?? report.length);
    appendSummary(isAr ? 'إجمالي الرواتب الأساسية' : 'Total Basic Salaries', summary?.totalBasicSalaries ?? 0);
    appendSummary(isAr ? 'إجمالي تكلفة الإضافي' : 'Total OT Cost', summary?.totalOTCost ?? 0);
    appendSummary(isAr ? 'إجمالي البدلات' : 'Total Allowances', summary?.totalAllowancesCost ?? 0);
    appendSummary(isAr ? 'إجمالي الاستقطاعات' : 'Total Deductions', summary?.totalDeductionsCost ?? 0);
    appendSummary(isAr ? 'الإجمالي المستحق' : 'Total Due', summary?.totalDueAll ?? 0);
    data.push({ [summaryLabel]: '', [summaryValue]: '' });

    report.forEach(r => {
      const employee = employees?.find(emp => emp.id === r.id);
      data.push({
        [isAr ? 'الموظف' : 'Employee']: r.name,
        [isAr ? 'الوظيفة' : 'Position']: r.position,
        [isAr ? 'أيام العمل' : 'Work Days']: r.workDays,
        [isAr ? 'حضور' : 'Present']: r.present,
        [isAr ? 'غياب' : 'Absent']: r.absent,
        [isAr ? 'تأخير' : 'Late']: r.late,
        [isAr ? 'إذن' : 'Excused']: r.excused,
        [isAr ? 'ساعات إضافي' : 'Overtime Hrs']: r.overtime,
        [isAr ? 'الراتب الشهري' : 'Monthly Salary']: employee?.salary ?? 0,
        [isAr ? 'الراتب الأساسي' : 'Basic Salary']: r.salary,
        [isAr ? 'الراتب' : 'Salary']: r.salary,
        [isAr ? 'تكلفة الإضافي' : 'OT Cost']: r.overtimeCost,
        [isAr ? 'المستحق' : 'Total Due']: r.totalDue,
      });
    });

    await generateExcelWithBranding(
      data,
      "Monthly Report",
      `Monthly_Report_${reportMonth}.xlsx`,
      companyName,
      [25, 20, 12, 10, 10, 10, 10, 15, 15, 15, 15, 15],
      isAr,
      username
    );
    soundService.playActive();
  },

  exportOvertimeSummaryToExcel: async (summary: Array<{ employeeName: string; totalHours: number; overtimeCost: number }>, isAr: boolean, companyName: string, username?: string) => {
    const data = summary.map(r => ({
      [isAr ? 'الموظف' : 'Employee']: r.employeeName,
      [isAr ? 'إجمالي الساعات الإضافية' : 'Total OT Hrs']: r.totalHours,
      [isAr ? 'المستحق عن الإضافي' : 'OT Cost']: r.overtimeCost
    }));

    await generateExcelWithBranding(
      data,
      isAr ? 'ملخص الإضافي' : 'Overtime Summary',
      `Overtime_Summary_${new Date().toISOString().split('T')[0]}.xlsx`,
      companyName,
      [30, 18, 18],
      isAr,
      username
    );
    soundService.playActive();
  },

  exportAttendanceToExcel: async (attendance: Record<string, any>, employees: Employee[], filteredEmployees: Employee[], sections: any[], operationOrders: any[], date: string, isAr: boolean, companyName: string, username?: string) => {
    const activeOrders = operationOrders.filter(o => o.status !== 'delivered' && o.status !== 'completed');
    const data: any[] = [];
    const summaryLabel = isAr ? 'المؤشر' : 'Metric';
    const summaryValue = isAr ? 'القيمة' : 'Value';

    const presentCount = filteredEmployees.filter(emp => (attendance[emp.id] || {}).status === 'present').length;
    const absentCount = filteredEmployees.filter(emp => (attendance[emp.id] || {}).status === 'absent').length;
    const lateCount = filteredEmployees.filter(emp => (attendance[emp.id] || {}).status === 'late').length;
    const excusedCount = filteredEmployees.filter(emp => (attendance[emp.id] || {}).status === 'excused').length;
    const overtimeCount = filteredEmployees.reduce((sum, emp) => sum + ((attendance[emp.id] || {}).overtime || 0), 0);

    const addSummary = (label: string, value: string | number) => {
      data.push({ [summaryLabel]: label, [summaryValue]: value });
    };

    addSummary(isAr ? 'التاريخ' : 'Date', date);
    addSummary(isAr ? 'إجمالي الموظفين' : 'Total Employees', filteredEmployees.length);
    addSummary(isAr ? 'الحضور' : 'Present', presentCount);
    addSummary(isAr ? 'الغياب' : 'Absent', absentCount);
    addSummary(isAr ? 'المتأخرون' : 'Late', lateCount);
    addSummary(isAr ? 'الاذن' : 'Excused', excusedCount);
    addSummary(isAr ? 'إجمالي الوقت الإضافي' : 'Total Overtime', overtimeCount);
    data.push({ [summaryLabel]: '', [summaryValue]: '' });

    filteredEmployees.forEach(emp => {
      const att = attendance[emp.id] || {};
      const sectionId = att.assignedSectionId || emp.sectionId;
      const sectionName = sections.find(s => s.id === sectionId)?.name || sectionId;

      let foundTask = false;
      activeOrders.forEach(order => {
        const hasTaskInThisSection = order.items.some((item: any) => (item.sections || []).includes(sectionId));
        if (hasTaskInThisSection) {
          foundTask = true;
          data.push({
            [isAr ? 'اسم الموظف' : 'Employee Name']: emp.name,
            [isAr ? 'القسم' : 'Section']: sectionName,
            [isAr ? 'الحالة' : 'Status']: isAr ? (att.status === 'present' ? 'على رأس العمل' : att.status === 'absent' ? 'غائب' : att.status === 'late' ? 'متأخر' : 'إجازة') : (att.status || 'present'),
            [isAr ? 'إضافي' : 'Overtime']: att.overtime || 0,
            [isAr ? 'وقت البداية' : 'Start Time']: att.overtimeStartTime || '-',
            [isAr ? 'وقت النهاية' : 'End Time']: att.overtimeEndTime || '-',
            [isAr ? 'ساعات' : 'Hours']: att.hours || 0,
            [isAr ? 'ملاحظات' : 'Notes']: att.deductionReason || att.notes || '-'
          });
        }
      });

      if (!foundTask) {
        data.push({
          [isAr ? 'اسم الموظف' : 'Employee Name']: emp.name,
          [isAr ? 'القسم' : 'Section']: sectionName,
          [isAr ? 'الحالة' : 'Status']: isAr ? (att.status === 'present' ? 'حاضر (بدون مهمة)' : att.status === 'absent' ? 'غائب' : att.status === 'late' ? 'متأخر' : 'إجازة') : (att.status || 'present'),
          [isAr ? 'إضافي' : 'Overtime']: att.overtime || 0,
          [isAr ? 'وقت البداية' : 'Start Time']: att.overtimeStartTime || '-',
          [isAr ? 'وقت النهاية' : 'End Time']: att.overtimeEndTime || '-',
          [isAr ? 'ساعات' : 'Hours']: att.hours || 0,
          [isAr ? 'ملاحظات' : 'Notes']: att.deductionReason || att.notes || '-'
        });
      }
    });

    await generateExcelWithBranding(
      data,
      "Attendance",
      `Attendance_${date}.xlsx`,
      companyName,
      [25, 22, 18, 12, 15, 15, 12, 30],
      isAr,
      username
    );
    soundService.playActive();
  },

  exportOperationOrdersToExcel: async (orders: any[], t: any, isAr: boolean, companyName: string, username?: string) => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(isAr ? 'أوامر التشغيل' : 'Operation Orders');

    const getStatusLabel = (status: string, deliveryDate?: string) => {
      let label = '';
      switch (status) {
        case 'pending': label = isAr ? 'قيد الانتظار' : 'Pending'; break;
        case 'in_progress': label = isAr ? 'قيد التنفيذ' : 'In Progress'; break;
        case 'completed': label = isAr ? 'مكتمل' : 'Completed'; break;
        case 'delivered': 
          label = isAr ? 'مُسلّم' : 'Delivered';
          if (deliveryDate) {
            label += `\n${deliveryDate}`;
          }
          break;
        case 'delayed': label = isAr ? 'متأخر' : 'Delayed'; break;
        default: label = status || '-';
      }
      return label;
    };

    const getTypeLabel = (type: string) =>
      type === 'sample' ? (isAr ? 'عينة' : 'Sample') : (isAr ? 'طلبية' : 'Order');

    const formatItemLine = (item: any) => {
      const completedCount = (item.sections || []).filter((sect: string) => item.statusPerSection?.[sect] === 'completed').length;
      const totalCount = (item.sections || []).length;
      // Use checkbox: empty square unless the item is fully completed
      const statusIcon = (totalCount > 0 && completedCount === totalCount) ? '☑' : '☐';
      const unit = String(item.unit || '').trim();
      const unitSuffix = unit && unit !== 'حبة' ? ` (${unit})` : '';
      return `${statusIcon} ${item.itemName || item.name || '-'}${unitSuffix}`;
    };

    const formatSupplyItemLine = (item: any) => {
      const qty = item.quantity ?? '-';
      const itemName = item.itemName || item.name || '-';
      const status = item.isReceived ? (isAr ? 'مستلم' : 'Received')
        : item.status === 'available' ? (isAr ? 'متوفر' : 'Available')
        : item.status === 'partial' ? (isAr ? 'جزئي' : 'Partial')
        : item.status === 'not_available' ? (isAr ? 'غير متوفر' : 'Not Available')
        : (isAr ? 'قيد الانتظار' : 'Pending');
      return `${qty} - ${itemName} - ${status}`;
    };

    const calculateRecordedPercent = (o: any) => {
      if (typeof o._exportCompletionPercent === 'number') return o._exportCompletionPercent;
      let totalStages = 0;
      let progress = 0;
      (o.items || []).forEach((item: any) => {
        const sections = item.sections || [];
        totalStages += sections.length;
        sections.forEach((section: string) => {
          const status = item.statusPerSection?.[section];
          if (status === 'completed') {
            progress += 1;
            return;
          }

          const producedQuantity = item.producedQuantityPerSection?.[section];
          const requiredQuantity = Number(item.quantity);
          if (typeof producedQuantity === 'number' && producedQuantity > 0 && requiredQuantity > 0) {
            progress += Math.min(1, Math.max(0, producedQuantity / requiredQuantity));
          } else if (status === 'running' || status === 'paused') {
            progress += 0.5;
          }
        });
      });
      return totalStages > 0 ? Math.round((progress / totalStages) * 100) : 0;
    };

    const getCompletionStatusLabel = (o: any, percent: number) => {
      if (typeof o._exportCompletionStatus === 'string') return o._exportCompletionStatus;
      if (percent >= 100) return isAr ? 'مكتمل' : 'Completed';
      if (percent > 0) return isAr ? 'قيد التنفيذ' : 'In Progress';
      return isAr ? 'قيد الانتظار' : 'Pending';
    };

    const formatStageSummary = (stageStr: string | undefined, items: any[]) => {
      if (stageStr) return stageStr;
      const stageMap: Record<string, { total: number; done: number }> = {};
      items.forEach((item: any) => {
        (item.sections || []).forEach((sect: string) => {
          if (!stageMap[sect]) stageMap[sect] = { total: 0, done: 0 };
          stageMap[sect].total += 1;
          if (item.statusPerSection?.[sect] === 'completed') stageMap[sect].done += 1;
        });
      });
      return Object.entries(stageMap).map(([sect, stat]) => {
        const percent = stat.total > 0 ? Math.round((stat.done / stat.total) * 100) : 0;
        return `${sect} (${percent}%)`;
      }).join(' | ') || '-';
    };

    const totalOrdersPrice = orders.reduce((sum, order) => {
      const amount = Number(order.quotationTotal != null ? order.quotationTotal : (order.totalPrice != null ? order.totalPrice : 0));
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);
    const totalOrdersCost = orders.reduce((sum, order) => {
      const amount = typeof order._exportCost === 'number'
        ? order._exportCost
        : order.totalCost != null ? Number(order.totalCost) : 0;
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);
    const totalPurchasesCost = orders.reduce((sum, order) => {
      const amount = Number(order._exportPurchaseInfo?.totalCost ?? 0);
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);

    // Build headers with precise Arabic/English labels for the operation-order export
    const headers = [] as string[];
    headers.push(isAr ? 'م' : 'No.');
    headers.push(isAr ? 'التسجيل' : 'Registration');
    headers.push(isAr ? 'التسليم' : 'Delivery');
    headers.push(isAr ? 'الحالة' : 'Status');
    headers.push(isAr ? 'النوع' : 'Type');
    headers.push(isAr ? 'رقم أمر\nالتشغيل' : 'Work Order No.');
    headers.push(isAr ? 'عرض\nالسعر' : 'Quotation');
    headers.push(isAr ? 'العميل\nالمندوب' : 'Customer\nRepresentative');
    headers.push(isAr ? 'الكمية' : 'Qty');
    headers.push(isAr ? 'الأصناف' : 'Items');
    headers.push(isAr ? 'السعر' : 'Price');
    headers.push(isAr ? `إجمالي السعر\n${totalOrdersPrice.toLocaleString()}` : `Total Price\n${totalOrdersPrice.toLocaleString()}`);
    headers.push(isAr ? 'الانجاز' : 'Progress');
    headers.push(isAr ? `التكلفة\n${totalOrdersCost.toLocaleString()}` : `Cost\n${totalOrdersCost.toLocaleString()}`);
    headers.push(isAr ? `المشتريات\n${totalPurchasesCost.toLocaleString()}` : `Purchases\n${totalPurchasesCost.toLocaleString()}`);
    headers.push(isAr ? 'حالة التوريد' : 'Supply Status');
    headers.push(isAr ? 'بنود التوريد' : 'Supply Items');
    headers.push(isAr ? 'المراحل' : 'Stages');

    ws.addRow([companyName]);
    ws.mergeCells(1, 1, 1, headers.length);
    const titleCell = ws.getCell(1, 1);
    titleCell.font = { bold: true, size: 14, color: { argb: 'FF1F2937' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };

    ws.addRow(headers);
    const headerRow = ws.getRow(2);
    headerRow.height = 36;
    headerRow.eachCell((cell, columnNumber) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      const rightAlignedArabicColumn = isAr && [16, 17, 18].includes(columnNumber);
      cell.alignment = columnNumber === 10 || rightAlignedArabicColumn
        ? { horizontal: isAr ? 'right' : 'left', vertical: 'middle', wrapText: true, readingOrder: isAr ? 'rtl' : 'ltr' }
        : { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF1E3A8A' } },
        bottom: { style: 'thin', color: { argb: 'FF1E3A8A' } },
        left: { style: 'thin', color: { argb: 'FF1E3A8A' } },
        right: { style: 'thin', color: { argb: 'FF1E3A8A' } },
      };
    });

    let rowNum = 3;
    let alt = false;
    const mergedOrderColumns = [1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 14, 15, 16, 17, 18];
    const orderRowGroups: Array<{ startRow: number; endRow: number }> = [];

    orders.forEach((o, orderIndex) => {
      const items = o.items || [];
      const maxItems = Math.max(items.length, 1);
      const orderStartRow = rowNum;
      const orderEndRow = rowNum + maxItems - 1;
      orderRowGroups.push({ startRow: orderStartRow, endRow: orderEndRow });
      const stageSummary = formatStageSummary(o._exportStagesSummary, items);
      const purchaseInfo = o._exportPurchaseInfo || { status: 'none', items: [], totalCost: 0 };
      const purchaseSummary = Number(purchaseInfo.totalCost ?? 0);
      const supplyItemNames = purchaseInfo.items.length > 0 ? purchaseInfo.items.map((item: any) => `${item.quantity ?? '-'} - ${item.itemName || item.name || '-'}`).join('\n') : (isAr ? 'لا توجد' : 'None');
      const supplyItemStatuses = purchaseInfo.items.length > 0 ? purchaseInfo.items.map((item: any) => {
        return item.isReceived ? (isAr ? 'مستلم' : 'Received')
          : item.status === 'available' ? (isAr ? 'متوفر' : 'Available')
          : item.status === 'partial' ? (isAr ? 'جزئي' : 'Partial')
          : item.status === 'not_available' ? (isAr ? 'غير متوفر' : 'Not Available')
          : (isAr ? 'قيد الانتظار' : 'Pending');
      }).join('\n') : (isAr ? 'لا توجد' : 'None');

      const recordedPercent = calculateRecordedPercent(o);

      for (let i = 0; i < maxItems; i++) {
        const item = items[i];
        const row = ws.getRow(rowNum + i);

        if (i === 0) {
          // registration date: export date only (no time)
          const reg = o.registrationDate || o.createdAt || '-';
          const formatDateOnly = (d: any) => {
            if (!d) return '-';
            try {
              if (typeof d === 'string') {
                if (d.indexOf('T') !== -1) return d.split('T')[0];
                if (d.indexOf(' ') !== -1) return d.split(' ')[0];
              }
              const dt = new Date(d);
              if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
            } catch (e) {
              // fallthrough
            }
            return String(d || '-');
          };
          row.getCell(2).value = formatDateOnly(reg);
          row.getCell(3).value = o.deadline || '-';
          row.getCell(4).value = getStatusLabel(o._exportStatus || o.status, o.deliveryDate);
          row.getCell(5).value = getTypeLabel(o.orderType);
          row.getCell(6).value = o.orderNumber || o.id || '-';
          row.getCell(7).value = o.quotationId || '-';
          row.getCell(8).value = `${o.clientName || '-'}\n${o.representative || '-'}`;
          row.getCell(8).alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left', wrapText: true };
          row.getCell(12).value = Number(o.quotationTotal != null ? o.quotationTotal : (o.totalPrice != null ? o.totalPrice : 0));
          row.getCell(12).numFmt = '#,##0';
          row.getCell(13).value = recordedPercent / 100;
          row.getCell(13).numFmt = '0%';
          const totalCostValue = typeof o._exportCost === 'number' ? o._exportCost : (o.totalCost != null ? Number(o.totalCost) : undefined);
          const costPercent = (o.quotationTotal && totalCostValue != null && o.quotationTotal > 0)
            ? Math.round((totalCostValue / o.quotationTotal) * 100)
            : 0;
          row.getCell(14).value = totalCostValue != null ? Number(totalCostValue) : null;
          row.getCell(14).numFmt = '#,##0';
          row.getCell(15).value = Number(purchaseSummary);
          row.getCell(15).numFmt = '#,##0';
          row.getCell(16).value = supplyItemStatuses;
          row.getCell(17).value = supplyItemNames;
          row.getCell(18).value = stageSummary;
          // numbering cell
          row.getCell(1).value = orderIndex + 1;
        }
        row.getCell(9).value = item ? `${item.quantity ?? '-'}` : '';
        row.getCell(10).value = item ? formatItemLine(item) : '';
        row.getCell(10).alignment = {
          horizontal: isAr ? 'right' : 'left',
          vertical: 'middle',
          wrapText: true,
          readingOrder: isAr ? 'rtl' : 'ltr'
        };
        row.getCell(11).value = item ? Number(item.unitPrice ?? item.price ?? 0) : '';
        row.getCell(11).numFmt = '#,##0';

        row.height = 18;
      }

      if (orderEndRow > orderStartRow) {
        mergedOrderColumns.forEach((c) => {
          ws.mergeCells(orderStartRow, c, orderEndRow, c);
        });
      }

      for (let r = orderStartRow; r <= orderEndRow; r++) {
        const row = ws.getRow(r);
        for (let c = 1; c <= headers.length; c++) {
          const cell = row.getCell(c);
          let horizontal: any = 'center';
          if ([11, 12, 13, 14, 15].includes(c)) horizontal = 'center';
          if ([16, 17, 18].includes(c)) horizontal = isAr ? 'right' : 'left';
          if (c === 6) horizontal = isAr ? 'right' : 'left';

          cell.alignment = c === 10
            ? { horizontal: isAr ? 'right' : 'left', vertical: 'middle', wrapText: true, readingOrder: isAr ? 'rtl' : 'ltr' }
            : { horizontal, vertical: 'middle', wrapText: true };
          cell.font = { size: 10, color: { argb: 'FF111827' } };
          if ([11, 12, 13, 14, 15].includes(c) && typeof cell.value === 'number') {
            cell.numFmt = c === 13 ? '0%' : '#,##0';
          }
          // color stages cell according to completion percent on the first row only
          if (c === 18 && r === orderStartRow) {
            const fg = recordedPercent >= 100 ? 'FFDFF7E6' : recordedPercent > 0 ? 'FFFFF7ED' : 'FFFFFFFF';
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fg } };
          } else {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: alt ? 'FFF8FAFC' : 'FFFFFFFF' },
            };
          }
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
            bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
            left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
            right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
          };
        }
      }

      rowNum = orderEndRow + 1;
      alt = !alt;
    });

    const getCellText = (value: any) => {
      if (value === null || value === undefined) return '';
      if (typeof value === 'object' && 'result' in value) return String(value.result ?? '');
      return String(value);
    };

    const columnMinimums = [5, 10, 10, 10, 8, 10, 10, 15, 6, 15, 8, 10, 8, 9, 9, 12, 16, 14];
    const columnMaximums = [8, 15, 15, 18, 12, 18, 18, 30, 12, 42, 14, 16, 12, 14, 18, 28, 36, 32];
    const columnWidths = headers.map((header, columnIndex) => {
      let longestLine = String(header).split('\n').reduce((longest, line) => Math.max(longest, line.length), 0);
      for (let rowIndex = 3; rowIndex < rowNum; rowIndex += 1) {
        const lines = getCellText(ws.getCell(rowIndex, columnIndex + 1).value).split('\n');
        longestLine = Math.max(longestLine, ...lines.map(line => line.length));
      }
      return Math.max(
        columnMinimums[columnIndex],
        Math.min(columnMaximums[columnIndex], longestLine + 2)
      );
    });
    ws.columns = columnWidths.map(width => ({ width }));

    const getTextWidth = (text: string) => Array.from(text).reduce((sum, character) => {
      const codePoint = character.codePointAt(0) || 0;
      return sum + (codePoint > 0x2e80 ? 2 : 1);
    }, 0);

    const getWrappedLineCount = (text: string, width: number) => text.split('\n').reduce((total, line) => {
      const availableWidth = Math.max(1, width - 2);
      const words = line.match(/\S+/gu) || [];
      let lineCount = 1;
      let currentWidth = 0;

      for (const word of words) {
        const wordWidth = getTextWidth(word);
        if (wordWidth > availableWidth) {
          if (currentWidth > 0) {
            lineCount += 1;
            currentWidth = 0;
          }
          const wrappedWordLines = Math.ceil(wordWidth / availableWidth);
          lineCount += wrappedWordLines - 1;
          currentWidth = wordWidth % availableWidth || availableWidth;
        } else if (currentWidth === 0) {
          currentWidth = wordWidth;
        } else if (currentWidth + 1 + wordWidth <= availableWidth) {
          currentWidth += 1 + wordWidth;
        } else {
          lineCount += 1;
          currentWidth = wordWidth;
        }
      }

      return total + lineCount;
    }, 0);

    const headerLines = headers.reduce((max, header, index) => {
      return Math.max(max, getWrappedLineCount(String(header), columnWidths[index]));
    }, 1);
    headerRow.height = Math.max(20, headerLines * 14 + 2);
    for (const { startRow, endRow } of orderRowGroups) {
      let groupHeight = 0;
      for (let rowIndex = startRow; rowIndex <= endRow; rowIndex += 1) {
        const row = ws.getRow(rowIndex);
        const itemText = getCellText(row.getCell(10).value);
        const itemLines = getWrappedLineCount(itemText, columnWidths[9]);
        row.height = Math.max(18, itemLines * 12 + 2);
        groupHeight += row.height;
      }

      const mergedContentHeight = Math.max(...mergedOrderColumns.map(columnIndex => {
        const value = getCellText(ws.getCell(startRow, columnIndex).value);
        return getWrappedLineCount(value, columnWidths[columnIndex - 1]) * 12 + 2;
      }));
      const extraHeightPerRow = Math.max(0, mergedContentHeight - groupHeight) / (endRow - startRow + 1);
      if (extraHeightPerRow > 0) {
        for (let rowIndex = startRow; rowIndex <= endRow; rowIndex += 1) {
          const row = ws.getRow(rowIndex);
          row.height = (row.height || 18) + extraHeightPerRow;
        }
      }
    }

    const nowStr = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const footerText = username
      ? isAr
        ? `تم الإنشاء بواسطة: ${username} | تاريخ التصدير: ${nowStr}`
        : `Generated by: ${username} | Exported: ${nowStr}`
      : isAr
        ? `تاريخ التصدير: ${nowStr}`
        : `Exported: ${nowStr}`;

    const footerRowIdx = ws.rowCount + 1;
    ws.addRow([footerText]);
    ws.mergeCells(footerRowIdx, 1, footerRowIdx, headers.length);
    const footerCell = ws.getCell(footerRowIdx, 1);
    footerCell.font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
    footerCell.alignment = { horizontal: 'left', vertical: 'middle' };

    ws.views = isAr ? [{ state: 'frozen', ySplit: 2, rightToLeft: true }] : [{ state: 'frozen', ySplit: 2 }];
    ws.autoFilter = {
      from: { row: 2, column: 1 },
      to: { row: 2, column: headers.length },
    };

    // Highlight the row containing the selected cell in Excel.
    if (rowNum > 3) {
      ws.addConditionalFormatting({
        ref: `A3:R${rowNum - 1}`,
        rules: [{
          type: 'expression',
          formulae: ['ROW()=CELL("row")'],
          priority: 1,
          style: {
            fill: {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFFE699' }
            }
          }
        }]
      });
    }

    const fileName = `Orders_Export_${new Date().toISOString().split('T')[0]}.xlsx`;
    wb.calcProperties.fullCalcOnLoad = true;
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    soundService.playSuccess();
  },

  exportOrderItemsToExcel: async (order: any, t: any, isAr: boolean, companyName: string, username?: string) => {
    const getStatusLabel = (status: string) => {
      switch(status) {
        case 'pending': return isAr ? 'قيد الانتظار' : 'Pending';
        case 'in_progress': return isAr ? 'قيد التنفيذ' : 'In Progress';
        case 'completed': return isAr ? 'مكتمل' : 'Completed';
        case 'delivered': return isAr ? 'مُسلّم' : 'Delivered';
        case 'delayed': return isAr ? 'متأخر' : 'Delayed';
        default: return status;
      }
    };

    const headerData = [{
      [t('orders.orderNumber')]: order.orderNumber || order.id || '',
      [t('orders.quotationId')]: order.quotationId || '',
      [t('orders.representative')]: order.representative || '',
      [t('orders.client')]: order.clientName || '',
      [t('orders.status')]: getStatusLabel(order.status),
      [t('orders.registrationDate')]: order.registrationDate || '',
      [t('orders.deadline')]: order.deadline || '',
      [t('orders.progressLabel')]: `${order.progress ?? 0}%`,
      [t('orders.purchases')]: order.purchaseRequestNumber || order.supplyRequestNumber || order.invoiceNumber || '-'
    }];

    const itemsData = (order.items || []).map((item: any, idx: number) => ({
      [t('orders.no')]: idx + 1,
      [t('orders.itemName')]: item.itemName || item.name,
      [t('orders.quantity')]: item.quantity,
      [t('orders.unit')]: item.unit || '',
      [t('orders.specifications')]: item.technicalSpecs || '',
      [t('orders.sections')]: (item.sections || []).join(', ')
    }));

    // Combine header and items data
    const allData = [...headerData, ...itemsData];

    await generateExcelWithBranding(
      allData,
      "Order Items",
      `Order_${order.orderNumber || order.quotationId || 'New'}_${new Date().toISOString().split('T')[0]}.xlsx`,
      companyName,
      [5, 30, 10, 10, 12, 15, 12, 12, 15],
      isAr,
      username
    );
    soundService.playSuccess();
  },

  exportGenericToExcel: async (data: any[], sheetName: string, fileName: string, companyName: string, colWidths: number[], isAr: boolean = false, username?: string, imageColumns?: string[], mergeRanges?: Array<{start:{row:number,col:number},end:{row:number,col:number}}>) => {
    await generateExcelWithBranding(data, sheetName, fileName, companyName, colWidths, isAr, username, imageColumns, mergeRanges);
    soundService.playSuccess();
  },

  exportToPDF: async (elementId: string, title: string, username?: string) => {
    // Wait for the element to exist (rendered into DOM by the page) before generating PDF
    let element: HTMLElement | null = document.getElementById(elementId);
    const start = Date.now();
    const timeout = 5000;
    while (!element && Date.now() - start < timeout) {
      // wait a bit for the hidden export container to be rendered
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 100));
      element = document.getElementById(elementId);
    }
    if (element) {
      await pdfService.generateFromElement(element, title, false, username);
    } else {
      console.warn('[reportingService] exportToPDF: element not found', elementId);
    }
  }
};
