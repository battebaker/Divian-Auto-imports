import QRCode from 'qrcode';
import {VerifiableDocType} from '../types/catalog';

export function maskConsigneeName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Consignee TBD';
  return parts
    .slice(0, 3)
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(' ');
}

export async function computeDocumentVerificationHash(params: {
  docNumber: string;
  orderNumber: string;
  docType: VerifiableDocType;
  totalUsd: number;
  portName: string;
  issuedAt: string;
  paymentRef?: string;
}): Promise<string> {
  const canonical = [
    params.docNumber.trim().toUpperCase(),
    params.orderNumber.trim().toUpperCase(),
    params.docType,
    Number(params.totalUsd).toFixed(2),
    params.portName.trim(),
    params.issuedAt.trim(),
    (params.paymentRef || '').trim().toUpperCase(),
    'DIVIAN-AUTO-IMPORTS-YOKOHAMA-V1',
  ].join('|');

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(canonical);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic fallback hash if SubtleCrypto is unavailable
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${partA}${partB}`.repeat(4).slice(0, 64);
}

export function buildVerifyDocumentUrl(docNumber: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://divianauto.jp';
  return `${origin}/#/logistics?verify=${encodeURIComponent(docNumber.trim().toUpperCase())}`;
}

export async function generateVerificationQrSvg(docNumber: string): Promise<string> {
  const url = buildVerifyDocumentUrl(docNumber);
  try {
    return await QRCode.toString(url, {
      type: 'svg',
      width: 112,
      margin: 1,
      color: {
        dark: '#141619',
        light: '#FFFFFF',
      },
    });
  } catch {
    return '';
  }
}
