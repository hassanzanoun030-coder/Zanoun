import React, { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp, useAppData } from '../../AppContext';
import { 
  User as UserIcon, 
  Users, 
  Calendar, 
  Layers, 
  Clock, 
  Truck, 
  RotateCcw, 
  ShoppingCart, 
  Edit3, 
  Trash2, 
  Activity, 
  ChevronLeft,
  Eye,
  Phone,
  Send,
  BellRing,
  FileText,
  CheckCircle,
  FileSearch,
  FileCheck2,
  History as HistoryIcon
} from 'lucide-react';
import { getStatusColorClass } from '../../utils/statusColors';
import { OperationOrder, Product } from '../../types';
const deliveryNoteLogo = './logo.png';
import { 
  DaysLeftIndicator, 
  PurchaseStatusIcons, 
  ProgressStatusIcon,
  OrderProductionSummary,
  OrderItemsStatus
} from './OrderComponents';

interface OrderCardProps {
  order: OperationOrder;
  onNewOrderSeen: (order: OperationOrder) => void;
  isAr: boolean;
  orderViewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'sheet';
  getStatusColor: (status: OperationOrder['status']) => string;
  getStatusLabel: (status: OperationOrder['status']) => string;
  getEffectiveOrderStatus: (order: OperationOrder) => OperationOrder['status'];
  calculateDaysLeft: (deadline: string) => number;
  handlePrintOrder: (order: OperationOrder) => void;
  handleEmailOrder: (order: OperationOrder) => void;
  handleSendManualUpdate: (order: OperationOrder) => void;
  handlePreviewOrder?: (order: OperationOrder) => void;
  handleOpenDeliveryNote?: (order: OperationOrder) => void;
  handleOpenDeliveryRecords?: (order: OperationOrder) => void;
  handleDeliverOrder: (order: OperationOrder) => void;
  handleReturnToCompleted: (order: OperationOrder) => void;
  handleActionPurchase: (order: OperationOrder) => void;
  handleEditOrder: (order: OperationOrder) => void;
  handleDeleteOrder: (id: string) => void;
  handleViewPurchaseDetails: (order: OperationOrder) => void;
  handleDelayRequest: (order: OperationOrder) => void;
  handleIssueInvoice?: (order: OperationOrder) => void;
  handleFullOrderReport?: (order: OperationOrder) => void;
  formatDateTime: (ts?: number) => string;
  stages: Record<string, { done: number, total: number, currentStatus: string }>;
  actualProgress: number;
  products: Product[];
  purchaseInfo: { status: string; items: any[]; totalCost?: number };
  quotationTotal?: number;
  expandedOrders: Record<string, boolean>;
  toggleOrderExpansion: (id: string) => void;
  formatOperationTime: (minutes: number) => string;
  activeLocks: Record<string, { userId: string, userName: string }>;
  setSectionFilter: (filter: string | null) => void;
  setOrderFilter: (filter: string | null) => void;
  setReturnToTabOnClose: (tab: string | null) => void;
  permission?: 'full' | 'view' | 'none';
  purchasesPermission?: 'full' | 'view' | 'none';
  onStatusClick?: (order: OperationOrder) => void;
  onClientClick?: (order: OperationOrder) => void;
  getSectionDisplayName: (name: string) => string;
}

export const OrderCard = memo(({
  order,
  onNewOrderSeen,
  isAr,
  orderViewMode,
  getStatusColor,
  getStatusLabel,
  getEffectiveOrderStatus,
  calculateDaysLeft,
  handlePrintOrder,
  handleEmailOrder,
  handleSendManualUpdate,
  handlePreviewOrder,
  handleOpenDeliveryNote,
  handleOpenDeliveryRecords,
  handleDeliverOrder,
  handleReturnToCompleted,
  handleActionPurchase,
  handleEditOrder,
  handleDeleteOrder,
  handleViewPurchaseDetails,
  handleDelayRequest,
  handleIssueInvoice,
  handleFullOrderReport,
  formatDateTime,
  stages,
  actualProgress,
  products,
  purchaseInfo,
  quotationTotal = 0,
  expandedOrders,
  toggleOrderExpansion,
  formatOperationTime,
  activeLocks,
  setSectionFilter,
  setOrderFilter,
  setReturnToTabOnClose,
  permission = 'full',
  purchasesPermission = 'full',
  onStatusClick,
  onClientClick,
  getSectionDisplayName,
}: OrderCardProps) => {
  const { t } = useTranslation();
  const isList = orderViewMode === 'list';
  const isCompact = orderViewMode === 'compact';
  const isIcon = orderViewMode === 'icon';

  const { operationOrders } = useAppData();
  const { settings } = useApp();

  const dataCellStyle: React.CSSProperties = {
    fontSize: (settings.registeredDataFontSize ?? settings.dataFontSize) as any,
    color: settings.registeredDataFontColor ?? settings.dataFontColor,
    fontFamily: settings.dataFont || undefined
  };

  const getSectionButtonStyle = (stat: any) => {
    const isDone = stat.done === stat.total;
    const isRunning = stat.currentStatus === 'running';
    const isPaused = stat.currentStatus === 'paused';
    const isWaiting = stat.currentStatus === 'waiting_purchases';

    if (isDone) return getStatusColorClass('completed');
    if (isRunning) return getStatusColorClass('running');
    if (isPaused) return getStatusColorClass('paused');
    if (isWaiting) return getStatusColorClass('waiting_purchases');
    
    return 'bg-gray-100 text-gray-600 border-gray-300';
  };

  // Use production-monitor-style inset frames for compact panels
  const productionFrameClass = 'neu-inset p-2 rounded-xl bg-white/40 border border-white shadow-sm';

  const hasProductionData = order.items.some(item => 
    item.sections.some(sect => item.actualStartTimestampPerSection?.[sect])
  );

  const isOrderRunning = Object.values(stages).some((s: any) => s.currentStatus === 'running');

  if (isIcon) {
    return (
      <motion.div
        whileHover={{ scale: 1.1, y: -2 }}
        onClick={() => {
          onNewOrderSeen(order);
          toggleOrderExpansion(order.id);
        }}
        className="neu-flat p-2 rounded-xl flex flex-col items-center gap-1 cursor-pointer relative group border border-white/40"
      >
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all ${
          isOrderRunning ? 'bg-emerald-500 text-white animate-pulse' : 'neu-button text-blue-600'
        }`}>
          <Layers size={20} />
        </div>
        <span className="text-[8px] font-black text-gray-700 text-center truncate w-full">
          {order.orderNumber || order.quotationId || order.clientName.split(' ')[0]}
        </span>
        <div className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-white ${getStatusColor(getEffectiveOrderStatus(order)).split(' ')[0]}`} />
      </motion.div>
    );
  }

  return (
    <motion.div 
      whileHover={!isList ? { y: -3, scale: 1.005 } : {}} 
      onClickCapture={() => onNewOrderSeen(order)}
      className={`neu-flat ${isCompact ? 'p-4 rounded-[25px]' : isList ? 'p-3 rounded-[15px] flex-row items-center gap-4' : 'p-5 rounded-[35px]'} space-y-3 bg-white relative overflow-hidden border border-white/20 shadow-lg ${activeLocks[order.id] ? 'opacity-80' : ''}`}
    >
      <div className={`flex justify-between items-center ${isList ? 'w-full gap-3' : ''}`}>
        <div className="flex items-center gap-1.5">
          <span 
            className={`px-2 py-0.5 rounded-md text-[7px] font-black uppercase cursor-pointer hover:opacity-80 transition-all ${getStatusColor(getEffectiveOrderStatus(order))}`}
            onClick={() => onStatusClick?.(order)}
          >
            {getStatusLabel(getEffectiveOrderStatus(order))}
          </span>
          <span className={`px-2 py-0.5 rounded-md text-[7px] font-black uppercase border ${order.orderType === 'sample' ? 'bg-orange-50 text-orange-600 border-orange-200' : 'bg-blue-50 text-blue-600 border-blue-200'}`}>
            {order.orderType === 'sample' ? t('orders.sample') : t('orders.order')}
          </span>
          {/* Show "Sample Delivered" icon on standard orders if a sample was delivered for this quotation */}
          {order.orderType !== 'sample' && operationOrders.some(o => o.quotationId === order.quotationId && o.orderType === 'sample' && o.sampleDelivered) && (
            <span className="px-2 py-0.5 rounded-md text-[7px] font-black uppercase bg-green-50 text-green-600 border-green-200 flex items-center gap-1" title={isAr ? 'تم تسليم عينة' : 'Sample Delivered'}>
              <CheckCircle size={8} />
              {isAr ? 'تم تسليم عينة' : 'Sample Delivered'}
            </span>
          )}
          {activeLocks[order.id] && (
            <span className="px-2 py-0.5 rounded-md text-[7px] font-black uppercase bg-red-500 text-white flex items-center gap-1">
              <Activity size={8} />
              {t('orders.editing', { user: activeLocks[order.id].userName })}
            </span>
          )}
          {order.isNew && (
            <span className="px-2 py-0.5 rounded-md text-[7px] font-black uppercase bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.3)] border border-emerald-400">
              {t('orders.new')}
            </span>
          )}
          {isOrderRunning && (
            <span className="px-2 py-0.5 rounded-md text-[7px] font-black uppercase bg-blue-500 text-white flex items-center gap-1">
              <Activity size={8} />
              {t('orders.running')}
            </span>
          )}
          {!isList && (order.orderNumber || order.quotationId) && (
            <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1 rounded-md border border-emerald-100">
              {order.orderNumber || order.quotationId}
            </span>
          )}
          <DaysLeftIndicator 
            isAr={isAr} 
            deadline={order.deadline} 
            calculateDaysLeft={calculateDaysLeft} 
          />
          {order.delayRequest && (
            <span className={`px-2 py-0.5 rounded-md text-[7px] font-black uppercase border ${
              order.delayRequest.status === 'approved' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 
              order.delayRequest.status === 'rejected' ? 'bg-red-50 text-red-600 border-red-200' : 
              'bg-orange-50 text-orange-600 border-orange-200 animate-pulse'
            }`}>
              {t('orders.delayReq')}: 
              {order.delayRequest.status === 'approved' ? t('orders.approved') : 
               order.delayRequest.status === 'rejected' ? t('orders.rejected') : 
               t('orders.status_pending')}
            </span>
          )}
        </div>
        <div className="flex gap-1">
           <button onClick={() => handlePreviewOrder?.(order)} className="p-1.5 neu-button rounded-lg text-emerald-600 hover:scale-110 transition-transform" title={t('orders.preview')}><Eye size={12} /></button>
           <button onClick={() => handleOpenDeliveryNote?.(order)} className="p-1.5 neu-button rounded-lg text-amber-600 hover:scale-110 transition-transform" title={isAr ? 'سند تسليم' : 'Delivery Note'}><img loading="lazy" decoding="async" src={deliveryNoteLogo} alt={isAr ? 'سند تسليم' : 'Delivery Note'} className="h-4 w-4 object-contain" /></button>
           <button onClick={() => handleOpenDeliveryRecords?.(order)} className={`p-1.5 neu-button rounded-lg hover:scale-110 transition-transform ${order.deliveryNotes && order.deliveryNotes.length > 0 ? 'text-orange-600' : 'text-gray-400'}`} title={isAr ? 'سجلات التسليم' : 'Delivery Records'}><HistoryIcon size={12} /></button>
           <button onClick={() => handleEmailOrder(order)} className="p-1.5 neu-button rounded-lg text-blue-600 hover:scale-110 transition-transform" title={t('orders.send')}><Send size={12} /></button>
           <button onClick={() => handleSendManualUpdate(order)} className="p-1.5 neu-button rounded-lg text-orange-600 hover:scale-110 transition-transform" title={t('orders.sendUpdate')}><BellRing size={12} /></button>
           {order.quotationId && <button onClick={() => handleFullOrderReport?.(order)} className="p-1.5 neu-button rounded-lg text-purple-600 hover:scale-110 transition-transform" title={isAr ? 'التقرير الشامل' : 'Comprehensive Report'}><FileSearch size={12} /></button>}
           {order.status === 'completed' && permission === 'full' && (<button onClick={() => handleDeliverOrder(order)} className="p-1.5 neu-button rounded-lg text-purple-600 hover:scale-110 transition-transform" title={t('orders.manualDeliveryToClient')}><Truck size={12} /></button>)}
           {order.status === 'delivered' && permission === 'full' && (<button onClick={() => handleReturnToCompleted(order)} className="p-1.5 neu-button rounded-lg text-orange-500 hover:scale-110 transition-transform"><RotateCcw size={12} /></button>)}
           {purchasesPermission === 'full' && (
             <button onClick={() => handleActionPurchase(order)} className="p-1.5 neu-button rounded-lg text-orange-500 hover:scale-110 transition-transform" title={t('orders.createSupplyRequest')}>
               <ShoppingCart size={12} />
             </button>
           )}
           <button 
             onClick={() => handleEditOrder(order)} 
             className={`p-1.5 neu-button rounded-lg hover:scale-110 transition-transform ${activeLocks[order.id] ? 'text-gray-400' : 'text-blue-500'}`}
             title={activeLocks[order.id] ? t('orders.editingBy', { user: activeLocks[order.id].userName }) : ''}
           >
             {activeLocks[order.id] ? <Activity size={12} /> : (permission === 'full' ? <Edit3 size={12} /> : <Eye size={12} />)}
           </button>
           {permission === 'full' && (
             <button 
               onClick={() => handleDeleteOrder(order.id)} 
               className={`p-1.5 neu-button rounded-lg hover:scale-110 transition-transform ${activeLocks[order.id] || (order.quotationId && order.quotationId !== '0') ? 'text-gray-300 pointer-events-none' : 'text-red-400'}`}
               disabled={!!(order.quotationId && order.quotationId !== '0')}
               title={(order.quotationId && order.quotationId !== '0') ? (isAr ? 'لا يمكن حذف أمر تشغيل مرتبط بعرض سعر' : 'Cannot delete a work order linked to a quotation') : ''}
             >
               <Trash2 size={12} />
             </button>
           )}
           {permission === 'full' && (
             <button 
               onClick={() => handleDelayRequest(order)} 
               className={`p-1.5 neu-button rounded-lg hover:scale-110 transition-transform ${order.delayRequest?.status === 'approved' ? 'text-emerald-500' : order.delayRequest?.status === 'rejected' ? 'text-red-500' : 'text-orange-500'}`}
               title={t('orders.requestDeliveryDelay')}
             >
               <Clock size={12} />
             </button>
           )}
        </div>
      </div>

      <div className={`grid ${isList ? 'grid-cols-12 w-full items-center gap-3' : 'grid-cols-1 gap-4'}`}>
        <div className={`${isList ? 'col-span-3' : 'space-y-1'}`}>
          <div className="flex items-center gap-1.5">
            <UserIcon size={12} className="text-blue-500" />
            <h3 style={dataCellStyle} onClick={(event) => { event.stopPropagation(); onClientClick?.(order); }} title={isAr ? 'فتح تفاصيل العميل' : 'Open customer details'} className={`${isCompact ? 'text-xs' : 'text-sm'} font-black leading-tight line-clamp-1 cursor-pointer hover:text-blue-600 transition-colors`}>{order.clientName}</h3>
          </div>
          {!isList && (
            <div className="grid grid-cols-2 gap-1.5">
              <div className="flex items-center gap-1 text-[9px] font-bold truncate transition-colors">
                <Users size={10} className="text-emerald-400" />
                <span style={dataCellStyle}>{order.representative}</span>
              </div>
              <div className="flex items-center gap-1 text-red-500 text-[11px] font-black"><Calendar size={12} className="text-red-500" /><span style={dataCellStyle}>{order.deadline}</span></div>
              <div className="flex items-center gap-1 text-[9px] font-bold"><Layers size={10} className="text-purple-400" /><span style={dataCellStyle}>{t('orders.itemsCount', { count: order.items.length })}</span></div>
              <div className="col-span-2 flex items-center gap-1 text-[10px] font-black border-t border-gray-50 pt-1 mt-1">
                <Clock size={12} className="text-blue-500" />
                <span style={dataCellStyle}>{t('orders.registeredLabel')} {order.registrationTimestamp ? formatDateTime(order.registrationTimestamp) : order.registrationDate}</span>
              </div>
            </div>
          )}
          {isList && (
            <div className="flex flex-col gap-0.5">
              <p className="text-[8px] text-emerald-600 font-bold">{order.orderNumber || '-'}</p>
              <p className="text-[7px] text-blue-600 font-bold">{order.quotationId || '-'}</p>
              <div className="flex items-center gap-1 text-gray-400 text-[7px] font-black">
                <Clock size={8} className="text-blue-500" />
                <span>{order.registrationTimestamp ? formatDateTime(order.registrationTimestamp) : order.registrationDate}</span>
              </div>
            </div>
          )}
        </div>
        <div className={`${isList ? 'col-span-2 flex items-center gap-2' : 'flex items-center gap-2'}`}>
          <div className="neu-flat p-2 rounded-xl border border-white/40 shadow-sm flex-1 flex items-center justify-center min-h-[50px]">
            <ProgressStatusIcon 
              isAr={isAr} 
              progress={actualProgress} 
            />
          </div>
          {purchasesPermission !== 'none' && (
            <div className={`${productionFrameClass} cursor-pointer hover:bg-blue-50 transition-all flex-1`} onClick={() => handleViewPurchaseDetails(order)}>
              <PurchaseStatusIcons 
                isAr={isAr} 
                purchaseInfo={purchaseInfo as any} 
                products={products} 
                size={isList ? 12 : 10} 
                quotationTotal={quotationTotal}
              />
            </div>
          )}
          <div className={`${productionFrameClass} flex-1 flex items-center justify-center min-h-[50px]`}>
            <OrderItemsStatus 
              isAr={isAr} 
              items={purchaseInfo.items} 
            />
          </div>
        </div>
        <div className={`${isList ? 'col-span-4' : ''}`}>
          <div className="flex items-center gap-1 text-[10px] font-black text-gray-400 uppercase mb-1 px-1"><Activity size={12} className="text-blue-500" />{t('orders.stages')}</div>
          <div className={`flex flex-wrap gap-1.5 rounded-2xl p-2 bg-blue-50/20 border border-blue-100/50`}>            {Object.entries(stages).map(([sect, stat]: [string, any], idx) => {
              const isDone = stat.done === stat.total;
              const isRunning = stat.currentStatus === 'running';
              const isPaused = stat.currentStatus === 'paused';
              const isWaiting = stat.currentStatus === 'waiting_purchases';
              const statusClasses = getSectionButtonStyle(stat);
              const labelTextClass = (isDone || isRunning || isPaused || isWaiting) ? 'text-white' : 'text-gray-700';
              
              return (
                  <button 
                    key={`section-btn-${order.id}-${sect}-${idx}`} 
                  onClick={(e) => { e.stopPropagation(); setSectionFilter(sect); setOrderFilter(order.id); setReturnToTabOnClose(null); }} 
                  className={`w-20 h-8 flex items-center justify-center rounded-lg border text-[9px] font-black uppercase transition-all hover:opacity-90 active:scale-95 ${statusClasses}`} 
                  title={`${getSectionDisplayName(sect)}: ${stat.done}/${stat.total}`}
                >
                  <span className={`truncate px-1 ${labelTextClass}`}>{getSectionDisplayName(sect)}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className={`${isList ? 'col-span-3 flex items-center justify-between' : 'flex flex-col gap-2 pt-2'}`}>
          {!isList && (
            <div className="flex justify-between items-center">
              <div className="text-left">
                <p className="text-[6px] font-black text-gray-400 uppercase">{t('orders.rep')}</p>
                <p className="text-[9px] font-black text-gray-600 truncate max-w-[70px]">{order.representative}</p>
              </div>
            </div>
          )}
          {isList && (
            <div className="text-right flex items-center gap-2">
               <button onClick={() => handleEditOrder(order)} className="text-blue-500 font-bold text-[9px] flex items-center gap-1">{t('orders.view')}<ChevronLeft size={10} className={isAr ? "" : "rotate-180"} /></button>
            </div>
          )}
        </div>
      </div>

      {hasProductionData && (
        <>
          <div className="flex justify-center pt-1 border-t border-gray-50">
            <button 
              onClick={() => toggleOrderExpansion(order.id)}
              className={`p-1 rounded-full neu-button text-gray-400 transition-all ${expandedOrders[order.id] ? 'rotate-180 text-blue-500' : ''}`}
              title={t('orders.productionDetails')}
            >
              <ChevronLeft size={16} className="-rotate-90" />
            </button>
          </div>

          <AnimatePresence>
            {expandedOrders[order.id] && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <OrderProductionSummary 
                  isAr={isAr} 
                  order={order} 
                  formatOperationTime={formatOperationTime} 
                  getSectionDisplayName={getSectionDisplayName}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </motion.div>
  );
});
