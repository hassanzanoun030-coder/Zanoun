
import React, { useState, useEffect, FC } from 'react';
import { useApp } from '../AppContext';
import { PrintView } from './PrintViews';
import printJS from 'print-js';
import { canUserPrint } from '../src/utils/actionPermissionService';

export const HiddenPrinter: FC = () => {
  const { printRequest, isAr, settings } = useApp();
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    if (printRequest && canUserPrint()) {
      setShouldRender(true);
      // Wait for render, then print
      const timer = setTimeout(() => {
        const printContent = document.getElementById('direct-print-container');
        if (!printContent) return;

        if (window.electronAPI?.printPreview) {
          const printType = settings.printType || 'A4';
          const orientation = settings.printOrientation || 'portrait';
          const pageSize = printType === 'A4' ? 'A4' : printType === 'Thermal' ? '80mm auto' : `${settings.customPrintWidth || 210}mm ${settings.customPrintHeight || 297}mm`;
          const printStyle = document.createElement('style');
          printStyle.dataset.directPrint = 'true';
          printStyle.textContent = `
            @page { size: ${pageSize} ${orientation}; margin: 0; }
            body.direct-print-mode * { visibility: hidden !important; }
            body.direct-print-mode .direct-print-wrapper,
            body.direct-print-mode #direct-print-container,
            body.direct-print-mode #direct-print-container * { visibility: visible !important; }
            body.direct-print-mode .direct-print-wrapper {
              position: static !important;
              inset: auto !important;
              opacity: 1 !important;
              pointer-events: auto !important;
            }
            body.direct-print-mode #direct-print-container {
              position: fixed !important;
              inset: 0 auto auto 0 !important;
              width: 100% !important;
              opacity: 1 !important;
            }
          `;
          document.head.appendChild(printStyle);
          document.body.classList.add('direct-print-mode');

          void window.electronAPI.printPreview().then(result => {
            if (!result.success) {
              console.error('Failed to open print preview:', result.error || 'Unknown error');
            }
          }).catch(error => {
            console.error('Failed to open print preview:', error);
          }).finally(() => {
            document.body.classList.remove('direct-print-mode');
            printStyle.remove();
            setShouldRender(false);
          });
          return;
        }

        // Create a new window for printing to ensure print preview works correctly
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
          // Fallback to printJS if popup is blocked
          printJS({
            printable: 'direct-print-container',
            type: 'html',
            targetStyles: ['*'],
            style: `
              @media print {
                body { margin: 0; padding: 0; }
                #direct-print-container { display: block !important; width: 100% !important; }
              }
            `
          });
          setShouldRender(false);
          return;
        }

        // Get all styles from the current document
        const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
          .map(style => style.outerHTML)
          .join('\n');

        const printType = settings.printType || 'A4';
        const orientation = settings.printOrientation || 'portrait';
        const pageSize = printType === 'A4' ? 'A4' : printType === 'Thermal' ? '80mm auto' : `${settings.customPrintWidth || 210}mm ${settings.customPrintHeight || 297}mm`;

        printWindow.document.write(`
          <html dir="${isAr ? 'rtl' : 'ltr'}">
            <head>
              <title>${printRequest.title}</title>
              ${styles}
              <style>
                @page {
                  size: ${pageSize} ${orientation};
                  margin: 0;
                }
                body {
                  margin: 0;
                  padding: 0;
                  background: white !important;
                }
                #print-wrapper {
                  width: 100%;
                  height: auto;
                }
                @media print {
                  body { margin: 0; padding: 0; }
                  #print-wrapper { width: 100% !important; }
                }
              </style>
            </head>
            <body>
              <div id="print-wrapper">
                ${printContent.innerHTML}
              </div>
              <script>
                // Wait for images and styles to load
                window.onload = () => {
                  setTimeout(() => {
                    window.print();
                    // Close the window after printing starts
                    // Note: some browsers might close it immediately, others wait for the dialog
                    window.onafterprint = () => window.close();
                    // Fallback for browsers that don't support onafterprint or if user cancels
                    setTimeout(() => {
                      if (!window.closed) {
                        // We don't close automatically here to allow user to see the preview
                      }
                    }, 1000);
                  }, 500);
                };
              </script>
            </body>
          </html>
        `);
        printWindow.document.close();
        setShouldRender(false);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [printRequest, isAr, settings]);

  if (!shouldRender || !printRequest) return null;

  return (
    <div className="direct-print-wrapper fixed top-[-9999px] left-[-9999px] opacity-0 pointer-events-none">
      <div id="direct-print-container">
        <PrintView type={printRequest.type} data={printRequest.data} isAr={isAr} forceQuotation={printRequest.forceQuotation} />
      </div>
    </div>
  );
};
