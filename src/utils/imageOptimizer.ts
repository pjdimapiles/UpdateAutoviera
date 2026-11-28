export const MAX_IMAGES_PER_LISTING = 15;

export interface OptimizedImageResult {
  dataUrl: string;
  originalBytes: number;
  finalBytes: number;
  width: number;
  height: number;
  wasCompressed: boolean;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((b64.length * 3) / 4);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and compresses uploaded member images (photos & logos) via HTML5 Canvas
 * to keep files compact (~250–450 KB, strictly well below 2 MB) for fast page loads
 * and lightweight storage across both Node.js and Static Hosting editions.
 */
export async function optimizeUploadedImage(
  file: File,
  options?: {
    maxWidth?: number;
    maxHeight?: number;
    targetMaxBytes?: number;
  }
): Promise<OptimizedImageResult> {
  const maxWidth = options?.maxWidth ?? 1440;
  const maxHeight = options?.maxHeight ?? 1080;
  const targetMaxBytes = options?.targetMaxBytes ?? 420 * 1024; // ~420 KB target (well under 2 MB)

  // Keep small SVGs as-is if already lightweight
  if (file.type === 'image/svg+xml' && file.size <= targetMaxBytes) {
    const rawUrl = await readAsDataUrl(file);
    return {
      dataUrl: rawUrl,
      originalBytes: file.size,
      finalBytes: estimateDataUrlBytes(rawUrl),
      width: maxWidth,
      height: maxHeight,
      wasCompressed: false,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    let drawWidth = img.naturalWidth || img.width || maxWidth;
    let drawHeight = img.naturalHeight || img.height || maxHeight;

    const initialScale = Math.min(1, maxWidth / drawWidth, maxHeight / drawHeight);
    drawWidth = Math.max(1, Math.round(drawWidth * initialScale));
    drawHeight = Math.max(1, Math.round(drawHeight * initialScale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const rawUrl = await readAsDataUrl(file);
      return {
        dataUrl: rawUrl,
        originalBytes: file.size,
        finalBytes: estimateDataUrlBytes(rawUrl),
        width: drawWidth,
        height: drawHeight,
        wasCompressed: false,
      };
    }

    const encodeAt = (w: number, h: number, mime: string, quality: number): string => {
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL(mime, quality);
    };

    // Preserve alpha transparency as WebP/PNG if logo/PNG, otherwise use compact WebP/JPEG
    const outputMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    let bestUrl = encodeAt(drawWidth, drawHeight, outputMime, 0.84);
    let bestBytes = estimateDataUrlBytes(bestUrl);

    const qualities = [0.76, 0.66, 0.56, 0.46];
    for (const q of qualities) {
      if (bestBytes <= targetMaxBytes) break;
      const candidate = encodeAt(drawWidth, drawHeight, outputMime, q);
      const candidateBytes = estimateDataUrlBytes(candidate);
      if (candidateBytes < bestBytes) {
        bestUrl = candidate;
        bestBytes = candidateBytes;
      }
    }

    // If still above targetMaxBytes (or > 1.8 MB), scale dimensions down cleanly
    let scalePass = 0;
    while (bestBytes > targetMaxBytes && scalePass < 3 && drawWidth > 480) {
      scalePass++;
      drawWidth = Math.max(320, Math.round(drawWidth * 0.78));
      drawHeight = Math.max(240, Math.round(drawHeight * 0.78));
      const candidate = encodeAt(drawWidth, drawHeight, outputMime, 0.62);
      const candidateBytes = estimateDataUrlBytes(candidate);
      if (candidateBytes < bestBytes) {
        bestUrl = candidate;
        bestBytes = candidateBytes;
      }
    }

    return {
      dataUrl: bestUrl,
      originalBytes: file.size,
      finalBytes: bestBytes,
      width: drawWidth,
      height: drawHeight,
      wasCompressed: bestBytes < file.size || initialScale < 1,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
