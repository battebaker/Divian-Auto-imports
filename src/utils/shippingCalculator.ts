import {DestinationPort, ShippingMethod, VehicleDimensions} from '../types/catalog';

export type OriginYard = 'Yokohama Yard' | 'Kobe Yard' | 'Nagoya Hub';

export interface ShippingQuoteInput {
  fobUsd: number;
  dimensions: VehicleDimensions;
  originYard: OriginYard;
  destinationPort: DestinationPort;
  shippingMethod: ShippingMethod;
}

export interface ShippingQuoteBreakdown {
  cbm: number;
  weightKg: number;
  volumeTierLabel: 'Compact (≤ 12 m³)' | 'Standard (12–16 m³)' | 'High-Roof / Heavy (> 16 m³)';
  oceanFreightUsd: number;
  weightSurchargeUsd: number;
  originDrayageUsd: number;
  portHandlingUsd: number;
  inspectionLabel: string;
  inspectionFeeUsd: number;
  marineInsuranceUsd: number;
  totalShippingAndFeesUsd: number;
  totalLandedCifUsd: number;
  freightFormulaSummary: string;
}

const ORIGIN_DRAYAGE_USD: Record<OriginYard, number> = {
  'Yokohama Yard': 0,
  'Kobe Yard': 95,
  'Nagoya Hub': 140,
};

const JAPAN_EXPORT_CLEARANCE_USD = 240;

export function calculateVehicleCbm(dimensions: Pick<VehicleDimensions, 'lengthMm' | 'widthMm' | 'heightMm'>): number {
  const safeL = Math.max(2000, dimensions.lengthMm);
  const safeW = Math.max(1200, dimensions.widthMm);
  const safeH = Math.max(1100, dimensions.heightMm);
  const cbm = (safeL * safeW * safeH) / 1_000_000_000;
  return Number(cbm.toFixed(2));
}

export function getVolumeTierLabel(
  cbm: number
): 'Compact (≤ 12 m³)' | 'Standard (12–16 m³)' | 'High-Roof / Heavy (> 16 m³)' {
  if (cbm <= 12) return 'Compact (≤ 12 m³)';
  if (cbm <= 16) return 'Standard (12–16 m³)';
  return 'High-Roof / Heavy (> 16 m³)';
}

export function calculateExportShipping(input: ShippingQuoteInput): ShippingQuoteBreakdown {
  const {fobUsd, dimensions, originYard, destinationPort, shippingMethod} = input;

  const cbm = calculateVehicleCbm(dimensions);
  const weightKg = Math.max(600, dimensions.curbWeightKg);
  const volumeTierLabel = getVolumeTierLabel(cbm);

  // Heavy vehicle surcharge applies above 1,800 kg (110 USD per 250 kg bracket)
  const excessKg = Math.max(0, weightKg - 1800);
  const weightSurchargeUsd = excessKg > 0 ? Math.ceil(excessKg / 250) * 65 : 0;

  let oceanFreightUsd = 0;
  let freightFormulaSummary = '';

  if (shippingMethod === 'roro') {
    const highRoofFactor = dimensions.heightMm > 1950 ? 1.12 : 1.0;
    oceanFreightUsd = Math.round(cbm * destinationPort.roroRatePerCbmUsd * highRoofFactor);
    freightFormulaSummary = `${cbm.toFixed(2)} m³ × $${destinationPort.roroRatePerCbmUsd}/m³${
      highRoofFactor > 1 ? ' × 1.12 high-deck' : ''
    }`;
  } else if (shippingMethod === 'container20') {
    oceanFreightUsd = destinationPort.containerUsd;
    freightFormulaSummary = `Dedicated 20ft dry container (${weightKg.toLocaleString()} kg)`;
  } else {
    oceanFreightUsd = Math.round(cbm * destinationPort.sharedContainerRatePerCbmUsd);
    freightFormulaSummary = `40ft consolidated (${cbm.toFixed(2)} m³ × $${destinationPort.sharedContainerRatePerCbmUsd}/m³)`;
  }

  const originDrayageUsd = ORIGIN_DRAYAGE_USD[originYard] ?? 0;
  const portHandlingUsd = destinationPort.portHandlingUsd + JAPAN_EXPORT_CLEARANCE_USD;
  const inspectionFeeUsd = destinationPort.mandatoryInspectionFeeUsd;
  const marineInsuranceUsd = Math.round(fobUsd * 0.015);

  const totalShippingAndFeesUsd =
    oceanFreightUsd +
    weightSurchargeUsd +
    originDrayageUsd +
    portHandlingUsd +
    inspectionFeeUsd +
    marineInsuranceUsd;

  const totalLandedCifUsd = Math.round(fobUsd + totalShippingAndFeesUsd);

  return {
    cbm,
    weightKg,
    volumeTierLabel,
    oceanFreightUsd,
    weightSurchargeUsd,
    originDrayageUsd,
    portHandlingUsd,
    inspectionLabel: destinationPort.mandatoryInspectionLabel,
    inspectionFeeUsd,
    marineInsuranceUsd,
    totalShippingAndFeesUsd,
    totalLandedCifUsd,
    freightFormulaSummary,
  };
}
