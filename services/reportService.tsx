
import type { OperationOrder, PurchaseRequest, CostSheet, Section, AppSettings, PurchaseOrder, User } from '../types';
import type { PrintPageOptions } from './printPagination';

let pdfRenderer: {
  pdf?: typeof import('@react-pdf/renderer').pdf;
  Font?: typeof import('@react-pdf/renderer').Font;
  fontsRegistered?: boolean;
} = {};

const registerFonts = (Font: typeof import('@react-pdf/renderer').Font) => {
  Font.register({
    family: 'Tajawal',
    fonts: [
      {
        src: 'https://cdn.jsdelivr.net/gh/google/fonts@master/ofl/tajawal/Tajawal-Regular.ttf',
        fontWeight: 'normal'
      },
      {
        src: 'https://cdn.jsdelivr.net/gh/google/fonts@master/ofl/tajawal/Tajawal-Bold.ttf',
        fontWeight: 'bold'
      }
    ]
  });

  Font.register({
    family: 'Inter',
    fonts: [
      {
        src: 'https://cdn.jsdelivr.net/gh/rsms/inter@v3.19/docs/font-files/Inter-Regular.otf',
        fontWeight: 'normal'
      },
      {
        src: 'https://cdn.jsdelivr.net/gh/rsms/inter@v3.19/docs/font-files/Inter-Bold.otf',
        fontWeight: 'bold'
      }
    ]
  });
};

const loadPdfRenderer = async () => {
  if (!pdfRenderer.pdf || !pdfRenderer.Font) {
    const renderer = await import('@react-pdf/renderer');
    pdfRenderer.pdf = renderer.pdf;
    pdfRenderer.Font = renderer.Font;
  }

  if (!pdfRenderer.fontsRegistered && pdfRenderer.Font) {
    registerFonts(pdfRenderer.Font);
    pdfRenderer.fontsRegistered = true;
  }

  return pdfRenderer as Required<typeof pdfRenderer>;
};

export const reportService = {
  async generateFullOrderReport(
    title: string,
    subtitle: string,
    sections: any[],
    settings: AppSettings,
    isAr: boolean,
    user?: User
  ): Promise<Blob> {
    const { pdf } = await loadPdfRenderer();
    const { FullOrderReportPDF } = await import('../src/components/reports/FullOrderReportPDF');

    return await pdf(
      <FullOrderReportPDF 
        title={title} 
        subtitle={subtitle} 
        sections={sections} 
        settings={settings} 
        isAr={isAr} 
        user={user}
      />
    ).toBlob();
  },

  async generateQuotationReport(
    quotation: any,
    settings: AppSettings,
    isAr: boolean,
    user?: User
  ): Promise<Blob> {
    const { pdf } = await loadPdfRenderer();
    const { QuotationPDF } = await import('../src/components/reports/QuotationPDF');

    return await pdf(
      <QuotationPDF quotation={quotation} settings={settings} isAr={isAr} user={user} />
    ).toBlob();
  },

  async generateOrderCostReport(
    order: OperationOrder,
    purchaseRequests: PurchaseRequest[],
    costSheet: CostSheet,
    sections: Section[],
    settings: AppSettings,
    isAr: boolean,
    user?: User
  ): Promise<Blob> {
    const materialCost = purchaseRequests.reduce((sum, pr) => {
      return sum + pr.items.reduce((iSum, item) => iSum + (item.totalCost || (item.quantity * (item.unitPrice || 0)) + (item.tax || 0)), 0);
    }, 0);

    const laborCost = order.items.reduce((sum, item) => {
      if (!item.workMinutesPerSection) return sum;
      return sum + Object.entries(item.workMinutesPerSection).reduce((iSum, [sectId, min]) => {
        const section = sections.find(s => s.id === sectId || s.name === sectId);
        const rate = section?.operatingCostPerHour ?? costSheet.laborHourlyRate;
        return iSum + (min / 60) * rate;
      }, 0);
    }, 0);

    const adjustmentsCost = costSheet.manualAdjustments.reduce((sum, adj) => sum + adj.amount, 0);
    const totalCost = materialCost + laborCost + costSheet.overheadFixed + adjustmentsCost;

    const sectionCostsMap: Record<string, { minutes: number, cost: number }> = {};
    order.items.forEach(item => {
      if (item.workMinutesPerSection) {
        Object.entries(item.workMinutesPerSection).forEach(([sectId, min]) => {
          const section = sections.find(s => s.id === sectId || s.name === sectId);
          const sectName = section?.name || sectId;
          const rate = section?.operatingCostPerHour ?? costSheet.laborHourlyRate;
          if (!sectionCostsMap[sectName]) sectionCostsMap[sectName] = { minutes: 0, cost: 0 };
          sectionCostsMap[sectName].minutes += min;
          sectionCostsMap[sectName].cost += (min / 60) * rate;
        });
      }
    });

    const { pdf } = await loadPdfRenderer();
    const { CostReportPDF } = await import('../src/components/reports/CostReportPDF');

    return await pdf(
      <CostReportPDF
        order={order}
        purchaseRequests={purchaseRequests}
        costSheet={costSheet}
        sections={sections}
        settings={settings}
        isAr={isAr}
        materialCost={materialCost}
        laborCost={laborCost}
        adjustmentsCost={adjustmentsCost}
        totalCost={totalCost}
        sectionCostsMap={sectionCostsMap}
        user={user}
      />
    ).toBlob();
  },
  
  async generateOrderReport(
    order: OperationOrder,
    settings: AppSettings,
    isAr: boolean,
    user?: User
  ): Promise<Blob> {
    const { pdf } = await loadPdfRenderer();
    const { OrderPDF } = await import('../src/components/reports/OrderPDF');

    return await pdf(
      <OrderPDF order={order} settings={settings} isAr={isAr} user={user} />
    ).toBlob();
  },

  async generatePurchaseRequestReport(
    request: PurchaseRequest,
    settings: AppSettings,
    isAr: boolean,
    user?: User
  ): Promise<Blob> {
    const { pdf } = await loadPdfRenderer();
    const { PurchaseRequestPDF } = await import('../src/components/reports/PurchaseRequestPDF');

    return await pdf(
      <PurchaseRequestPDF request={request} settings={settings} isAr={isAr} user={user} />
    ).toBlob();
  },

  async generatePurchaseOrderReport(
    order: PurchaseOrder,
    settings: AppSettings,
    isAr: boolean,
    user?: User
  ): Promise<Blob> {
    const { pdf } = await loadPdfRenderer();
    const { PurchaseOrderPDF } = await import('../src/components/reports/PurchaseOrderPDF');

    return await pdf(
      <PurchaseOrderPDF order={order} settings={settings} isAr={isAr} user={user} />
    ).toBlob();
  },

  async generateGenericReport(
    title: string,
    subtitle: string,
    columns: string[],
    rows: any[][],
    summary: string | null,
    settings: AppSettings,
    isAr: boolean,
    user?: User,
    pageOptions?: PrintPageOptions
  ): Promise<Blob> {
    const { pdf } = await loadPdfRenderer();
    const { GenericReportPDF } = await import('../src/components/reports/GenericReportPDF');

    return await pdf(
      <GenericReportPDF 
        title={title} 
        subtitle={subtitle} 
        columns={columns} 
        rows={rows} 
        summary={summary} 
        settings={settings} 
        isAr={isAr} 
        user={user}
        pageOptions={pageOptions}
      />
    ).toBlob();
  }
};
