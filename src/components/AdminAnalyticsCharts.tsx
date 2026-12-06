import React, {useEffect, useMemo, useState} from 'react';
import {formatMoney} from '../data/inventory';
import {
  CurrencyCode,
  ShipmentRecord,
  SparePartItem,
  VehicleItem,
  VerifiableDocumentRecord,
} from '../types/catalog';
import {PersistedExportOrder} from '../utils/firestoreService';
import {generateVerificationQrSvg} from '../utils/verificationHash';

export const LiveDocumentQrThumbnail: React.FC<{docNumber: string}> = ({docNumber}) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    void generateVerificationQrSvg(docNumber).then((svg) => {
      if (active) setSvgMarkup(svg);
    });
    return () => {
      active = false;
    };
  }, [docNumber]);

  return (
    <div
      title={`QR Verify ${docNumber}`}
      className="h-16 w-16 shrink-0 rounded border border-slate-200 dark:border-[#2E2748] bg-white p-1 flex items-center justify-center overflow-hidden"
    >
      {svgMarkup ? (
        <div
          className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{__html: svgMarkup}}
        />
      ) : (
        <span className="font-mono text-[9px] text-slate-400">QR</span>
      )}
    </div>
  );
};

interface AdminSalesAnalyticsChartsProps {
  vehicles: VehicleItem[];
  parts: SparePartItem[];
  orders: PersistedExportOrder[];
  shipments: ShipmentRecord[];
  verifiableDocs: VerifiableDocumentRecord[];
  currency: CurrencyCode;
}

export const AdminSalesAnalyticsCharts: React.FC<AdminSalesAnalyticsChartsProps> = ({
  vehicles,
  parts,
  orders,
  shipments,
  verifiableDocs,
  currency,
}) => {
  const [hoveredBucket, setHoveredBucket] = useState<number | null>(null);

  // 1. Sales & Revenue Chart Data (Live Orders grouped by status & port)
  const revenueBars = useMemo(() => {
    const settledDocs = verifiableDocs.filter(
      (d) => d.docType === 'Official Payment Receipt' && d.status === 'Paid & Settled'
    );
    const issuedOnlyDocs = verifiableDocs.filter(
      (d) => d.docType === 'Proforma Invoice' && d.status === 'Issued'
    );

    const paidTotal = settledDocs.reduce((sum, d) => sum + d.totalUsd, 0);
    const pendingTotal = issuedOnlyDocs.reduce((sum, d) => sum + d.totalUsd, 0);
    const activeOrdersTotal = orders.reduce((sum, o) => sum + o.totalUsd, 0);
    const vehicleStockUsd = vehicles.reduce((sum, v) => sum + v.fobUsd, 0);
    const partsStockUsd = parts.reduce((sum, p) => sum + p.unitPriceUsd * p.stockQty, 0);

    // Group orders by destination port for real geographic demand bars
    const portTotals = new Map<string, number>();
    orders.forEach((o) => {
      const label = o.portName.split(',')[0].trim() || 'Export';
      portTotals.set(label, (portTotals.get(label) || 0) + o.totalUsd);
    });

    const portEntries = Array.from(portTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([label, valueUsd]) => ({
        label,
        valueUsd,
        subtitle: 'Live Orders',
        tone: '#6D28D9',
      }));

    if (portEntries.length > 0) {
      return [
        {label: 'Settled', valueUsd: paidTotal, subtitle: `${settledDocs.length} receipts`, tone: '#059669'},
        {label: 'Proforma', valueUsd: pendingTotal, subtitle: `${issuedOnlyDocs.length} issued`, tone: '#C83228'},
        ...portEntries,
      ];
    }

    return [
      {label: 'Settled Sales', valueUsd: paidTotal, subtitle: `${settledDocs.length} receipts`, tone: '#059669'},
      {label: 'Open Proforma', valueUsd: pendingTotal, subtitle: `${issuedOnlyDocs.length} quotes`, tone: '#C83228'},
      {label: 'Active Orders', valueUsd: activeOrdersTotal, subtitle: `${orders.length} orders`, tone: '#6D28D9'},
      {label: 'Vehicle Stock', valueUsd: vehicleStockUsd, subtitle: `${vehicles.length} units`, tone: '#1E293B'},
      {label: 'OEM Parts Hub', valueUsd: partsStockUsd, subtitle: `${parts.length} SKUs`, tone: '#475569'},
    ];
  }, [orders, verifiableDocs, vehicles, parts]);

  const maxBarValue = useMemo(
    () => Math.max(1, ...revenueBars.map((b) => b.valueUsd)),
    [revenueBars]
  );

  // 2. Inventory & Sales Mix by Vehicle Category
  const categoryMix = useMemo(() => {
    const categories = [
      '4x4 & SUV',
      'Luxury & Executive',
      'Performance',
      'Commercial',
      'Kei & Compact',
    ] as const;

    return categories.map((cat) => {
      const items = vehicles.filter((v) => v.category === cat);
      const totalFob = items.reduce((s, v) => s + v.fobUsd, 0);
      return {
        label: cat,
        count: items.length,
        totalFob,
      };
    });
  }, [vehicles]);

  const maxCategoryValue = useMemo(
    () => Math.max(1, ...categoryMix.map((c) => c.totalFob)),
    [categoryMix]
  );

  // 3. Logistics & Shipment Pipeline Breakdown
  const shipmentPipeline = useMemo(() => {
    const stages = [
      'Order Confirmed',
      'JEVIC & Deregistration',
      'Loaded on Vessel',
      'In Transit',
      'Arrived at Destination Port',
    ] as const;
    return stages.map((stage) => ({
      stage,
      count: shipments.filter((s) => s.status === stage).length,
    }));
  }, [shipments]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Chart 1: Interactive SVG Sales & Revenue Breakdown */}
      <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-[#27203F] pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Sales Revenue &amp; Inventory Valuation Graph
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live breakdown of settled QR receipts, open proforma quotes, and active yard stock.
            </p>
          </div>
          {hoveredBucket !== null && revenueBars[hoveredBucket] && (
            <div className="rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-2.5 py-1 text-right">
              <p className="font-mono text-[10px] uppercase text-slate-500 dark:text-slate-400">
                {revenueBars[hoveredBucket].label} ({revenueBars[hoveredBucket].subtitle})
              </p>
              <p className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(revenueBars[hoveredBucket].valueUsd, currency)}
              </p>
            </div>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 600 220"
            className="w-full min-w-[440px] h-56"
            role="img"
            aria-label="Sales revenue and stock valuation bar chart"
          >
            {/* Horizontal grid lines */}
            {[0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 175 - ratio * 145;
              return (
                <g key={ratio}>
                  <line
                    x1="20"
                    y1={y}
                    x2="585"
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-[#2A2242]"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                </g>
              );
            })}

            {revenueBars.map((bar, idx) => {
              const slotWidth = 560 / revenueBars.length;
              const barWidth = Math.min(58, slotWidth * 0.54);
              const x = 22 + idx * slotWidth + (slotWidth - barWidth) / 2;
              const barHeight = Math.max(8, Math.round((bar.valueUsd / maxBarValue) * 140));
              const y = 175 - barHeight;
              const isHovered = hoveredBucket === idx;

              return (
                <g
                  key={bar.label}
                  onMouseEnter={() => setHoveredBucket(idx)}
                  onMouseLeave={() => setHoveredBucket(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx="4"
                    fill={bar.tone}
                    opacity={hoveredBucket === null || isHovered ? 0.95 : 0.45}
                  />
                  <text
                    x={x + barWidth / 2}
                    y={y - 7}
                    textAnchor="middle"
                    className="fill-slate-700 dark:fill-slate-200 font-mono text-[10px] font-semibold"
                  >
                    ${Math.round(bar.valueUsd / 1000)}k
                  </text>
                  <text
                    x={x + barWidth / 2}
                    y="194"
                    textAnchor="middle"
                    className="fill-slate-600 dark:fill-slate-300 text-[10px] font-medium"
                  >
                    {bar.label.slice(0, 14)}
                  </text>
                  <text
                    x={x + barWidth / 2}
                    y="208"
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 font-mono text-[9px]"
                  >
                    {bar.subtitle}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Chart 2 & 3: Fleet Segment Mix + Shipment Milestones */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5 space-y-3">
          <div className="border-b border-slate-100 dark:border-[#27203F] pb-2.5">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Vehicle Stock Mix by Category
            </h2>
          </div>

          <div className="space-y-2.5">
            {categoryMix.map((cat) => {
              const pct = Math.max(4, Math.round((cat.totalFob / maxCategoryValue) * 100));
              return (
                <div key={cat.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {cat.label} ({cat.count})
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(cat.totalFob, currency)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#231B3A]">
                    <div
                      className="h-full rounded-full bg-[#C83228]"
                      style={{width: `${pct}%`}}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#27203F] pb-2.5">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Active Shipment Milestones
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {shipments.length} total
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 text-center">
            {shipmentPipeline.map((s, idx) => (
              <div
                key={s.stage}
                className="rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] p-2"
              >
                <p className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {s.count}
                </p>
                <p className="mt-0.5 text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                  S{idx + 1}: {s.stage.split(' ')[0]}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
