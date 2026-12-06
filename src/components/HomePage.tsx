import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  Mail,
  MessageCircle,
  QrCode,
  Search,
  ShieldCheck,
  Ship,
  Wrench,
} from 'lucide-react';
import {formatMoney} from '../data/inventory';
import {
  AppPage,
  CurrencyCode,
  SparePartItem,
  VehicleCategory,
  VehicleItem,
} from '../types/catalog';
import {StorefrontControls} from '../utils/adminApi';
import {buildGmailInquiryUrl, buildWhatsAppInquiryUrl} from '../utils/proformaExport';
import {calculateVehicleCbm} from '../utils/shippingCalculator';
import {PWAInstallButton} from './PWAInstallButton';
import {MediaFrame} from './TechnicalArtwork';

export interface HomeCarSearchPayload {
  category: VehicleCategory | 'all';
  make: string;
  priceBand: 'all' | 'under-30k' | 'under-50k' | 'under-70k' | '70k-plus';
  searchQuery: string;
}

interface HomePageProps {
  vehicles: VehicleItem[];
  parts: SparePartItem[];
  currency: CurrencyCode;
  storefront: StorefrontControls;
  whatsappNumber: string;
  contactEmail: string;
  onNavigatePage: (page: AppPage) => void;
  onSearchCars: (filters: HomeCarSearchPayload) => void;
  onSearchParts: (query: string) => void;
  onSelectVehicle: (vehicle: VehicleItem, list: VehicleItem[]) => void;
}

const BODY_STYLES: Array<{
  category: VehicleCategory;
  subtitle: string;
  renderSilhouette: () => React.ReactNode;
}> = [
  {
    category: '4x4 & SUV',
    subtitle: 'Land Cruiser, Wrangler & Prado',
    renderSilhouette: () => (
      <svg viewBox="0 0 120 48" className="h-11 w-28 text-[#141619]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 31h10m16 0h42m16 0h10l2-7-4-4-16-2-12-9H32l-9 9-9 3-2 10z" />
        <path d="M35 19h18v-8H37l-2 8zm24 0h16l-6-8H59v8z" strokeWidth="1.5" />
        <circle cx="30" cy="33" r="6.5" />
        <circle cx="88" cy="33" r="6.5" />
      </svg>
    ),
  },
  {
    category: 'Luxury & Executive',
    subtitle: 'Mercedes-AMG, BMW & Range Rover',
    renderSilhouette: () => (
      <svg viewBox="0 0 120 48" className="h-11 w-28 text-[#141619]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 32h11m15 0h46m15 0h13l1-6-6-4-19-2-17-9H42l-13 9-15 3-4 9z" />
        <path d="M37 20h17v-7H43l-6 7zm23 0h21l-11-7H60v7z" strokeWidth="1.5" />
        <circle cx="29" cy="33" r="6" />
        <circle cx="90" cy="33" r="6" />
      </svg>
    ),
  },
  {
    category: 'Performance',
    subtitle: 'GT-R, Supra, RX-7 & Type R',
    renderSilhouette: () => (
      <svg viewBox="0 0 120 48" className="h-11 w-28 text-[#141619]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 32h11m15 0h46m15 0h13l1-5-7-4-14-1-19-10H46L29 21l-16 3-3 8z" />
        <path d="M98 19l6-5h-7" strokeWidth="1.8" />
        <circle cx="29" cy="33" r="6" />
        <circle cx="90" cy="33" r="6" />
      </svg>
    ),
  },
  {
    category: 'Commercial',
    subtitle: 'Hilux Double Cab, Hiace & Trucks',
    renderSilhouette: () => (
      <svg viewBox="0 0 120 48" className="h-11 w-28 text-[#141619]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 32h10m15 0h46m15 0h12v-10H70v-11H34l-8 10-13 2-2 9z" />
        <path d="M35 21h14v-8H38l-3 8zm19 0h12v-8H54v8z" strokeWidth="1.5" />
        <circle cx="28" cy="33" r="6.2" />
        <circle cx="89" cy="33" r="6.2" />
      </svg>
    ),
  },
  {
    category: 'Kei & Compact',
    subtitle: 'Jimny, Alto Works & Town Runabouts',
    renderSilhouette: () => (
      <svg viewBox="0 0 120 48" className="h-11 w-28 text-[#141619]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 32h9m14 0h34m14 0h7l1-9-4-12H45l-9 10-12 2-2 9z" />
        <path d="M44 20h15v-7H48l-4 7zm20 0h20l-3-7H64v7z" strokeWidth="1.5" />
        <circle cx="38" cy="33" r="5.8" />
        <circle cx="86" cy="33" r="5.8" />
      </svg>
    ),
  },
];

const PILLAR_ICONS = [ShieldCheck, QrCode, Ship, Wrench];

export const HomePage: React.FC<HomePageProps> = ({
  vehicles,
  parts,
  currency,
  storefront,
  whatsappNumber,
  contactEmail,
  onNavigatePage,
  onSearchCars,
  onSearchParts,
  onSelectVehicle,
}) => {
  const [searchMode, setSearchMode] = useState<'cars' | 'parts'>('cars');
  const [selectedMake, setSelectedMake] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory | 'all'>('all');
  const [selectedPriceBand, setSelectedPriceBand] = useState<HomeCarSearchPayload['priceBand']>('all');
  const [keywordInput, setKeywordInput] = useState('');

  const availableMakes = useMemo(
    () => Array.from(new Set(vehicles.map((v) => v.make))).sort(),
    [vehicles]
  );

  const spotlightUnits = useMemo(() => {
    const chosen = storefront.spotlightVehicleIds
      .map((id) => vehicles.find((v) => v.id === id))
      .filter((v): v is VehicleItem => Boolean(v));
    if (chosen.length >= 3) return chosen.slice(0, 3);
    const chosenIds = new Set(chosen.map((v) => v.id));
    const fill = vehicles.filter((v) => !chosenIds.has(v.id)).slice(0, 3 - chosen.length);
    return [...chosen, ...fill];
  }, [vehicles, storefront.spotlightVehicleIds]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMode === 'parts') {
      onSearchParts(keywordInput.trim());
    } else {
      onSearchCars({
        category: selectedCategory,
        make: selectedMake,
        priceBand: selectedPriceBand,
        searchQuery: keywordInput.trim(),
      });
    }
  };

  const whatsappHref = buildWhatsAppInquiryUrl(
    'Hello Divian Auto Imports Yokohama Desk, I would like export availability and a CIF quote.',
    whatsappNumber
  );
  const gmailHref = buildGmailInquiryUrl(
    'Export Inquiry — Divian Auto Imports Japan',
    'Hello Divian Auto Imports Desk,\n\nI would like to inquire about vehicle / spare parts availability and CIF shipping.',
    contactEmail
  );

  return (
    <>
      {/* Section 1: Obsidian Showroom Hero + Floating Crisp White Search Inventory Card */}
      <section className="relative bg-[#0A0B0E] text-white pb-24 sm:pb-28">
        {/* Studio Automotive Photography Backdrop */}
        <div className="relative mx-auto max-w-7xl px-4 pt-10 sm:px-6 sm:pt-14 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="space-y-6 lg:col-span-6">
              <p className="font-mono text-xs font-medium uppercase tracking-widest text-[#C83228]">
                {storefront.heroKicker}
              </p>

              <h1 className="font-display text-[clamp(2.2rem,4.2vw,3.6rem)] font-bold leading-[1.06] tracking-tight text-white [text-wrap:balance]">
                {storefront.heroHeadline}
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-zinc-300">
                {storefront.heroSubheadline}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {storefront.carsEnabled && (
                  <button
                    type="button"
                    onClick={() => onNavigatePage('cars')}
                    className="inline-flex h-11 items-center gap-2 rounded bg-[#C83228] px-6 text-sm font-semibold text-white hover:bg-[#AE2920] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>{storefront.heroCtaLabel || 'Browse Inventory'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded border border-white/20 bg-white/5 px-4 text-sm font-medium text-white hover:bg-emerald-700 hover:border-emerald-600 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={gmailHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded border border-white/20 bg-white/5 px-4 text-sm font-medium text-white hover:bg-white hover:text-[#141619] transition-colors whitespace-nowrap"
                >
                  <Mail className="h-4 w-4 text-[#C83228]" aria-hidden="true" />
                  <span>Gmail Desk</span>
                </a>

                <PWAInstallButton variant="subtle" />
              </div>
            </div>

            {/* Right Studio Car Visual */}
            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#141619]">
                <img
                  src={
                    storefront.heroImageUrl ||
                    '/src/assets/images/hero_studio_performance_car_1796512868384.jpg'
                  }
                  alt="Divian Auto Imports studio vehicle showcase"
                  referrerPolicy="no-referrer"
                  className="aspect-[16/10] w-full object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0B0E]/85 via-transparent to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-4 text-xs">
                  <div>
                    <p className="font-mono uppercase tracking-wider text-zinc-400">
                      Yokohama · Kobe · Osaka Export Stock
                    </p>
                    <p className="font-display text-sm font-semibold text-white">
                      {vehicles.length} Verified Vehicles &amp; {parts.length} OEM Part SKUs
                    </p>
                  </div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#C83228]">
                    QR-Verified Invoices
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Floating Crisp White Tabbed Search Inventory Card (Bridging Hero to White Catalog) */}
        <div className="relative z-10 mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8 -mb-36 sm:-mb-40">
          <form
            onSubmit={handleHeroSearchSubmit}
            className="overflow-hidden rounded-lg border border-[#E4E4E0] bg-white text-[#141619] shadow-xl"
          >
            {/* Tabs Row */}
            <div className="flex items-center justify-between border-b border-[#E4E4E0] bg-[#F7F7F5] px-4 sm:px-6">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSearchMode('cars')}
                  className={`relative px-4 py-3 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    searchMode === 'cars'
                      ? 'bg-white text-[#141619] after:absolute after:inset-x-0 after:top-0 after:h-[2px] after:bg-[#C83228]'
                      : 'text-[#5A606A] hover:text-[#141619]'
                  }`}
                >
                  Vehicles ({vehicles.length})
                </button>
                {storefront.partsEnabled && (
                  <button
                    type="button"
                    onClick={() => setSearchMode('parts')}
                    className={`relative px-4 py-3 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                      searchMode === 'parts'
                        ? 'bg-white text-[#141619] after:absolute after:inset-x-0 after:top-0 after:h-[2px] after:bg-[#C83228]'
                        : 'text-[#5A606A] hover:text-[#141619]'
                    }`}
                  >
                    OEM Spare Parts ({parts.length})
                  </button>
                )}
              </div>

              <span className="hidden sm:inline font-mono text-[11px] text-[#5A606A]">
                Direct Export Pricing · FOB Japan
              </span>
            </div>

            {/* Filter Inputs Row */}
            {searchMode === 'cars' ? (
              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-3">
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#5A606A]">
                    Make
                  </label>
                  <select
                    value={selectedMake}
                    onChange={(e) => setSelectedMake(e.target.value)}
                    className="h-11 w-full rounded border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-sm font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
                  >
                    <option value="all">All Makes</option>
                    {availableMakes.map((make) => (
                      <option key={make} value={make}>
                        {make}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-3">
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#5A606A]">
                    Body Style
                  </label>
                  <select
                    value={selectedCategory}
                    onChange={(e) =>
                      setSelectedCategory(e.target.value as VehicleCategory | 'all')
                    }
                    className="h-11 w-full rounded border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-sm font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
                  >
                    <option value="all">All Body Styles</option>
                    {BODY_STYLES.map((style) => (
                      <option key={style.category} value={style.category}>
                        {style.category}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#5A606A]">
                    Max FOB Budget
                  </label>
                  <select
                    value={selectedPriceBand}
                    onChange={(e) =>
                      setSelectedPriceBand(e.target.value as HomeCarSearchPayload['priceBand'])
                    }
                    className="h-11 w-full rounded border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-sm font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
                  >
                    <option value="all">Any Price</option>
                    <option value="under-30k">Under $30,000</option>
                    <option value="under-50k">Under $50,000</option>
                    <option value="under-70k">Under $70,000</option>
                    <option value="70k-plus">$70,000+</option>
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#5A606A]">
                    Keyword / Chassis
                  </label>
                  <input
                    type="search"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    placeholder="e.g. Prado, BNR32..."
                    className="h-11 w-full rounded border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-sm text-[#141619] placeholder:text-zinc-500 focus:border-[#C83228] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-2">
                  <button
                    type="submit"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded bg-[#C83228] px-4 text-sm font-semibold text-white hover:bg-[#AE2920] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>Search Stock</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-12 sm:items-end sm:p-6">
                <div className="sm:col-span-9">
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#5A606A]">
                    OEM Part Number, Brand or Compatible Chassis
                  </label>
                  <input
                    type="search"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    placeholder="Search OEM #, e.g. 17201-46040, BNR32, HKS, Brembo..."
                    className="h-11 w-full rounded border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-sm text-[#141619] placeholder:text-zinc-500 focus:border-[#C83228] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded bg-[#C83228] px-4 text-sm font-semibold text-white hover:bg-[#AE2920] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>Search Parts</span>
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      </section>

      {/* Section 2: Featured Inventory Showcase */}
      <section className="border-b border-[#E4E4E0] bg-white pt-28 pb-16 sm:pt-32">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E0] pb-5">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228] mb-1">
                Featured Inventory
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
                {storefront.featuredSectionTitle || 'Featured Port Inventory'}
              </h2>
            </div>

            {storefront.carsEnabled && (
              <button
                type="button"
                onClick={() => onNavigatePage('cars')}
                className="inline-flex h-10 items-center gap-2 rounded border border-[#E4E4E0] bg-[#F7F7F5] px-4 text-xs font-semibold text-[#141619] hover:border-[#141619] hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>View All {vehicles.length} Vehicles</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {spotlightUnits.map((item) => {
              const cbm = calculateVehicleCbm(item.dimensions);
              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-lg border border-[#E4E4E0] bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectVehicle(item, spotlightUnits)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectVehicle(item, spotlightUnits);
                      }
                    }}
                    className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C83228]"
                  >
                    <MediaFrame
                      src={item.imageSrc}
                      images={item.images}
                      alt={`${item.year} ${item.make} ${item.model}`}
                      codeLabel={item.chassisCode}
                      blueprintVariant={item.blueprintVariant}
                      cropScreenshot={item.cropScreenshot}
                      enableCardCarousel
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div className="space-y-1.5">
                      <p className="text-xs text-[#5A606A]">
                        <span>{item.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">{item.steering}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Grade {item.inspection.overallGrade}</span>
                      </p>
                      <h3 className="font-display text-lg font-semibold text-[#141619]">
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(item, spotlightUnits)}
                          className="text-left hover:text-[#C83228] transition-colors cursor-pointer"
                        >
                          {item.year} {item.make} {item.model}
                        </button>
                      </h3>
                      <p className="text-xs text-[#5A606A]">
                        <span className="font-mono tabular-nums">{item.mileageKm.toLocaleString()} km</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{cbm.toFixed(1)} m³</span>
                        <span aria-hidden="true"> · </span>
                        <span>{item.portLocation}</span>
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#E4E4E0] pt-4">
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#5A606A]">
                          FOB Japan
                        </span>
                        <span className="font-mono text-base font-semibold tabular-nums text-[#141619]">
                          {formatMoney(item.fobUsd, currency)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectVehicle(item, spotlightUnits)}
                        className="h-9 rounded border border-[#E4E4E0] px-3.5 text-xs font-semibold text-[#141619] hover:border-[#141619] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Inspect &amp; CIF
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 3: Shop by Body Style + Quick Department Links */}
      <section className="border-b border-[#E4E4E0] bg-[#F7F7F5] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228] mb-1">
                Browse Categories
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
                Shop by Body Style
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              {storefront.partsEnabled && (
                <button
                  type="button"
                  onClick={() => onNavigatePage('spare-parts')}
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-[#E4E4E0] bg-white px-3.5 text-[#141619] hover:border-[#141619] cursor-pointer"
                >
                  <span>OEM Spare Parts ({parts.length})</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              {storefront.requestsEnabled && (
                <button
                  type="button"
                  onClick={() => onNavigatePage('request')}
                  className="inline-flex h-9 items-center gap-1.5 rounded bg-[#141619] px-3.5 text-white hover:bg-[#C83228] transition-colors cursor-pointer"
                >
                  <span>Custom Auction Request</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {BODY_STYLES.map((style) => {
              const count = vehicles.filter((v) => v.category === style.category).length;
              return (
                <button
                  key={style.category}
                  type="button"
                  onClick={() =>
                    onSearchCars({
                      category: style.category,
                      make: 'all',
                      priceBand: 'all',
                      searchQuery: '',
                    })
                  }
                  className="group flex flex-col items-center justify-between rounded-lg border border-[#E4E4E0] bg-white p-5 text-center transition-all hover:-translate-y-0.5 hover:border-[#141619] hover:shadow-sm cursor-pointer"
                >
                  <div className="mb-3 transition-transform duration-150 group-hover:scale-105">
                    {style.renderSilhouette()}
                  </div>
                  <div className="space-y-1">
                    <p className="font-display text-sm font-bold text-[#141619] group-hover:text-[#C83228]">
                      {style.category}
                    </p>
                    <p className="text-[11px] text-[#5A606A] line-clamp-1">{style.subtitle}</p>
                    <p className="font-mono text-[11px] font-medium tabular-nums text-[#5A606A] pt-1">
                      {count} {count === 1 ? 'unit' : 'units'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: Admin-Editable Why Choose Us 4-Column Trust Pillars */}
      <section className="bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 text-center max-w-2xl mx-auto">
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228] mb-2">
              Licensed Japanese Exporter
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl [text-wrap:balance]">
              {storefront.whyChooseTitle || 'Why Choose Divian Auto Imports'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {(storefront.whyChoosePillars || []).slice(0, 4).map((pillar, idx) => {
              const IconComp = PILLAR_ICONS[idx % PILLAR_ICONS.length];
              return (
                <div
                  key={`${pillar.title}-${idx}`}
                  className="rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-6 space-y-3"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded bg-white border border-[#E4E4E0] text-[#C83228]">
                    <IconComp className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#141619]">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#5A606A]">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
};
