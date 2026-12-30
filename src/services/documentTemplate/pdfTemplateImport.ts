import { DEFAULT_PAGE_DEFINITION, PageDefinition } from '../../types/documentTemplate';

const MAX_PDF_SIZE = 25 * 1024 * 1024;
const MAX_TEMPLATE_PAGES = 8;

const createPageId = (index: number) => `page-${index + 1}-${Date.now().toString(36)}`;

export const renderPdfFileToPages = async (file: File): Promise<PageDefinition[]> => {
  if (file.size === 0 || file.size > MAX_PDF_SIZE) {
    throw new Error('PDF_SIZE_LIMIT');
  }

  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await loadingTask.promise;
  try {
    if (document.numPages > MAX_TEMPLATE_PAGES) throw new Error('PDF_PAGE_LIMIT');

    const pages: PageDefinition[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const pdfPage = await document.getPage(pageNumber);
      const baseViewport = pdfPage.getViewport({ scale: 1 });
      const scale = Math.min(1.6, 1400 / baseViewport.width, 1800 / baseViewport.height);
      const viewport = pdfPage.getViewport({ scale });
      const canvas = window.document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('PDF_CANVAS_UNAVAILABLE');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await pdfPage.render({ canvas, canvasContext: context, viewport }).promise;

      const width = baseViewport.width * 25.4 / 72;
      const height = baseViewport.height * 25.4 / 72;
      pages.push({
        ...DEFAULT_PAGE_DEFINITION,
        id: createPageId(pageNumber - 1),
        width,
        height,
        orientation: width > height ? 'landscape' : 'portrait',
        background: canvas.toDataURL('image/jpeg', 0.88)
      });
      canvas.width = 0;
      canvas.height = 0;
      pdfPage.cleanup();
    }

    return pages;
  } finally {
    await loadingTask.destroy();
  }
};

export const isSupportedTemplateBackground = (value: unknown): value is string =>
  typeof value === 'string'
  && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(value);
