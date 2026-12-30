
import React, { useEffect, useCallback, FC, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from './AppContext';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { calculateSectionProgress } from './reportUtils';

export const ReportAutomator: FC = () => {
  const { t } = useTranslation();
  const { triggerAutomatedReport, setTriggerAutomatedReport, sendAutomatedEmail, settings, updateSettings, isAr } = useApp();
  const { operationOrders, sections, employees, attendance, overtimeHistory, maintenanceRequests } = useAppData();

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const generateExcelReport = useCallback(async () => {
    const currentSettings = settingsRef.current;
    const reportManagerEmail = currentSettings.reportManagerEmail;
    const linkedEmails = currentSettings.linkedEmails?.['reports'] || [];
    
    const recipients = Array.from(new Set([
      ...(reportManagerEmail ? [reportManagerEmail] : []),
      ...linkedEmails
    ])).filter(Boolean).join(',');
    
    if (!recipients) {
      console.warn('Cannot send automated report: No recipients configured');
      setTriggerAutomatedReport(false);
      return;
    }

    // Use setTimeout to offload heavy processing from the immediate call stack
    setTimeout(async () => {
      try {
        const today = new Date().toISOString().split('T')[0];
        const { default: ExcelJS } = await import('exceljs');
        const workbook = new ExcelJS.Workbook();
        const companyName = currentSettings.companyName || 'Zanoun';
        
        const headerStyle = {
          fill: { fgColor: { rgb: "4F81BD" } },
          font: { color: { rgb: "FFFFFF" }, bold: true },
          alignment: { horizontal: "center", vertical: "center" },
          border: {
            top: { style: "thin", color: { rgb: "000000" } },
            bottom: { style: "thin", color: { rgb: "000000" } },
            left: { style: "thin", color: { rgb: "000000" } },
            right: { style: "thin", color: { rgb: "000000" } }
          }
        };

        const companyHeaderStyle = {
          font: { bold: true, size: 14, color: { rgb: "1E293B" } },
          alignment: { horizontal: "center", vertical: "center" }
        };

        // --- Sheet 1: Factory Sections Reports ---
        const factorySectionsStats = operationOrders.filter(order => {
          const regDate = order.registrationDate;
          const isInRange = regDate === today;
          
          let hasActivityInRange = false;
          order.items.forEach(item => {
            if (!item.actualStartTimestampPerSection) return;
            Object.entries(item.actualStartTimestampPerSection).forEach(([sectionId, startTs]) => {
              const startDay = new Date(startTs as number).toISOString().split('T')[0];
              const endTs = item.actualEndTimestampPerSection?.[sectionId];
              const endDay = endTs ? new Date(endTs).toISOString().split('T')[0] : today;
              
              if (startDay <= today && endDay >= today) {
                hasActivityInRange = true;
              }
            });
          });

          return isInRange || hasActivityInRange;
        });

        const sectionData = factorySectionsStats.map(order => {
          const activeSectionsInRange: string[] = [];
          let hasOvertime = false;

          order.items.forEach(item => {
            if (!item.actualStartTimestampPerSection) return;
            Object.entries(item.actualStartTimestampPerSection).forEach(([sectionId, startTs]) => {
              const startTsNum = startTs as number;
              const endTs = item.actualEndTimestampPerSection?.[sectionId] || Date.now();
              const startDay = new Date(startTsNum).toISOString().split('T')[0];
              const endDay = new Date(endTs).toISOString().split('T')[0];
              
              if (startDay <= today && endDay >= today) {
                if (!activeSectionsInRange.includes(sectionId)) {
                  activeSectionsInRange.push(sectionId);
                }

                const wasInOT = overtimeHistory.some(session => startTsNum < session.endTime && endTs > session.startTime);
                if (wasInOT) hasOvertime = true;
              }
            });
          });

          const sectionDetails = activeSectionsInRange.map(sectionId => {
            const section = sections.find(s => s.id === sectionId || s.name === sectionId);
            const sectionName = section ? (isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)) : sectionId;
            return `(${sectionName} - ${calculateSectionProgress(order, sectionId).toFixed(0)}%)`;
          }).join(' | ');

          return {
            [isAr ? 'رقم الأمر' : 'Order ID']: order.orderNumber || order.id,
            [isAr ? 'العميل' : 'Client']: order.clientName,
            [isAr ? 'الحالة' : 'Status']: isAr ? (order.status === 'completed' ? 'مكتمل' : order.status === 'in_progress' ? 'قيد التنفيذ' : 'قيد الانتظار') : order.status,
            [isAr ? 'التقدم' : 'Progress']: `${order.progress}%`,
            [isAr ? 'تاريخ التسجيل' : 'Registration Date']: order.registrationDate,
            [isAr ? 'الموعد النهائي' : 'Deadline']: order.deadline,
            [isAr ? 'الأقسام النشطة' : 'Active Depts']: sectionDetails || '-',
            [isAr ? 'إضافي' : 'OT']: hasOvertime ? t('reports.yes') : t('reports.no')
          };
        });

        const ws1 = workbook.addWorksheet(isAr ? 'تقارير الأقسام' : 'Section Reports');
        ws1.addRow([companyName]);
        ws1.mergeCells(1, 1, 1, 8);
        if (sectionData.length > 0) {
          const headers = Object.keys(sectionData[0]);
          ws1.addRow(headers);
          sectionData.forEach(item => ws1.addRow(headers.map(h => item[h])));
        }

        // --- Sheet 2: Employee Reports ---
        const todayAttendance = attendance.filter(a => a.date === today);
        const empStats: any[] = [];
        
        todayAttendance.forEach(att => {
          const emp = employees.find(e => e.id === att.employeeId);
          if (!emp) return;

          const sectionId = att.assignedSectionId || emp.sectionId;
          const sectionName = sections.find(s => s.id === sectionId)?.name || sectionId;
          
          const activeOrders = operationOrders.filter(o => o.status !== 'delivered' && o.status !== 'completed');
          let foundTask = false;
          
          activeOrders.forEach(order => {
            const hasTaskInThisSection = order.items.some(item => item.sections.includes(sectionId));
            if (hasTaskInThisSection) {
              foundTask = true;
              empStats.push({
                [isAr ? 'اسم الموظف' : 'Employee Name']: emp.name,
                [isAr ? 'القسم' : 'Section']: sectionName,
                [isAr ? 'رقم الأمر' : 'Order ID']: order.orderNumber || order.id,
                [isAr ? 'العميل' : 'Client']: order.clientName,
                [isAr ? 'الحالة' : 'Status']: att.status === 'present' ? (isAr ? 'على رأس العمل' : 'On Duty') : (isAr ? att.status : att.status),
                [isAr ? 'إضافي' : 'Overtime']: att.overtimeHours || 0,
                [isAr ? 'تأخير/إذن' : 'Late/Excuse']: att.hours || 0,
                [isAr ? 'التاريخ' : 'Date']: att.date
              });
            }
          });

          if (!foundTask && att.status === 'present') {
            empStats.push({
              [isAr ? 'اسم الموظف' : 'Employee Name']: emp.name,
              [isAr ? 'القسم' : 'Section']: sectionName,
              [isAr ? 'رقم الأمر' : 'Order ID']: '-',
              [isAr ? 'العميل' : 'Client']: '-',
              [isAr ? 'الحالة' : 'Status']: isAr ? 'حاضر (بدون مهمة)' : 'Present (Idle)',
              [isAr ? 'إضافي' : 'Overtime']: att.overtimeHours || 0,
              [isAr ? 'تأخير/إذن' : 'Late/Excuse']: att.hours || 0,
              [isAr ? 'التاريخ' : 'Date']: att.date
            });
          }
        });

        const ws2 = workbook.addWorksheet(isAr ? 'تقارير الموظفين' : 'Employee Reports');
        ws2.addRow([companyName]);
        ws2.mergeCells(1, 1, 1, 8);
        if (empStats.length > 0) {
          const headers = Object.keys(empStats[0]);
          ws2.addRow(headers);
          empStats.forEach(item => ws2.addRow(headers.map(h => item[h])));
        }

        // --- Sheet 3: Overtime Production Reports ---
        const relevantOvertime = overtimeHistory.filter(session => session.date === today);
        const overtimeProduction = operationOrders.filter(order => {
          return order.items.some(item => {
            if (!item.actualStartTimestampPerSection) return false;
            return Object.entries(item.actualStartTimestampPerSection).some(([sectionId, startTs]) => {
              const startTsNum = startTs as number;
              const endTs = item.actualEndTimestampPerSection?.[sectionId] || Date.now();
              return relevantOvertime.some(session => startTsNum < session.endTime && endTs > session.startTime);
            });
          });
        });

        const otProductionData = overtimeProduction.map(o => {
          const activeSectionsInOT: string[] = [];
          o.items.forEach(item => {
            if (!item.actualStartTimestampPerSection) return;
            Object.entries(item.actualStartTimestampPerSection).forEach(([sectionId, startTs]) => {
              const startTsNum = startTs as number;
              const endTs = item.actualEndTimestampPerSection?.[sectionId] || Date.now();
              const wasInOT = relevantOvertime.some(session => startTsNum < session.endTime && endTs > session.startTime);
              if (wasInOT && !activeSectionsInOT.includes(sectionId)) {
                activeSectionsInOT.push(sectionId);
              }
            });
          });

          const sectionDetails = activeSectionsInOT.map(sectionId => {
            const section = sections.find(s => s.id === sectionId || s.name === sectionId);
            const sectionName = section ? (isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)) : sectionId;
            return `(${sectionName} - ${calculateSectionProgress(o, sectionId).toFixed(0)}%)`;
          }).join(' | ');
          
          return {
            [isAr ? 'رقم الأمر' : 'Order ID']: o.orderNumber || o.id,
            [isAr ? 'العميل' : 'Client']: o.clientName,
            [isAr ? 'التاريخ' : 'Date']: o.registrationDate,
            [isAr ? 'الأقسام في الإضافي' : 'Depts in OT']: sectionDetails || '-',
            [isAr ? 'الحالة' : 'Status']: isAr ? (o.status === 'completed' ? 'مكتمل' : o.status === 'in_progress' ? 'قيد التنفيذ' : 'قيد الانتظار') : o.status
          };
        });

        const ws3 = workbook.addWorksheet(isAr ? 'تقارير الإضافي' : 'Overtime Reports');
        ws3.addRow([companyName]);
        ws3.mergeCells(1, 1, 1, 5);
        if (otProductionData.length > 0) {
          const headers = Object.keys(otProductionData[0]);
          ws3.addRow(headers);
          otProductionData.forEach(item => ws3.addRow(headers.map(h => item[h])));
        }

        // --- Sheet 4: Machine Status ---
        const machineStatusData: any[] = [];
        sections.forEach(section => {
          section.machines?.forEach(machine => {
            const hasPendingMaintenance = maintenanceRequests.some(
              req => req.machineName === machine.name && req.department === section.name && req.status === 'pending'
            );
            const status = hasPendingMaintenance ? 'maintenance' : machine.status;
            
            let totalMinutes = 0;
            operationOrders.forEach(order => {
              order.items.forEach(item => {
                if (item.machineAssignmentsPerSection) {
                  Object.values(item.machineAssignmentsPerSection).forEach(machines => {
                    const assignment = (machines as any)[machine.id] || (machines as any)[machine.name];
                    if (assignment?.workMinutes) {
                      totalMinutes += assignment.workMinutes;
                    }
                  });
                }
              });
            });

            machineStatusData.push({
              [isAr ? 'اسم الماكينة' : 'Machine Name']: machine.name,
              [isAr ? 'القسم' : 'Department']: section.name,
              [isAr ? 'الموديل' : 'Model']: machine.model || '-',
              [isAr ? 'المنشأ' : 'Origin']: machine.origin || '-',
              [isAr ? 'تاريخ الاستلام' : 'Receipt Date']: machine.receiptDate || '-',
              [isAr ? 'إجمالي ساعات التشغيل' : 'Total Op Hours']: (totalMinutes / 60).toFixed(2),
              [isAr ? 'الحالة' : 'Status']: status === 'working' ? (isAr ? 'تعمل' : 'Working') : status === 'maintenance' ? (isAr ? 'صيانة' : 'Maintenance') : (isAr ? 'لا تعمل' : 'Not Working'),
              [isAr ? 'السعة الإنتاجية' : 'Capacity']: machine.productionCapacity
            });
          });
        });

        const ws4 = workbook.addWorksheet(isAr ? 'حالة الماكينات' : 'Machine Status');
        ws4.addRow([companyName]);
        ws4.mergeCells(1, 1, 1, 8);
        if (machineStatusData.length > 0) {
          const headers = Object.keys(machineStatusData[0]);
          ws4.addRow(headers);
          machineStatusData.forEach(item => ws4.addRow(headers.map(h => item[h])));
        }

        // --- Sheet 5: Machine Operation ---
        const machineOpData: any[] = [];
        operationOrders.forEach(order => {
          order.items.forEach(item => {
            if (item.machineAssignmentsPerSection) {
              Object.entries(item.machineAssignmentsPerSection).forEach(([sectionId, machines]) => {
                const section = sections.find(s => s.name === sectionId || s.id === sectionId);
                const sectionName = section?.name || sectionId;
                const timestamp = item.actualEndTimestampPerSection?.[sectionId] || 
                                  item.actualStartTimestampPerSection?.[sectionId] || 
                                  order.registrationTimestamp;

                if (!timestamp) return;
                const recordDate = new Date(timestamp);
                if (recordDate.toISOString().split('T')[0] !== today) return;

                Object.entries(machines as Record<string, any>).forEach(([machineId, assignment]) => {
                  if (assignment.workMinutes && assignment.workMinutes > 0) {
                    let machineName = machineId;
                    sections.forEach(s => {
                      const m = s.machines?.find(m => m.id === machineId || m.name === machineId);
                      if (m) machineName = m.name;
                    });

                    machineOpData.push({
                      [isAr ? 'الماكينة' : 'Machine']: machineName,
                      [isAr ? 'القسم' : 'Department']: sectionName,
                      [isAr ? 'العميل' : 'Client']: order.clientName,
                      [isAr ? 'رقم الأمر' : 'Order Number']: order.orderNumber || order.id.slice(0, 8),
                      [isAr ? 'الصنف' : 'Item']: item.itemName,
                      [isAr ? 'ساعات التشغيل' : 'Operating Hours']: (assignment.workMinutes / 60).toFixed(2),
                      [isAr ? 'التاريخ' : 'Date']: format(recordDate, 'yyyy/MM/dd HH:mm')
                    });
                  }
                });
              });
            }
          });
        });

        const ws5 = workbook.addWorksheet(isAr ? 'تشغيل الماكينات' : 'Machine Operation');
        ws5.addRow([companyName]);
        ws5.mergeCells(1, 1, 1, 7);
        if (machineOpData.length > 0) {
          const headers = Object.keys(machineOpData[0]);
          ws5.addRow(headers);
          machineOpData.forEach(item => ws5.addRow(headers.map(h => item[h])));
        }

        // Generate Excel file as base64 using exceljs
        const buffer = await workbook.xlsx.writeBuffer();
        const excelBuffer = Buffer.from(buffer).toString('base64');

        const success = await sendAutomatedEmail({
          to: recipients,
          subject: isAr ? `التقرير اليومي للمصنع - ${today}` : `Factory Daily Report - ${today}`,
          body: isAr ? `مرفق التقرير اليومي للمصنع بتاريخ ${today}` : `Attached is the factory daily report for ${today}`,
          attachments: [
            {
              filename: `${isAr ? 'التقرير_اليومي' : 'Daily_Report'}_${today}.xlsx`,
              content: excelBuffer,
              contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            }
          ]
        });

        if (success) {
          console.log('Automated Excel report sent successfully');
          updateSettings({ lastReportSentDate: today });
        } else {
          console.error('Failed to send automated Excel report');
        }
        
        setTriggerAutomatedReport(false);
      } catch (error) {
        console.error('Error generating automated Excel report:', error);
        setTriggerAutomatedReport(false);
      }
    }, 0);
  }, [sendAutomatedEmail, updateSettings, setTriggerAutomatedReport, operationOrders, sections, employees, attendance, overtimeHistory, isAr, t]);

  useEffect(() => {
    if (triggerAutomatedReport) {
      generateExcelReport();
    }
  }, [triggerAutomatedReport, generateExcelReport]);

  return null;
};
