import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {DESTINATION_PORTS, formatMoney} from '../data/inventory';
import {
  CatalogItem,
  CurrencyCode,
  ShippingMethod,
  SparePartItem,
  VehicleDimensions,
  VehicleItem,
} from '../types/catalog';
import {
  buildPartWhatsAppMessage,
  buildVehicleWhatsAppMessage,
  buildWhatsAppInquiryUrl,
  printProformaInvoice,
} from '../utils/proformaExport';
import {calculateExportShipping, OriginYard} from '../utils/shippingCalculator';
import {MediaFrame} from './TechnicalArtwork';

interface ItemDetailModalProps {
  item: CatalogItem | null;
  currency: CurrencyCode;
  selectedPortId: string;
  onChangePortId: (portId: string) => void;
  onClose: () => void;
  onAddVehicle: (vehicle: VehicleItem, paymentMode: 'deposit' | 'full') => void;
  onAddPart: (part: SparePartItem, quantity: number) => void;
  onNavigateItem?: (direction: 'prev' | 'next') => void;
  positionLabel?: string;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  currency,
  selectedPortId,
  onChangePortId,
  onClose,
  onAddVehicle,
  onAddPart,
  onNavigateItem,
  positionLabel,
}) => {
  const [paymentMode, setPaymentMode] = useState<'deposit' | 'full'>('deposit');
  const [partQty, setPartQty] = useState(1);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('roro');
  const [originYard, setOriginYard] = useState<OriginYard>('Yokohama Yard');
  const [showCustomDims, setShowCustomDims] = useState(false);
  const [customDims, setCustomDims] = useState<VehicleDimensions>({
    lengthMm: 4545,
    widthMm: 1755,
    heightMm: 1340,
    curbWeightKg: 1500,
  });
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const specsRef = useRef<HTMLDivElement>(null);
  const auctionRef = useRef<HTMLDivElement>(null);
  const calculatorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (item && item.kind === 'vehicle') {
      setCustomDims(item.dimensions);
      setOriginYard(item.portLocation);
      setActiveImageIndex(0);
      setShowCustomDims(false);
    } else {
      setPartQty(1);
    }
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const port = DESTINATION_PORTS.find((p) => p.id === selectedPortId) ?? DESTINATION_PORTS[0];

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  if (item.kind === 'vehicle') {
    const galleryImages =
      item.images && item.images.length > 0 ? item.images : item.imageSrc ? [item.imageSrc] : [];
    const activeImageSrc = galleryImages[activeImageIndex] ?? item.imageSrc;

    const shippingQuote = calculateExportShipping({
      fobUsd: item.fobUsd,
      dimensions: customDims,
      originYard,
      destinationPort: port,
      shippingMethod,
    });

    const stepPhoto = (delta: number) => {
      if (galleryImages.length <= 1) return;
      setActiveImageIndex((prev) => (prev + delta + galleryImages.length) % galleryImages.length);
    };

    const scrollToSection = (ref: React.RefObject<HTMLDivElement | null>) => {
      ref.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    };

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        onClick={handleBackdropClick}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-[2px]"
      >
        <div className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-[#E4E4E0] bg-white shadow-xl">
          {/* Modal Header with Prev/Next Vehicle Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E0] px-5 py-3.5 sm:px-6">
            <div className="min-w-0">
              <p className="font-mono text-xs text-[#5A606A]">
                {item.inspection.auctionHouse} · Lot #{item.inspection.lotNumber} · {item.portLocation} · {item.steering}
              </p>
              <h2 id="detail-modal-title" className="font-display text-lg sm:text-xl font-bold text-[#141619] truncate">
                {item.year} {item.make} {item.model} {item.trim}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onNavigateItem && (
                <div className="flex items-center gap-1 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-1">
                  <button
                    type="button"
                    onClick={() => onNavigateItem('prev')}
                    aria-label="Previous inventory listing"
                    className="inline-flex h-8 w-8 items-center justify-center rounded text-[#141619] hover:bg-white transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {positionLabel && (
                    <span className="px-2 font-mono text-xs tabular-nums text-[#5A606A]">
                      {positionLabel}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigateItem('next')}
                    aria-label="Next inventory listing"
                    className="inline-flex h-8 w-8 items-center justify-center rounded text-[#141619] hover:bg-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close vehicle inspection sheet"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] text-[#5A606A] hover:bg-[#F7F7F5] hover:text-[#141619] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Quick Section Jump Strip inside Modal */}
          <div className="flex items-center gap-5 overflow-x-auto border-b border-[#E4E4E0] bg-[#F7F7F5] px-5 py-2 text-xs font-medium text-[#5A606A] sm:px-6">
            <button
              type="button"
              onClick={() => scrollToSection(specsRef)}
              className="hover:text-[#141619] whitespace-nowrap cursor-pointer"
            >
              Engine &amp; Dimensions
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(auctionRef)}
              className="hover:text-[#141619] whitespace-nowrap cursor-pointer"
            >
              Auction Sheet
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(calculatorRef)}
              className="text-[#C83228] hover:underline whitespace-nowrap cursor-pointer"
            >
              Shipping &amp; CIF Calculator
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="grid grid-cols-1 gap-8 overflow-y-auto p-5 sm:p-6 lg:grid-cols-12">
            {/* Left Gallery + Engine Specs + Japanese Auction Sheet */}
            <div className="space-y-6 lg:col-span-7">
              <div className="relative overflow-hidden rounded-md border border-[#E4E4E0]">
                <MediaFrame
                  src={activeImageSrc}
                  alt={`${item.year} ${item.make} ${item.model}`}
                  codeLabel={item.chassisCode}
                  blueprintVariant={item.blueprintVariant}
                  cropScreenshot={item.cropScreenshot}
                />

                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepPhoto(-1)}
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#141619] shadow hover:bg-white cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepPhoto(1)}
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#141619] shadow hover:bg-white cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <div className="pointer-events-none absolute bottom-3 right-3 rounded bg-black/65 px-2 py-0.5 font-mono text-[11px] tabular-nums text-white">
                      {activeImageIndex + 1} / {galleryImages.length}
                    </div>
                  </>
                )}
              </div>

              {galleryImages.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {galleryImages.map((src, idx) => (
                    <button
                      key={`${src.slice(0, 24)}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={`h-16 w-22 overflow-hidden rounded border transition-all cursor-pointer ${
                        activeImageIndex === idx
                          ? 'border-[#C83228] ring-2 ring-[#C83228]/30'
                          : 'border-[#E4E4E0] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={src}
                        alt={`View ${idx + 1}`}
                        className={`h-full w-full object-cover ${
                          item.cropScreenshot ? 'object-[50%_54%] scale-[1.08]' : 'object-center'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Technical Specifications & Dimensions Table */}
              <div ref={specsRef} className="scroll-mt-4">
                <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-[#141619] mb-3">
                  Engine, Drivetrain &amp; Dimensional Specifications
                </h3>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[#E4E4E0] pt-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-[#5A606A]">Chassis Code</dt>
                    <dd className="font-mono font-medium text-[#141619]">{item.chassisCode}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Engine &amp; Aspiration</dt>
                    <dd className="font-mono font-medium text-[#141619]">
                      {item.engineSpecs.engineCode} · {item.engineSpecs.aspiration}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Output &amp; Displacement</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#141619]">
                      {item.engineSpecs.horsepowerPs} PS / {item.engineSpecs.displacementCc.toLocaleString()} cc
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Odometer</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#141619]">
                      {item.mileageKm.toLocaleString()} km
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Transmission</dt>
                    <dd className="font-medium text-[#141619]">{item.engineSpecs.transmission}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Drivetrain / Fuel</dt>
                    <dd className="font-medium text-[#141619]">
                      {item.engineSpecs.drivetrain} · {item.engineSpecs.fuel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Dimensions (L × W × H)</dt>
                    <dd className="font-mono tabular-nums text-xs font-medium text-[#141619]">
                      {item.dimensions.lengthMm} × {item.dimensions.widthMm} × {item.dimensions.heightMm} mm
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Curb Weight</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#141619]">
                      {item.dimensions.curbWeightKg.toLocaleString()} kg
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A606A]">Exterior Paint</dt>
                    <dd className="font-medium text-[#141619]">{item.exteriorColor}</dd>
                  </div>
                </dl>
              </div>

              {/* Official Auction Inspection Sheet Summary */}
              <div ref={auctionRef} className="scroll-mt-4 border-t border-[#E4E4E0] pt-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-[#141619]">
                    Auction Inspection Sheet Translation
                  </h3>
                  <span className="font-mono text-xs font-medium text-[#141619]">
                    Grade {item.inspection.overallGrade} · Ext {item.inspection.exteriorGrade} / Int {item.inspection.interiorGrade}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 border border-[#E4E4E0] bg-[#F7F7F5] p-4 rounded-md sm:grid-cols-3">
                  <div>
                    <span className="block text-[11px] text-[#5A606A]">Front Bumper</span>
                    <span className="font-mono text-sm font-medium text-[#141619]">{item.inspection.panelMarks.frontBumper}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#5A606A]">Bonnet / Hood</span>
                    <span className="font-mono text-sm font-medium text-[#141619]">{item.inspection.panelMarks.hood}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#5A606A]">Left Flank</span>
                    <span className="font-mono text-sm font-medium text-[#141619]">{item.inspection.panelMarks.leftSide}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#5A606A]">Right Flank</span>
                    <span className="font-mono text-sm font-medium text-[#141619]">{item.inspection.panelMarks.rightSide}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#5A606A]">Roof Panel</span>
                    <span className="font-mono text-sm font-medium text-[#141619]">{item.inspection.panelMarks.roof}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#5A606A]">Rear Quarter</span>
                    <span className="font-mono text-sm font-medium text-[#141619]">{item.inspection.panelMarks.rearQuarter}</span>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-sm text-[#5A606A]">
                  <p>
                    <strong className="font-medium text-[#141619]">Frame &amp; Underbody:</strong>{' '}
                    {item.inspection.frameCondition}
                  </p>
                  <p>
                    <strong className="font-medium text-[#141619]">Inspector Notes:</strong>{' '}
                    {item.inspection.inspectorNotes}
                  </p>
                  <p className="text-xs font-mono text-[#5A606A]">
                    Legend: A1 = minor hairline scuff · U1 = pin dent · Clean = original factory finish ·{' '}
                    {item.inspection.odometerVerified ? 'JEVIC Odometer Verified' : 'Unverified'}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Contiguous Purchase & Export Shipping Calculator Module */}
            <div ref={calculatorRef} className="scroll-mt-4 lg:col-span-5">
              <div className="sticky top-0 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-5 space-y-5">
                <div className="flex items-baseline justify-between border-b border-[#E4E4E0] pb-4">
                  <div>
                    <span className="block text-xs text-[#5A606A]">FOB {item.portLocation}</span>
                    <span className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">
                      {formatMoney(item.fobUsd, currency)}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#141619]">
                    {item.availability}
                  </span>
                </div>

                {/* Export Shipping Calculator Controls */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-[#141619]">
                      Japan Export Shipping Calculator
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowCustomDims((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#C83228] hover:underline cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                      {showCustomDims ? 'Lock Spec Dims' : 'Test Dimensions'}
                    </button>
                  </div>

                  {/* Calculated Volume & Weight Readout */}
                  <div className="grid grid-cols-3 gap-2 rounded-md border border-[#E4E4E0] bg-white p-2.5 text-center">
                    <div>
                      <span className="block text-[10px] text-[#5A606A]">Volume (CBM)</span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#141619]">
                        {shippingQuote.cbm.toFixed(2)} m³
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#5A606A]">Curb Weight</span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#141619]">
                        {shippingQuote.weightKg.toLocaleString()} kg
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#5A606A]">Transit Est.</span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#141619]">
                        {port.transitDays}
                      </span>
                    </div>
                  </div>

                  {showCustomDims && (
                    <div className="grid grid-cols-2 gap-2 rounded-md border border-[#E4E4E0] bg-white p-3">
                      <div>
                        <label className="block text-[11px] text-[#5A606A]">Length (mm)</label>
                        <input
                          type="number"
                          value={customDims.lengthMm}
                          onChange={(e) =>
                            setCustomDims((d) => ({...d, lengthMm: Number(e.target.value)}))
                          }
                          className="h-8 w-full rounded border border-[#E4E4E0] px-2 font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5A606A]">Width (mm)</label>
                        <input
                          type="number"
                          value={customDims.widthMm}
                          onChange={(e) =>
                            setCustomDims((d) => ({...d, widthMm: Number(e.target.value)}))
                          }
                          className="h-8 w-full rounded border border-[#E4E4E0] px-2 font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5A606A]">Height (mm)</label>
                        <input
                          type="number"
                          value={customDims.heightMm}
                          onChange={(e) =>
                            setCustomDims((d) => ({...d, heightMm: Number(e.target.value)}))
                          }
                          className="h-8 w-full rounded border border-[#E4E4E0] px-2 font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5A606A]">Weight (kg)</label>
                        <input
                          type="number"
                          value={customDims.curbWeightKg}
                          onChange={(e) =>
                            setCustomDims((d) => ({...d, curbWeightKg: Number(e.target.value)}))
                          }
                          className="h-8 w-full rounded border border-[#E4E4E0] px-2 font-mono text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label htmlFor="pdp-origin-select" className="block text-[11px] font-medium text-[#5A606A] mb-1">
                        Japanese Dispatch Port
                      </label>
                      <select
                        id="pdp-origin-select"
                        value={originYard}
                        onChange={(e) => setOriginYard(e.target.value as OriginYard)}
                        className="h-9 w-full rounded-md border border-[#E4E4E0] bg-white px-2.5 text-xs text-[#141619] focus:border-[#C83228] focus:outline-none"
                      >
                        <option value="Yokohama Yard">Yokohama Port</option>
                        <option value="Kobe Yard">Kobe Port</option>
                        <option value="Nagoya Hub">Nagoya Port</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="pdp-port-select" className="block text-[11px] font-medium text-[#5A606A] mb-1">
                        Destination Port
                      </label>
                      <select
                        id="pdp-port-select"
                        value={port.id}
                        onChange={(e) => onChangePortId(e.target.value)}
                        className="h-9 w-full rounded-md border border-[#E4E4E0] bg-white px-2.5 text-xs text-[#141619] focus:border-[#C83228] focus:outline-none"
                      >
                        {DESTINATION_PORTS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.city}, {p.country}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Shipping Method Segmented Control */}
                  <div className="grid grid-cols-3 gap-1 rounded-md border border-[#E4E4E0] bg-white p-1">
                    {(
                      [
                        {id: 'roro', label: 'Ro-Ro'},
                        {id: 'container20', label: '20ft Box'},
                        {id: 'container40', label: '40ft Shared'},
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setShippingMethod(m.id)}
                        className={`h-8 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          shippingMethod === m.id
                            ? 'bg-[#141619] text-white'
                            : 'text-[#5A606A] hover:text-[#141619]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Itemized Shipping Cost Breakdown */}
                  <dl className="space-y-1.5 text-xs pt-1">
                    <div className="flex justify-between text-[#5A606A]">
                      <dt>Vehicle FOB Price</dt>
                      <dd className="font-mono tabular-nums text-[#141619]">{formatMoney(item.fobUsd, currency)}</dd>
                    </div>
                    <div className="flex justify-between text-[#5A606A]">
                      <dt>
                        Ocean Freight <span className="font-mono text-[10px]">({shippingQuote.freightFormulaSummary})</span>
                      </dt>
                      <dd className="font-mono tabular-nums text-[#141619]">
                        {formatMoney(shippingQuote.oceanFreightUsd, currency)}
                      </dd>
                    </div>
                    {shippingQuote.weightSurchargeUsd > 0 && (
                      <div className="flex justify-between text-[#5A606A]">
                        <dt>Heavy-Weight Surcharge (&gt;1,800 kg)</dt>
                        <dd className="font-mono tabular-nums text-[#141619]">
                          {formatMoney(shippingQuote.weightSurchargeUsd, currency)}
                        </dd>
                      </div>
                    )}
                    {shippingQuote.originDrayageUsd > 0 && (
                      <div className="flex justify-between text-[#5A606A]">
                        <dt>Yard Drayage ({originYard})</dt>
                        <dd className="font-mono tabular-nums text-[#141619]">
                          {formatMoney(shippingQuote.originDrayageUsd, currency)}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between text-[#5A606A]">
                      <dt>Export Clearance &amp; Port Handling</dt>
                      <dd className="font-mono tabular-nums text-[#141619]">
                        {formatMoney(shippingQuote.portHandlingUsd, currency)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-[#5A606A]">
                      <dt>{shippingQuote.inspectionLabel}</dt>
                      <dd className="font-mono tabular-nums text-[#141619]">
                        {formatMoney(shippingQuote.inspectionFeeUsd, currency)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-[#5A606A]">
                      <dt>Marine Transit Insurance (1.5%)</dt>
                      <dd className="font-mono tabular-nums text-[#141619]">
                        {formatMoney(shippingQuote.marineInsuranceUsd, currency)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-[#E4E4E0] pt-2 text-sm font-semibold text-[#141619]">
                      <dt>Estimated Landed CIF ({port.city})</dt>
                      <dd className="font-mono tabular-nums">{formatMoney(shippingQuote.totalLandedCifUsd, currency)}</dd>
                    </div>
                  </dl>
                </div>

                {/* Payment Allocation Choice */}
                <div className="space-y-2 border-t border-[#E4E4E0] pt-4">
                  <span className="block text-xs font-medium text-[#141619]">Export Reservation Option</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMode('deposit')}
                      className={`flex flex-col items-start rounded-md border p-3 text-left transition-colors cursor-pointer ${
                        paymentMode === 'deposit'
                          ? 'border-[#C83228] bg-white'
                          : 'border-[#E4E4E0] bg-white/60 hover:bg-white'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[#141619]">Yard Hold Deposit</span>
                      <span className="font-mono text-sm tabular-nums text-[#5A606A]">
                        {formatMoney(item.depositUsd, currency)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMode('full')}
                      className={`flex flex-col items-start rounded-md border p-3 text-left transition-colors cursor-pointer ${
                        paymentMode === 'full'
                          ? 'border-[#C83228] bg-white'
                          : 'border-[#E4E4E0] bg-white/60 hover:bg-white'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[#141619]">Full FOB Invoice</span>
                      <span className="font-mono text-sm tabular-nums text-[#5A606A]">
                        {formatMoney(item.fobUsd, currency)}
                      </span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onAddVehicle(item, paymentMode);
                    onClose();
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#C83228] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE2920] transition-colors duration-150 cursor-pointer"
                >
                  Add Vehicle to Export Bag
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={buildWhatsAppInquiryUrl(
                      buildVehicleWhatsAppMessage(item, port, shippingQuote, shippingMethod, currency)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#141619] bg-white px-3 text-xs font-semibold text-[#141619] hover:bg-[#141619] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>WhatsApp Desk</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      void printProformaInvoice({
                        invoiceNumber: `CIF-${item.chassisCode}`,
                        issuedDate: new Date().toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        }),
                        consigneeName: 'Prospective Buyer / Consignee TBD',
                        portLabel: `${port.city}, ${port.country}`,
                        shippingMethod: `${shippingMethod.toUpperCase()} (${shippingQuote.cbm.toFixed(2)} m³)`,
                        currency,
                        rows: [
                          {
                            description: `${item.year} ${item.make} ${item.model} (${item.trim})`,
                            code: `Chassis ${item.chassisCode} · Lot #${item.inspection.lotNumber} · Grade ${item.inspection.overallGrade}`,
                            qty: 1,
                            unitUsd: item.fobUsd,
                            totalUsd: item.fobUsd,
                          },
                        ],
                        freightUsd: shippingQuote.oceanFreightUsd + shippingQuote.weightSurchargeUsd + shippingQuote.originDrayageUsd,
                        feesUsd:
                          shippingQuote.portHandlingUsd +
                          shippingQuote.inspectionFeeUsd +
                          shippingQuote.marineInsuranceUsd,
                        totalUsd: shippingQuote.totalLandedCifUsd,
                        notes: `Estimated landed CIF quote from ${originYard} to ${port.city}.`,
                      })
                    }
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-semibold text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Print CIF PDF</span>
                  </button>
                </div>

                <div className="space-y-1.5 border-t border-[#E4E4E0] pt-3 text-xs text-[#5A606A]">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#141619] shrink-0" aria-hidden="true" />
                    <span>{shippingQuote.volumeTierLabel} · Export Certificate included</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Ship className="h-4 w-4 text-[#141619] shrink-0" aria-hidden="true" />
                    <span>Next sailing from {originYard} within 7–10 days</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Spare Part Technical Sheet Modal
  const part = item;
  const airFreightUsd = Math.round(part.weightKg * partQty * port.partsAirExpressPerKgUsd);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="part-modal-title"
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#E4E4E0] bg-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E0] px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-xs text-[#5A606A]">
              {part.brand} · OEM {part.oemNumber} · {part.warehouse}
            </p>
            <h2 id="part-modal-title" className="font-display text-lg sm:text-xl font-bold text-[#141619] truncate">
              {part.name}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigateItem && (
              <div className="flex items-center gap-1 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-1">
                <button
                  type="button"
                  onClick={() => onNavigateItem('prev')}
                  aria-label="Previous inventory listing"
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-[#141619] hover:bg-white transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {positionLabel && (
                  <span className="px-2 font-mono text-xs tabular-nums text-[#5A606A]">
                    {positionLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateItem('next')}
                  aria-label="Next inventory listing"
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-[#141619] hover:bg-white transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close spare part technical sheet"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] text-[#5A606A] hover:bg-[#F7F7F5] hover:text-[#141619] transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 overflow-y-auto p-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="overflow-hidden rounded-md border border-[#E4E4E0]">
              <MediaFrame
                src={part.imageSrc}
                alt={part.name}
                codeLabel={part.oemNumber}
                blueprintVariant={part.blueprintVariant}
              />
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-[#141619]">
                Technical Overview &amp; Fitment
              </h3>
              <p className="text-sm leading-relaxed text-[#5A606A]">{part.specs}</p>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[#E4E4E0] pt-3 text-sm">
                <div>
                  <dt className="text-xs text-[#5A606A]">Primary OEM Number</dt>
                  <dd className="font-mono font-medium text-[#141619]">{part.oemNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5A606A]">Cross-Reference Codes</dt>
                  <dd className="font-mono text-xs font-medium text-[#141619]">
                    {part.crossRefNumbers.join(' / ')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5A606A]">Gross Export Weight</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#141619]">
                    {part.weightKg.toFixed(1)} kg
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5A606A]">HS Tariff Code</dt>
                  <dd className="font-mono font-medium text-[#141619]">{part.hsCode}</dd>
                </div>
              </dl>

              <div className="border-t border-[#E4E4E0] pt-3">
                <span className="block text-xs text-[#5A606A] mb-1.5">Verified Chassis Compatibility</span>
                <p className="text-sm font-medium text-[#141619]">
                  {part.compatibleChassis.join(' · ')}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-5 space-y-5">
              <div className="flex items-baseline justify-between border-b border-[#E4E4E0] pb-4">
                <div>
                  <span className="block text-xs text-[#5A606A]">Unit Price (Ex-Warehouse)</span>
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">
                    {formatMoney(part.unitPriceUsd, currency)}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#141619] tabular-nums">
                  {part.stockQty} in stock
                </span>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#141619]">Order Quantity</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setPartQty((q) => Math.max(1, q - 1))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] bg-white text-[#141619] hover:bg-zinc-50 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center font-mono text-base font-semibold tabular-nums text-[#141619]">
                    {partQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setPartQty((q) => Math.min(part.stockQty, q + 1))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] bg-white text-[#141619] hover:bg-zinc-50 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-[#E4E4E0] pt-3 text-sm">
                <div className="flex justify-between text-[#5A606A]">
                  <span>Parts Subtotal ({partQty}x)</span>
                  <span className="font-mono tabular-nums text-[#141619]">
                    {formatMoney(part.unitPriceUsd * partQty, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-[#5A606A]">
                  <span>DHL / Air Express ({port.city})</span>
                  <span className="font-mono tabular-nums text-[#141619]">
                    {formatMoney(airFreightUsd, currency)}
                  </span>
                </div>
                <p className="text-xs text-[#5A606A]">
                  Can also consolidate inside a vehicle container at $0 marginal ocean freight.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddPart(part, partQty);
                  onClose();
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#C83228] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE2920] transition-colors duration-150 cursor-pointer"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Add {partQty} {partQty === 1 ? 'Unit' : 'Units'} to Export Bag
              </button>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={buildWhatsAppInquiryUrl(
                    buildPartWhatsAppMessage(part, partQty, port, currency)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#141619] bg-white px-3 text-xs font-semibold text-[#141619] hover:bg-[#141619] hover:text-white transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>WhatsApp Parts</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void printProformaInvoice({
                      invoiceNumber: `PRT-${part.oemNumber}`,
                      issuedDate: new Date().toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      }),
                      consigneeName: 'Prospective Buyer / Workshop',
                      portLabel: `${port.city}, ${port.country}`,
                      shippingMethod: `DHL Air Express (${(part.weightKg * partQty).toFixed(1)} kg)`,
                      currency,
                      rows: [
                        {
                          description: `${part.brand} ${part.name}`,
                          code: `OEM ${part.oemNumber} · HS ${part.hsCode}`,
                          qty: partQty,
                          unitUsd: part.unitPriceUsd,
                          totalUsd: part.unitPriceUsd * partQty,
                        },
                      ],
                      freightUsd: airFreightUsd,
                      totalUsd: part.unitPriceUsd * partQty + airFreightUsd,
                      notes: `Dispatched from ${part.warehouse}.`,
                    })
                  }
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-semibold text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print Quote PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
