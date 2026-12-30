import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock } from 'lucide-react';
import { useMachineTimer } from '../../hooks/useMachineTimer';

interface MachineButtonProps {
  machineId: string;
  machineName: string;
  machineImage?: string;
  machineStatus: string;
  lastStartTimestamp?: number;
  fallbackStartTimestamp?: number;
  workMinutes?: number;
  assignedItemName?: string;
  machineObjStatus?: string;
  onClick: () => void;
  isAr: boolean;
}

export const MachineButton: React.FC<MachineButtonProps> = ({
  machineId,
  machineName,
  machineImage,
  machineStatus,
  lastStartTimestamp,
  fallbackStartTimestamp,
  workMinutes = 0,
  assignedItemName,
  machineObjStatus,
  onClick,
  isAr
}) => {
  const startTimestamp = lastStartTimestamp || fallbackStartTimestamp;
  const { elapsedFormatted, isRunning } = useMachineTimer(
    startTimestamp,
    machineStatus,
    workMinutes
  );
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (machineStatus === 'running') {
      console.log('MachineButton running props', {
        machineId,
        machineName,
        machineStatus,
        startTimestamp,
        workMinutes,
        elapsedFormatted,
        isRunning
      });
    }
  }, [machineId, machineName, machineStatus, startTimestamp, workMinutes, elapsedFormatted, isRunning]);
  const [showTooltip, setShowTooltip] = useState(false);
  const [showMachinePreview, setShowMachinePreview] = useState(false);
  const [machinePreviewPosition, setMachinePreviewPosition] = useState({ top: 0, left: 0 });
  const previewHideTimer = useRef<number | null>(null);
  const [showFlash, setShowFlash] = useState(false);
  const rootClasses = machineStatus === 'running'
    ? 'bg-emerald-500 text-white border-emerald-600'
    : machineStatus === 'completed'
    ? 'bg-emerald-500 text-white border-emerald-600'
    : machineStatus === 'paused'
    ? 'bg-orange-100 text-orange-700 border-orange-200'
    : machineObjStatus === 'maintenance'
    ? 'bg-orange-100 text-orange-700 border-orange-200'
    : machineObjStatus === 'not_working'
    ? 'bg-red-100 text-red-700 border-red-200 line-through'
    : 'bg-white text-gray-700 border-gray-100 hover:border-blue-300 hover:text-blue-500';

  const timerBg = machineStatus === 'running' ? 'bg-emerald-600 text-white' : machineStatus === 'paused' ? 'bg-orange-50 text-orange-700' : 'bg-gray-50 text-gray-500';

  const clockClass = isRunning ? 'animate-pulse text-white' : machineStatus === 'paused' ? 'text-orange-600' : 'text-gray-400';

  const playClickSound = () => {
    try {
      const Ctx = (window.AudioContext || (window as any).webkitAudioContext);
      const ctx = new Ctx();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = 800;
      g.gain.value = 0.05;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      setTimeout(() => {
        o.stop();
        try { ctx.close(); } catch (e) {}
      }, 120);
    } catch (e) {
      // ignore if AudioContext unavailable
    }
  };

  const handlePress = () => {
    const willStart = machineStatus !== 'running';
    onClick();
    playClickSound();
    if (willStart) {
      setShowTooltip(true);
      setShowFlash(true);
      setTimeout(() => {
        setShowTooltip(false);
        setShowFlash(false);
      }, 900);
    }
  };

  const showMachineImagePreview = (event: React.MouseEvent<HTMLImageElement>) => {
    if (!machineImage) return;
    if (previewHideTimer.current) window.clearTimeout(previewHideTimer.current);

    const rect = event.currentTarget.getBoundingClientRect();
    const previewWidth = 184;
    const previewHeight = 142;
    const left = rect.right + 8 + previewWidth <= window.innerWidth
      ? rect.right + 8
      : Math.max(8, rect.left - previewWidth - 8);
    const top = Math.min(
      Math.max(8, rect.top - 4),
      Math.max(8, window.innerHeight - previewHeight - 8)
    );

    setMachinePreviewPosition({ top, left });
    setShowMachinePreview(true);
  };

  const hideMachineImagePreview = () => {
    previewHideTimer.current = window.setTimeout(() => setShowMachinePreview(false), 120);
  };

  const keepMachineImagePreview = () => {
    if (previewHideTimer.current) window.clearTimeout(previewHideTimer.current);
  };

  useEffect(() => () => {
    if (previewHideTimer.current) window.clearTimeout(previewHideTimer.current);
  }, []);

  return (
    <button
      key={machineId}
      onClick={handlePress}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onMouseLeave={() => setPressed(false)}
      className={`relative flex h-9 w-full min-w-0 items-center rounded-xl border px-2.5 text-[10px] font-black shadow-sm transition-all ${rootClasses} ${showFlash ? 'ring-2 ring-blue-300 shadow-lg' : ''}`}
      title={`${machineName}${assignedItemName ? ` - ${assignedItemName}` : ''}`}
      aria-pressed={pressed}
    >
      {showTooltip && (
        <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded shadow-sm z-50">
          {'تشغيل وتوقف'}
        </div>
      )}
      <div className={`flex min-w-0 w-full items-center gap-2 ${pressed ? 'transform scale-95 opacity-90' : 'transform scale-100'}`}>
        {machineImage ? (
          <span
            className="relative flex h-6 w-6 shrink-0 items-center justify-center"
            onMouseEnter={keepMachineImagePreview}
            onMouseLeave={hideMachineImagePreview}
          >
            <img
              src={machineImage}
              alt={machineName}
              className="h-6 w-6 rounded-md border border-white/60 object-cover cursor-zoom-in"
              onMouseEnter={showMachineImagePreview}
            />
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-right" title={machineName}>{machineName}</span>
        <div className={`flex h-6 w-[58px] shrink-0 items-center justify-center gap-1 rounded-lg ${timerBg} tabular-nums`}>
          <Clock size={12} className={clockClass} />
          <span className={`font-black text-[10px] ${isRunning ? 'text-white' : machineStatus === 'paused' ? 'text-orange-700' : 'text-gray-500'}`}>{elapsedFormatted}</span>
        </div>
      </div>
      {showMachinePreview && createPortal(
        <div
          className="fixed z-[10000] rounded-xl border border-blue-200 bg-white p-1.5 shadow-2xl"
          style={{ top: machinePreviewPosition.top, left: machinePreviewPosition.left }}
          onMouseEnter={keepMachineImagePreview}
          onMouseLeave={hideMachineImagePreview}
        >
          <img
            src={machineImage}
            alt={machineName}
            className="h-32 w-44 rounded-lg object-contain bg-slate-50"
          />
        </div>,
        document.body
      )}
    </button>
  );
};
