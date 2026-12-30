import type { Worker } from 'tesseract.js';

export interface CatalogOcrProgress {
  status: string;
  progress: number;
}

let workerPromise: Promise<Worker> | null = null;
let progressListener: ((progress: CatalogOcrProgress) => void) | null = null;
let databasePromise: Promise<IDBDatabase> | null = null;

const openDatabase = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('catalog-image-ocr', 1);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains('recognized-text')) {
      request.result.createObjectStore('recognized-text', { keyPath: 'key' });
    }
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('Could not open the catalog OCR cache'));
});

const getDatabase = () => {
  if (!databasePromise) {
    databasePromise = openDatabase().catch(error => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
};

const getCachedText = async (key: string) => {
  const database = await getDatabase();
  return new Promise<string | undefined>((resolve, reject) => {
    const transaction = database.transaction('recognized-text', 'readonly');
    const request = transaction.objectStore('recognized-text').get(key);
    request.onsuccess = () => resolve(request.result?.text);
    request.onerror = () => reject(request.error || new Error('Could not read the catalog OCR cache'));
  });
};

const cacheText = async (key: string, text: string) => {
  const database = await getDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('recognized-text', 'readwrite');
    transaction.objectStore('recognized-text').put({ key, text });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save the catalog OCR cache'));
    transaction.onabort = () => reject(transaction.error || new Error('Catalog OCR cache transaction was aborted'));
  });
};

const getWorker = () => {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker, OEM }) => createWorker(
      'ara+eng',
      OEM.LSTM_ONLY,
      {
        cacheMethod: 'write',
        langPath: 'https://tessdata.projectnaptha.com/4.0.0',
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',
        logger: ({ status, progress }) => progressListener?.({ status, progress }),
        errorHandler: error => console.error('Catalog OCR worker error:', error),
      }
    )).catch(error => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
};

export const setCatalogOcrProgressListener = (
  listener: ((progress: CatalogOcrProgress) => void) | null
) => {
  progressListener = listener;
};

export const recognizeCatalogImageText = async (image: string, cacheKey: string) => {
  const cachedText = await getCachedText(cacheKey);
  if (cachedText !== undefined) return cachedText;

  const worker = await getWorker();
  const { data } = await worker.recognize(image);
  await cacheText(cacheKey, data.text);
  return data.text;
};

export const normalizeCatalogSearchText = (value: string) => value
  .normalize('NFKC')
  .toLocaleLowerCase()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/[ؤ]/g, 'و')
  .replace(/[ئىي]/g, 'ي')
  .replace(/[ة]/g, 'ه')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

const editDistanceAtMost = (left: string, right: string, limit: number) => {
  if (Math.abs(left.length - right.length) > limit) return false;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      const distance = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + Number(left[row - 1] !== right[column - 1])
      );
      current[column] = distance;
    }
    previous = current;
  }
  return previous[right.length] <= limit;
};

export const catalogImageTextMatches = (text: string, query: string) => {
  const normalizedText = normalizeCatalogSearchText(text);
  const normalizedQuery = normalizeCatalogSearchText(query);
  if (!normalizedQuery) return true;
  if (normalizedText.includes(normalizedQuery)) return true;

  const queryWords = normalizedQuery.split(/\s+/).filter(Boolean);
  const textWords = normalizedText.split(/\s+/).filter(Boolean);
  return queryWords.length > 0 && queryWords.every(queryWord =>
    textWords.some(textWord => {
      if (textWord === queryWord || textWord.includes(queryWord)) return true;
      if (queryWord.length < 4) return false;
      const maxDistance = queryWord.length >= 8 ? 2 : 1;
      return editDistanceAtMost(queryWord, textWord, maxDistance);
    })
  );
};
