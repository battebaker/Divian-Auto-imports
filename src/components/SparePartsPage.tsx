import React, {useMemo, useState} from 'react';
import {ArrowRight, Plus, RotateCcw, Search, ShieldCheck} from 'lucide-react';
import {formatMoney} from '../data/inventory';
import {
  AppPage,
  CurrencyCode,
  PartCategory,
  SparePartItem,
} from '../types/catalog';
import {CurrencySelector} from './CurrencySelector';
import {MediaFrame} from './TechnicalArtwork';

interface SparePartsPageProps {
  parts: SparePartItem[];
  currency: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  onSelectPart: (part: SparePartItem, visibleParts: SparePartItem[]) => void;
  onAddPart: (part: SparePartItem) => void;
  onOpenPartManager: () => void;
  onOpenAccountDesk: () => void;
  onNavigatePage: (page: AppPage) => void;
}

type PartSortOption = 'featured' | 'price-asc' | 'price-desc' | 'stock-desc';

const PART_CATEGORIES: PartCategory[] = [
  'Forced Induction',
  'Braking',
  'Drivetrain',
  'Engine Timing',
  'Cooling & Ignition',
];

export const SparePartsPage: React.FC<SparePartsPageProps> = ({
  parts,
  currency,
  onChangeCurrency,
  onSelectPart,
  onAddPart,
  onOpenPartManager,
  onOpenAccountDesk,
  onNavigatePage,
}) => {
  const [partCategory, setPartCategory] = useState<PartCategory | 'all'>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('all');
  const [conditionFilter, setConditionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<PartSortOption>('featured');

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {all: parts.length};
    PART_CATEGORIES.forEach((cat) => {
      counts[cat] = parts.filter((p) => p.category === cat).length;
    });
    return counts;
  }, [parts]);

  const availableBrands = useMemo(
    () => Array.from(new Set(parts.map((p) => p.brand))).sort(),
    [parts]
  );

  const hasActiveFilters =
    partCategory !== 'all' ||
    brandFilter !== 'all' ||
    warehouseFilter !== 'all' ||
    conditionFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setPartCategory('all');
    setBrandFilter('all');
    setWarehouseFilter('all');
    setConditionFilter('all');
    setSearchQuery('');
    setSortOption('featured');
  };

  const filteredParts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = parts.filter((part) => {
      if (partCategory !== 'all' && part.category !== partCategory) return false;
      if (brandFilter !== 'all' && part.brand !== brandFilter) return false;
      if (warehouseFilter !== 'all' && part.warehouse !== warehouseFilter) return false;
      if (conditionFilter !== 'all' && part.condition !== conditionFilter) return false;

      if (!q) return true;

      return (
        part.brand.toLowerCase().includes(q) ||
        part.name.toLowerCase().includes(q) ||
        part.oemNumber.toLowerCase().includes(q) ||
        part.crossRefNumbers.some((ref) => ref.toLowerCase().includes(q)) ||
        part.compatibleChassis.some((c) => c.toLowerCase().includes(q)) ||
        part.warehouse.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortOption === 'price-asc') return a.unitPriceUsd - b.unitPriceUsd;
      if (sortOption === 'price-desc') return b.unitPriceUsd - a.unitPriceUsd;
      if (sortOption === 'stock-desc') return b.stockQty - a.stockQty;
      return 0;
    });
  }, [parts, partCategory, brandFilter, warehouseFilter, conditionFilter, searchQuery, sortOption]);

  return (
    <section className="py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="flex flex-col gap-5 border-b border-[#E4E4E0] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228]">
              Osaka Genuine Parts Hub &amp; Yokohama Export Depot
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl [text-wrap:balance]">
              Genuine OEM &amp; JDM Performance Spare Parts
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#5A606A]">
              Factory-sealed Japanese OEM assemblies, twin-plate clutches, turbo cartridges, and timing kits
              dispatched via DHL Air Express or packed inside vehicle containers.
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
              onClick={onOpenPartManager}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#141619] bg-white px-3.5 text-xs font-semibold text-[#141619] hover:bg-[#141619] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Spare Part
            </button>

            <button
              type="button"
              onClick={() => onNavigatePage('request')}
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#141619] px-3.5 text-xs font-semibold text-white hover:bg-[#C83228] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Request OEM / Half-Cut</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Part Category Tabs */}
        <div
          role="tablist"
          aria-label="Browse spare parts by category"
          className="mt-6 flex items-center gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={partCategory === 'all'}
            onClick={() => {
              setPartCategory('all');
              setBrandFilter('all');
            }}
            className={`inline-flex h-10 items-center gap-2 rounded-md border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              partCategory === 'all'
                ? 'border-[#141619] bg-[#141619] text-white'
                : 'border-[#E4E4E0] bg-white text-[#5A606A] hover:border-[#141619] hover:text-[#141619]'
            }`}
          >
            <span>All Parts</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              {categoryCounts.all}
            </span>
          </button>

          {PART_CATEGORIES.map((cat) => {
            const isSelected = partCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setPartCategory(cat);
                  setBrandFilter('all');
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

        {/* Brand Quick-Filter & Search Toolbar */}
        <div className="mt-4 rounded-lg border border-[#E4E4E0] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E4E4E0] pb-3">
            <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-[#5A606A]">
              Brand:
            </span>
            <button
              type="button"
              onClick={() => setBrandFilter('all')}
              className={`h-7 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                brandFilter === 'all'
                  ? 'bg-[#141619] text-white'
                  : 'bg-[#F7F7F5] text-[#5A606A] hover:bg-[#EEEEEC] hover:text-[#141619]'
              }`}
            >
              All
            </button>
            {availableBrands.map((brand) => (
              <button
                key={brand}
                type="button"
                onClick={() => setBrandFilter((curr) => (curr === brand ? 'all' : brand))}
                className={`h-7 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  brandFilter === brand
                    ? 'bg-[#C83228] text-white'
                    : 'bg-[#F7F7F5] text-[#5A606A] hover:bg-[#EEEEEC] hover:text-[#141619]'
                }`}
              >
                {brand}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative lg:col-span-5">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A606A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search OEM part #, part name, or chassis code (e.g. BNR32, JZX100)..."
                aria-label="Search spare parts by OEM number, part name, or compatible chassis"
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] pl-9 pr-3 text-sm text-[#141619] placeholder:text-zinc-500 focus:border-[#C83228] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="lg:col-span-3">
              <select
                aria-label="Filter by parts warehouse"
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
              >
                <option value="all">All Dispatch Hubs</option>
                <option value="Osaka Parts Hub">Osaka Parts Hub</option>
                <option value="Yokohama Export Depot">Yokohama Export Depot</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Filter by part condition"
                value={conditionFilter}
                onChange={(e) => setConditionFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
              >
                <option value="all">Condition: All</option>
                <option value="OEM New">OEM New</option>
                <option value="JDM Aftermarket New">JDM Aftermarket New</option>
                <option value="Tested Low-Km Pull">Tested Low-Km Pull</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Sort spare parts"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as PartSortOption)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] focus:border-[#C83228] focus:bg-white focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="stock-desc">Stock: Highest First</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#5A606A]">
            <span className="font-mono tabular-nums">
              Showing {filteredParts.length} {filteredParts.length === 1 ? 'part SKU' : 'part SKUs'}
              {partCategory !== 'all' ? ` in ${partCategory}` : ''}
              {brandFilter !== 'all' ? ` · ${brandFilter}` : ''}
            </span>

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
          </div>
        </div>

        {/* Spare Parts Grid */}
        {filteredParts.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-[#E4E4E0] bg-white py-16 px-6 text-center">
            <p className="font-display text-lg font-semibold text-[#141619]">
              No matching OEM spare parts found
            </p>
            <p className="mt-1.5 text-sm text-[#5A606A]">
              Reset your filters or submit the exact OEM part number on the Request page for Osaka warehouse pickup.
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
                Request Custom OEM Part
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredParts.map((part) => (
              <article
                key={part.id}
                className="group flex flex-col overflow-hidden rounded-lg border border-[#E4E4E0] bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => onSelectPart(part, filteredParts)}
                  className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C83228]"
                >
                  <MediaFrame
                    src={part.imageSrc}
                    alt={part.name}
                    codeLabel={part.oemNumber}
                    blueprintVariant={part.blueprintVariant}
                  />
                </button>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div className="space-y-2">
                    <p className="text-xs text-[#5A606A]">
                      <span>{part.brand}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">OEM {part.oemNumber}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{part.condition}</span>
                    </p>

                    <h2 className="font-display text-lg font-semibold leading-snug text-[#141619]">
                      <button
                        type="button"
                        onClick={() => onSelectPart(part, filteredParts)}
                        className="text-left hover:text-[#C83228] transition-colors cursor-pointer"
                      >
                        {part.name}
                      </button>
                    </h2>

                    <p className="text-xs text-[#5A606A] truncate">
                      Fits {part.compatibleChassis.join(', ')}
                    </p>

                    <p className="text-xs text-[#5A606A]">
                      <span className="font-mono tabular-nums">{part.weightKg.toFixed(1)} kg</span>
                      <span aria-hidden="true"> · </span>
                      <span>HS {part.hsCode}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{part.warehouse}</span>
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#E4E4E0] pt-4">
                    <div>
                      <span className="block text-[11px] text-[#5A606A]">
                        Ex-Hub · <span className="tabular-nums">{part.stockQty}</span> ready
                      </span>
                      <span className="font-mono text-base font-semibold tabular-nums text-[#141619]">
                        {formatMoney(part.unitPriceUsd, currency)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPart(part, filteredParts)}
                        className="h-9 rounded-md border border-[#E4E4E0] px-3 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Specs
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddPart(part)}
                        className="h-9 rounded-md bg-[#141619] px-3 text-xs font-medium text-white hover:bg-[#C83228] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Add to Bag
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
