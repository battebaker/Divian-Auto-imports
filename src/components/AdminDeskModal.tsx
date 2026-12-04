import React, {useState} from 'react';
import {User} from 'firebase/auth';
import {
  FileCheck2,
  LogOut,
  Plus,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import {formatMoney} from '../data/inventory';
import {
  CurrencyCode,
  ShipmentRecord,
  ShipmentStatus,
  VerifiableDocumentRecord,
} from '../types/catalog';
import {
  adminUpdateRequestStatus,
  adminUpdateShipmentStatus,
  issueOfficialReceiptInFirestore,
  PersistedExportOrder,
  PersistedSourcingRequest,
} from '../utils/firestoreService';
import {
  downloadProformaInvoice,
  printProformaInvoice,
} from '../utils/proformaExport';

interface AdminDeskModalProps {
  isOpen: boolean;
  user: User | null;
  isAdmin: boolean;
  currency: CurrencyCode;
  requests: PersistedSourcingRequest[];
  orders: PersistedExportOrder[];
  shipments: ShipmentRecord[];
  verifiableDocs: VerifiableDocumentRecord[];
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenAddVehicle: () => void;
  onOpenAddPart: () => void;
  onTrackCode: (code: string) => void;
  onVerifyDocument: (docNumber: string) => void;
}

const SHIPMENT_STATUS_OPTIONS: ShipmentStatus[] = [
  'Order Confirmed',
  'JEVIC & Deregistration',
  'Loaded on Vessel',
  'In Transit',
  'Arrived at Destination Port',
];

const REQUEST_STATUS_OPTIONS: PersistedSourcingRequest['status'][] = [
  'Submitted',
  'Shortlisting',
  'Completed',
  'Cancelled',
];

export const AdminDeskModal: React.FC<AdminDeskModalProps> = ({
  isOpen,
  user,
  isAdmin,
  currency,
  requests,
  orders,
  shipments,
  verifiableDocs,
  onClose,
  onSignIn,
  onSignOut,
  onOpenAddVehicle,
  onOpenAddPart,
  onTrackCode,
  onVerifyDocument,
}) => {
  const [activeTab, setActiveTab] = useState<
    'shipments' | 'orders' | 'documents' | 'requests'
  >('orders');
  const [authError, setAuthError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptTargetOrder, setReceiptTargetOrder] = useState<string | null>(null);
  const [paymentMethodInput, setPaymentMethodInput] = useState('Telegraphic Transfer (T/T)');
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [receiptError, setReceiptError] = useState('');

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await onSignIn();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleShipmentStatusChange = async (code: string, nextStatus: ShipmentStatus) => {
    setBusyId(code);
    try {
      await adminUpdateShipmentStatus(code, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestStatusChange = async (
    refId: string,
    nextStatus: PersistedSourcingRequest['status']
  ) => {
    setBusyId(refId);
    try {
      await adminUpdateRequestStatus(refId, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleIssueReceipt = async (order: PersistedExportOrder) => {
    if (!paymentRefInput.trim()) {
      setReceiptError('Enter the bank T/T wire or remittance reference number.');
      return;
    }
    setReceiptError('');
    setBusyId(order.orderNumber);
    try {
      const receipt = await issueOfficialReceiptInFirestore({
        order,
        paymentMethod: paymentMethodInput,
        paymentRef: paymentRefInput,
        currency,
      });
      setReceiptTargetOrder(null);
      setPaymentRefInput('');
      await printProformaInvoice({
        invoiceNumber: receipt.docNumber,
        orderNumber: order.orderNumber,
        docType: 'Official Payment Receipt',
        status: 'Paid & Settled',
        issuedDate: receipt.issuedAt,
        consigneeName: order.consigneeName,
        consigneeEmail: order.consigneeEmail,
        consigneePhone: order.consigneePhone,
        consigneeAddress: order.consigneeAddress,
        portLabel: order.portName,
        shippingMethod: order.shippingMethod,
        currency,
        rows: order.items.map((i) => ({
          description: i.title,
          code: `Order ${order.orderNumber} · ${i.kind.toUpperCase()}`,
          qty: i.qty,
          unitUsd: Math.round(i.usd / Math.max(1, i.qty)),
          totalUsd: i.usd,
        })),
        freightUsd: 0,
        totalUsd: order.totalUsd,
        paymentMethod: receipt.paymentMethod,
        paymentRef: receipt.paymentRef,
        verificationHash: receipt.verificationHash,
      });
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'Unable to issue official receipt.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintOrderDoc = (
    order: PersistedExportOrder,
    docType: 'Proforma Invoice' | 'Official Payment Receipt',
    docRecord?: VerifiableDocumentRecord
  ) => {
    const docNum =
      docRecord?.docNumber ||
      (docType === 'Official Payment Receipt'
        ? `RCT-${order.orderNumber}`
        : `INV-${order.orderNumber}`);

    void printProformaInvoice({
      invoiceNumber: docNum,
      orderNumber: order.orderNumber,
      docType,
      status:
        docRecord?.status ||
        (docType === 'Official Payment Receipt' ? 'Paid & Settled' : 'Issued'),
      issuedDate:
        docRecord?.issuedAt ||
        new Date().toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }),
      consigneeName: order.consigneeName,
      consigneeEmail: order.consigneeEmail,
      consigneePhone: order.consigneePhone,
      consigneeAddress: order.consigneeAddress,
      portLabel: order.portName,
      shippingMethod: order.shippingMethod,
      currency,
      rows: order.items.map((i) => ({
        description: i.title,
        code: `Order ${order.orderNumber}`,
        qty: i.qty,
        unitUsd: Math.round(i.usd / Math.max(1, i.qty)),
        totalUsd: i.usd,
      })),
      freightUsd: 0,
      totalUsd: order.totalUsd,
      paymentMethod: docRecord?.paymentMethod,
      paymentRef: docRecord?.paymentRef,
      verificationHash: docRecord?.verificationHash,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="desk-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#E4E4E0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E0] px-6 py-4">
          <div>
            <p className="font-mono text-xs text-[#5A606A]">
              {isAdmin ? 'Export Desk Admin Console' : 'Buyer Account & Verifiable Document Portal'}
            </p>
            <h2 id="desk-modal-title" className="font-display text-xl font-bold text-[#141619]">
              {user ? user.displayName || user.email : 'Sign In to Divian Auto Imports'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] hover:bg-[#EEEEEC] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account portal"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] text-[#5A606A] hover:bg-[#F7F7F5] hover:text-[#141619] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!user ? (
            <div className="rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-8 text-center space-y-4">
              <ShieldCheck className="mx-auto h-8 w-8 text-[#141619]" aria-hidden="true" />
              <div className="max-w-md mx-auto space-y-2">
                <h3 className="font-display text-lg font-bold text-[#141619]">
                  Sign in with Google to Sync Invoices, Receipts, Orders &amp; Admin Tools
                </h3>
                <p className="text-sm text-[#5A606A]">
                  Buyers can issue verifiable Proforma Invoices, download receipts, and track shipments. Verified
                  administrators unlock live vehicle/parts publishing and official T/T receipt issuance.
                </p>
              </div>
              {authError && (
                <p role="alert" className="text-xs font-medium text-[#C83228]">
                  {authError}
                </p>
              )}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="inline-flex h-11 items-center gap-2 rounded-md bg-[#141619] px-6 text-sm font-semibold text-white hover:bg-[#C83228] transition-colors cursor-pointer"
              >
                Continue with Google
              </button>
            </div>
          ) : (
            <>
              {/* Account Summary + Admin Quick Actions */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-4">
                <div>
                  <p className="font-mono text-xs text-[#5A606A]">
                    Signed in as {user.email} · {isAdmin ? 'Admin Access Verified' : 'Buyer Account'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A606A]">
                    Active records: {orders.length} orders · {verifiableDocs.length} invoices/receipts ·{' '}
                    {shipments.length} shipments · {requests.length} requests
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAddVehicle();
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#141619] px-3 text-xs font-medium text-white hover:bg-[#C83228] transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Vehicle
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAddPart();
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#141619] bg-white px-3 text-xs font-medium text-[#141619] hover:bg-[#141619] hover:text-white transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Spare Part
                    </button>
                  </div>
                )}
              </div>

              {/* Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b border-[#E4E4E0] pb-3">
                {(
                  [
                    {id: 'orders', label: `Orders & Receipts (${orders.length})`},
                    {id: 'documents', label: `Verified Ledger (${verifiableDocs.length})`},
                    {id: 'shipments', label: `Shipments (${shipments.length})`},
                    {id: 'requests', label: `Sourcing Requests (${requests.length})`},
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-9 rounded-md px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-[#141619] text-white'
                        : 'border border-[#E4E4E0] bg-white text-[#5A606A] hover:text-[#141619]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Orders & Official Receipt Issuance */}
              {activeTab === 'orders' && (
                <div className="space-y-3">
                  {orders.length === 0 ? (
                    <p className="text-sm text-[#5A606A] py-6 text-center">
                      No saved export orders yet. Confirm an item in Export Bag while signed in to issue a verifiable Proforma Invoice.
                    </p>
                  ) : (
                    orders.map((ord) => {
                      const invoiceDoc = verifiableDocs.find(
                        (d) => d.docNumber === `INV-${ord.orderNumber}`
                      );
                      const receiptDoc = verifiableDocs.find(
                        (d) => d.docNumber === `RCT-${ord.orderNumber}`
                      );
                      const isIssuingHere = receiptTargetOrder === ord.orderNumber;

                      return (
                        <div
                          key={ord.orderNumber}
                          className="rounded-md border border-[#E4E4E0] bg-white p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="font-mono text-xs text-[#C83228]">
                                #{ord.orderNumber} · {ord.status}
                                {receiptDoc ? ` · Paid Ref ${receiptDoc.paymentRef}` : ''}
                              </p>
                              <p className="font-display text-sm font-semibold text-[#141619]">
                                {ord.consigneeName} → {ord.portName}
                              </p>
                              <p className="text-xs text-[#5A606A]">
                                {ord.items.map((i) => `${i.qty}x ${i.title}`).join(', ')}
                              </p>
                            </div>
                            <div className="text-right">
                              <span className="font-mono text-sm font-semibold tabular-nums text-[#141619]">
                                {formatMoney(ord.totalUsd, currency)}
                              </span>
                              <p className="text-[11px] text-[#5A606A]">{ord.shippingMethod}</p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 border-t border-[#E4E4E0] pt-3">
                            <button
                              type="button"
                              onClick={() =>
                                handlePrintOrderDoc(ord, 'Proforma Invoice', invoiceDoc)
                              }
                              className="inline-flex h-8 items-center gap-1.5 rounded border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Print Proforma PDF</span>
                            </button>

                            {receiptDoc ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePrintOrderDoc(
                                      ord,
                                      'Official Payment Receipt',
                                      receiptDoc
                                    )
                                  }
                                  className="inline-flex h-8 items-center gap-1.5 rounded bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                                >
                                  <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Print Official Receipt PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onVerifyDocument(receiptDoc.docNumber);
                                  }}
                                  className="inline-flex h-8 items-center gap-1.5 rounded border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                                >
                                  Verify Receipt
                                </button>
                              </>
                            ) : isAdmin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setReceiptTargetOrder(isIssuingHere ? null : ord.orderNumber);
                                  setReceiptError('');
                                }}
                                className="inline-flex h-8 items-center gap-1.5 rounded bg-[#141619] px-3 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                              >
                                <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {isIssuingHere ? 'Cancel Receipt' : 'Issue Official Receipt'}
                                </span>
                              </button>
                            ) : null}
                          </div>

                          {isAdmin && isIssuingHere && (
                            <div className="rounded border border-[#E4E4E0] bg-[#F7F7F5] p-3 space-y-2.5">
                              <p className="text-xs font-semibold text-[#141619]">
                                Confirm Payment Settlement &amp; Issue Verifiable Receipt (RCT-{ord.orderNumber})
                              </p>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <input
                                  type="text"
                                  value={paymentMethodInput}
                                  onChange={(e) => setPaymentMethodInput(e.target.value)}
                                  placeholder="Payment method (e.g. Telegraphic Transfer T/T)"
                                  className="h-9 rounded border border-[#E4E4E0] bg-white px-2.5 text-xs"
                                />
                                <input
                                  type="text"
                                  value={paymentRefInput}
                                  onChange={(e) => setPaymentRefInput(e.target.value)}
                                  placeholder="Bank wire ref (e.g. MUFG-TT-88412)"
                                  className="h-9 rounded border border-[#E4E4E0] bg-white px-2.5 font-mono text-xs uppercase"
                                />
                              </div>
                              {receiptError && (
                                <p className="text-xs font-medium text-[#C83228]">{receiptError}</p>
                              )}
                              <button
                                type="button"
                                disabled={busyId === ord.orderNumber}
                                onClick={() => void handleIssueReceipt(ord)}
                                className="h-9 rounded bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                {busyId === ord.orderNumber
                                  ? 'Signing & Saving Receipt...'
                                  : 'Confirm Settlement & Print Official Receipt'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Verifiable Invoices & Official Receipts Ledger */}
              {activeTab === 'documents' && (
                <div className="space-y-3">
                  {verifiableDocs.length === 0 ? (
                    <p className="text-sm text-[#5A606A] py-6 text-center">
                      No verifiable documents issued under this account yet.
                    </p>
                  ) : (
                    verifiableDocs.map((docItem) => (
                      <div
                        key={docItem.docNumber}
                        className="rounded-md border border-[#E4E4E0] bg-white p-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="space-y-0.5">
                          <p className="font-mono text-xs text-[#C83228]">
                            {docItem.docNumber} · {docItem.docType} · {docItem.status}
                          </p>
                          <p className="font-display text-sm font-semibold text-[#141619]">
                            {docItem.itemSummary}
                          </p>
                          <p className="font-mono text-[11px] text-[#5A606A]">
                            SHA-256: {docItem.verificationHash.slice(0, 24)}… · {docItem.issuedAt}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#141619] mr-2">
                            {formatMoney(docItem.totalUsd, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onVerifyDocument(docItem.docNumber);
                            }}
                            className="h-8 rounded border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                          >
                            Open Verifier
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadProformaInvoice({
                                invoiceNumber: docItem.docNumber,
                                orderNumber: docItem.orderNumber,
                                docType: docItem.docType,
                                status: docItem.status,
                                issuedDate: docItem.issuedAt,
                                consigneeName: `${docItem.consigneeInitials} (Ledger Copy)`,
                                portLabel: docItem.portName,
                                shippingMethod: docItem.shippingMethod,
                                currency,
                                rows: [
                                  {
                                    description: docItem.itemSummary,
                                    code: `Order ${docItem.orderNumber}`,
                                    qty: docItem.itemCount,
                                    unitUsd: Math.round(docItem.totalUsd / Math.max(1, docItem.itemCount)),
                                    totalUsd: docItem.totalUsd,
                                  },
                                ],
                                freightUsd: 0,
                                totalUsd: docItem.totalUsd,
                                paymentMethod: docItem.paymentMethod,
                                paymentRef: docItem.paymentRef,
                                verificationHash: docItem.verificationHash,
                              })
                            }
                            className="h-8 rounded bg-[#141619] px-3 text-xs font-medium text-white hover:bg-[#C83228] cursor-pointer"
                          >
                            Save HTML
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Shipments List */}
              {activeTab === 'shipments' && (
                <div className="space-y-3">
                  {shipments.length === 0 ? (
                    <p className="text-sm text-[#5A606A] py-6 text-center">
                      No persisted shipments yet. Confirm an export manifest in the Export Bag to generate a trackable B/L code.
                    </p>
                  ) : (
                    shipments.map((s) => (
                      <div
                        key={s.trackingCode}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#E4E4E0] bg-white p-4"
                      >
                        <div>
                          <p className="font-mono text-xs text-[#C83228]">
                            {s.trackingCode} · Step {s.milestoneStep}/5 · ETA {s.etaDate}
                          </p>
                          <h3 className="font-display text-sm font-semibold text-[#141619]">
                            {s.summaryLabel}
                          </h3>
                          <p className="text-xs text-[#5A606A]">
                            {s.portOfLoading} → {s.destinationPort} ({s.shippingMethod})
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {isAdmin ? (
                            <select
                              aria-label={`Update status for ${s.trackingCode}`}
                              value={s.status}
                              disabled={busyId === s.trackingCode}
                              onChange={(e) =>
                                void handleShipmentStatusChange(
                                  s.trackingCode,
                                  e.target.value as ShipmentStatus
                                )
                              }
                              className="h-9 rounded border border-[#E4E4E0] bg-[#F7F7F5] px-2.5 text-xs font-medium text-[#141619]"
                            >
                              {SHIPMENT_STATUS_OPTIONS.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-mono text-xs font-medium text-[#141619]">
                              {s.status}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onTrackCode(s.trackingCode);
                            }}
                            className="h-9 rounded border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                          >
                            View Tracker
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Sourcing Requests List */}
              {activeTab === 'requests' && (
                <div className="space-y-3">
                  {requests.length === 0 ? (
                    <p className="text-sm text-[#5A606A] py-6 text-center">
                      No saved auction sourcing requests yet.
                    </p>
                  ) : (
                    requests.map((req) => (
                      <div
                        key={req.referenceId}
                        className="rounded-md border border-[#E4E4E0] bg-white p-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div>
                          <p className="font-mono text-xs text-[#5A606A]">
                            {req.referenceId} · {req.requestType} · {req.minGradeOrCondition}
                          </p>
                          <p className="font-display text-sm font-semibold text-[#141619]">
                            {req.makeModelOrPart}
                          </p>
                          <p className="font-mono text-xs text-[#5A606A]">
                            Code: {req.chassisOrOem} · Cap {formatMoney(req.budgetUsd, currency)}
                          </p>
                        </div>

                        {isAdmin ? (
                          <select
                            aria-label={`Update status for ${req.referenceId}`}
                            value={req.status}
                            disabled={busyId === req.referenceId}
                            onChange={(e) =>
                              void handleRequestStatusChange(
                                req.referenceId,
                                e.target.value as PersistedSourcingRequest['status']
                              )
                            }
                            className="h-9 rounded border border-[#E4E4E0] bg-[#F7F7F5] px-2.5 text-xs font-medium text-[#141619]"
                          >
                            {REQUEST_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono text-xs font-medium text-[#141619]">
                            {req.status}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
