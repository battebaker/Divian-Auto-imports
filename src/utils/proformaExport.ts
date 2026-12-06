import {formatMoney} from '../data/inventory';
import {
  CurrencyCode,
  DestinationPort,
  ShippingMethod,
  SparePartItem,
  VehicleItem,
  VerifiableDocStatus,
  VerifiableDocType,
} from '../types/catalog';
import {getCachedPublicCompanySettings} from './adminApi';
import {ShippingQuoteBreakdown} from './shippingCalculator';
import {
  buildVerifyDocumentUrl,
  computeDocumentVerificationHash,
  generateVerificationQrSvg,
} from './verificationHash';

export const EXPORT_DESK_WHATSAPP_NUMBER = '81455001920';
export const EXPORT_DESK_EMAIL = 'battebaker1@gmail.com';

export function buildWhatsAppInquiryUrl(message: string, overrideNumber?: string): string {
  const raw = (overrideNumber || getCachedPublicCompanySettings()?.whatsappNumber || EXPORT_DESK_WHATSAPP_NUMBER).replace(/[^\d]/g, '');
  const liveWhatsapp = raw || EXPORT_DESK_WHATSAPP_NUMBER;
  return `https://wa.me/${liveWhatsapp}?text=${encodeURIComponent(message)}`;
}

export function buildGmailInquiryUrl(
  subject: string,
  body: string,
  overrideEmail?: string
): string {
  const liveEmail =
    (overrideEmail || getCachedPublicCompanySettings()?.contactEmail || EXPORT_DESK_EMAIL).trim() ||
    EXPORT_DESK_EMAIL;
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(liveEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildVehicleWhatsAppMessage(
  vehicle: VehicleItem,
  port: DestinationPort,
  quote: ShippingQuoteBreakdown,
  shippingMethod: ShippingMethod,
  currency: CurrencyCode
): string {
  return [
    `Hello Divian Auto Imports Yokohama Desk,`,
    `I am interested in your ${vehicle.year} ${vehicle.make} ${vehicle.model} (${vehicle.trim}).`,
    `Chassis: ${vehicle.chassisCode} | Lot #${vehicle.inspection.lotNumber} | Grade ${vehicle.inspection.overallGrade}`,
    `FOB Japan: ${formatMoney(vehicle.fobUsd, currency)}`,
    `Estimated CIF to ${port.city}, ${port.country} (${shippingMethod.toUpperCase()}): ${formatMoney(quote.totalLandedCifUsd, currency)}`,
    `Please confirm availability and send the full inspection pack.`,
  ].join('\n');
}

export function buildPartWhatsAppMessage(
  part: SparePartItem,
  qty: number,
  port: DestinationPort,
  currency: CurrencyCode
): string {
  return [
    `Hello Divian Auto Imports Osaka Parts Hub,`,
    `I would like to order ${qty}x ${part.brand} ${part.name} (OEM ${part.oemNumber}).`,
    `Unit Price: ${formatMoney(part.unitPriceUsd, currency)} | Hub: ${part.warehouse}`,
    `Destination: ${port.city}, ${port.country}`,
    `Please confirm stock readiness and DHL/container dispatch.`,
  ].join('\n');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PrintableDocumentParams {
  invoiceNumber: string;
  orderNumber?: string;
  docType?: VerifiableDocType;
  status?: VerifiableDocStatus;
  issuedDate: string;
  consigneeName: string;
  consigneeEmail?: string;
  consigneePhone?: string;
  consigneeAddress?: string;
  portLabel: string;
  shippingMethod: string;
  currency: CurrencyCode;
  rows: Array<{description: string; code: string; qty: number; unitUsd: number; totalUsd: number}>;
  freightUsd: number;
  feesUsd?: number;
  totalUsd: number;
  paymentMethod?: string;
  paymentRef?: string;
  verificationHash?: string;
  notes?: string;
}

interface RenderedDocPayload extends PrintableDocumentParams {
  docType: VerifiableDocType;
  status: VerifiableDocStatus;
  verificationHash: string;
  qrSvg: string;
  verifyUrl: string;
}

async function prepareVerifiablePayload(
  params: PrintableDocumentParams
): Promise<RenderedDocPayload> {
  const docType: VerifiableDocType = params.docType || 'Proforma Invoice';
  const orderNumber = params.orderNumber || params.invoiceNumber;
  const status: VerifiableDocStatus =
    params.status || (docType === 'Official Payment Receipt' ? 'Paid & Settled' : 'Issued');

  const verificationHash =
    params.verificationHash ||
    (await computeDocumentVerificationHash({
      docNumber: params.invoiceNumber,
      orderNumber,
      docType,
      totalUsd: params.totalUsd,
      portName: params.portLabel,
      issuedAt: params.issuedDate,
      paymentRef: params.paymentRef,
    }));

  const qrSvg = await generateVerificationQrSvg(params.invoiceNumber);
  const verifyUrl = buildVerifyDocumentUrl(params.invoiceNumber);

  return {
    ...params,
    docType,
    status,
    verificationHash,
    qrSvg,
    verifyUrl,
  };
}

function buildProformaDocumentHtml(params: RenderedDocPayload): string {
  const settings = getCachedPublicCompanySettings();
  const yardAddress =
    settings?.yardAddress || 'Daikoku Pier Export Yard, Tsurumi-ku, Yokohama 230-0054, Japan';
  const whatsappDisplay = settings?.whatsappNumber || EXPORT_DESK_WHATSAPP_NUMBER;
  const emailDisplay = settings?.contactEmail || EXPORT_DESK_EMAIL;
  const jumveaNumber = settings?.jumveaNumber || 'YK-40918';
  const bankName = settings?.bankName || 'MUFG Bank, Yokohama Branch';
  const swiftCode = settings?.swiftCode || 'BOTKJPJT';
  const accountName = settings?.accountName || 'Divian Auto Imports Co., Ltd.';

  const isReceipt = params.docType === 'Official Payment Receipt';
  const rowHtml = params.rows
    .map(
      (r) => `
      <tr>
        <td><strong>${escapeHtml(r.description)}</strong><br/><span class="muted">${escapeHtml(r.code)}</span></td>
        <td class="num">${r.qty}</td>
        <td class="num">${escapeHtml(formatMoney(r.unitUsd, params.currency))}</td>
        <td class="num">${escapeHtml(formatMoney(r.totalUsd, params.currency))}</td>
      </tr>
    `
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.docType)} ${escapeHtml(params.invoiceNumber)} — Divian Auto Imports</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #141619; margin: 0; padding: 32px; font-size: 13px; line-height: 1.5; position: relative; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #141619; padding-bottom: 18px; margin-bottom: 22px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
    .accent { color: #C83228; }
    .muted { color: #5A606A; font-size: 11px; }
    .meta { text-align: right; font-family: monospace; font-size: 12px; }
    .status-badge { display: inline-block; padding: 3px 8px; border-radius: 3px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-top: 6px; border: 1px solid ${isReceipt ? '#166534' : '#141619'}; color: ${isReceipt ? '#166534' : '#141619'}; background: ${isReceipt ? '#DCFCE7' : '#F7F7F5'}; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px; }
    .box { border: 1px solid #E4E4E0; padding: 14px; border-radius: 4px; background: #F7F7F5; }
    .box h3 { margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #5A606A; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #5A606A; border-bottom: 1px solid #141619; padding: 8px 6px; }
    td { padding: 10px 6px; border-bottom: 1px solid #E4E4E0; vertical-align: top; }
    .num { text-align: right; font-family: monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bottom-row { display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 24px; align-items: start; margin-top: 10px; }
    .verify-box { border: 1px solid #141619; border-radius: 4px; padding: 12px 14px; display: flex; gap: 14px; align-items: center; background: #FFFFFF; }
    .qr-wrap { width: 98px; height: 98px; flex-shrink: 0; border: 1px solid #E4E4E0; padding: 4px; background: #FFFFFF; display: flex; align-items: center; justify-content: center; }
    .qr-wrap svg { width: 100%; height: 100%; display: block; }
    .hash-code { font-family: monospace; font-size: 10px; word-break: break-all; color: #141619; background: #F7F7F5; padding: 5px 6px; border-radius: 3px; border: 1px solid #E4E4E0; margin-top: 5px; }
    .totals { border-top: 2px solid #141619; padding-top: 10px; }
    .totals-row { display: flex; justify-content: space-between; padding: 4px 0; }
    .grand { font-size: 16px; font-weight: 700; border-top: 1px solid #E4E4E0; margin-top: 6px; padding-top: 8px; }
    .paid-stamp { display: inline-block; margin-top: 8px; border: 2px solid #166534; color: #166534; padding: 4px 10px; font-family: monospace; font-weight: 700; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
    .footer { margin-top: 24px; border-top: 1px solid #E4E4E0; padding-top: 14px; font-size: 11px; color: #5A606A; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    @media print { body { padding: 16px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">DIVIAN <span class="accent">AUTO IMPORTS</span></div>
      <div class="muted">${escapeHtml(yardAddress)}</div>
      <div class="muted">WhatsApp: +${escapeHtml(whatsappDisplay)} · Email: ${escapeHtml(emailDisplay)} · JUMVEA #${escapeHtml(jumveaNumber)}</div>
    </div>
    <div class="meta">
      <div><strong>${escapeHtml(params.docType.toUpperCase())}</strong></div>
      <div>Doc No: <strong>${escapeHtml(params.invoiceNumber)}</strong></div>
      ${params.orderNumber ? `<div>Order Ref: ${escapeHtml(params.orderNumber)}</div>` : ''}
      <div>Issued: ${escapeHtml(params.issuedDate)}</div>
      <div>Currency: ${escapeHtml(params.currency)}</div>
      <div class="status-badge">${escapeHtml(params.status)}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <h3>Consignee / Buyer</h3>
      <div><strong>${escapeHtml(params.consigneeName)}</strong></div>
      ${params.consigneeEmail ? `<div class="muted">${escapeHtml(params.consigneeEmail)}</div>` : ''}
      ${params.consigneePhone ? `<div class="muted">${escapeHtml(params.consigneePhone)}</div>` : ''}
      ${params.consigneeAddress ? `<div class="muted">${escapeHtml(params.consigneeAddress)}</div>` : ''}
    </div>
    <div class="box">
      <h3>Shipping &amp; Export Routing</h3>
      <div><strong>Port of Loading:</strong> Yokohama / Kobe, Japan</div>
      <div><strong>Destination Port:</strong> ${escapeHtml(params.portLabel)}</div>
      <div><strong>Shipping Method:</strong> ${escapeHtml(params.shippingMethod)}</div>
      ${params.paymentRef ? `<div><strong>Settlement Ref:</strong> <span style="font-family:monospace;">${escapeHtml(params.paymentRef)}</span></div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Item / Specification</th>
        <th class="num">Qty</th>
        <th class="num">Unit</th>
        <th class="num">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${rowHtml}
    </tbody>
  </table>

  <div class="bottom-row">
    <div class="verify-box">
      <div class="qr-wrap">${params.qrSvg}</div>
      <div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;">
          Divian Ledger Verification Seal
        </div>
        <div class="muted">
          Scan QR or verify Doc No <strong>${escapeHtml(params.invoiceNumber)}</strong> on Track &amp; Ports → Verify Document.
        </div>
        <div class="hash-code">SHA-256: ${escapeHtml(params.verificationHash)}</div>
        ${isReceipt ? `<div class="paid-stamp">PAID &amp; SETTLED · NON-NEGOTIABLE</div>` : ''}
      </div>
    </div>

    <div class="totals">
      <div class="totals-row">
        <span>Estimated Ocean / Air Freight</span>
        <span class="num">${escapeHtml(formatMoney(params.freightUsd, params.currency))}</span>
      </div>
      ${
        params.feesUsd && params.feesUsd > 0
          ? `<div class="totals-row">
               <span>Inspection, Handling &amp; Insurance</span>
               <span class="num">${escapeHtml(formatMoney(params.feesUsd, params.currency))}</span>
             </div>`
          : ''
      }
      <div class="totals-row grand">
        <span>${isReceipt ? 'Total Amount Settled' : 'Total Estimated CIF'}</span>
        <span class="num">${escapeHtml(formatMoney(params.totalUsd, params.currency))}</span>
      </div>
    </div>
  </div>

  <div class="footer">
    <div>
      <strong>${isReceipt ? 'Payment Settlement Confirmation' : 'Telegraphic Transfer (T/T) Remittance'}</strong><br/>
      Bank: ${escapeHtml(bankName)} (SWIFT: ${escapeHtml(swiftCode)}) · Acct: ${escapeHtml(accountName)}
      ${params.paymentMethod ? `<br/>Method: ${escapeHtml(params.paymentMethod)}` : ''}
    </div>
    <div>
      <strong>Authenticity &amp; Terms</strong><br/>
      ${isReceipt
        ? 'This official receipt confirms cleared funds received by Divian Auto Imports Japan for Bill of Lading release.'
        : 'Proforma valid for 7 calendar days from issue date. Original B/L couriered via DHL upon settlement.'}
      ${params.notes ? `<div>${escapeHtml(params.notes)}</div>` : ''}
    </div>
  </div>
</body>
</html>`;
}

export async function printProformaInvoice(params: PrintableDocumentParams): Promise<void> {
  const payload = await prepareVerifiablePayload(params);
  const html = buildProformaDocumentHtml(payload);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        iframe.remove();
      }, 1500);
    }, 220);
  } else {
    iframe.remove();
  }
}

export async function downloadProformaInvoice(params: PrintableDocumentParams): Promise<void> {
  const payload = await prepareVerifiablePayload(params);
  const html = buildProformaDocumentHtml(payload);
  const blob = new Blob([html], {type: 'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Divian-${payload.docType === 'Official Payment Receipt' ? 'Receipt' : 'Proforma'}-${payload.invoiceNumber}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
