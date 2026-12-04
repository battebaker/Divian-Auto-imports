import React, {useMemo, useState} from 'react';
import {ArrowRight, Plus, RotateCcw, Search, ShieldCheck} from 'lucide-react';
import {formatMoney} from '../data/inventory';
import {
  AppPage,
  CurrencyCode,
  VehicleCategory,
  VehicleItem,
} from '../types/catalog';
import {calculateVehicleCbm} from '../utils/shippingCalculator';
import {CurrencySelector} from './CurrencySelector';
import {MediaFrame} from './TechnicalArtwork';

interface CarsPageProps {
  vehicles: VehicleItem[];
  currency: CurrencyCode;
  initialCategory?: VehicleCategory | 'all';
  onChangeCurrency: (code: CurrencyCode) => void;
  onSelectVehicle: (vehicle: VehicleItem, visibleVehicles: VehicleItem[]) => void;
  onHoldVehicle: (vehicle: VehicleItem) => void;
  onOpenInventoryManager: () => void;
  onOpenAccountDesk: () => void;
  onNavigatePage: (page: AppPage) => void;
}

type VehicleSortOption = 'featured' | 'price-asc' | 'price-desc' | 'year-desc' | 'mileage-asc';
type PriceBand = 'all' | 'under-30k' | 'under-50k' | 'under-70k' | '70k-plus';
type SteeringFilter = 'all' | 'RHD' | 'LHD';

const VEHICLE_CATEGORIES: VehicleCategory[] = [
  '4x4 & SUV',
  'Luxury & Executive',
  'Performance',
  'Commercial',
  'Kei & Compact',
];

export const CarsPage: React.FC<CarsPageProps> = ({
  vehicles,
  currency,
  initialCategory = 'all',
  onChangeCurrency,
  onSelectVehicle,
  onHoldVehicle,
  onOpenInventoryManager,
  onOpenAccountDesk,
  onNavigatePage,
}) => {
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory | 'all'>(initialCategory);
  const [makeFilter, setMakeFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [steeringFilter, setSteeringFilter] = useState<SteeringFilter>('all');
  const [priceBand, setPriceBand] = useState<PriceBand>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<VehicleSortOption>('featured');

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {all: vehicles.length};
    VEHICLE_CATEGORIES.forEach((cat) => {
      counts[cat] = vehicles.filter((v) => v.category === cat).length;
    });
    return counts;
  }, [vehicles]);

  const availableMakes = useMemo(
    () => Array.from(new Set(vehicles.map((v) => v.make))).sort(),
    [vehicles]
  );

  const hasActiveFilters =
    vehicleCategory !== 'all' ||
    makeFilter !== 'all' ||
    locationFilter !== 'all' ||
    steeringFilter !== 'all' ||
    priceBand !== 'all' ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setVehicleCategory('all');
    setMakeFilter('all');
    setLocationFilter('all');
    setSteeringFilter('all');
    setPriceBand('all');
    setSearchQuery('');
    setSortOption('featured');
  };

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = vehicles.filter((item) => {
      if (vehicleCategory !== 'all' && item.category !== vehicleCategory) return false;
      if (makeFilter !== 'all' && item.make !== makeFilter) return false;
      if (locationFilter !== 'all' && item.portLocation !== locationFilter) return false;
      if (steeringFilter !== 'all' && item.steering !== steeringFilter) return false;

      if (priceBand === 'under-30k' && item.fobUsd >= 30000) return false;
      if (priceBand === 'under-50k' && item.fobUsd >= 50000) return false;
      if (priceBand === 'under-70k' && item.fobUsd >= 70000) return false;
      if (priceBand === '70k-plus' && item.fobUsd < 70000) return false;

      if (!q) return true;

      return (
        item.make.toLowerCase().includes(q) ||
        item.model.toLowerCase().includes(q) ||
        item.trim.toLowerCase().includes(q) ||
        item.chassisCode.toLowerCase().includes(q) ||
        item.engineCode.toLowerCase().includes(q) ||
        item.portLocation.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        String(item.year).includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortOption === 'price-asc') return a.fobUsd - b.fobUsd;
      if (sortOption === 'price-desc') return b.fobUsd - a.fobUsd;
      if (sortOption === 'year-desc') return b.year - a.year;
      if (sortOption === 'mileage-asc') return a.mileageKm - b.mileageKm;
      return 0;
    });
  }, [
    vehicles,
    vehicleCategory,
    makeFilter,
    locationFilter,
    steeringFilter,
    priceBand,
    searchQuery,
    sortOption,
  ]);

  return (
    <section className="py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="flex flex-col gap-5 border-b border-[#E4E4E0] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228]">
              Vehicle Export Stock · Yokohama, Kobe &amp; Nagoya
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl [text-wrap:balance]">
              Japanese &amp; Imported Cars Ready for Export
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#5A606A]">
              Inspect verified condition grades, multi-angle photography, and live Ro-Ro or container CIF
              shipping quotes per chassis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CurrencySelector currency={currency} onChangeCurrency={onChangeCurrency} />

            <button
              type="button"
              onClick={onOpenAccountDesk}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
              <span>Account / Admin</span>
            </button>

            <button
              type="button"
              onClick={onOpenInventoryManager}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#141619] bg-white px-3.5 text-xs font-semibold text-[#141619] hover:bg-[#141619] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Vehicle / Schema
            </button>
          </div>
        </div>

        {/* Vehicle Segment Tabs */}
        <div
          role="tablist"
          aria-label="Browse cars by segment"
          className="mt-6 flex items-center gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={vehicleCategory === 'all'}
            onClick={() => {
              setVehicleCategory('all');
              setMakeFilter('all');
            }}
            className={`inline-flex h-10 items-center gap-2 rounded-md border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              vehicleCategory === 'all'
                ? 'border-[#141619] bg-[#141619] text-white'
                : 'border-[#E4E4E0] bg-white text-[#5A606A] hover:border-[#141619] hover:text-[#141619]'
            }`}
          >
            <span>All Vehicles</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              {categoryCounts.all}
            </span>
          </button>

          {VEHICLE_CATEGORIES.map((cat) => {
            const isSelected = vehicleCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setVehicleCategory(cat);
                  setMakeFilter('all');
                }}
                className={`inline-flex h-10 items-center gap-2 rounded-md border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'border-[#141619] bg-[#141619] text-white'
                    : 'border-[#E4E4E0] bg-white text-[#5A606A] hover:border-[#141619] hover:text-[#141619]'
                }`}
              >
                <span>{cat}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  {categoryCounts[cat]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Make Quick-Filter + Multi-Field Search Bar */}
        <div className="mt-4 rounded-lg border border-[#E4E4E0] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E4E4E0] pb-3">
            <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-[#5A606A]">
              Make:
            </span>
            <button
              type="button"
              onClick={() => setMakeFilter('all')}
              className={`h-7 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                makeFilter === 'all'
                  ? 'bg-[#141619] text-white'
                  : 'bg-[#F7F7F5] text-[#5A606A] hover:bg-[#EEEEEC] hover:text-[#141619]'
              }`}
            >
              All
            </button>
            {availableMakes.map((make) => (
              <button
                key={make}
                type="button"
                onClick={() => setMakeFilter((curr) => (curr === make ? 'all' : make))}
                className={`h-7 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  makeFilter === make
                    ? 'bg-[#C83228] text-white'
                    : 'bg-[#F7F7F5] text-[#5A606A] hover:bg-[#EEEEEC] hover:text-[#141619]'
                }`}
              >
                {make}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative lg:col-span-4">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A606A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search make, model, year, or chassis code..."
                aria-label="Search cars by make, model, year, or chassis code"
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] pl-9 pr-3 text-sm text-[#141619] placeholder:text-zinc-500 focus:border-[#C83228] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Filter by Japanese export yard"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
              >
                <option value="all">All Export Yards</option>
                <option value="Yokohama Yard">Yokohama Yard</option>
                <option value="Kobe Yard">Kobe Yard</option>
                <option value="Nagoya Hub">Nagoya Hub</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Filter by steering side"
                value={steeringFilter}
                onChange={(e) => setSteeringFilter(e.target.value as SteeringFilter)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
              >
                <option value="all">Steering: All</option>
                <option value="RHD">Right-Hand (RHD)</option>
                <option value="LHD">Left-Hand (LHD)</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Filter by FOB price range"
                value={priceBand}
                onChange={(e) => setPriceBand(e.target.value as PriceBand)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
              >
                <option value="all">Any FOB Price</option>
                <option value="under-30k">Under $30,000</option>
                <option value="under-50k">Under $50,000</option>
                <option value="under-70k">Under $70,000</option>
                <option value="70k-plus">$70,000 &amp; Above</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Sort vehicles"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as VehicleSortOption)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="year-desc">Year: Newest First</option>
                <option value="mileage-asc">Mileage: Lowest First</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#5A606A]">
            <span className="font-mono tabular-nums">
              Showing {filteredVehicles.length} {filteredVehicles.length === 1 ? 'vehicle' : 'vehicles'}
              {vehicleCategory !== 'all' ? ` in ${vehicleCategory}` : ''}
              {makeFilter !== 'all' ? ` · ${makeFilter}` : ''}
            </span>

            <div className="flex items-center gap-4">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 font-medium text-[#C83228] hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigatePage('request')}
                className="inline-flex items-center gap-1 font-medium text-[#141619] hover:text-[#C83228] cursor-pointer"
              >
                <span>Need a specific auction unit?</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Vehicles Grid */}
        {filteredVehicles.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-[#E4E4E0] bg-white py-16 px-6 text-center">
            <p className="font-display text-lg font-semibold text-[#141619]">
              No matching vehicles in current port inventory
            </p>
            <p className="mt-1.5 text-sm text-[#5A606A]">
              Reset your search filters or open the Request page to dispatch our Yokohama team to USS &amp; TAA auctions.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={resetAllFilters}
                className="h-10 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-4 py-2 text-sm font-medium text-[#141619] hover:bg-[#EEEEEC] cursor-pointer"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('request')}
                className="inline-flex h-10 items-center rounded-md bg-[#C83228] px-4 py-2 text-sm font-medium text-white hover:bg-[#AE2920] cursor-pointer"
              >
                Open Request Page
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredVehicles.map((item) => {
              const cbm = calculateVehicleCbm(item.dimensions);
              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-lg border border-[#E4E4E0] bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectVehicle(item, filteredVehicles)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectVehicle(item, filteredVehicles);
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
                    <div className="space-y-2">
                      <p className="text-xs text-[#5A606A]">
                        <span>{item.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">{item.steering}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Grade {item.inspection.overallGrade}</span>
                      </p>

                      <h2 className="font-display text-lg font-semibold leading-snug text-[#141619]">
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(item, filteredVehicles)}
                          className="text-left hover:text-[#C83228] transition-colors cursor-pointer"
                        >
                          {item.year} {item.make} {item.model}
                        </button>
                      </h2>

                      <p className="text-xs text-[#5A606A] truncate">
                        {item.trim} · {item.engineSpecs.horsepowerPs} PS
                      </p>

                      <p className="text-xs text-[#5A606A]">
                        <span className="font-mono tabular-nums">
                          {item.mileageKm.toLocaleString()} km
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{cbm.toFixed(1)} m³</span>
                        <span aria-hidden="true"> · </span>
                        <span>{item.portLocation}</span>
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[#E4E4E0] pt-4">
                      <div>
                        <span className="block text-[11px] text-[#5A606A]">FOB Japan</span>
                        <span className="font-mono text-base font-semibold tabular-nums text-[#141619]">
                          {formatMoney(item.fobUsd, currency)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(item, filteredVehicles)}
                          className="h-9 rounded-md border border-[#E4E4E0] px-3 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Specs &amp; CIF
                        </button>
                        <button
                          type="button"
                          onClick={() => onHoldVehicle(item)}
                          className="h-9 rounded-md bg-[#141619] px-3 text-xs font-medium text-white hover:bg-[#C83228] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Hold Unit
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
