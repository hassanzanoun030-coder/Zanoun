import { dbService } from '../../dbService';
import { OperationOrder, Product, MaterialPrice, CostSheet, Section, SectionItemStatus } from '@/types';

class CostService {
  /**
   * حساب التكلفة الإجمالية لطلب تشغيل بناءً على المواد والعمليات
   */
  async calculateOrderCost(order: OperationOrder): Promise<CostSheet> {
    const products = await dbService.getProducts();
    const materialPrices = await dbService.getMaterialPrices();
    const sections = await dbService.getSections();

    let totalMaterialCost = 0;
    let totalProductionCost = 0;
    const varianceAlerts: string[] = [];
    const VARIANCE_THRESHOLD = 0.1; // 10%

    // 1. حساب تكلفة المواد
    const materialBreakdown = order.items.map(item => {
      const itemName = (item as any).itemName || (item as any).name || (item as any).productName || (item as any).item || '';
      const product = products.find(p => p.name === itemName);
      const materialPriceEntry = materialPrices.find(mp => mp.materialName === itemName);
      const currentPrice = materialPriceEntry?.price || product?.cost || 0;
      const baselinePrice = product?.cost || 0;

      const qty = (item as any).quantity || 0;
      const itemCost = currentPrice * qty;
      totalMaterialCost += itemCost;

      // التحقق من وجود فرق جوهري في السعر (أكثر من 10%)
      if (baselinePrice > 0 && Math.abs(currentPrice - baselinePrice) / baselinePrice > VARIANCE_THRESHOLD) {
        const diffPercent = Math.round(((currentPrice - baselinePrice) / baselinePrice) * 100);
        const direction = diffPercent > 0 ? '+' : '';
        varianceAlerts.push(`${itemName}: فرق سعر ${direction}${diffPercent}% عن السعر المرجعي`);
      }

      return {
        name: itemName,
        quantity: qty,
        unitCost: currentPrice,
        totalCost: itemCost
      };
    });

    // 2. حساب تكلفة الإنتاج بناءً على تشغيل الماكينات الفعلي للطلبية
    const productionCostBySection: Record<string, {
      sectionName: string;
      cost: number;
      hours: number;
      hourlyRate: number;
      machineRuntimes: {
        machineId: string;
        machineName?: string;
        status?: string;
        workMinutes: number;
        hourlyRate: number;
        cost: number;
        lastStartTimestamp?: number;
      }[];
    }> = {};

    order.items.forEach(item => {
      if (!item.machineAssignmentsPerSection) return;

      Object.entries(item.machineAssignmentsPerSection).forEach(([sectionId, machines]) => {
        const section = sections.find(s => s.name === sectionId || s.id === sectionId);
        const sectionName = section ? section.name : sectionId;
        const sectionHourlyRate = section?.operatingCostPerHour ?? 0;

        Object.entries(machines).forEach(([machineId, assignment]) => {
          const workMinutes = assignment.workMinutes || 0;
          if (workMinutes <= 0) return;

          const machine = sections
            .flatMap(s => s.machines || [])
            .find(m => m.id === machineId || m.name === machineId);

          const machineHourlyRate = machine?.operatingCostPerHour ?? sectionHourlyRate;
          const hours = workMinutes / 60;
          const cost = machineHourlyRate * hours;

          if (!productionCostBySection[sectionName]) {
            productionCostBySection[sectionName] = {
              sectionName,
              cost: 0,
              hours: 0,
              hourlyRate: sectionHourlyRate,
              machineRuntimes: []
            };
          }

          const sectionRecord = productionCostBySection[sectionName];
          sectionRecord.cost += cost;
          sectionRecord.hours += hours;
          totalProductionCost += cost;

          const machineName = machine?.name || machineId;
          const existingMachine = sectionRecord.machineRuntimes.find(m => m.machineId === machineId);

          if (existingMachine) {
            existingMachine.workMinutes += workMinutes;
            existingMachine.cost += cost;
            existingMachine.hourlyRate = machineHourlyRate;
            existingMachine.lastStartTimestamp = assignment.lastStartTimestamp || existingMachine.lastStartTimestamp;
            existingMachine.status = assignment.status || existingMachine.status;
          } else {
            sectionRecord.machineRuntimes.push({
              machineId,
              machineName,
              status: assignment.status,
              workMinutes,
              hourlyRate: machineHourlyRate,
              cost,
              lastStartTimestamp: assignment.lastStartTimestamp
            });
          }
        });
      });
    });

    const productionBreakdown = Object.values(productionCostBySection).map(section => ({
      sectionName: section.sectionName,
      hourlyRate: section.hourlyRate,
      hours: section.hours,
      cost: section.cost,
      machineRuntimes: (section.machineRuntimes || []).map(runtime => ({
        ...runtime,
        status: (runtime.status as SectionItemStatus) || 'pending'
      }))
    }));

    const netCost = totalMaterialCost + totalProductionCost;
    const taxAmount = netCost * 0.15; // ضريبة القيمة المضافة 15% كمثال
    const totalWithTax = netCost + taxAmount;

    const costSheet: CostSheet = {
      orderId: String(order.id),
      laborHourlyRate: 0,
      overheadFixed: 0,
      manualAdjustments: [],
      materialCost: totalMaterialCost,
      productionCost: totalProductionCost,
      netCost: netCost,
      tax: taxAmount,
      total: totalWithTax,
      varianceAlerts: varianceAlerts.length > 0 ? varianceAlerts : undefined,
      details: {
        materials: materialBreakdown,
        production: productionBreakdown
      },
      notes: ''
    };

    return costSheet;
  }

  /**
   * تحديث أسعار المنتجات بناءً على تغيير أسعار المواد الخام
   * @param targetMargin الهامش المستهدف الاختياري (مثلاً 1.2 لربح 20%)
   * إذا لم يتم تمرير هامش، سيقوم النظام بحساب الهامش الحالي لكل منتج واستخدامه
   * @returns قائمة بأسماء المنتجات التي تم تفعيل حماية الخسارة لها
   */
  async syncProductPricesWithMaterials(targetMargin?: number): Promise<string[]> {
    const products = await dbService.getProducts();
    const materialPrices = await dbService.getMaterialPrices();
    const DEFAULT_FALLBACK_MARGIN = 1.25; // 25% ربح افتراضي في حال عدم وجود بيانات سعرية سابقة
    const protectionAlerts: string[] = [];

    for (const product of products) {
      const materialPrice = materialPrices.find(
        mp => mp.materialName.toLowerCase() === product.name.toLowerCase()
      );

      if (materialPrice) {
        const newCost = materialPrice.price;
        let margin = targetMargin;
        let wasAdjustedByProtection = false;

        if (!margin) {
          const oldCost = product.cost || 0;
          // حساب الهامش الحالي: (سعر البيع / التكلفة القديمة)
          // إذا كانت التكلفة أو السعر 0، نستخدم الهامش الافتراضي لتجنب أخطاء القسمة
          margin = (oldCost > 0 && product.price > 0) ? product.price / oldCost : DEFAULT_FALLBACK_MARGIN;
          
          // حماية من الخسارة: إذا تبين أن الهامش الحالي أقل من 1 (خسارة)، يتم التصحيح للهامش الافتراضي
          if (margin < 1) {
            margin = DEFAULT_FALLBACK_MARGIN;
            wasAdjustedByProtection = true;
          }
        }

        const newPrice = Number((newCost * margin).toFixed(2));

        // تحديث المنتج فقط إذا حدث تغيير فعلي في التكلفة أو السعر الناتج
        if (product.cost !== newCost || product.price !== newPrice) {
          await (dbService as any).saveProduct({
            ...product,
            cost: newCost,
            price: newPrice
          });

          if (wasAdjustedByProtection) {
            protectionAlerts.push(product.name);
          }
        }
      }
    }
    return protectionAlerts;
  }
}

export const costService = new CostService();