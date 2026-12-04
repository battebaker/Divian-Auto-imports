import React, {useState} from 'react';
import {User} from 'firebase/auth';
import {
  CheckCircle2,
  Download,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {DESTINATION_PORTS, formatMoney} from '../data/inventory';
import {
  CartEntry,
  CurrencyCode,
  OrderConfirmation,
  ShipmentRecord,
} from '../types/catalog';
import {saveOrderAndShipmentToFirestore} from '../utils/firestoreService';
import {
  downloadProformaInvoice,
  PrintableDocumentParams,
  printProformaInvoice,
} from '../utils/proformaExport';
import {computeDocumentVerificationHash} from '../utils/verificationHash';

interface ExportBagDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entries: CartEntry[];
  currency: CurrencyCode;
  selectedPortId: string;
  user: User | null;
  onRequestSignIn: () => Promise<void>;
  onChangePortId: (portId: string) => void;
  onUpdatePartQty: (partId: string, delta: number) => void;
  onToggleVehicleMode: (vehicleId: string) => void;
  onRemoveEntry: (id: string) => void;
  onClearBag: () => void;
  onOrderPersisted?: (shipment: ShipmentRecord) => void;
  onTrackOrder?: (trackingCode: string) => void;
  onVerifyDocument?: (docNumber: string) => void;
}

interface ExtendedConfirmation extends OrderConfirmation {
  invoiceNumber: string;
  verificationHash: string;
  persisted: boolean;
  printableParams: PrintableDocumentParams;
}

export const ExportBagDrawer: React.FC<ExportBagDrawerProps> = ({
  isOpen,
  onClose,
  entries,
  currency,
  selectedPortId,
  user,
  onRequestSignIn,
  onChangePortId,
  onUpdatePartQty,
  onToggleVehicleMode,
  onRemoveEntry,
  onClearBag,
  onOrderPersisted,
  onTrackOrder,
  onVerifyDocument,
}) => {
  const [shippingMethod, setShippingMethod] = useState<'roro' | 'container'>('roro');
  const [consigneeName, setConsigneeName] = useState('');
  const [consigneeEmail, setConsigneeEmail] = useState('');
  const [consigneePhone, setConsigneePhone] = useState('');
  const [consigneeAddress, setConsigneeAddress] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<ExtendedConfirmation | null>(null);

  if (!isOpen) return null;

  const port = DESTINATION_PORTS.find((p) => p.id === selectedPortId) ?? DESTINATION_PORTS[0];

  const vehicleCount = entries.filter((e) => e.kind === 'vehicle').length;
  const partsWeightKg = entries.reduce(
    (sum, e) => (e.kind === 'part' ? sum + e.item.weightKg * e.quantity : sum),
    0
  );

  const itemsSubtotalUsd = entries.reduce((sum, entry) => {
    if (entry.kind === 'vehicle') {
      return sum + (entry.paymentMode === 'deposit' ? entry.item.depositUsd : entry.item.fobUsd);
    }
    return sum + entry.item.unitPriceUsd * entry.quantity;
  }, 0);

  const freightUsd =
    entries.length === 0
      ? 0
      : vehicleCount > 0
        ? (shippingMethod === 'roro' ? port.roroUsd : port.containerUsd) * vehicleCount +
          (shippingMethod === 'roro' ? Math.round(partsWeightKg * port.partsAirExpressPerKgUsd) : 0)
        : Math.round(partsWeightKg * port.partsAirExpressPerKgUsd);

  const totalDueUsd = itemsSubtotalUsd + freightUsd;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !consigneeName.trim() ||
      !consigneeEmail.trim() ||
      !consigneePhone.trim() ||
      !consigneeAddress.trim()
    ) {
      setFormError('Complete all consignee details to issue a Verifiable Proforma Invoice.');
      return;
    }

    setFormError('');
    setSubmitting(true);

    const orderNum = `DAI-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    const invoiceNumber = `INV-${orderNum}`;
    const issuedAt = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const methodLabel =
      vehicleCount > 0
        ? shippingMethod === 'container'
          ? 'Container Consolidation'
          : 'Ro-Ro Vessel + Express Parts'
        : 'DHL / Air Express Freight';
    const portLabel = `${port.city}, ${port.country}`;

    const rows = entries.map((entry) => {
      if (entry.kind === 'vehicle') {
        const unit = entry.paymentMode === 'deposit' ? entry.item.depositUsd : entry.item.fobUsd;
        return {
          description: `${entry.item.year} ${entry.item.make} ${entry.item.model} (${entry.item.trim})`,
          code: `Chassis ${entry.item.chassisCode} · ${entry.paymentMode === 'deposit' ? 'Yard Hold Deposit' : 'Full FOB'}`,
          qty: 1,
          unitUsd: unit,
          totalUsd: unit,
        };
      }
      return {
        description: `${entry.item.brand} ${entry.item.name}`,
        code: `OEM ${entry.item.oemNumber} · ${entry.item.weightKg} kg`,
        qty: entry.quantity,
        unitUsd: entry.item.unitPriceUsd,
        totalUsd: entry.item.unitPriceUsd * entry.quantity,
      };
    });

    try {
      let verificationHash = await computeDocumentVerificationHash({
        docNumber: invoiceNumber,
        orderNumber: orderNum,
        docType: 'Proforma Invoice',
        totalUsd: totalDueUsd,
        portName: portLabel,
        issuedAt,
      });
      let persisted = false;

      if (user?.emailVerified) {
        const eta = new Date(Date.now() + 28 * 86400000).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });
        const {shipment, invoiceDoc} = await saveOrderAndShipmentToFirestore({
          orderNumber: orderNum,
          consigneeName: consigneeName.trim(),
          consigneeEmail: consigneeEmail.trim(),
          consigneePhone: consigneePhone.trim(),
          consigneeAddress: consigneeAddress.trim(),
          portId: port.id,
          portName: portLabel,
          shippingMethod: methodLabel,
          currency,
          totalUsd: totalDueUsd,
          entries,
          etaDate: eta,
          issuedAt,
        });
        verificationHash = invoiceDoc.verificationHash;
        persisted = true;
        onOrderPersisted?.(shipment);
      }

      const printableParams: PrintableDocumentParams = {
        invoiceNumber,
        orderNumber: orderNum,
        docType: 'Proforma Invoice',
        status: 'Issued',
        issuedDate: issuedAt,
        consigneeName: consigneeName.trim(),
        consigneeEmail: consigneeEmail.trim(),
        consigneePhone: consigneePhone.trim(),
        consigneeAddress: consigneeAddress.trim(),
        portLabel,
        shippingMethod: methodLabel,
        currency,
        rows,
        freightUsd,
        totalUsd: totalDueUsd,
        verificationHash,
        notes: persisted
          ? 'Registered on Divian Auto Imports Verifiable Export Ledger.'
          : 'Local preview Proforma — sign in with Google before checkout to register on the public verification ledger.',
      };

      setConfirmation({
        orderNumber: orderNum,
        invoiceNumber,
        verificationHash,
        persisted,
        consigneeName: consigneeName.trim(),
        consigneeEmail: consigneeEmail.trim(),
        portName: portLabel,
        shippingMethod: methodLabel,
        totalUsd: totalDueUsd,
        issuedAt,
        printableParams,
      });
      onClearBag();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to issue Proforma Invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export Bag and Verifiable Proforma Checkout"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#E4E4E0] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E4E4E0] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#141619]">Export Bag &amp; Manifest</h2>
            <p className="font-mono text-xs text-[#5A606A]">
              Yokohama / Osaka Dispatch · {entries.length} {entries.length === 1 ? 'line item' : 'line items'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export bag"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] text-[#5A606A] hover:bg-[#F7F7F5] hover:text-[#141619] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {confirmation ? (
            <div className="space-y-5 rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-6 w-6 text-[#141619] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-mono text-xs font-medium text-[#C83228]">
                    {confirmation.invoiceNumber} · Order #{confirmation.orderNumber}
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#141619] mt-1">
                    Verifiable Proforma Invoice Issued
                  </h3>
                  <p className="mt-1.5 text-sm text-[#5A606A]">
                    {confirmation.persisted
                      ? `Registered to the live verification ledger & prepared for ${confirmation.consigneeEmail}.`
                      : `Prepared locally for ${confirmation.consigneeEmail} with cryptographic QR seal.`}
                  </p>
                </div>
              </div>

              <dl className="space-y-2 border-t border-b border-[#E4E4E0] py-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#5A606A]">Consignee</dt>
                  <dd className="font-medium text-[#141619]">{confirmation.consigneeName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5A606A]">Destination Port</dt>
                  <dd className="font-medium text-[#141619]">{confirmation.portName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5A606A]">Logistics Method</dt>
                  <dd className="font-medium text-[#141619]">{confirmation.shippingMethod}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5A606A]">SHA-256 Seal</dt>
                  <dd className="font-mono text-xs text-[#141619]">
                    {confirmation.verificationHash.slice(0, 16)}…
                  </dd>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E4E4E0] font-semibold">
                  <dt className="text-[#141619]">Proforma Total</dt>
                  <dd className="font-mono tabular-nums text-[#141619]">
                    {formatMoney(confirmation.totalUsd, currency)}
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void printProformaInvoice(confirmation.printableParams)}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#C83228] px-3 text-xs font-semibold text-white hover:bg-[#AE2920] transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print Verifiable PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void downloadProformaInvoice(confirmation.printableParams)}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#141619] bg-white px-3 text-xs font-semibold text-[#141619] hover:bg-[#141619] hover:text-white transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download Verified Copy</span>
                </button>
              </div>

              {confirmation.persisted && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {onVerifyDocument && (
                    <button
                      type="button"
                      onClick={() => {
                        const docNum = confirmation.invoiceNumber;
                        setConfirmation(null);
                        onClose();
                        onVerifyDocument(docNum);
                      }}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
                      <span>Verify on Ledger</span>
                    </button>
                  )}
                  {onTrackOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        const orderNum = confirmation.orderNumber;
                        setConfirmation(null);
                        onClose();
                        onTrackOrder(orderNum);
                      }}
                      className="inline-flex h-10 items-center justify-center rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                    >
                      Track Shipment
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setConfirmation(null);
                  onClose();
                }}
                className="h-10 w-full rounded-md bg-[#141619] px-4 py-2 text-sm font-medium text-white hover:bg-[#272A30] cursor-pointer"
              >
                Return to Inventory
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#E4E4E0] py-16 px-6 text-center">
              <p className="font-display text-base font-semibold text-[#141619]">Your export manifest is empty</p>
              <p className="mt-1.5 text-sm text-[#5A606A] max-w-xs">
                Select a graded vehicle or OEM spare part from the catalog to build an export shipment or verifiable
                Proforma Invoice.
              </p>
            </div>
          ) : (
            <>
              {/* Itemized List */}
              <ul className="divide-y divide-[#E4E4E0] border-t border-b border-[#E4E4E0]">
                {entries.map((entry) => {
                  if (entry.kind === 'vehicle') {
                    const price = entry.paymentMode === 'deposit' ? entry.item.depositUsd : entry.item.fobUsd;
                    return (
                      <li key={entry.item.id} className="py-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs text-[#5A606A]">
                              {entry.item.chassisCode} · Grade {entry.item.inspection.overallGrade}
                            </p>
                            <h3 className="font-display text-sm font-semibold text-[#141619]">
                              {entry.item.year} {entry.item.make} {entry.item.model}
                            </h3>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${entry.item.model}`}
                            onClick={() => onRemoveEntry(entry.item.id)}
                            className="text-zinc-400 hover:text-[#C83228] p-1 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onToggleVehicleMode(entry.item.id)}
                            className="text-xs font-medium text-[#5A606A] underline underline-offset-4 hover:text-[#141619] cursor-pointer"
                          >
                            {entry.paymentMode === 'deposit'
                              ? 'Yard Hold Deposit (Switch to Full FOB)'
                              : 'Full FOB Payment (Switch to Deposit)'}
                          </button>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#141619]">
                            {formatMoney(price, currency)}
                          </span>
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li key={entry.item.id} className="py-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#5A606A]">
                            {entry.item.brand} · OEM {entry.item.oemNumber}
                          </p>
                          <h3 className="font-display text-sm font-semibold text-[#141619]">{entry.item.name}</h3>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${entry.item.name}`}
                          onClick={() => onRemoveEntry(entry.item.id)}
                          className="text-zinc-400 hover:text-[#C83228] p-1 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label="Decrease part quantity"
                            onClick={() => onUpdatePartQty(entry.item.id, -1)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#E4E4E0] text-[#141619] hover:bg-[#F7F7F5] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase part quantity"
                            onClick={() => onUpdatePartQty(entry.item.id, 1)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#E4E4E0] text-[#141619] hover:bg-[#F7F7F5] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <span className="ml-2 font-mono text-xs text-[#5A606A] tabular-nums">
                            {(entry.item.weightKg * entry.quantity).toFixed(1)} kg
                          </span>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#141619]">
                          {formatMoney(entry.item.unitPriceUsd * entry.quantity, currency)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Destination & Consolidation */}
              <div className="space-y-3 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-4">
                <div>
                  <label htmlFor="bag-port" className="block text-xs font-medium text-[#141619] mb-1">
                    Destination Port
                  </label>
                  <select
                    id="bag-port"
                    value={port.id}
                    onChange={(e) => onChangePortId(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619]"
                  >
                    {DESTINATION_PORTS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.city}, {p.country} ({p.transitDays})
                      </option>
                    ))}
                  </select>
                </div>

                {vehicleCount > 0 && (
                  <div>
                    <span className="block text-xs font-medium text-[#141619] mb-1.5">Shipping Mode</span>
                    <div className="grid grid-cols-2 gap-1.5 rounded-md border border-[#E4E4E0] bg-white p-1">
                      <button
                        type="button"
                        onClick={() => setShippingMethod('roro')}
                        className={`h-8 rounded text-xs font-medium transition-colors cursor-pointer ${
                          shippingMethod === 'roro' ? 'bg-[#141619] text-white' : 'text-[#5A606A]'
                        }`}
                      >
                        Ro-Ro Vessel
                      </button>
                      <button
                        type="button"
                        onClick={() => setShippingMethod('container')}
                        className={`h-8 rounded text-xs font-medium transition-colors cursor-pointer ${
                          shippingMethod === 'container' ? 'bg-[#141619] text-white' : 'text-[#5A606A]'
                        }`}
                      >
                        Container (+Parts Free)
                      </button>
                    </div>
                  </div>
                )}

                <dl className="space-y-1.5 border-t border-[#E4E4E0] pt-3 text-sm">
                  <div className="flex justify-between text-[#5A606A]">
                    <dt>Allocation / Parts Subtotal</dt>
                    <dd className="font-mono tabular-nums text-[#141619]">
                      {formatMoney(itemsSubtotalUsd, currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[#5A606A]">
                    <dt>Estimated Ocean / Air Freight</dt>
                    <dd className="font-mono tabular-nums text-[#141619]">
                      {formatMoney(freightUsd, currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-[#E4E4E0] pt-2 font-semibold text-[#141619]">
                    <dt>Proforma Invoice Total</dt>
                    <dd className="font-mono tabular-nums">{formatMoney(totalDueUsd, currency)}</dd>
                  </div>
                </dl>
              </div>

              {!user && (
                <div className="flex items-center justify-between gap-3 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-4 py-3 text-xs">
                  <span className="text-[#5A606A]">
                    Sign in with Google to register your invoice QR &amp; shipment tracking to the live ledger.
                  </span>
                  <button
                    type="button"
                    onClick={() => void onRequestSignIn()}
                    className="shrink-0 rounded border border-[#141619] bg-white px-2.5 py-1.5 font-semibold text-[#141619] hover:bg-[#141619] hover:text-white cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              )}

              {/* Consignee Verification Form */}
              <form id="proforma-checkout-form" onSubmit={(e) => void handlePlaceOrder(e)} className="space-y-3" noValidate>
                <h3 className="font-display text-sm font-semibold text-[#141619]">
                  Consignee Details for Bill of Lading &amp; Invoice
                </h3>
                <input
                  type="text"
                  required
                  value={consigneeName}
                  onChange={(e) => setConsigneeName(e.target.value)}
                  placeholder="Full Name or Importing Company"
                  className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] placeholder:text-zinc-400 focus:border-[#C83228] focus:outline-none"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="email"
                    required
                    value={consigneeEmail}
                    onChange={(e) => setConsigneeEmail(e.target.value)}
                    placeholder="Email address"
                    className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] placeholder:text-zinc-400 focus:border-[#C83228] focus:outline-none"
                  />
                  <input
                    type="tel"
                    required
                    value={consigneePhone}
                    onChange={(e) => setConsigneePhone(e.target.value)}
                    placeholder="Phone / WhatsApp"
                    className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] placeholder:text-zinc-400 focus:border-[#C83228] focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={consigneeAddress}
                  onChange={(e) => setConsigneeAddress(e.target.value)}
                  placeholder="Street Address, City & Postal Code"
                  className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] placeholder:text-zinc-400 focus:border-[#C83228] focus:outline-none"
                />

                {formError && (
                  <p role="alert" className="text-xs font-medium text-[#C83228]">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-11 w-full rounded-md bg-[#C83228] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE2920] disabled:opacity-60 transition-colors duration-150 cursor-pointer"
                >
                  {submitting
                    ? 'Issuing Verifiable Proforma...'
                    : `Issue Verifiable Proforma (${formatMoney(totalDueUsd, currency)})`}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
