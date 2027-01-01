
import { html2canvasWithFix } from './canvasUtils';
import { getPrintPageDimensions, PrintPageOptions } from './printPagination';
import { canUserExport, canUserPrint } from '../src/utils/actionPermissionService';
import type { Quotation } from '../types';

interface PdfElementOptions {
  pageOptions?: PrintPageOptions;
  includeFooter?: boolean;
}

export const createQuotationPdfFileName = (
  quotation: Pick<Quotation, 'clientName' | 'quotationNumber' | 'invoiceNumber'>,
  isAr: boolean,
  forceQuotation = false
) => {
  const isInvoice = Boolean(quotation.invoiceNumber) && !forceQuotation;
  const documentName = isInvoice
    ? (isAr ? 'فاتورة' : 'Invoice')
    : (isAr ? 'عرض سعر' : 'Quotation');
  const documentNumber = isInvoice ? quotation.invoiceNumber : quotation.quotationNumber;
  const safePart = (value?: string) => (value || '')
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  const parts = [documentName, safePart(quotation.clientName), safePart(documentNumber)].filter(Boolean);

  return `${parts.join('_') || documentName}.pdf`;
};

const waitForImages = async (element: HTMLElement, timeoutMs = 2500) => {
  const images = Array.from(element.querySelectorAll('img'));
  await Promise.all(images.map(async image => {
    const loadingAttribute = image.getAttribute('loading');
    image.loading = 'eager';
    try {
      if (!image.complete) {
        await new Promise<void>(resolve => {
          const finish = () => {
            window.clearTimeout(timeout);
            image.removeEventListener('load', finish);
            image.removeEventListener('error', finish);
            resolve();
          };
          const timeout = window.setTimeout(finish, timeoutMs);
          image.addEventListener('load', finish, { once: true });
          image.addEventListener('error', finish, { once: true });
        });
      }
      if (image.complete && image.naturalWidth > 0) {
        await image.decode().catch(() => undefined);
      }
    } finally {
      if (loadingAttribute === null) image.removeAttribute('loading');
      else image.setAttribute('loading', loadingAttribute);
    }
  }));
};

const getExpandedCaptureHeight = (element: HTMLElement) => {
  const scrollableElements = [element, ...Array.from(element.querySelectorAll<HTMLElement>('*'))];
  return Math.ceil(scrollableElements.reduce((height, child) => {
    const style = window.getComputedStyle(child);
    const canScroll = /(auto|scroll)/.test(`${style.overflowY} ${style.overflowX}`);
    return height + (canScroll ? Math.max(0, child.scrollHeight - child.clientHeight) : 0);
  }, Math.max(element.offsetHeight, element.scrollHeight)));
};

export const pdfService = {
  /**
   * Generates a PDF from an HTML element.
   * This is the most reliable way to support Arabic text in PDFs.
   */
  async generateFromElement(
    element: HTMLElement,
    fileName: string,
    returnOnly: boolean = false,
    username?: string,
    allowPrintOnly = false,
    options: PdfElementOptions = {}
  ): Promise<Blob> {
    if (!allowPrintOnly && !canUserExport()) throw new Error('Export is disabled for this account');

    await Promise.all([document.fonts.ready, waitForImages(element)]);

    const pageDimensions = options.pageOptions
      ? getPrintPageDimensions(options.pageOptions.paperSize, options.pageOptions.orientation)
      : null;
    const isLandscape = options.pageOptions
      ? options.pageOptions.orientation === 'landscape'
      : element.dataset.pdfOrientation === 'landscape';
    const allPdfPages = Array.from(element.querySelectorAll('.pdf-page, .a4-page'));
    const topLevelPages = allPdfPages.filter(page => {
      let parent = page.parentElement;
      while (parent && parent !== element) {
        if (parent.classList.contains('pdf-page') || parent.classList.contains('a4-page')) return false;
        parent = parent.parentElement;
      }
      
      // Check if it has content (User Request: Only pages with content)
      const hasText = (page as HTMLElement).innerText.trim().length > 0;
      const hasImages = page.querySelectorAll('img, canvas, svg').length > 0;
      return hasText || hasImages;
    });

    const [{ jsPDF }] = await Promise.all([
      import('jspdf'),
      import('html2canvas')
    ]);
    const pdf = new jsPDF({
      orientation: pageDimensions
        ? (pageDimensions.width > pageDimensions.height ? 'l' : 'p')
        : (isLandscape ? 'l' : 'p'),
      unit: 'mm',
      format: pageDimensions ? [pageDimensions.width, pageDimensions.height] : 'a4',
      compress: true
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    const processElement = async (el: HTMLElement, isFirst: boolean) => {
      const preservesPageLayout = el.matches('.a4-page, .pdf-page');
      const originalStyle = el.getAttribute('style');
      if (options.pageOptions && pageDimensions && !preservesPageLayout) {
        const { top, right, bottom, left } = options.pageOptions.margins;
        Object.assign(el.style, {
          width: `${pageDimensions.width}mm`,
          minHeight: `${pageDimensions.height}mm`,
          boxSizing: 'border-box',
          padding: `${top}mm ${right}mm ${bottom}mm ${left}mm`,
          margin: '0',
          backgroundColor: '#ffffff',
          boxShadow: 'none'
        });
      }

      if (!el.isConnected || el.offsetWidth === 0 || el.offsetHeight === 0) {
        if (originalStyle === null) el.removeAttribute('style');
        else el.setAttribute('style', originalStyle);
        throw new Error(`The PDF page has no measurable dimensions (${el.className}: ${el.offsetWidth}x${el.offsetHeight})`);
      }

      // Performance optimization: Reduce scale for very large elements to save memory
      const captureHeight = getExpandedCaptureHeight(el);
      const area = el.offsetWidth * captureHeight;
      const scale = area > 5000000 ? 1 : area > 2000000 ? 1.5 : 2;
      
      // Use a data attribute to find the element in the clone
      const pdfId = `pdf-export-${Math.random().toString(36).substr(2, 9)}`;
      el.setAttribute('data-pdf-id', pdfId);

      let canvas: HTMLCanvasElement;
      try {
        canvas = await html2canvasWithFix(el, {
          scale: scale,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          width: el.offsetWidth,
          height: captureHeight,
          windowWidth: el.offsetWidth,
          windowHeight: el.offsetHeight,
          imageTimeout: 3000,
          onclone: (clonedDoc) => {
            const clonedEl = clonedDoc.querySelector(`[data-pdf-id="${pdfId}"]`) as HTMLElement | null;
            if (!clonedEl) throw new Error('The PDF page could not be found in the capture document');

            clonedDoc.body.style.margin = '0';
            clonedDoc.body.style.padding = '0';
            clonedDoc.documentElement.style.margin = '0';
            clonedDoc.documentElement.style.padding = '0';
            clonedDoc.querySelectorAll('.no-print').forEach((child: HTMLElement) => {
              child.style.setProperty('display', 'none', 'important');
            });
            clonedDoc.querySelectorAll('.only-print').forEach((child: HTMLElement) => {
              child.style.setProperty('display', 'inline', 'important');
              child.style.setProperty('visibility', 'visible', 'important');
            });

            clonedEl.style.margin = '0';
            clonedEl.style.position = 'absolute';
            clonedEl.style.top = '0';
            clonedEl.style.left = '0';
            clonedEl.style.overflow = 'visible';
            clonedEl.style.boxShadow = 'none';
            if (!preservesPageLayout) {
              clonedEl.style.padding = '0';
              clonedEl.style.width = `${el.offsetWidth}px`;
              clonedEl.style.height = `${captureHeight}px`;
              clonedEl.style.minHeight = '0';
              clonedEl.style.maxHeight = 'none';
              clonedEl.style.display = 'block';
              clonedEl.style.backgroundColor = '#ffffff';
            }
            clonedEl.style.visibility = 'visible';
            if (options.pageOptions && pageDimensions && !preservesPageLayout) {
              clonedEl.style.removeProperty('height');
              const { top, right, bottom, left } = options.pageOptions.margins;
              clonedEl.style.setProperty('width', `${pageDimensions.width}mm`, 'important');
              clonedEl.style.setProperty('min-height', `${pageDimensions.height}mm`, 'important');
              clonedEl.style.setProperty('box-sizing', 'border-box', 'important');
              clonedEl.style.setProperty('padding', `${top}mm ${right}mm ${bottom}mm ${left}mm`, 'important');
              clonedEl.style.setProperty('margin', '0', 'important');
              clonedEl.style.setProperty('box-shadow', 'none', 'important');
            }
            const deliveryPages: HTMLElement[] = [
              ...(clonedEl.matches('.delivery-note-paper') ? [clonedEl] : []),
              ...Array.from(clonedEl.querySelectorAll('.delivery-note-paper') as NodeListOf<HTMLElement>)
            ];
            deliveryPages.forEach(page => {
              page.style.setProperty('width', `${pageDimensions?.width ?? 210}mm`, 'important');
              page.style.setProperty('min-height', `${pageDimensions?.height ?? 297}mm`, 'important');
              page.style.setProperty('max-width', 'none', 'important');
              page.style.setProperty('overflow', 'visible', 'important');
              page.style.setProperty('border-radius', '0', 'important');
              page.style.setProperty('box-shadow', 'none', 'important');
              if (options.pageOptions) {
                const { top, right, bottom, left } = options.pageOptions.margins;
                page.style.setProperty('padding', `${top}mm ${right}mm ${bottom}mm ${left}mm`, 'important');
              }
            });

            clonedEl.querySelectorAll<HTMLElement>('[data-pdf-only="true"]').forEach(child => {
              child.style.setProperty('display', 'block', 'important');
              child.style.visibility = 'visible';
            });

            const pdfStyles = clonedDoc.createElement('style');
            pdfStyles.textContent = `
              [data-pdf-id="${pdfId}"] .label-box,
              [data-pdf-id="${pdfId}"] .label-tag {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                box-sizing: border-box;
                min-height: 1.4em;
                line-height: 1.4 !important;
              }
              [data-pdf-id="${pdfId}"] .value-text,
              [data-pdf-id="${pdfId}"] .value-box {
                min-width: 0;
                line-height: 1.4 !important;
                overflow-wrap: anywhere;
              }
              [data-pdf-id="${pdfId}"] .quotation-elegant-template .table-header {
                padding: 5px 6px !important;
                line-height: 1.2 !important;
                vertical-align: middle !important;
              }
              [data-pdf-id="${pdfId}"] .quotation-elegant-template .table-cell {
                padding: 4px 6px !important;
                line-height: 1.25 !important;
                vertical-align: top !important;
              }
              [data-pdf-id="${pdfId}"] .quotation-creative-template .table-header,
              [data-pdf-id="${pdfId}"] .quotation-zanoun-template th {
                padding: 8px 4px !important;
                line-height: 1.4 !important;
                vertical-align: middle !important;
              }
              [data-pdf-id="${pdfId}"] .quotation-creative-template .table-cell,
              [data-pdf-id="${pdfId}"] .quotation-zanoun-template td {
                padding: 8px 4px !important;
                line-height: 1.4 !important;
                vertical-align: top !important;
              }
              [data-pdf-id="${pdfId}"] [class*="overflow-y-auto"],
              [data-pdf-id="${pdfId}"] [class*="overflow-y-scroll"],
              [data-pdf-id="${pdfId}"] [class*="overflow-auto"],
              [data-pdf-id="${pdfId}"] [class*="overflow-scroll"] {
                height: auto !important;
                max-height: none !important;
                overflow: visible !important;
              }
              [data-pdf-id="${pdfId}"] table tr {
                height: auto !important;
                min-height: 0 !important;
              }
              [data-pdf-id="${pdfId}"] .truncate {
                overflow: visible !important;
                text-overflow: clip !important;
                white-space: normal !important;
              }
              [data-pdf-id="${pdfId}"] [class*="line-clamp-"] {
                display: block !important;
                -webkit-box-orient: initial !important;
                -webkit-line-clamp: unset !important;
              }
              [data-pdf-id="${pdfId}"] button,
              [data-pdf-id="${pdfId}"] .no-print {
                display: none !important;
              }
            `;
            clonedDoc.head.appendChild(pdfStyles);

            let parent = clonedEl.parentElement;
            while (parent && parent !== clonedDoc.body) {
              parent.style.margin = '0';
              parent.style.padding = '0';
              parent.style.overflow = 'visible';
              parent.style.position = 'static';
              parent.style.transform = 'none';
              parent.style.display = 'block';
              parent.style.visibility = 'visible';
              parent.style.backgroundColor = 'transparent';
              if (options.pageOptions && pageDimensions) {
                parent.style.width = `${pageDimensions.width}mm`;
                parent.style.maxWidth = 'none';
              }
              parent = parent.parentElement;
            }
          }
        });
      } finally {
        el.removeAttribute('data-pdf-id');
        if (originalStyle === null) el.removeAttribute('style');
        else el.setAttribute('style', originalStyle);
      }

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const canvasWidth = canvas.width;
      const canvasHeight = canvas.height;
      
      // Calculate dimensions to fit within PDF width while maintaining aspect ratio
      // 1px = 0.264583mm at 96 DPI
      const pxToMm = 0.264583;
      const capturedWidthMm = (canvasWidth / scale) * pxToMm;
      const capturedHeightMm = (canvasHeight / scale) * pxToMm;

      if (pageDimensions) {
        if (!isFirst) {
          pdf.addPage(
            [pageDimensions.width, pageDimensions.height],
            pageDimensions.width > pageDimensions.height ? 'l' : 'p'
          );
        }
        const pageScale = Math.min(
          pageDimensions.width / capturedWidthMm,
          pageDimensions.height / capturedHeightMm
        );
        const imageWidth = capturedWidthMm * pageScale;
        const imageHeight = capturedHeightMm * pageScale;
        const xOffset = (pageDimensions.width - imageWidth) / 2;
        pdf.addImage(imgData, 'JPEG', xOffset, 0, imageWidth, imageHeight, undefined, 'FAST');
        return;
      }
      
      const margin = 5; // 5mm margin
      const availableWidth = pdfWidth - (margin * 2);
      const availableHeight = pdfHeight - (margin * 2);
      
      const scaleFactor = Math.min(1, availableWidth / capturedWidthMm);
      const finalWidth = capturedWidthMm * scaleFactor;
      const finalHeight = capturedHeightMm * scaleFactor;
      
      const xOffset = margin + (availableWidth - finalWidth) / 2;
      const yOffset = margin;

      let heightLeft = finalHeight;
      let position = yOffset;

      if (!isFirst) {
        pdf.addPage();
      }

      pdf.addImage(imgData, 'JPEG', xOffset, position, finalWidth, finalHeight, undefined, 'FAST');
      
      // Always include export timestamp; include username when available
      if (options.includeFooter !== false) {
        pdf.setFontSize(8);
        pdf.setTextColor(150, 150, 150);
        const nowStr = new Date().toLocaleString();
        if (username) {
          pdf.text(`Generated by: ${username} | ${nowStr}`, margin, pdfHeight - 2);
        } else {
          pdf.text(`Exported: ${nowStr}`, margin, pdfHeight - 2);
        }
      }

      heightLeft -= availableHeight;
      let pageIndex = 1;

      while (heightLeft > 0) {
        pdf.addPage();
        const currentPosition = yOffset - (pageIndex * availableHeight);
        pdf.addImage(imgData, 'JPEG', xOffset, currentPosition, finalWidth, finalHeight, undefined, 'FAST');
        
        // Always include export timestamp on each page; include username when available
        if (options.includeFooter !== false) {
          pdf.setFontSize(8);
          pdf.setTextColor(150, 150, 150);
          const nowStr2 = new Date().toLocaleString();
          if (username) {
            pdf.text(`Generated by: ${username} | ${nowStr2}`, margin, pdfHeight - 2);
          } else {
            pdf.text(`Exported: ${nowStr2}`, margin, pdfHeight - 2);
          }
        }

        pageIndex++;
        heightLeft -= availableHeight;
      }
    };

    if (topLevelPages.length > 0) {
      for (let i = 0; i < topLevelPages.length; i++) {
        await processElement(topLevelPages[i] as HTMLElement, i === 0);
      }
    } else {
      await processElement(element, true);
    }
    
    if (fileName && !returnOnly) {
      pdf.save(fileName);
    }

    const outBlob = pdf.output('blob');
    try {
      if (typeof window !== 'undefined') {
        (window as any).__lastPdfBlob = outBlob;
      }
    } catch (err) {
      // ignore when running in non-browser environments
    }

    return outBlob;
  },

  async openPrintPreview(
    element: HTMLElement,
    title: string,
    username?: string,
    previewWindow?: Window
  ): Promise<void> {
    if (!canUserPrint()) throw new Error('Printing is disabled for this account');

    const targetWindow = previewWindow || window.open('about:blank', '_blank');
    if (!targetWindow) throw new Error('The print preview window was blocked by the browser');

    try {
      const pdf = await this.generateFromElement(element, title, true, username, true);
      const pdfUrl = URL.createObjectURL(pdf);
      targetWindow.addEventListener('pagehide', () => URL.revokeObjectURL(pdfUrl), { once: true });
      targetWindow.location.replace(pdfUrl);
    } catch (error) {
      targetWindow.close();
      throw error;
    }
  }
};
