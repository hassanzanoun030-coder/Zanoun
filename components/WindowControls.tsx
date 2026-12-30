import React, { useCallback, useState } from 'react';
import { Minus, Square, X } from 'lucide-react';

const WindowControls: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false);

  const controlWindow = useCallback(async (action: 'minimize' | 'maximize' | 'close') => {
    const result = await window.electronAPI?.windowControl?.(action);
    if (action === 'maximize' && result?.maximized !== undefined) {
      setIsMaximized(result.maximized);
    }
  }, []);

  return (
    <div
      className="fixed top-1 left-2 z-[1000] flex items-center gap-0.5 p-0"
      style={{ WebkitAppRegion: 'no-drag' as any }}
      dir="ltr"
    >
      <button
        type="button"
        onClick={() => controlWindow('close')}
        className="flex h-7 w-8 items-center justify-center rounded-md bg-transparent text-slate-600 transition-colors hover:text-red-600"
        title="Close"
        aria-label="Close"
      >
        <X size={14} />
      </button>
      <button
        type="button"
        onClick={() => controlWindow('maximize')}
        className="flex h-7 w-8 items-center justify-center rounded-md bg-transparent text-slate-600 transition-colors hover:text-emerald-600"
        title={isMaximized ? 'Restore' : 'Maximize'}
        aria-label={isMaximized ? 'Restore' : 'Maximize'}
      >
        <Square size={12} />
      </button>
      <button
        type="button"
        onClick={() => controlWindow('minimize')}
        className="flex h-7 w-8 items-center justify-center rounded-md bg-transparent text-slate-600 transition-colors hover:text-blue-600"
        title="Minimize"
        aria-label="Minimize"
      >
        <Minus size={14} />
      </button>
    </div>
  );
};

export default WindowControls;