import {auth} from '../firebase';
import {CurrencyCode} from '../types/catalog';

export interface AdminTeamMember {
  uid: string;
  email: string;
  addedAt: string;
  addedBy: string;
}

export interface TrustPillar {
  title: string;
  description: string;
}

export interface StorefrontControls {
  announcementEnabled: boolean;
  announcementText: string;
  announcementTone: 'crimson' | 'dark' | 'emerald';
  heroKicker: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaLabel: string;
  heroImageUrl: string;
  featuredSectionTitle: string;
  whyChooseTitle: string;
  whyChoosePillars: TrustPillar[];
  footerTagline: string;
  showContactDock: boolean;
  spotlightVehicleIds: string[];
  hiddenVehicleIds: string[];
  hiddenPartIds: string[];
  defaultCurrency: CurrencyCode;
  depositPercent: number;
  carsEnabled: boolean;
  partsEnabled: boolean;
  requestsEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  adminDarkTheme: boolean;
}

export const DEFAULT_WHY_CHOOSE_PILLARS: TrustPillar[] = [
  {
    title: 'Direct Auction Access',
    description: 'Verified Grade 4+ inventory inspected directly across USS, TAA & HAA Japan hubs.',
  },
  {
    title: 'Verified QR Documents',
    description: 'Every Proforma Invoice & Payment Receipt carries a tamper-proof SHA-256 QR seal.',
  },
  {
    title: 'Global Ro-Ro & Container',
    description: 'Weekly vessel sailings from Yokohama, Kobe & Osaka to Africa, Caribbean & Oceania.',
  },
  {
    title: 'Genuine OEM Parts',
    description: 'Dealer-boxed mechanical, body & hybrid components dispatched worldwide with VIN matching.',
  },
];

export const DEFAULT_STOREFRONT_CONTROLS: StorefrontControls = {
  announcementEnabled: false,
  announcementText:
    'Yokohama Daikoku Ro-Ro loading weekly — Mombasa, Dar es Salaam & Kingston allocations open.',
  announcementTone: 'dark',
  heroKicker: 'Divian Auto Imports · Yokohama, Kobe & Osaka Export Yards',
  heroHeadline: 'Japanese Used Vehicles, Performance Imports & OEM Spare Parts.',
  heroSubheadline:
    'Browse verified Grade 4+ stock ready at Japanese export terminals—from JDM classics and 4x4 SUVs to late-model AMG, BMW, and Range Rover imports—plus genuine factory spare parts.',
  heroCtaLabel: 'Browse Inventory',
  heroImageUrl: '/src/assets/images/hero_studio_performance_car_1796512868384.jpg',
  featuredSectionTitle: 'Featured Port Inventory',
  whyChooseTitle: 'Why Choose Divian Auto Imports',
  whyChoosePillars: DEFAULT_WHY_CHOOSE_PILLARS,
  footerTagline:
    'Direct Japanese export stock, pre-shipment inspections, and genuine OEM spare parts shipped worldwide.',
  showContactDock: true,
  spotlightVehicleIds: ['veh-wrangler-rubicon-white', 'veh-mb-glc43-coupe', 'veh-bnr32-gtr'],
  hiddenVehicleIds: [],
  hiddenPartIds: [],
  defaultCurrency: 'USD',
  depositPercent: 5,
  carsEnabled: true,
  partsEnabled: true,
  requestsEnabled: true,
  maintenanceMode: false,
  maintenanceMessage:
    'Divian Auto Imports is currently updating port vessel schedules and vehicle allocations. Please check back shortly or contact our Yokohama desk directly.',
  adminDarkTheme: false,
};

export interface CompanyWireSettings {
  companyName: string;
  legalEntity: string;
  yardAddress: string;
  whatsappNumber: string;
  contactEmail: string;
  bankName: string;
  swiftCode: string;
  accountName: string;
  jumveaNumber: string;
  storefront: StorefrontControls;
  teamAdmins?: AdminTeamMember[];
  updatedAt?: string;
}

export interface ServerAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorUid: string;
  action: string;
  entityType: string;
  targetId: string;
  summary: string;
}

export interface UploadedMediaItem {
  fileName: string;
  url: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface AdminBackendStatus {
  admin: {uid: string; email: string; name?: string};
  isPrimaryAdmin: boolean;
  projectId: string;
  uploads: {count: number; totalBytes: number};
  auditCount: number;
  settings: CompanyWireSettings;
}

let cachedPublicSettings: CompanyWireSettings | null = null;

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin sign-in is required.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchPublicCompanySettings(force = false): Promise<CompanyWireSettings | null> {
  if (cachedPublicSettings && !force) return cachedPublicSettings;
  try {
    const resp = await fetch(`/api/public/settings?_t=${Date.now()}`, {cache: 'no-store'});
    if (!resp.ok) return cachedPublicSettings;
    const data = (await resp.json()) as CompanyWireSettings;
    cachedPublicSettings = {
      ...data,
      storefront: {...DEFAULT_STOREFRONT_CONTROLS, ...(data.storefront || {})},
    };
    return cachedPublicSettings;
  } catch {
    return cachedPublicSettings;
  }
}

export function getCachedPublicCompanySettings(): CompanyWireSettings | null {
  return cachedPublicSettings;
}

export async function fetchAdminBackendStatus(): Promise<AdminBackendStatus> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/admin/status', {headers});
  const data = (await resp.json()) as AdminBackendStatus & {error?: string};
  if (!resp.ok) throw new Error(data.error || 'Failed to connect to admin backend.');
  cachedPublicSettings = data.settings;
  return data;
}

export async function updateAdminCompanySettings(
  payload: Partial<CompanyWireSettings>
): Promise<CompanyWireSettings> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/admin/settings', {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as CompanyWireSettings & {error?: string};
  if (!resp.ok) throw new Error(data.error || 'Failed to update settings.');
  cachedPublicSettings = data;
  return data;
}

export async function registerBackendTeamAdmin(uid: string, email: string): Promise<AdminTeamMember[]> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/admin/team', {
    method: 'POST',
    headers,
    body: JSON.stringify({uid, email}),
  });
  const data = (await resp.json()) as {teamAdmins?: AdminTeamMember[]; error?: string};
  if (!resp.ok) throw new Error(data.error || 'Failed to authorize team admin.');
  return data.teamAdmins || [];
}

export async function revokeBackendTeamAdmin(uid: string): Promise<AdminTeamMember[]> {
  const headers = await getBearerHeaders();
  const resp = await fetch(`/api/admin/team/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
    headers,
  });
  const data = (await resp.json()) as {teamAdmins?: AdminTeamMember[]; error?: string};
  if (!resp.ok) throw new Error(data.error || 'Failed to revoke team admin.');
  return data.teamAdmins || [];
}

export async function listAdminUploadedMedia(): Promise<UploadedMediaItem[]> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/admin/uploads', {headers});
  const data = (await resp.json()) as {files?: UploadedMediaItem[]; error?: string};
  if (!resp.ok) throw new Error(data.error || 'Failed to list uploaded files.');
  return data.files || [];
}

export async function uploadAdminMediaFile(params: {
  fileName: string;
  mimeType: string;
  dataBase64: string;
}): Promise<string> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/admin/uploads', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as {url?: string; error?: string};
  if (!resp.ok || !data.url) throw new Error(data.error || 'Backend image upload failed.');
  return data.url;
}

export async function deleteAdminUploadedMedia(fileName: string): Promise<UploadedMediaItem[]> {
  const headers = await getBearerHeaders();
  const resp = await fetch(`/api/admin/uploads/${encodeURIComponent(fileName)}`, {
    method: 'DELETE',
    headers,
  });
  const data = (await resp.json()) as {files?: UploadedMediaItem[]; error?: string};
  if (!resp.ok) throw new Error(data.error || 'Failed to delete uploaded file.');
  return data.files || [];
}

export async function fetchAdminAuditLog(): Promise<ServerAuditEntry[]> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/admin/audit-log', {headers});
  const data = (await resp.json()) as {entries?: ServerAuditEntry[]; error?: string};
  if (!resp.ok) throw new Error(data.error || 'Failed to load audit log.');
  return data.entries || [];
}

export async function postAdminAuditEvent(params: {
  action: string;
  entityType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  try {
    if (!auth.currentUser) return;
    const headers = await getBearerHeaders();
    await fetch('/api/admin/audit-log', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
  } catch {
    // Non-blocking audit call
  }
}

export async function downloadAdminCsvReport(params: {
  reportName: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}): Promise<void> {
  const reqHeaders = await getBearerHeaders();
  const resp = await fetch('/api/admin/export-csv', {
    method: 'POST',
    headers: reqHeaders,
    body: JSON.stringify(params),
  });
  if (!resp.ok) {
    const errData = (await resp.json().catch(() => ({}))) as {error?: string};
    throw new Error(errData.error || 'CSV export failed.');
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${params.reportName}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface DetectedVehicleSpecs {
  make: string;
  model: string;
  trim: string;
  year: number;
  chassisCode: string;
  mileageKm: number;
  category: '4x4 & SUV' | 'Luxury & Executive' | 'Performance' | 'Commercial' | 'Kei & Compact';
  steering: 'RHD' | 'LHD';
  exteriorColor: string;
  overallGrade: '5.0' | '4.5' | '4.0' | '3.5' | '3.0' | 'R';
  engineCode: string;
  displacementCc: number;
  fuel: 'Petrol' | 'Petrol Turbo' | 'Diesel' | 'Diesel Turbo' | 'Hybrid' | 'Diesel Plug-in Hybrid' | 'Electric';
  aspiration: 'Naturally Aspirated' | 'Single Turbo' | 'Twin Turbo' | 'Supercharged' | 'Dual-Motor AWD';
  horsepowerPs: number;
  torqueNm: number;
  transmission: string;
  drivetrain: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  curbWeightKg: number;
  confidenceNote?: string;
}

export async function identifyVehicleFromImages(
  images: Array<{mimeType: string; dataBase64: string}>
): Promise<DetectedVehicleSpecs> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/admin/identify-vehicle', {
    method: 'POST',
    headers,
    body: JSON.stringify({images}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    vehicle?: DetectedVehicleSpecs;
    error?: string;
  };
  if (!resp.ok || !data.vehicle) {
    throw new Error(data.error || 'Unable to identify vehicle from uploaded photo.');
  }
  return data.vehicle;
}
