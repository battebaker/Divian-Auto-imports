import jsQR from 'jsqr';

export interface DecodedQrResult {
  rawPayload: string;
  extractedCode: string;
  previewDataUrl: string;
}

/**
 * Extracts a document or order code (e.g. INV-DAI-2026-1042, RCT-DAI-2026-1042, DAI-2026-1042)
 * from a scanned QR payload URL, JSON string, or raw identifier.
 */
export function extractVerificationNumberFromQrPayload(rawPayload: string): string {
  const trimmed = rawPayload.trim();
  if (!trimmed) return '';

  // 1. Check URL query/hash params like ?verify=INV-... or ?track=DAI-...
  const paramMatch = trimmed.match(/[?&#](?:verify|doc|invoice|receipt|track)=([^&#\s]+)/i);
  if (paramMatch?.[1]) {
    try {
      return decodeURIComponent(paramMatch[1]).trim().toUpperCase();
    } catch {
      return paramMatch[1].trim().toUpperCase();
    }
  }

  // 2. Check structured JSON QR payloads if any external tool scanned JSON
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const candidate =
        parsed.docNumber || parsed.invoiceNumber || parsed.receiptNumber || parsed.orderNumber;
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim().toUpperCase();
      }
    } catch {
      // Ignore invalid JSON and continue pattern extraction
    }
  }

  // 3. Look for Divian invoice/receipt/order tokens inside any freeform string or URL path
  const tokenMatch = trimmed.match(/\b((?:INV|RCT|DAI)-[A-Z0-9-]+)\b/i);
  if (tokenMatch?.[1]) {
    return tokenMatch[1].trim().toUpperCase();
  }

  // 4. Fallback: if payload itself is a URL path ending in an ID, grab the last non-empty segment
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsedUrl = new URL(trimmed);
      const lastSeg = parsedUrl.pathname.split('/').filter(Boolean).pop();
      if (lastSeg && /^[a-zA-Z0-9_-]{4,}$/.test(lastSeg)) {
        return lastSeg.toUpperCase();
      }
    } catch {
      // Fallback below
    }
  }

  return trimmed.slice(0, 120).toUpperCase();
}

function tryDecodeCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): string | null {
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return code?.data?.trim() || null;
}

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to read the selected image file.'));
    img.src = src;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Decodes a QR code from an uploaded photo, screenshot, or scanned receipt picture.
 * Attempts multiple downscaled resolutions and region crops to handle both full-page PDFs
 * and close-up smartphone camera captures.
 */
export async function decodeQrFromImageFile(file: File): Promise<DecodedQrResult | null> {
  const previewDataUrl = await fileToDataUrl(file);
  const img = await loadImageFromUrl(previewDataUrl);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (!srcWidth || !srcHeight) return null;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) return null;

  // Pass 1: Try full image across 3 target max-dimensions (high res down to 640px)
  const targetMaxSizes = [Math.min(1800, Math.max(srcWidth, srcHeight)), 1100, 640];
  for (const maxDim of targetMaxSizes) {
    const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
    const w = Math.max(32, Math.round(srcWidth * scale));
    const h = Math.max(32, Math.round(srcHeight * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const decoded = tryDecodeCanvas(canvas, ctx);
    if (decoded) {
      return {
        rawPayload: decoded,
        extractedCode: extractVerificationNumberFromQrPayload(decoded),
        previewDataUrl,
      };
    }
  }

  // Pass 2: Try 4 quadrants + bottom-left region (common placement of QR seals on invoices/receipts)
  const regions: Array<[number, number, number, number]> = [
    [0, 0.4, 0.6, 0.6], // Bottom-left invoice QR seal
    [0.4, 0.4, 0.6, 0.6], // Bottom-right
    [0, 0, 0.6, 0.6], // Top-left
    [0.4, 0, 0.6, 0.6], // Top-right
    [0.15, 0.15, 0.7, 0.7], // Center crop
  ];

  for (const [rx, ry, rw, rh] of regions) {
    const sx = Math.floor(srcWidth * rx);
    const sy = Math.floor(srcHeight * ry);
    const sw = Math.max(40, Math.floor(srcWidth * rw));
    const sh = Math.max(40, Math.floor(srcHeight * rh));
    const targetScale = Math.min(1, 900 / Math.max(sw, sh));
    const dw = Math.max(32, Math.round(sw * targetScale));
    const dh = Math.max(32, Math.round(sh * targetScale));

    canvas.width = dw;
    canvas.height = dh;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

    const decoded = tryDecodeCanvas(canvas, ctx);
    if (decoded) {
      return {
        rawPayload: decoded,
        extractedCode: extractVerificationNumberFromQrPayload(decoded),
        previewDataUrl,
      };
    }
  }

  return null;
}

/**
 * Decodes a QR code directly from a live HTMLVideoElement frame.
 */
export function decodeQrFromVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): {rawPayload: string; extractedCode: string} | null {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return null;
  }

  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth * scale);
  const h = Math.round(video.videoHeight * scale);

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, w, h);
  const decoded = tryDecodeCanvas(canvas, ctx);
  if (!decoded) return null;

  return {
    rawPayload: decoded,
    extractedCode: extractVerificationNumberFromQrPayload(decoded),
  };
}
