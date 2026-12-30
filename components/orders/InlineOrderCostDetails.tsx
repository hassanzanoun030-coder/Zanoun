import React, { useState } from 'react';
import { Download, Save, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { OperationOrder } from '../../types';
import { useApp } from '../../AppContext';
import { reportingService } from '../../services/reportingService';

interface InlineOrderCostDetailsProps {
  order: OperationOrder;
  isAr: boolean;
  onClose: () => void;
}

export const InlineOrderCostDetails: React.FC<InlineOrderCostDetailsProps> = ({ order, isAr, onClose }) => {
  const { t } = useTranslation();
  const { settings, user, calculateOrderCosts, saveOperationOrder } = useApp();
  const [draftOrder, setDraftOrder] = useState(order);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const costs = calculateOrderCosts(draftOrder);
  const effectiveCost = draftOrder.manualOperationCost ?? costs.totalCost;
  const percentage = draftOrder.quotationTotal
    ? Math.round((effectiveCost / draftOrder.quotationTotal) * 100)
    : 0;

  const updateManualCost = (field: 'manualMaterialCost' | 'manualLaborCost' | 'manualOperationCost', value: string) => {
    setDraftOrder(current => ({ ...current, [field]: value === '' ? undefined : Number(value) }));
    setHasUnsavedChanges(true);
  };

  const handleSave = async () => {
    await saveOperationOrder(draftOrder);
    setHasUnsavedChanges(false);
  };

  const handleExport = async () => {
    const rows = [
      { [t('orders.costType')]: t('orders.rawMaterialsTotal'), [t('orders.amount')]: `${costs.materialCost.toLocaleString()} ${settings.currency}` },
      { [t('orders.costType')]: t('orders.laborCostTotal'), [t('orders.amount')]: `${costs.laborCost.toLocaleString()} ${settings.currency}` },
      { [t('orders.costType')]: t('orders.fixedManagementFee'), [t('orders.amount')]: `${costs.overheadFixed.toLocaleString()} ${settings.currency}` },
      { [t('orders.costType')]: t('orders.adjustmentsCostTotal'), [t('orders.amount')]: `${costs.adjustmentsCost.toLocaleString()} ${settings.currency}` },
      { [t('orders.costType')]: t('orders.autoCalculatedCost'), [t('orders.amount')]: `${costs.totalCost.toLocaleString()} ${settings.currency}` },
      { [t('orders.costType')]: t('orders.manualOperatingCost'), [t('orders.amount')]: `${(draftOrder.manualOperationCost ?? 0).toLocaleString()} ${settings.currency}` },
      { [t('orders.costType')]: t('orders.effectiveCost'), [t('orders.amount')]: `${effectiveCost.toLocaleString()} ${settings.currency}` }
    ];

    await reportingService.exportGenericToExcel(
      rows,
      t('orders.costDetailsExportSheetName'),
      `${isAr ? 'تفاصيل_التكلفة' : 'Cost_Details'}_${draftOrder.orderNumber || draftOrder.id}_${new Date().toISOString().split('T')[0]}.xlsx`,
      settings.companyName || '',
      [30, 20],
      isAr,
      user?.username
    );
  };

  const manualValueHint = (value: number | undefined, field: 'manualMaterialCost' | 'manualLaborCost') => value == null
    ? <p className="mt-1 text-[10px] text-slate-400">{t('orders.usingBaseAmount', { amount: `${field === 'manualMaterialCost' ? costs.materialCost.toLocaleString() : costs.laborCost.toLocaleString()} ${settings.currency}` })}</p>
    : <p className="mt-1 text-[10px] font-black text-orange-600">{t('orders.savedManually')}</p>;

  return (
    <div className="w-full bg-[#E6E7EE] p-2" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2">
        <div>
          <h3 className="text-sm font-black leading-tight text-slate-800">{t('orders.costDetailsTitle')}</h3>
          <p className="text-[11px] leading-tight text-slate-500">{draftOrder.orderNumber || draftOrder.quotationId || draftOrder.id} · {draftOrder.clientName}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {hasUnsavedChanges && (
            <button type="button" onClick={handleSave} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-black text-white hover:bg-blue-700">
              <Save size={14} />{t('orders.save')}
            </button>
          )}
          <button type="button" onClick={handleExport} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black text-slate-700 hover:bg-slate-50">
            <Download size={14} />{t('orders.exportExcel')}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-red-600" aria-label={t('orders.close')}>
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-blue-200 bg-white">
        <table className="inline-cost-details-table w-full min-w-[520px] border-collapse text-xs">
          <thead className="bg-blue-600 text-white">
            <tr>
              <th className="border border-blue-500 px-3 py-2 text-right">{t('orders.costType')}</th>
              <th className="border border-blue-500 px-3 py-2 text-right">{t('orders.amount')}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="px-3 py-2 font-black text-slate-800">{t('orders.rawMaterialsTotal')}</td>
              <td className="px-3 py-2 text-slate-700">
                <input type="number" value={draftOrder.manualMaterialCost ?? ''} onChange={event => updateManualCost('manualMaterialCost', event.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs" placeholder={`${costs.materialCost.toLocaleString()} ${settings.currency}`} />
                {manualValueHint(draftOrder.manualMaterialCost, 'manualMaterialCost')}
              </td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="px-3 py-2 font-black text-slate-800">{t('orders.laborCostTotal')}</td>
              <td className="px-3 py-2 text-slate-700">
                <input type="number" value={draftOrder.manualLaborCost ?? ''} onChange={event => updateManualCost('manualLaborCost', event.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs" placeholder={`${costs.laborCost.toLocaleString()} ${settings.currency}`} />
                {manualValueHint(draftOrder.manualLaborCost, 'manualLaborCost')}
              </td>
            </tr>
            <tr className="border-b border-slate-200"><td className="px-3 py-2 font-black text-slate-800">{t('orders.fixedManagementFee')}</td><td className="px-3 py-2">{costs.overheadFixed.toLocaleString()} {settings.currency}</td></tr>
            <tr className="border-b border-slate-200"><td className="px-3 py-2 font-black text-slate-800">{t('orders.adjustmentsCostTotal')}</td><td className="px-3 py-2">{costs.adjustmentsCost.toLocaleString()} {settings.currency}</td></tr>
            <tr className="border-b border-slate-200"><td className="px-3 py-2 font-black text-slate-800">{t('orders.autoCalculatedCost')}</td><td className="px-3 py-2">{costs.totalCost.toLocaleString()} {settings.currency}</td></tr>
            <tr className="border-b border-slate-200">
              <td className="px-3 py-2 font-black text-slate-800">{t('orders.manualOperatingCost')}</td>
              <td className="px-3 py-2">
                <input type="number" value={draftOrder.manualOperationCost ?? ''} onChange={event => updateManualCost('manualOperationCost', event.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs" placeholder={t('orders.manualOperatingCostPlaceholder')} />
              </td>
            </tr>
            <tr className="border-b border-slate-200"><td className="px-3 py-2 font-black text-slate-800">{t('orders.effectiveCost')}</td><td className="px-3 py-2 font-black">{effectiveCost.toLocaleString()} {settings.currency}</td></tr>
            <tr><td className="px-3 py-2 font-black text-slate-800">{t('orders.costPercentage')}</td><td className="px-3 py-2 font-black">{percentage}%</td></tr>
          </tbody>
        </table>
      </div>

      {(costs.activeSheet?.details?.production || []).length > 0 && (
        <div className="mt-3 overflow-x-auto rounded-lg border border-blue-200 bg-white">
          <table className="inline-cost-details-table w-full border-collapse text-xs">
            <thead className="bg-blue-600 text-white"><tr><th className="border border-blue-500 px-3 py-2 text-right">{t('orders.section')}</th><th className="border border-blue-500 px-3 py-2 text-right">{t('orders.amount')}</th></tr></thead>
            <tbody>{costs.activeSheet.details.production.map((section, index) => <tr key={`section-cost-${index}`} className="border-b border-slate-200"><td className="px-3 py-2 font-black text-slate-800">{section.sectionName}</td><td className="px-3 py-2">{section.cost.toLocaleString()} {settings.currency}</td></tr>)}</tbody>
          </table>
        </div>
      )}

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-black text-slate-500">{t('orders.manualOperatingCost')}</p>
          <p className="mt-1 text-base font-black text-slate-800">{(draftOrder.manualOperationCost ?? 0).toLocaleString()} {settings.currency}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-black text-slate-500">{t('orders.effectiveCost')}</p>
          <p className="mt-1 text-base font-black text-slate-800">{effectiveCost.toLocaleString()} {settings.currency}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-black text-slate-500">{t('orders.costPercentage')}</p>
          <p className="mt-1 text-base font-black text-slate-800">{percentage}%</p>
        </div>
      </div>
    </div>
  );
};