import React, {useEffect, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Printer,
  Search,
  ShieldCheck,
  Ship,
} from 'lucide-react';
import {
  DESTINATION_PORTS,
  formatMoney,
  SAMPLE_SHIPMENTS,
  SAMPLE_VERIFIABLE_DOCUMENTS,
} from '../data/inventory';
import {
  AppPage,
  CurrencyCode,
  ShipmentRecord,
  VerifiableDocumentRecord,
} from '../types/catalog';
import {
  lookupShipmentByCode,
  lookupVerifiableDocument,
} from '../utils/firestoreService';
import {printProformaInvoice} from '../utils/proformaExport';
import {CurrencySelector} from './CurrencySelector';

interface LogisticsPageProps {
  currency: CurrencyCode;
  selectedPortId: string;
  initialTrackingCode?: string;
  initialVerifyDocCode?: string;
  onChangeCurrency: (code: CurrencyCode) => void;
  onSelectPortForRequest: (portId: string) => void;
  onNavigatePage: (page: AppPage) => void;
}

const MILESTONE_STEPS = [
  'Order Confirmed',
  'JEVIC & Deregistration',
  'Loaded on Vessel',
  'In Transit',
  'Arrived at Destination Port',
];

export const LogisticsPage: React.FC<LogisticsPageProps> = ({
  currency,
  selectedPortId,
  initialTrackingCode = '',
  initialVerifyDocCode = '',
  onChangeCurrency,
  onSelectPortForRequest,
  onNavigatePage,
}) => {
  const [lookupTab, setLookupTab] = useState<'shipment' | 'verify'>(
    initialVerifyDocCode ? 'verify' : 'shipment'
  );

  // Shipment Tracker State
  const [trackingQuery, setTrackingQuery] = useState(
    initialTrackingCode || SAMPLE_SHIPMENTS[0].trackingCode
  );
  const [shipmentResult, setShipmentResult] = useState<ShipmentRecord | null>(
    SAMPLE_SHIPMENTS[0]
  );
  const [searchingShipment, setSearchingShipment] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);

  // Document Verification State
  const [docQuery, setDocQuery] = useState(
    initialVerifyDocCode || SAMPLE_VERIFIABLE_DOCUMENTS[0].docNumber
  );
  const [hashInput, setHashInput] = useState('');
  const [verifyingDoc, setVerifyingDoc] = useState(false);
  const [docResult, setDocResult] = useState<{
    record: VerifiableDocumentRecord;
    source: 'firestore' | 'sample';
    digestValid: boolean;
  } | null>({
    record: SAMPLE_VERIFIABLE_DOCUMENTS[0],
    source: 'sample',
    digestValid: true,
  });
  const [notFoundDoc, setNotFoundDoc] = useState<string | null>(null);

  const runShipmentLookup = async (codeToCheck: string) => {
    const trimmed = codeToCheck.trim().toUpperCase();
    if (!trimmed) return;
    setSearchingShipment(true);
    setNotFoundCode(null);
    try {
      const result = await lookupShipmentByCode(trimmed);
      setShipmentResult(result);
      if (!result) {
        setNotFoundCode(trimmed);
      }
    } catch {
      setNotFoundCode(trimmed);
    } finally {
      setSearchingShipment(false);
    }
  };

  const runDocVerification = async (docNumberToCheck: string) => {
    const trimmed = docNumberToCheck.trim().toUpperCase();
    if (!trimmed) return;
    setVerifyingDoc(true);
    setNotFoundDoc(null);
    try {
      const result = await lookupVerifiableDocument(trimmed);
      setDocResult(result);
      if (!result) {
        setNotFoundDoc(trimmed);
      }
    } catch {
      setNotFoundDoc(trimmed);
    } finally {
      setVerifyingDoc(false);
    }
  };

  useEffect(() => {
    if (initialTrackingCode) {
      setLookupTab('shipment');
      setTrackingQuery(initialTrackingCode);
      void runShipmentLookup(initialTrackingCode);
    }
  }, [initialTrackingCode]);

  useEffect(() => {
    if (initialVerifyDocCode) {
      setLookupTab('verify');
      setDocQuery(initialVerifyDocCode);
      void runDocVerification(initialVerifyDocCode);
    }
  }, [initialVerifyDocCode]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runShipmentLookup(trackingQuery);
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runDocVerification(docQuery);
  };

  const checksumMatched =
    docResult &&
    (!hashInput.trim() ||
      docResult.record.verificationHash.toLowerCase() === hashInput.trim().toLowerCase());

  return (
    <div className="bg-[#F7F7F5]">
      {/* Section 1: Shipment Tracker & Verifiable Invoice/Receipt Checker */}
      <section className="border-b border-[#E4E4E0] bg-white py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228] mb-2">
                Shipment Tracking, Verification &amp; Export Logistics
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl [text-wrap:balance]">
                Track Vessels &amp; Verify Export Invoices
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                Check live vessel milestones by Order / B/L number, or verify the authenticity and
                SHA-256 signature of any Divian Proforma Invoice or Official Payment Receipt.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <CurrencySelector currency={currency} onChangeCurrency={onChangeCurrency} />
              <button
                type="button"
                onClick={() => onNavigatePage('request')}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#C83228] px-4 text-xs font-semibold text-white hover:bg-[#AE2920] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Estimate Port CIF</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="mt-8 inline-flex rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-1">
            <button
              type="button"
              onClick={() => setLookupTab('shipment')}
              className={`inline-flex h-9 items-center gap-1.5 rounded px-4 text-xs font-semibold transition-colors cursor-pointer ${
                lookupTab === 'shipment'
                  ? 'bg-[#141619] text-white'
                  : 'text-[#5A606A] hover:text-[#141619]'
              }`}
            >
              <Ship className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Track Shipment / B/L</span>
            </button>
            <button
              type="button"
              onClick={() => setLookupTab('verify')}
              className={`inline-flex h-9 items-center gap-1.5 rounded px-4 text-xs font-semibold transition-colors cursor-pointer ${
                lookupTab === 'verify'
                  ? 'bg-[#141619] text-white'
                  : 'text-[#5A606A] hover:text-[#141619]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verify Invoice / Receipt</span>
            </button>
          </div>

          {lookupTab === 'shipment' ? (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Search Box & Quick Demo Codes */}
              <div className="rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-5 space-y-4 lg:col-span-5">
                <form onSubmit={handleTrackSubmit} className="space-y-3">
                  <label htmlFor="shipment-track-input" className="block text-xs font-medium text-[#141619]">
                    Order Reference or B/L Number
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A606A]"
                        aria-hidden="true"
                      />
                      <input
                        id="shipment-track-input"
                        type="text"
                        value={trackingQuery}
                        onChange={(e) => setTrackingQuery(e.target.value)}
                        placeholder="e.g. DAI-2026-1042"
                        className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white pl-9 pr-3 font-mono text-sm uppercase text-[#141619] focus:border-[#C83228] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={searchingShipment}
                      className="h-10 rounded-md bg-[#141619] px-5 text-xs font-semibold text-white hover:bg-[#C83228] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {searchingShipment ? 'Checking...' : 'Track'}
                    </button>
                  </div>
                </form>

                <div className="border-t border-[#E4E4E0] pt-3">
                  <p className="font-mono text-[11px] uppercase text-[#5A606A] mb-2">
                    Sample Active Shipments:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_SHIPMENTS.map((sample) => (
                      <button
                        key={sample.trackingCode}
                        type="button"
                        onClick={() => {
                          setTrackingQuery(sample.trackingCode);
                          void runShipmentLookup(sample.trackingCode);
                        }}
                        className={`h-8 rounded border px-2.5 font-mono text-xs transition-colors cursor-pointer ${
                          shipmentResult?.trackingCode === sample.trackingCode
                            ? 'border-[#141619] bg-[#141619] text-white'
                            : 'border-[#E4E4E0] bg-white text-[#141619] hover:border-[#141619]'
                        }`}
                      >
                        {sample.trackingCode}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Shipment Milestone Card */}
              <div className="rounded-lg border border-[#E4E4E0] bg-white p-6 lg:col-span-7">
                {notFoundCode ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="font-display text-base font-semibold text-[#141619]">
                      No shipment found for {notFoundCode}
                    </p>
                    <p className="text-sm text-[#5A606A]">
                      Verify your Order Reference or Bill of Lading number, or select one of the sample active shipments.
                    </p>
                  </div>
                ) : shipmentResult ? (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E0] pb-4">
                      <div>
                        <p className="font-mono text-xs text-[#C83228]">
                          {shipmentResult.trackingCode}
                          {shipmentResult.billOfLading ? ` · B/L ${shipmentResult.billOfLading}` : ''}
                        </p>
                        <h2 className="mt-1 font-display text-lg font-bold text-[#141619]">
                          {shipmentResult.summaryLabel}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#5A606A]">
                          {shipmentResult.portOfLoading} → {shipmentResult.destinationPort}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#141619]">
                          <Ship className="h-4 w-4 text-[#C83228]" aria-hidden="true" />
                          {shipmentResult.status}
                        </span>
                        <p className="mt-0.5 font-mono text-xs text-[#5A606A] tabular-nums">
                          ETA: {shipmentResult.etaDate}
                        </p>
                      </div>
                    </div>

                    {/* 5-Stage Progress Stepper */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                      {MILESTONE_STEPS.map((label, idx) => {
                        const stepNum = idx + 1;
                        const reached = stepNum <= shipmentResult.milestoneStep;
                        return (
                          <div
                            key={label}
                            className={`rounded-md border p-2.5 ${
                              reached
                                ? 'border-[#141619] bg-[#F7F7F5]'
                                : 'border-[#E4E4E0] bg-white opacity-55'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[10px] tabular-nums text-[#5A606A]">
                                0{stepNum}
                              </span>
                              {reached && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
                              )}
                            </div>
                            <p className="mt-1 text-xs font-medium text-[#141619] leading-snug">{label}</p>
                          </div>
                        );
                      })}
                    </div>

                    <dl className="grid grid-cols-1 gap-4 border-t border-[#E4E4E0] pt-4 text-xs sm:grid-cols-3">
                      <div>
                        <dt className="text-[#5A606A]">Assigned Vessel</dt>
                        <dd className="font-medium text-[#141619]">
                          {shipmentResult.vesselName || 'Pending Vessel Allocation'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#5A606A]">Freight Mode</dt>
                        <dd className="font-medium text-[#141619]">{shipmentResult.shippingMethod}</dd>
                      </div>
                      <div>
                        <dt className="text-[#5A606A]">Latest Milestone Note</dt>
                        <dd className="font-medium text-[#141619]">
                          {shipmentResult.updatedLabel || shipmentResult.status}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Verifier Search Form */}
              <div className="rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-5 space-y-4 lg:col-span-5">
                <form onSubmit={handleVerifySubmit} className="space-y-3">
                  <div>
                    <label htmlFor="doc-verify-input" className="block text-xs font-medium text-[#141619] mb-1">
                      Invoice or Receipt Document Number
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <FileCheck2
                          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A606A]"
                          aria-hidden="true"
                        />
                        <input
                          id="doc-verify-input"
                          type="text"
                          value={docQuery}
                          onChange={(e) => setDocQuery(e.target.value)}
                          placeholder="e.g. INV-DAI-2026-1042 or RCT-..."
                          className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white pl-9 pr-3 font-mono text-sm uppercase text-[#141619] focus:border-[#C83228] focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={verifyingDoc}
                        className="h-10 rounded-md bg-[#141619] px-5 text-xs font-semibold text-white hover:bg-[#C83228] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {verifyingDoc ? 'Verifying...' : 'Verify'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="doc-hash-input" className="block text-xs font-medium text-[#5A606A] mb-1">
                      Optional SHA-256 Seal Check (paste from PDF)
                    </label>
                    <input
                      id="doc-hash-input"
                      type="text"
                      value={hashInput}
                      onChange={(e) => setHashInput(e.target.value)}
                      placeholder="Optional 64-char SHA-256 hex digest..."
                      className="h-9 w-full rounded-md border border-[#E4E4E0] bg-white px-3 font-mono text-xs text-[#141619] focus:border-[#C83228] focus:outline-none"
                    />
                  </div>
                </form>

                <div className="border-t border-[#E4E4E0] pt-3">
                  <p className="font-mono text-[11px] uppercase text-[#5A606A] mb-2">
                    Sample Verified Documents:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_VERIFIABLE_DOCUMENTS.map((docItem) => (
                      <button
                        key={docItem.docNumber}
                        type="button"
                        onClick={() => {
                          setDocQuery(docItem.docNumber);
                          setHashInput('');
                          void runDocVerification(docItem.docNumber);
                        }}
                        className={`h-8 rounded border px-2.5 font-mono text-xs transition-colors cursor-pointer ${
                          docResult?.record.docNumber === docItem.docNumber
                            ? 'border-[#141619] bg-[#141619] text-white'
                            : 'border-[#E4E4E0] bg-white text-[#141619] hover:border-[#141619]'
                        }`}
                      >
                        {docItem.docNumber}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Verification Certificate Panel */}
              <div className="rounded-lg border border-[#E4E4E0] bg-white p-6 lg:col-span-7">
                {notFoundDoc ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="font-display text-base font-semibold text-[#C83228]">
                      Document {notFoundDoc} Not Found on Divian Ledger
                    </p>
                    <p className="text-sm text-[#5A606A]">
                      Confirm the exact Document Number (`INV-...` or `RCT-...`) printed under the QR seal, or
                      contact our Yokohama Export Desk.
                    </p>
                  </div>
                ) : docResult ? (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E0] pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <ShieldCheck
                            className={`h-5 w-5 ${
                              docResult.digestValid && checksumMatched ? 'text-emerald-700' : 'text-[#C83228]'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`font-mono text-xs font-semibold uppercase ${
                              docResult.digestValid && checksumMatched ? 'text-emerald-700' : 'text-[#C83228]'
                            }`}
                          >
                            {!checksumMatched
                              ? 'SHA-256 Digest Mismatch'
                              : docResult.digestValid
                                ? `Authentic ${docResult.record.docType} Verified`
                                : 'Signature Check Warning'}
                          </span>
                        </div>
                        <h2 className="mt-1 font-display text-lg font-bold text-[#141619]">
                          {docResult.record.docNumber} · {docResult.record.itemSummary}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#5A606A]">
                          Order Ref {docResult.record.orderNumber} · Issued {docResult.record.issuedAt}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="inline-block rounded border border-[#141619] bg-[#F7F7F5] px-2.5 py-1 font-mono text-xs font-semibold text-[#141619]">
                          {docResult.record.status}
                        </span>
                        <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#141619]">
                          {formatMoney(docResult.record.totalUsd, currency)}
                        </p>
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
                      <div>
                        <dt className="text-[#5A606A]">Consignee (Masked)</dt>
                        <dd className="font-mono font-medium text-[#141619]">
                          {docResult.record.consigneeInitials}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#5A606A]">Destination Port</dt>
                        <dd className="font-medium text-[#141619]">{docResult.record.portName}</dd>
                      </div>
                      <div>
                        <dt className="text-[#5A606A]">Shipping Method</dt>
                        <dd className="font-medium text-[#141619]">{docResult.record.shippingMethod}</dd>
                      </div>
                      <div>
                        <dt className="text-[#5A606A]">Manifest Count</dt>
                        <dd className="font-mono tabular-nums font-medium text-[#141619]">
                          {docResult.record.itemCount} {docResult.record.itemCount === 1 ? 'unit' : 'units'}
                        </dd>
                      </div>
                      {docResult.record.paymentRef && (
                        <div>
                          <dt className="text-[#5A606A]">Bank / T/T Ref</dt>
                          <dd className="font-mono font-semibold text-emerald-700">
                            {docResult.record.paymentRef}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-[#5A606A]">Verification Source</dt>
                        <dd className="font-mono text-[#141619]">
                          {docResult.source === 'firestore' ? 'Live Firestore Ledger' : 'Demo Registry'}
                        </dd>
                      </div>
                    </dl>

                    <div className="rounded border border-[#E4E4E0] bg-[#F7F7F5] p-3">
                      <span className="block font-mono text-[10px] uppercase text-[#5A606A]">
                        SHA-256 Cryptographic Document Digest
                      </span>
                      <code className="mt-1 block break-all font-mono text-[11px] text-[#141619]">
                        {docResult.record.verificationHash}
                      </code>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E0] pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setLookupTab('shipment');
                          setTrackingQuery(docResult.record.orderNumber);
                          void runShipmentLookup(docResult.record.orderNumber);
                        }}
                        className="h-9 rounded border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                      >
                        Track Linked Shipment ({docResult.record.orderNumber})
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void printProformaInvoice({
                            invoiceNumber: docResult.record.docNumber,
                            orderNumber: docResult.record.orderNumber,
                            docType: docResult.record.docType,
                            status: docResult.record.status,
                            issuedDate: docResult.record.issuedAt,
                            consigneeName: `${docResult.record.consigneeInitials} (Verified Ledger Record)`,
                            portLabel: docResult.record.portName,
                            shippingMethod: docResult.record.shippingMethod,
                            currency,
                            rows: [
                              {
                                description: docResult.record.itemSummary,
                                code: `Order ${docResult.record.orderNumber} · ${docResult.record.itemCount} item(s)`,
                                qty: docResult.record.itemCount,
                                unitUsd: Math.round(docResult.record.totalUsd / Math.max(1, docResult.record.itemCount)),
                                totalUsd: docResult.record.totalUsd,
                              },
                            ],
                            freightUsd: 0,
                            totalUsd: docResult.record.totalUsd,
                            paymentMethod: docResult.record.paymentMethod,
                            paymentRef: docResult.record.paymentRef,
                            verificationHash: docResult.record.verificationHash,
                            notes: 'Verified duplicate copy retrieved from Divian Auto Imports public verification registry.',
                          })
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded bg-[#141619] px-3.5 text-xs font-semibold text-white hover:bg-[#C83228] transition-colors cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Print Verified Certificate</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* 3-Column Inspection & Compliance Protocol */}
          <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-3 border-t border-[#E4E4E0] pt-10">
            <div>
              <p className="font-mono text-xs text-[#5A606A] mb-2">01. Pre-Bid Physical Verification</p>
              <h2 className="font-display text-lg font-semibold text-[#141619]">
                Translated Auction Sheets &amp; Underbody Photos
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                Every vehicle carries an English-translated USS, TAA, or HAA grading sheet alongside frame rail
                checks, paint meter readings, and cold-start engine diagnostics before bidding.
              </p>
            </div>

            <div>
              <p className="font-mono text-xs text-[#5A606A] mb-2">02. Compliance &amp; Deregistration</p>
              <h2 className="font-display text-lg font-semibold text-[#141619]">
                Export Certificates &amp; JEVIC / JAAI Clearance
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                We handle MLIT export deregistration, radiation screening, and destination-specific roadworthiness
                and odometer certificates required by customs in Africa, the UK, Caribbean, and Oceania.
              </p>
            </div>

            <div>
              <p className="font-mono text-xs text-[#5A606A] mb-2">03. Verifiable Invoices &amp; Receipts</p>
              <h2 className="font-display text-lg font-semibold text-[#141619]">
                QR-Sealed Proformas &amp; Bank-Settled Receipts
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                Every Proforma Invoice and Official Payment Receipt embeds a SHA-256 verification digest and QR
                code verifiable by customs brokers, clearing agents, and banks online.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Global Destination Port Rate Schedule Table */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#5A606A] mb-1">
                Weekly Sailing Lines
              </p>
              <h2 className="font-display text-2xl font-bold text-[#141619]">
                Destination Port Tariffs &amp; Transit Schedule
              </h2>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E4E4E0] bg-white">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E4E4E0] bg-[#F7F7F5] text-xs font-medium text-[#5A606A]">
                  <th className="px-4 py-3.5">Destination Port</th>
                  <th className="px-4 py-3.5">Ro-Ro Base / CBM Rate</th>
                  <th className="px-4 py-3.5">20ft Container</th>
                  <th className="px-4 py-3.5">Mandatory Inspection</th>
                  <th className="px-4 py-3.5">Parts Air / kg</th>
                  <th className="px-4 py-3.5">Est. Transit</th>
                  <th className="px-4 py-3.5 text-right">Calculator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E0]">
                {DESTINATION_PORTS.map((port) => {
                  const isActive = port.id === selectedPortId;
                  return (
                    <tr
                      key={port.id}
                      className={isActive ? 'bg-[#F7F7F5]' : 'hover:bg-[#F7F7F5]/60'}
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-display font-semibold text-[#141619]">{port.city}</p>
                        <p className="text-xs text-[#5A606A]">{port.country}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#141619]">
                        {formatMoney(port.roroUsd, currency)} · {formatMoney(port.roroRatePerCbmUsd, currency)}/m³
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#141619]">
                        {formatMoney(port.containerUsd, currency)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#5A606A]">
                        <span>{port.mandatoryInspectionLabel}</span>
                        <span className="ml-1.5 font-mono tabular-nums text-[#141619]">
                          ({formatMoney(port.mandatoryInspectionFeeUsd, currency)})
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#141619]">
                        {formatMoney(port.partsAirExpressPerKgUsd, currency)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#5A606A]">
                        {port.transitDays}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectPortForRequest(port.id)}
                          className="inline-flex h-8 items-center rounded border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] hover:bg-[#141619] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Use in Request CIF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
