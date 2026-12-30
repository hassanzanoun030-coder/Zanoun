
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../AppContext';
import { OperationOrder } from '../types';

interface TickerItemProps {
  id: string;
  orderNumber?: string;
  clientName: string;
  stages: string;
}

const TickerItem: React.FC<TickerItemProps> = React.memo(({ id, orderNumber, clientName, stages }) => {
  const { t } = useTranslation();
  const { setActiveTab, setOrderToEditId } = useApp();

  const handleClick = () => {
    setOrderToEditId(id);
    setActiveTab('orders');
  };
  
  return (
    <div onClick={handleClick} className="flex h-full cursor-pointer items-center gap-4 border-e border-gray-200/50 px-3 py-0 transition-colors hover:bg-blue-50/80 group">
      <div className="flex items-center gap-2">
        <div className="relative">
          <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse" />
          <div className="absolute inset-0 w-2 h-2 rounded-full bg-emerald-400 animate-ping opacity-75" />
        </div>
        <span className="max-w-[150px] truncate text-[12px] font-black uppercase leading-none tracking-tight text-gray-900">
          {orderNumber ? `#${orderNumber} - ` : ''}{clientName}
        </span>
      </div>
      
      {stages && (
        <div className="flex items-center gap-2">
          <span className="hidden text-[12px] font-bold uppercase leading-none tracking-widest text-gray-400 sm:inline">
            {t('stage')}:
          </span>
          <span className="whitespace-nowrap rounded-md border border-blue-100 bg-blue-50 px-2 py-1 text-[12px] font-black leading-none text-blue-600 shadow-sm">
            {stages}
          </span>
        </div>
      )}

    </div>
  );
});

export const RunningOrdersTicker: React.FC = () => {
  const { t } = useTranslation();
  const { settings } = useApp();
  const { operationOrders, sections } = useAppData();
  
  const activeOrders = React.useMemo(() => {
    return operationOrders.flatMap(order => {
      const activeSectionIds = new Set<string>();
      (order.items || []).forEach(item => {
        Object.entries(item.statusPerSection || {}).forEach(([sectionId, status]) => {
          if (status === 'running') activeSectionIds.add(sectionId);
        });
        Object.entries(item.machineAssignmentsPerSection || {}).forEach(([sectionId, machines]) => {
          if (Object.values(machines || {}).some(machine => machine.status === 'running')) {
            activeSectionIds.add(sectionId);
          }
        });
        Object.entries(item.technicianWorkPerSection || {}).forEach(([sectionId, technicians]) => {
          if (Object.values(technicians || {}).some(entry => Boolean(entry.lastStartTimestamp))) {
            activeSectionIds.add(sectionId);
          }
        });
      });

      const isOrderInProgress = order.status === 'in_progress';
      const hasRunningSection = activeSectionIds.size > 0;
      if (!isOrderInProgress && !hasRunningSection) return [];
      const stagesStr = Array.from(activeSectionIds).map(id => {
        const section = sections.find(s => s.id === id);
        return section ? section.name : id;
      }).join(' - ');

      return [{
        id: order.id,
        orderNumber: order.orderNumber,
        clientName: order.clientName,
        stages: stagesStr
      }];
    });
  }, [operationOrders, sections]);

  if (activeOrders.length === 0 || !settings.showMarquee) return null;
  
  const marqueeDuration = 60 - (settings.marqueeSpeed * 0.5); // Speed 100 -> 10s, Speed 1 -> 59.5s
  const marqueeStyle: React.CSSProperties & { '--ticker-animation-duration': string } = {
    '--ticker-animation-duration': `${marqueeDuration}s`,
    animationDuration: `${marqueeDuration}s`,
    fontSize: settings.marqueeSize,
    transform: 'translateZ(0)',
    WebkitBackfaceVisibility: 'hidden'
  };

  return (
    <div 
      className="relative z-[100] w-full shrink-0 bg-white/95 backdrop-blur-md border-t border-gray-200/50 overflow-hidden print:hidden shadow-[0_-8px_30px_rgba(0,0,0,0.1)] flex items-center group cursor-pointer"
      style={{ 
        opacity: settings.marqueeOpacity / 100,
        height: `max(24px, ${settings.marqueeSize * 1.8}px)`
      }}
    >
      <div className="absolute left-0 top-0 bottom-0 px-4 bg-gradient-to-r from-white via-white to-transparent z-20 flex items-center border-r border-gray-100 shadow-[10px_0_20px_rgba(255,255,255,0.8)]">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.6)]" />
            <div className="absolute inset-0 w-2 h-2 rounded-full bg-red-400 animate-ping opacity-75" />
          </div>
          <div className="flex flex-col">
            <span 
              className="font-black text-gray-900 uppercase tracking-[0.2em] leading-none"
              style={{ fontSize: settings.marqueeSize * 0.7 }}
            >
              {t('live')}
            </span>
          </div>
        </div>
      </div>
      
      <div 
        className="animate-marquee flex items-center will-change-transform group-hover:[animation-play-state:paused]"
        style={marqueeStyle}
      >
        <div className="flex w-max min-w-[100vw] items-center">
          {activeOrders.map(order => <TickerItem key={`ticker-order-${order.id}`} {...order} />)}
        </div>
        <div className="flex w-max min-w-[100vw] items-center">
          {activeOrders.map(order => <TickerItem key={`${order.id}-dup`} {...order} />)}
        </div>
      </div>

      <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-white via-white to-transparent z-20 pointer-events-none" />
    </div>
  );
};
