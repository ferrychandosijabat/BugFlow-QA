/**
 * Media processing utilities: image compression via HTML5 canvas,
 * media type detection, and base64 conversion for AI Vision analysis.
 */

export function detectMediaType(fileOrName: File | string): 'image' | 'video' {
  if (typeof fileOrName !== 'string') {
    if (fileOrName.type.startsWith('video/')) return 'video';
    if (fileOrName.type.startsWith('image/')) return 'image';
    return detectMediaType(fileOrName.name);
  }
  const lower = fileOrName.toLowerCase();
  if (/\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/.test(lower) || lower.startsWith('data:video/')) {
    return 'video';
  }
  return 'image';
}

export function isSupportedMediaFile(file: File): boolean {
  if (file.type.startsWith('image/') || file.type.startsWith('video/')) return true;
  return /\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i.test(file.name);
}

/**
 * Compresses images larger than 1920px or > 250KB to WebP (quality 0.82)
 * so pasted screenshots upload fast and stay within free-tier storage quotas.
 * Videos (.mp4, .webm, .mov) are returned untouched.
 */
export async function compressImageFile(file: File): Promise<File> {
  if (detectMediaType(file) !== 'image') return file;
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file;

  try {
    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = (err) => reject(err);
        el.src = bitmapUrl;
      });

      const maxDim = 1920;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

      if (!width || !height) return file;

      if (width <= maxDim && height <= maxDim && file.size < 250 * 1024) {
        return file;
      }

      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.drawImage(img, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.82)
      );

      if (!blob || blob.size >= file.size) {
        return file;
      }

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'screenshot';
      return new File([blob], `${baseName}.webp`, {
        type: 'image/webp',
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  } catch {
    return file;
  }
}

async function rasterizeSvgBlobToPng(blob: Blob): Promise<Blob> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = objectUrl;
    });

    const width = img.naturalWidth || 960;
    const height = img.naturalHeight || 580;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    return pngBlob ?? blob;
  } catch {
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Converts an image URL (data:, blob:, or http(s):) or File into base64 + mimeType
 * suitable for the Gemini Vision API route.
 */
export async function mediaUrlToBase64(
  source: string | File
): Promise<{ mimeType: string; data: string }> {
  let blob: Blob;
  if (typeof source === 'string') {
    const res = await fetch(source);
    if (!res.ok) {
      throw new Error('Gagal membaca file screenshot untuk analisis AI.');
    }
    blob = await res.blob();
  } else {
    blob = source;
  }

  if (blob.type === 'image/svg+xml') {
    blob = await rasterizeSvgBlobToPng(blob);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Format data tidak valid.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      const header = result.slice(0, commaIdx);
      const data = result.slice(commaIdx + 1);
      const mimeMatch = /^data:([^;]+);base64/i.exec(header);
      resolve({
        mimeType: mimeMatch?.[1] || blob.type || 'image/png',
        data,
      });
    };
    reader.onerror = () => reject(new Error('Gagal mengonversi gambar ke base64.'));
    reader.readAsDataURL(blob);
  });
}
