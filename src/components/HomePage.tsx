import React, {useMemo} from 'react';
import {ArrowRight} from 'lucide-react';
import {formatMoney} from '../data/inventory';
import {
  AppPage,
  CurrencyCode,
  SparePartItem,
  VehicleItem,
} from '../types/catalog';
import {StorefrontControls} from '../utils/adminApi';
import {calculateVehicleCbm} from '../utils/shippingCalculator';
import {PWAInstallButton} from './PWAInstallButton';
import {MediaFrame} from './TechnicalArtwork';

interface HomePageProps {
  vehicles: VehicleItem[];
  parts: SparePartItem[];
  currency: CurrencyCode;
  storefront: StorefrontControls;
  onNavigatePage: (page: AppPage) => void;
  onSelectVehicle: (vehicle: VehicleItem, list: VehicleItem[]) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  vehicles,
  parts,
  currency,
  storefront,
  onNavigatePage,
  onSelectVehicle,
}) => {
  const spotlightUnits = useMemo(() => {
    const chosen = storefront.spotlightVehicleIds
      .map((id) => vehicles.find((v) => v.id === id))
      .filter((v): v is VehicleItem => Boolean(v));
    if (chosen.length >= 3) return chosen.slice(0, 3);
    const chosenIds = new Set(chosen.map((v) => v.id));
    const fill = vehicles.filter((v) => !chosenIds.has(v.id)).slice(0, 3 - chosen.length);
    return [...chosen, ...fill];
  }, [vehicles, storefront.spotlightVehicleIds]);

  return (
    <>
      {/* Section 1: Storefront Hero + Spotlight + 4-Column Export KPI Strip */}
      <section className="border-b border-[#E4E4E0] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-between space-y-8 lg:col-span-6 lg:py-2">
              <div className="space-y-5">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#5A606A]">
                  {storefront.heroKicker}
                </p>
                <h1 className="font-display text-[clamp(2.15rem,4vw,3.45rem)] font-bold leading-[1.06] tracking-tight text-[#141619] [text-wrap:balance]">
                  {storefront.heroHeadline}
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-[#5A606A]">
                  {storefront.heroSubheadline}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {storefront.carsEnabled && (
                  <button
                    type="button"
                    onClick={() => onNavigatePage('cars')}
                    className="inline-flex h-11 items-center gap-2 rounded-md bg-[#C83228] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2920] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                  >
                    Browse {vehicles.length} Cars
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                {storefront.partsEnabled && (
                  <button
                    type="button"
                    onClick={() => onNavigatePage('spare-parts')}
                    className="inline-flex h-11 items-center rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-5 py-2.5 text-sm font-semibold text-[#141619] hover:bg-[#EEEEEC] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                  >
                    Spare Parts ({parts.length})
                  </button>
                )}
                {storefront.requestsEnabled && (
                  <button
                    type="button"
                    onClick={() => onNavigatePage('request')}
                    className="inline-flex h-11 items-center px-3 py-2.5 text-sm font-semibold text-[#5A606A] hover:text-[#141619] underline underline-offset-4 decoration-[#E4E4E0] hover:decoration-[#141619] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Request Custom Sourcing
                  </button>
                )}
                <PWAInstallButton />
              </div>
            </div>

            {/* Right Column: Port Visual + Interactive 3-Unit Spotlight Strip */}
            <div className="flex flex-col gap-3 lg:col-span-6">
              <div className="relative flex-1 min-h-[250px] overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#EEEEEC]">
                <img
                  src={storefront.heroImageUrl || '/src/assets/images/hero_yokohama_export_1796391236349.jpg'}
                  alt="Divian Auto Imports Japanese export yard staging"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/70 via-black/25 to-transparent p-4 text-white">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-300">
                      Daikoku Pier Inspection Bay
                    </p>
                    <p className="font-display text-sm font-semibold">
                      Pre-export JEVIC clearance &amp; Ro-Ro staging
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {spotlightUnits.map((unit) => (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => onSelectVehicle(unit, spotlightUnits)}
                    className="group flex items-center gap-2.5 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-2 text-left transition-colors hover:border-[#141619] hover:bg-white cursor-pointer"
                  >
                    <img
                      src={unit.imageSrc}
                      alt={`${unit.make} ${unit.model}`}
                      referrerPolicy="no-referrer"
                      className="h-11 w-14 shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-display text-xs font-semibold text-[#141619] group-hover:text-[#C83228]">
                        {unit.make} {unit.model}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-[#5A606A]">
                        {formatMoney(unit.fobUsd, currency)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-6 border-t border-[#E4E4E0] pt-7 lg:grid-cols-4">
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">140+</p>
              <p className="mt-1 text-xs text-[#5A606A]">Japanese dealer auctions accessed weekly</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">4.0–5.0</p>
              <p className="mt-1 text-xs text-[#5A606A]">Verified USS &amp; TAA auction condition grades</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">18,400+</p>
              <p className="mt-1 text-xs text-[#5A606A]">OEM &amp; JDM spare part SKUs in Osaka hub</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">42 Ports</p>
              <p className="mt-1 text-xs text-[#5A606A]">Weekly Ro-Ro &amp; container consolidation lines</p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Dedicated Department Routing (Cars / Spare Parts / Custom Request) */}
      <section className="py-14 sm:py-16 border-b border-[#E4E4E0] bg-[#F7F7F5]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228] mb-1">
                Export Departments
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
                Choose a Dedicated Catalog or Sourcing Desk
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-lg border border-[#E4E4E0] bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#5A606A]">01. Vehicle Inventory</p>
                <h3 className="mt-2 font-display text-xl font-bold text-[#141619]">
                  Cars &amp; 4x4 Stock ({vehicles.length} Units)
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                  Filter ready-to-ship JDM classics, Mercedes-AMG, Jeep Rubicon, BMW, and Range Rover units by
                  yard, steering side, mileage, and FOB price.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigatePage('cars')}
                className="mt-6 inline-flex h-10 w-fit items-center gap-2 rounded-md bg-[#141619] px-4 text-xs font-semibold text-white hover:bg-[#C83228] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Open Cars Page</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-[#E4E4E0] bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#5A606A]">02. Parts Distribution</p>
                <h3 className="mt-2 font-display text-xl font-bold text-[#141619]">
                  OEM Spare Parts ({parts.length} SKUs)
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                  Search genuine Toyota, Nissan, HKS, and factory assemblies by OEM part number or chassis code
                  for DHL air dispatch or container consolidation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigatePage('spare-parts')}
                className="mt-6 inline-flex h-10 w-fit items-center gap-2 rounded-md bg-[#141619] px-4 text-xs font-semibold text-white hover:bg-[#C83228] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Open Spare Parts Page</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-[#E4E4E0] bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#5A606A]">03. Auction &amp; CIF Estimator</p>
                <h3 className="mt-2 font-display text-xl font-bold text-[#141619]">
                  Custom Sourcing Request
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                  Request direct bidding at USS Tokyo &amp; TAA auctions, bulk spare parts sourcing, or half-cuts
                  with live port-to-port CIF landed cost estimates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigatePage('request')}
                className="mt-6 inline-flex h-10 w-fit items-center gap-2 rounded-md bg-[#C83228] px-4 text-xs font-semibold text-white hover:bg-[#AE2920] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Open Request Page</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Featured Arrivals Preview (Admin-Pinned Spotlight Units) */}
      <section className="py-14 sm:py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E0] pb-5">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228] mb-1">
                Featured Arrivals
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
                Latest Verified Port Stock
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onNavigatePage('cars')}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-4 text-xs font-semibold text-[#141619] hover:border-[#141619] hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>View All {vehicles.length} Vehicles</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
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
                      <span className="font-mono text-base font-semibold tabular-nums text-[#141619]">
                        {formatMoney(item.fobUsd, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectVehicle(item, spotlightUnits)}
                        className="h-9 rounded-md border border-[#E4E4E0] px-3 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap cursor-pointer"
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
    </>
  );
};
