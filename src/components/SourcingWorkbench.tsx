import React, {useEffect, useState} from 'react';
import {User} from 'firebase/auth';
import {CheckCircle2, MessageCircle} from 'lucide-react';
import {DESTINATION_PORTS, formatMoney} from '../data/inventory';
import {CurrencyCode, SourcingRequest} from '../types/catalog';
import {saveSourcingRequestToFirestore} from '../utils/firestoreService';
import {buildWhatsAppInquiryUrl} from '../utils/proformaExport';

interface SourcingWorkbenchProps {
  currency: CurrencyCode;
  selectedPortId: string;
  user: User | null;
  onRequestSignIn: () => Promise<void>;
  onChangePortId: (portId: string) => void;
}

export const SourcingWorkbench: React.FC<SourcingWorkbenchProps> = ({
  currency,
  selectedPortId,
  user,
  onRequestSignIn,
  onChangePortId,
}) => {
  const [requestType, setRequestType] = useState<'Used Vehicle' | 'Spare Parts Batch' | 'Half-Cut / Engine'>(
    'Used Vehicle'
  );
  const [makeModelOrPart, setMakeModelOrPart] = useState('');
  const [chassisOrOem, setChassisOrOem] = useState('');
  const [minGradeOrCondition, setMinGradeOrCondition] = useState('Grade 4.0+ (Clean History)');
  const [budgetUsd, setBudgetUsd] = useState(18500);
  const [shippingMode, setShippingMode] = useState<'roro' | 'container'>('roro');
  const [buyerEmail, setBuyerEmail] = useState(user?.email || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [persistedInCloud, setPersistedInCloud] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<SourcingRequest | null>(null);

  useEffect(() => {
    if (user?.email && !buyerEmail) {
      setBuyerEmail(user.email);
    }
  }, [user, buyerEmail]);

  const selectedPort = DESTINATION_PORTS.find((p) => p.id === selectedPortId) ?? DESTINATION_PORTS[0];
  const auctionHandlingUsd = requestType === 'Spare Parts Batch' ? 280 : 680;
  const freightUsd =
    requestType === 'Spare Parts Batch'
      ? Math.round(selectedPort.partsAirExpressPerKgUsd * 25)
      : shippingMode === 'roro'
        ? selectedPort.roroUsd
        : selectedPort.containerUsd;
  const insuranceUsd = Math.round(budgetUsd * 0.015);
  const estimatedCifUsd = budgetUsd + auctionHandlingUsd + freightUsd + insuranceUsd;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!makeModelOrPart.trim() || !buyerEmail.trim()) {
      setErrorMsg('Please enter the target vehicle/part description and your email address.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);

    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const reqObj: SourcingRequest = {
      referenceId: `SRC-2026-${randomDigits}`,
      requestType,
      makeModelOrPart: makeModelOrPart.trim(),
      chassisOrOem: chassisOrOem.trim() || 'To be matched at auction',
      minGradeOrCondition,
      budgetUsd,
      portId: selectedPort.id,
      buyerEmail: buyerEmail.trim(),
      submittedAt: new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
    };

    try {
      let saved = false;
      if (user?.emailVerified) {
        await saveSourcingRequestToFirestore(reqObj);
        saved = true;
      }
      setPersistedInCloud(saved);
      setSubmittedRequest(reqObj);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save sourcing brief.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="sourcing" className="border-t border-[#E4E4E0] bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl">
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228] mb-2">
            Direct USS &amp; TAA Auction Desk
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl [text-wrap:balance]">
            Custom Vehicle &amp; Parts Sourcing With Live Landed Cost
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#5A606A]">
            Need a specific chassis code, nose-cut, or bulk OEM parts manifest not listed in ready stock?
            Estimate your landed CIF cost and dispatch our Yokohama inspectors to bid directly on your behalf.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left: Sourcing Brief Form */}
          <div className="rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-6 sm:p-8 lg:col-span-7">
            {submittedRequest ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-[#141619] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-mono text-xs font-medium text-[#C83228]">
                      Reference {submittedRequest.referenceId}
                    </p>
                    <h3 className="font-display text-xl font-bold text-[#141619]">
                      Sourcing Brief Logged With Yokohama Desk
                    </h3>
                    <p className="mt-1 text-sm text-[#5A606A]">
                      {persistedInCloud
                        ? `Saved to your account ledger. Updates & translated auction sheets will be sent to `
                        : `Prepared for auction review. Translated sheets will be sent to `}
                      <span className="font-medium text-[#141619]">{submittedRequest.buyerEmail}</span>.
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-4 border-t border-b border-[#E4E4E0] py-4 text-sm">
                  <div>
                    <dt className="text-xs text-[#5A606A]">Sourcing Category</dt>
                    <dd className="font-medium text-[#141619]">{submittedRequest.requestType}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Target Model / Part</dt>
                    <dd className="font-medium text-[#141619]">{submittedRequest.makeModelOrPart}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Chassis / OEM Code</dt>
                    <dd className="font-mono text-[#141619]">{submittedRequest.chassisOrOem}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Target FOB Cap</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#141619]">
                      {formatMoney(submittedRequest.budgetUsd, currency)}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedRequest(null);
                      setMakeModelOrPart('');
                      setChassisOrOem('');
                    }}
                    className="h-10 rounded-md border border-[#E4E4E0] bg-white px-4 py-2 text-sm font-medium text-[#141619] hover:bg-zinc-50 transition-colors cursor-pointer"
                  >
                    Submit Another Request
                  </button>
                  <a
                    href={buildWhatsAppInquiryUrl(
                      `Hello Divian Auto Imports Yokohama Desk, please review my sourcing brief ${submittedRequest.referenceId}: ${submittedRequest.requestType} — ${submittedRequest.makeModelOrPart} (${submittedRequest.chassisOrOem}), Cap ${formatMoney(submittedRequest.budgetUsd, currency)} FOB, Dest: ${selectedPort.city}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#141619] px-4 text-sm font-medium text-white hover:bg-[#C83228] transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Send Brief via WhatsApp</span>
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5" noValidate>
                {!user && (
                  <div className="flex items-center justify-between gap-3 rounded-md border border-[#E4E4E0] bg-white px-4 py-2.5 text-xs">
                    <span className="text-[#5A606A]">
                      Sign in with Google to save sourcing briefs &amp; live auction status in your portal.
                    </span>
                    <button
                      type="button"
                      onClick={() => void onRequestSignIn()}
                      className="shrink-0 rounded border border-[#141619] px-2.5 py-1 font-semibold text-[#141619] hover:bg-[#141619] hover:text-white cursor-pointer"
                    >
                      Sign In
                    </button>
                  </div>
                )}
                {/* Segmented Request Type Switcher */}
                <div>
                  <span className="block text-xs font-medium text-[#141619] mb-2">
                    01. Sourcing Category
                  </span>
                  <div className="grid grid-cols-1 gap-1.5 rounded-md border border-[#E4E4E0] bg-white p-1 sm:grid-cols-3">
                    {(['Used Vehicle', 'Spare Parts Batch', 'Half-Cut / Engine'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setRequestType(type)}
                        className={`h-9 rounded px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          requestType === type
                            ? 'bg-[#141619] text-white'
                            : 'text-[#5A606A] hover:text-[#141619]'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sourcing-target" className="block text-xs font-medium text-[#141619] mb-1.5">
                      02. Make, Model, or Part Description
                    </label>
                    <input
                      id="sourcing-target"
                      type="text"
                      required
                      value={makeModelOrPart}
                      onChange={(e) => setMakeModelOrPart(e.target.value)}
                      placeholder={
                        requestType === 'Spare Parts Batch'
                          ? 'e.g. Hilux 1GD Injector Set (x4)'
                          : 'e.g. 2019 Toyota Land Cruiser 200 ZX'
                      }
                      className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] placeholder:text-zinc-400 focus:border-[#C83228] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="sourcing-code" className="block text-xs font-medium text-[#141619] mb-1.5">
                      03. Chassis Code or OEM Part Number
                    </label>
                    <input
                      id="sourcing-code"
                      type="text"
                      value={chassisOrOem}
                      onChange={(e) => setChassisOrOem(e.target.value)}
                      placeholder="e.g. URJ202W or 23670-0E010"
                      className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 font-mono text-sm text-[#141619] placeholder:text-zinc-400 focus:border-[#C83228] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sourcing-grade" className="block text-xs font-medium text-[#141619] mb-1.5">
                      04. Minimum Condition / Grade
                    </label>
                    <select
                      id="sourcing-grade"
                      value={minGradeOrCondition}
                      onChange={(e) => setMinGradeOrCondition(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] focus:border-[#C83228] focus:outline-none"
                    >
                      <option value="Grade 4.5+ (Low Mileage)">Grade 4.5+ (Low Mileage)</option>
                      <option value="Grade 4.0+ (Clean History)">Grade 4.0+ (Clean History)</option>
                      <option value="Grade 3.5 (Value Fleet)">Grade 3.5 (Value Fleet)</option>
                      <option value="OEM Genuine New Only">OEM Genuine New Only</option>
                      <option value="Tested Japanese Dismantler Pull">Tested Japanese Dismantler Pull</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sourcing-port" className="block text-xs font-medium text-[#141619] mb-1.5">
                      05. Destination Port
                    </label>
                    <select
                      id="sourcing-port"
                      value={selectedPort.id}
                      onChange={(e) => onChangePortId(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] focus:border-[#C83228] focus:outline-none"
                    >
                      {DESTINATION_PORTS.map((port) => (
                        <option key={port.id} value={port.id}>
                          {port.city}, {port.country}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="sourcing-budget" className="text-xs font-medium text-[#141619]">
                      06. Target Max FOB Budget (USD)
                    </label>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#141619]">
                      {formatMoney(budgetUsd, currency)}
                    </span>
                  </div>
                  <input
                    id="sourcing-budget"
                    type="range"
                    min={1500}
                    max={75000}
                    step={500}
                    value={budgetUsd}
                    onChange={(e) => setBudgetUsd(Number(e.target.value))}
                    className="w-full accent-[#C83228] cursor-pointer"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-[#5A606A]">
                    <span>$1,500</span>
                    <span>$35,000</span>
                    <span>$75,000</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
                  <div>
                    <label htmlFor="sourcing-email" className="block text-xs font-medium text-[#141619] mb-1.5">
                      07. Buyer Email for Auction Sheets
                    </label>
                    <input
                      id="sourcing-email"
                      type="email"
                      required
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      placeholder="imports@company.com"
                      className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm text-[#141619] placeholder:text-zinc-400 focus:border-[#C83228] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-10 w-full rounded-md bg-[#C83228] px-5 py-2 text-sm font-semibold text-white hover:bg-[#AE2920] disabled:opacity-60 transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {submitting ? 'Logging Brief...' : 'Request Sourcing Shortlist'}
                  </button>
                </div>

                {errorMsg && (
                  <p role="alert" className="text-xs font-medium text-[#C83228]">
                    {errorMsg}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Right: Live CIF Landed Cost Breakdown Card */}
          <div className="rounded-lg border border-[#E4E4E0] bg-[#141619] p-6 sm:p-8 text-white lg:col-span-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <p className="font-mono text-xs text-zinc-400">Yokohama / Kobe Export Desk</p>
                <h3 className="font-display text-lg font-semibold text-white">
                  CIF Landed Cost Estimate
                </h3>
              </div>
              <span className="font-mono text-xs text-zinc-400">{selectedPort.transitDays}</span>
            </div>

            {requestType !== 'Spare Parts Batch' && (
              <div className="mt-5">
                <span className="block text-xs text-zinc-400 mb-2">Vessel Shipping Method</span>
                <div className="grid grid-cols-2 gap-1.5 rounded-md bg-zinc-900 p-1 border border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setShippingMode('roro')}
                    className={`h-9 rounded text-xs font-medium transition-colors cursor-pointer ${
                      shippingMode === 'roro' ? 'bg-white text-[#141619]' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Ro-Ro Vessel
                  </button>
                  <button
                    type="button"
                    onClick={() => setShippingMode('container')}
                    className={`h-9 rounded text-xs font-medium transition-colors cursor-pointer ${
                      shippingMode === 'container' ? 'bg-white text-[#141619]' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    20ft Container
                  </button>
                </div>
              </div>
            )}

            <dl className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between text-zinc-300">
                <dt>Target Auction / Parts FOB</dt>
                <dd className="font-mono tabular-nums text-white">{formatMoney(budgetUsd, currency)}</dd>
              </div>
              <div className="flex justify-between text-zinc-300">
                <dt>Auction Bid, Deregistration &amp; Yard Fee</dt>
                <dd className="font-mono tabular-nums text-white">{formatMoney(auctionHandlingUsd, currency)}</dd>
              </div>
              <div className="flex justify-between text-zinc-300">
                <dt>
                  {requestType === 'Spare Parts Batch'
                    ? `Air Express Freight (25 kg est. to ${selectedPort.city})`
                    : `${shippingMode === 'roro' ? 'Ro-Ro' : 'Container'} Freight to ${selectedPort.city}`}
                </dt>
                <dd className="font-mono tabular-nums text-white">{formatMoney(freightUsd, currency)}</dd>
              </div>
              <div className="flex justify-between text-zinc-300">
                <dt>All-Risk Marine Insurance (1.5%)</dt>
                <dd className="font-mono tabular-nums text-white">{formatMoney(insuranceUsd, currency)}</dd>
              </div>

              <div className="flex items-baseline justify-between border-t border-zinc-800 pt-4">
                <dt className="font-display text-base font-semibold text-white">Estimated Total CIF</dt>
                <dd className="font-mono text-2xl font-semibold tabular-nums text-white">
                  {formatMoney(estimatedCifUsd, currency)}
                </dd>
              </div>
            </dl>

            <p className="mt-5 border-t border-zinc-800 pt-4 text-xs leading-relaxed text-zinc-400">
              Quotes include Japanese customs clearance, English auction sheet translation, and original Bill of
              Lading couriered via DHL. Local import duties at {selectedPort.city} are paid upon arrival.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
