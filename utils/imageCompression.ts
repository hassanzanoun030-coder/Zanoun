const readAsDataUrl = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid file')));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const LARGE_DATA_URL_LENGTH = 300 * 1024;

const isLargeImageDataUrl = (value: unknown): value is string =>
  typeof value === 'string' && value.length > LARGE_DATA_URL_LENGTH && /^data:image\/(jpeg|jpg|png|webp);/i.test(value);

export const collectImageDataUrls = (value: unknown, found: Set<string>): void => {
  if (typeof value === 'string' && /^data:image\//i.test(value)) {
    found.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectImageDataUrls(item, found);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) collectImageDataUrls(item, found);
  }
};

export const collectLargeImageDataUrls = (value: unknown, found: Set<string>): void => {
  if (isLargeImageDataUrl(value)) {
    found.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectLargeImageDataUrls(item, found);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) collectLargeImageDataUrls(item, found);
  }
};

export const replaceImageDataUrls = (value: unknown, replacements: Map<string, string>): boolean => {
  let changed = false;
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      if (typeof item === 'string' && replacements.has(item)) {
        value[index] = replacements.get(item);
        changed = true;
      } else if (replaceImageDataUrls(item, replacements)) changed = true;
    });
  } else if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const item = record[key];
      if (typeof item === 'string' && replacements.has(item)) {
        record[key] = replacements.get(item);
        changed = true;
      } else if (replaceImageDataUrls(item, replacements)) changed = true;
    }
  }
  return changed;
};

export const recompressDataUrl = async (dataUrl: string, maxSize = 1280, quality = 0.8): Promise<string> => {
  try {
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', quality);
    return compressed.length < dataUrl.length * 0.8 ? compressed : dataUrl;
  } catch {
    return dataUrl;
  }
};

interface CompressOptions {
  maxSize?: number;
  quality?: number;
}

// يصغّر الصورة ويحوّلها إلى JPEG/PNG مضغوط قبل تخزينها؛ الملفات غير الصور أو SVG/GIF تُرجع كما هي.
export const compressImageToDataUrl = async (file: File, options: CompressOptions = {}): Promise<string> => {
  const { maxSize = 1280, quality = 0.8 } = options;
  const original = await readAsDataUrl(file);
  if (!file.type.startsWith('image/') || /svg|gif/.test(file.type)) return original;

  try {
    const img = await loadImage(original);
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const keepPng = file.type === 'image/png' && file.size < 150 * 1024;
    if (scale === 1 && (keepPng || file.size < 120 * 1024)) return original;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return original;

    const asPng = file.type === 'image/png';
    if (!asPng) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL(asPng ? 'image/png' : 'image/jpeg', quality);
    return compressed.length < original.length ? compressed : original;
  } catch {
    return original;
  }
};
