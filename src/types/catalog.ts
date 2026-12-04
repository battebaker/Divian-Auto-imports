export type CurrencyCode = 'USD' | 'JPY' | 'GBP' | 'KES' | 'TZS' | 'AED' | 'AUD';

export type AppPage = 'home' | 'cars' | 'spare-parts' | 'request' | 'logistics';

export type CatalogFilter = 'all' | 'vehicles' | 'parts';

export type VehicleCategory =
  | '4x4 & SUV'
  | 'Luxury & Executive'
  | 'Performance'
  | 'Commercial'
  | 'Kei & Compact';

export type PartCategory = 'Forced Induction' | 'Braking' | 'Drivetrain' | 'Engine Timing' | 'Cooling & Ignition';

export type BlueprintVariant =
  | 'suv-prado'
  | 'hatch-fk8'
  | 'sedan-wrx'
  | 'kei-jimny'
  | 'part-clutch'
  | 'part-timing'
  | 'part-waterpump'
  | 'part-ignition';

export interface VehicleDimensions {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  curbWeightKg: number;
}

export interface EngineSpecs {
  engineCode: string;
  displacementCc: number;
  fuel:
    | 'Petrol'
    | 'Petrol Turbo'
    | 'Diesel'
    | 'Diesel Turbo'
    | 'Hybrid'
    | 'Diesel Plug-in Hybrid'
    | 'Electric';
  aspiration:
    | 'Naturally Aspirated'
    | 'Single Turbo'
    | 'Twin Turbo'
    | 'Supercharged'
    | 'Dual-Motor AWD';
  horsepowerPs: number;
  torqueNm: number;
  transmission: string;
  drivetrain: string;
}

export interface AuctionInspection {
  auctionHouse: string;
  lotNumber: string;
  exteriorGrade: string;
  interiorGrade: string;
  overallGrade: string;
  frameCondition: string;
  odometerVerified: boolean;
  shakenRemaining: string;
  inspectorNotes: string;
  panelMarks: {
    frontBumper: string;
    hood: string;
    leftSide: string;
    rightSide: string;
    roof: string;
    rearQuarter: string;
  };
}

export interface VehicleItem {
  id: string;
  kind: 'vehicle';
  make: string;
  model: string;
  trim: string;
  year: number;
  chassisCode: string;
  engineCode: string;
  displacementCc: number;
  mileageKm: number;
  transmission: string;
  drivetrain: string;
  fuel: string;
  engineSpecs: EngineSpecs;
  dimensions: VehicleDimensions;
  steering: 'RHD' | 'LHD';
  exteriorColor: string;
  category: VehicleCategory;
  portLocation: 'Yokohama Yard' | 'Kobe Yard' | 'Nagoya Hub';
  availability: 'Ready for Export' | 'Auction Clearing';
  fobUsd: number;
  depositUsd: number;
  imageSrc?: string;
  images?: string[];
  cropScreenshot?: boolean;
  blueprintVariant: BlueprintVariant;
  inspection: AuctionInspection;
}

export interface SparePartItem {
  id: string;
  kind: 'part';
  brand: string;
  name: string;
  oemNumber: string;
  crossRefNumbers: string[];
  category: PartCategory;
  condition: 'OEM New' | 'JDM Aftermarket New' | 'Tested Low-Km Pull';
  compatibleChassis: string[];
  weightKg: number;
  hsCode: string;
  warehouse: 'Osaka Parts Hub' | 'Yokohama Export Depot';
  stockQty: number;
  unitPriceUsd: number;
  imageSrc?: string;
  blueprintVariant: BlueprintVariant;
  specs: string;
}

export type CatalogItem = VehicleItem | SparePartItem;

export type ShippingMethod = 'roro' | 'container20' | 'container40';

export interface DestinationPort {
  id: string;
  city: string;
  country: string;
  roroUsd: number;
  roroRatePerCbmUsd: number;
  containerUsd: number;
  sharedContainerRatePerCbmUsd: number;
  portHandlingUsd: number;
  mandatoryInspectionLabel: string;
  mandatoryInspectionFeeUsd: number;
  partsAirExpressPerKgUsd: number;
  transitDays: string;
}

export interface CartVehicleEntry {
  kind: 'vehicle';
  item: VehicleItem;
  paymentMode: 'deposit' | 'full';
}

export interface CartPartEntry {
  kind: 'part';
  item: SparePartItem;
  quantity: number;
}

export type CartEntry = CartVehicleEntry | CartPartEntry;

export interface SourcingRequest {
  referenceId: string;
  requestType: 'Used Vehicle' | 'Spare Parts Batch' | 'Half-Cut / Engine';
  makeModelOrPart: string;
  chassisOrOem: string;
  minGradeOrCondition: string;
  budgetUsd: number;
  portId: string;
  buyerEmail: string;
  submittedAt: string;
}

export interface OrderConfirmation {
  orderNumber: string;
  consigneeName: string;
  consigneeEmail: string;
  portName: string;
  shippingMethod: string;
  totalUsd: number;
  issuedAt: string;
}

export type ShipmentStatus =
  | 'Order Confirmed'
  | 'JEVIC & Deregistration'
  | 'Loaded on Vessel'
  | 'In Transit'
  | 'Arrived at Destination Port';

export interface ShipmentRecord {
  trackingCode: string;
  ownerId: string;
  summaryLabel: string;
  portOfLoading: string;
  destinationPort: string;
  shippingMethod: string;
  vesselName?: string;
  billOfLading?: string;
  status: ShipmentStatus;
  milestoneStep: number;
  etaDate: string;
  updatedLabel?: string;
}

export type VerifiableDocType = 'Proforma Invoice' | 'Official Payment Receipt';

export type VerifiableDocStatus = 'Issued' | 'Paid & Settled' | 'Voided';

export interface VerifiableDocumentRecord {
  docNumber: string;
  docType: VerifiableDocType;
  orderNumber: string;
  ownerId: string;
  consigneeInitials: string;
  portName: string;
  shippingMethod: string;
  itemCount: number;
  itemSummary: string;
  totalUsd: number;
  currency: CurrencyCode;
  verificationHash: string;
  status: VerifiableDocStatus;
  paymentMethod?: string;
  paymentRef?: string;
  issuedAt: string;
}
