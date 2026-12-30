import type { User } from '../../types';

let activePermissions = { canExport: true, canPrint: true };
let originalPrint: (() => void) | null = null;
let originalSaveFilePicker: ((options?: any) => Promise<any>) | null = null;
let downloadGuardInstalled = false;

export const canUserExport = () => activePermissions.canExport;
export const canUserPrint = () => activePermissions.canPrint;

export const setUserActionPermissions = (user: User | null) => {
  activePermissions = {
    canExport: user?.canExport !== false,
    canPrint: user?.canPrint !== false,
  };

  if (typeof window === 'undefined') return;

  if (!originalPrint) originalPrint = window.print.bind(window);
  window.print = activePermissions.canPrint
    ? () => {
        const preview = window.electronAPI?.printPreview;
        if (!preview) {
          originalPrint?.();
          return;
        }

        void preview().then(result => {
          if (!result.success) {
            console.error('Failed to open print preview:', result.error || 'Unknown error');
          }
        }).catch(error => {
          console.error('Failed to open print preview:', error);
        });
      }
    : () => {};

  const browserWindow = window as any;
  if (!originalSaveFilePicker && typeof browserWindow.showSaveFilePicker === 'function') {
    originalSaveFilePicker = browserWindow.showSaveFilePicker.bind(window);
  }
  if (originalSaveFilePicker) {
    browserWindow.showSaveFilePicker = activePermissions.canExport
      ? originalSaveFilePicker
      : async () => { throw new Error('Export is disabled for this account'); };
  }

  if (!downloadGuardInstalled) {
    document.addEventListener('click', event => {
      if (activePermissions.canExport) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const downloadLink = target.closest('a[download]');
      if (!downloadLink) return;

      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    downloadGuardInstalled = true;
  }
};