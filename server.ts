import crypto from 'crypto';
import {GoogleGenAI, Type} from '@google/genai';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'public', 'uploads');
const SETTINGS_FILE = path.resolve(DATA_DIR, 'admin-settings.json');
const AUDIT_FILE = path.resolve(DATA_DIR, 'admin-audit.json');
const FIREBASE_CONFIG_FILE = path.resolve(ROOT_DIR, 'firebase-applet-config.json');

const PRIMARY_ADMIN_EMAIL = 'battebaker1@gmail.com';
const PORT = Number(process.env.PORT) || 3000;

interface AdminTeamMember {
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
  defaultCurrency: 'USD' | 'JPY' | 'GBP' | 'KES' | 'TZS' | 'AED' | 'AUD';
  depositPercent: number;
  carsEnabled: boolean;
  partsEnabled: boolean;
  requestsEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  adminDarkTheme: boolean;
}

export interface CompanySettings {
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
  teamAdmins: AdminTeamMember[];
  updatedAt: string;
}

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorUid: string;
  action: string;
  entityType: string;
  targetId: string;
  summary: string;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name?: string;
}

interface AuthenticatedRequest extends Request {
  adminUser?: VerifiedFirebaseUser;
}

const DEFAULT_WHY_CHOOSE_PILLARS: TrustPillar[] = [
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

const DEFAULT_STOREFRONT: StorefrontControls = {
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

const DEFAULT_SETTINGS: CompanySettings = {
  companyName: 'Divian Auto Imports',
  legalEntity: 'Divian Auto Imports Co., Ltd.',
  yardAddress: 'Daikoku Pier Export Yard, Tsurumi-ku, Yokohama 230-0054, Japan',
  whatsappNumber: '81455001920',
  contactEmail: PRIMARY_ADMIN_EMAIL,
  bankName: 'MUFG Bank, Yokohama Branch',
  swiftCode: 'BOTKJPJT',
  accountName: 'Divian Auto Imports Co., Ltd.',
  jumveaNumber: 'YK-40918',
  storefront: DEFAULT_STOREFRONT,
  teamAdmins: [],
  updatedAt: new Date().toISOString(),
};

const ALLOWED_CURRENCIES = new Set(['USD', 'JPY', 'GBP', 'KES', 'TZS', 'AED', 'AUD']);

function ensureStorageDirs(): void {
  fs.mkdirSync(DATA_DIR, {recursive: true});
  fs.mkdirSync(UPLOADS_DIR, {recursive: true});
}

function normalizeTrustPillars(raw: unknown): TrustPillar[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_WHY_CHOOSE_PILLARS.map((item) => ({...item}));
  }
  const normalized: TrustPillar[] = [];
  for (let i = 0; i < 4; i++) {
    const fallback = DEFAULT_WHY_CHOOSE_PILLARS[i];
    const candidate = raw[i] as Partial<TrustPillar> | undefined;
    normalized.push({
      title: sanitizeString(candidate?.title, 60) || fallback.title,
      description: sanitizeString(candidate?.description, 180) || fallback.description,
    });
  }
  return normalized;
}

function normalizeStorefront(raw?: Partial<StorefrontControls>): StorefrontControls {
  const src = raw || {};
  const tone =
    src.announcementTone === 'crimson' || src.announcementTone === 'emerald'
      ? src.announcementTone
      : 'dark';
  const currency =
    typeof src.defaultCurrency === 'string' && ALLOWED_CURRENCIES.has(src.defaultCurrency)
      ? (src.defaultCurrency as StorefrontControls['defaultCurrency'])
      : DEFAULT_STOREFRONT.defaultCurrency;
  const depositPercent =
    typeof src.depositPercent === 'number' && Number.isFinite(src.depositPercent)
      ? Math.min(100, Math.max(5, Math.round(src.depositPercent)))
      : DEFAULT_STOREFRONT.depositPercent;

  return {
    announcementEnabled: Boolean(src.announcementEnabled),
    announcementText: sanitizeString(src.announcementText, 220) || DEFAULT_STOREFRONT.announcementText,
    announcementTone: tone,
    heroKicker: sanitizeString(src.heroKicker, 120) || DEFAULT_STOREFRONT.heroKicker,
    heroHeadline: sanitizeString(src.heroHeadline, 160) || DEFAULT_STOREFRONT.heroHeadline,
    heroSubheadline: sanitizeString(src.heroSubheadline, 380) || DEFAULT_STOREFRONT.heroSubheadline,
    heroCtaLabel: sanitizeString(src.heroCtaLabel, 48) || DEFAULT_STOREFRONT.heroCtaLabel,
    heroImageUrl: sanitizeSafeMediaUrl(src.heroImageUrl) || DEFAULT_STOREFRONT.heroImageUrl,
    featuredSectionTitle:
      sanitizeString(src.featuredSectionTitle, 80) || DEFAULT_STOREFRONT.featuredSectionTitle,
    whyChooseTitle: sanitizeString(src.whyChooseTitle, 80) || DEFAULT_STOREFRONT.whyChooseTitle,
    whyChoosePillars: normalizeTrustPillars(src.whyChoosePillars),
    footerTagline: sanitizeString(src.footerTagline, 220) || DEFAULT_STOREFRONT.footerTagline,
    showContactDock: src.showContactDock !== false,
    spotlightVehicleIds: sanitizeIdArray(src.spotlightVehicleIds, 3, DEFAULT_STOREFRONT.spotlightVehicleIds),
    hiddenVehicleIds: sanitizeIdArray(src.hiddenVehicleIds, 200, []),
    hiddenPartIds: sanitizeIdArray(src.hiddenPartIds, 200, []),
    defaultCurrency: currency,
    depositPercent,
    carsEnabled: src.carsEnabled !== false,
    partsEnabled: src.partsEnabled !== false,
    requestsEnabled: src.requestsEnabled !== false,
    maintenanceMode: Boolean(src.maintenanceMode),
    maintenanceMessage:
      sanitizeString(src.maintenanceMessage, 320) || DEFAULT_STOREFRONT.maintenanceMessage,
    adminDarkTheme: Boolean(src.adminDarkTheme),
  };
}

function readSettings(): CompanySettings {
  ensureStorageDirs();
  try {
    if (!fs.existsSync(SETTINGS_FILE)) {
      const initial: CompanySettings = {
        ...DEFAULT_SETTINGS,
        storefront: {...DEFAULT_STOREFRONT},
        teamAdmins: [],
      };
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CompanySettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      storefront: normalizeStorefront(parsed.storefront),
      teamAdmins: Array.isArray(parsed.teamAdmins) ? parsed.teamAdmins : [],
    };
  } catch {
    return {...DEFAULT_SETTINGS, storefront: {...DEFAULT_STOREFRONT}, teamAdmins: []};
  }
}

function writeSettings(next: CompanySettings): void {
  ensureStorageDirs();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
}

function readAuditLog(): AuditLogEntry[] {
  ensureStorageDirs();
  try {
    if (!fs.existsSync(AUDIT_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as AuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

function appendAuditEntry(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
  const fullEntry: AuditLogEntry = {
    id: `AUD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const current = readAuditLog();
  const next = [fullEntry, ...current].slice(0, 150);
  ensureStorageDirs();
  fs.writeFileSync(AUDIT_FILE, JSON.stringify(next, null, 2), 'utf8');
  return fullEntry;
}

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as {projectId?: string};
    return parsed.projectId || '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Unable to fetch Firebase public keys (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const buf = Buffer.from(padded, 'base64');
  return JSON.parse(buf.toString('utf8')) as T;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project configuration missing on server.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed bearer token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{alg?: string; kid?: string}>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or missing key id.');
  }

  const certs = await getFirebasePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    certsExpiresAt = 0;
    const refreshed = await getFirebasePublicCerts();
    certPem = refreshed[header.kid];
  }
  if (!certPem) {
    throw new Error('Token signing key not recognized.');
  }

  const signatureValid = crypto
    .createVerify('RSA-SHA256')
    .update(`${headerB64}.${payloadB64}`)
    .verify(certPem, Buffer.from(sigB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));

  if (!signatureValid) {
    throw new Error('Token cryptographic signature check failed.');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    uid?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    exp?: number;
    iat?: number;
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Token missing subject UID.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please refresh or sign in again.');
  }
  if (payload.iat && payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp is invalid.');
  }
  if (!payload.email_verified || !payload.email) {
    throw new Error('Verified Google email is required.');
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name,
  };
}

async function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({error: 'Missing Bearer authentication token.'});
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({error: 'Empty Bearer token.'});
      return;
    }

    const verified = await verifyFirebaseIdToken(token);
    const settings = readSettings();
    const isPrimary = verified.email === PRIMARY_ADMIN_EMAIL.toLowerCase();
    const isTeamAdmin = settings.teamAdmins.some((m) => m.uid === verified.uid);

    if (!isPrimary && !isTeamAdmin) {
      res.status(403).json({
        error: `Account ${verified.email} is not registered as a Divian export administrator.`,
      });
      return;
    }

    req.adminUser = verified;
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Admin authentication verification failed.',
    });
  }
}

function sanitizeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeSafeMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 400);
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch {
    return '';
  }
  return '';
}

function sanitizeIdArray(val: unknown, maxItems: number, fallback: string[]): string[] {
  if (!Array.isArray(val)) return fallback;
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const entry of val) {
    if (typeof entry !== 'string') continue;
    const id = entry.trim().slice(0, 80);
    if (!id || seen.has(id) || !/^[a-zA-Z0-9_-]+$/.test(id)) continue;
    seen.add(id);
    cleaned.push(id);
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function detectImageExtension(buf: Buffer, declaredMime: string): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (declaredMime === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  if (
    declaredMime === 'image/png' &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'png';
  }
  if (
    declaredMime === 'image/webp' &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function listUploadedFiles(): Array<{fileName: string; url: string; sizeBytes: number; uploadedAt: string}> {
  ensureStorageDirs();
  try {
    const names = fs.readdirSync(UPLOADS_DIR);
    const entries: Array<{fileName: string; url: string; sizeBytes: number; uploadedAt: string}> = [];
    for (const fileName of names) {
      if (!/^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(fileName)) continue;
      const full = path.resolve(UPLOADS_DIR, fileName);
      if (!full.startsWith(UPLOADS_DIR + path.sep)) continue;
      const st = fs.statSync(full);
      if (!st.isFile()) continue;
      entries.push({
        fileName,
        url: `/uploads/${fileName}`,
        sizeBytes: st.size,
        uploadedAt: st.mtime.toISOString(),
      });
    }
    return entries.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  } catch {
    return [];
  }
}

async function startServer(): Promise<void> {
  ensureStorageDirs();
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({limit: '8mb'}));

  // Serve backend uploaded vehicle/part/hero images statically
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=2592000');
      next();
    },
    express.static(UPLOADS_DIR)
  );

  // Serve dedicated Admin PWA Web App Manifest with strict MIME type
  app.get('/admin.webmanifest', (_req, res) => {
    const prodPath = path.resolve(ROOT_DIR, 'dist', 'admin.webmanifest');
    const pubPath = path.resolve(ROOT_DIR, 'public', 'admin.webmanifest');
    const target =
      process.env.NODE_ENV === 'production' && fs.existsSync(prodPath) ? prodPath : pubPath;
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(target);
  });

  // Public health & live storefront controls / company wire configuration
  app.get('/api/health', (_req, res) => {
    res.json({ok: true, service: 'divian-auto-imports-backend', timestamp: new Date().toISOString()});
  });

  app.get('/api/public/settings', (_req, res) => {
    const s = readSettings();
    res.json({
      companyName: s.companyName,
      legalEntity: s.legalEntity,
      yardAddress: s.yardAddress,
      whatsappNumber: s.whatsappNumber,
      contactEmail: s.contactEmail,
      bankName: s.bankName,
      swiftCode: s.swiftCode,
      accountName: s.accountName,
      jumveaNumber: s.jumveaNumber,
      storefront: s.storefront,
      updatedAt: s.updatedAt,
    });
  });

  // Protected Admin Backend Routes
  app.get('/api/admin/status', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const settings = readSettings();
    const auditLogs = readAuditLog();
    const uploadedFiles = listUploadedFiles();

    res.json({
      admin: req.adminUser,
      isPrimaryAdmin: req.adminUser?.email === PRIMARY_ADMIN_EMAIL.toLowerCase(),
      projectId: FIREBASE_PROJECT_ID,
      uploads: {
        count: uploadedFiles.length,
        totalBytes: uploadedFiles.reduce((sum, f) => sum + f.sizeBytes, 0),
      },
      auditCount: auditLogs.length,
      settings,
    });
  });

  app.put('/api/admin/settings', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const current = readSettings();
    const body = (req.body || {}) as Record<string, unknown>;

    const companyName = sanitizeString(body.companyName, 80) || current.companyName;
    const legalEntity = sanitizeString(body.legalEntity, 100) || current.legalEntity;
    const yardAddress = sanitizeString(body.yardAddress, 180) || current.yardAddress;
    const whatsappDigits = sanitizeString(body.whatsappNumber, 24).replace(/[^\d]/g, '');
    const whatsappNumber = whatsappDigits.length >= 8 ? whatsappDigits : current.whatsappNumber;
    const rawEmail = sanitizeString(body.contactEmail, 160).toLowerCase();
    const contactEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
      ? rawEmail
      : current.contactEmail;
    const bankName = sanitizeString(body.bankName, 100) || current.bankName;
    const swiftCode = sanitizeString(body.swiftCode, 20).toUpperCase() || current.swiftCode;
    const accountName = sanitizeString(body.accountName, 100) || current.accountName;
    const jumveaNumber = sanitizeString(body.jumveaNumber, 32) || current.jumveaNumber;

    const nextStorefront =
      body.storefront && typeof body.storefront === 'object'
        ? normalizeStorefront({
            ...current.storefront,
            ...(body.storefront as Partial<StorefrontControls>),
          })
        : current.storefront;

    const updated: CompanySettings = {
      ...current,
      companyName,
      legalEntity,
      yardAddress,
      whatsappNumber,
      contactEmail,
      bankName,
      swiftCode,
      accountName,
      jumveaNumber,
      storefront: nextStorefront,
      updatedAt: new Date().toISOString(),
    };
    writeSettings(updated);

    const storefrontOnly = Boolean(body.storefront && !body.bankName);
    appendAuditEntry({
      actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
      actorUid: req.adminUser?.uid || 'admin',
      action: storefrontOnly ? 'STOREFRONT_UPDATED' : 'SETTINGS_UPDATED',
      entityType: storefrontOnly ? 'storefront' : 'settings',
      targetId: storefrontOnly ? 'user-site' : 'company-wire',
      summary: storefrontOnly
        ? `Updated controls (Admin Dark: ${nextStorefront.adminDarkTheme ? 'ON' : 'OFF'}, Banner: ${nextStorefront.announcementEnabled ? 'ON' : 'OFF'}, Hidden cars: ${nextStorefront.hiddenVehicleIds.length}, Maintenance: ${nextStorefront.maintenanceMode ? 'ON' : 'OFF'})`
        : `Updated bank (${bankName}), WhatsApp (+${whatsappNumber}) & Gmail (${contactEmail})`,
    });

    res.json(updated);
  });

  app.post('/api/admin/identify-vehicle', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'Gemini API key is not configured in Settings > Secrets. You can still enter the vehicle details manually.',
      });
      return;
    }

    const body = (req.body || {}) as {images?: Array<{mimeType?: unknown; dataBase64?: unknown}>};
    const rawImages = Array.isArray(body.images) ? body.images.slice(0, 3) : [];
    if (rawImages.length === 0) {
      res.status(400).json({error: 'Upload at least one vehicle photo to auto-identify specifications.'});
      return;
    }

    const imageParts: Array<{inlineData: {mimeType: string; data: string}}> = [];
    for (const img of rawImages) {
      const mimeType = sanitizeString(img?.mimeType, 40).toLowerCase();
      const rawData = typeof img?.dataBase64 === 'string' ? img.dataBase64 : '';
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        res.status(400).json({error: 'Only JPEG, PNG, and WebP vehicle photos are supported.'});
        return;
      }
      const stripped = rawData.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      if (!stripped || stripped.length > 7_000_000) {
        res.status(400).json({error: 'Uploaded photo is empty or exceeds the 5 MB limit.'});
        return;
      }
      const buf = Buffer.from(stripped, 'base64');
      if (buf.length > 5 * 1024 * 1024) {
        res.status(400).json({error: 'Decoded photo exceeds the 5 MB limit.'});
        return;
      }
      const validExt = detectImageExtension(buf, mimeType);
      if (!validExt) {
        res.status(400).json({error: 'Image file header does not match declared MIME type.'});
        return;
      }
      imageParts.push({
        inlineData: {
          mimeType,
          data: stripped,
        },
      });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            ...imageParts,
            {
              text:
                'Identify the exact vehicle shown in these Japanese auto export yard / auction photo(s). ' +
                'Determine make, model, exact Japanese/export trim grade, estimated model year (or generation year), chassis model code (e.g. GDJ150W, BNR32, JZA80, W205), ' +
                'body category, steering side visible in cabin/wipers/mirrors (RHD or LHD), factory exterior paint color, ' +
                'estimated overall auction grade (5.0, 4.5, 4.0, 3.5, 3.0, or R), engine code, displacement in cc, fuel type, aspiration, ' +
                'factory output in PS and torque in Nm, transmission, drivetrain, and official factory length/width/height (mm) and curb weight (kg). ' +
                'If an auction sheet or odometer photo is included, read exact chassis code, year, and mileage if visible; otherwise set mileageKm to 0 so the admin can confirm odometer.',
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a veteran Japanese used vehicle export inspector in Yokohama (USS/TAA auction specialist). ' +
            'Return accurate factory specifications for the photographed vehicle without inventing a price.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              make: {type: Type.STRING, description: 'Vehicle manufacturer, e.g. Toyota, Nissan, Mercedes-Benz'},
              model: {type: Type.STRING, description: 'Model line, e.g. Land Cruiser Prado, Skyline GT-R'},
              trim: {type: Type.STRING, description: 'Trim or grade badge, e.g. TX-L Package, RZ, AMG C43'},
              year: {type: Type.INTEGER, description: 'Estimated model year (1985-2026)'},
              chassisCode: {type: Type.STRING, description: 'JDM or manufacturer chassis code prefix, e.g. GDJ150W'},
              mileageKm: {type: Type.INTEGER, description: 'Visible odometer in km if shown on sheet/cluster, otherwise 0'},
              category: {
                type: Type.STRING,
                description: 'Must be one of: 4x4 & SUV, Luxury & Executive, Performance, Commercial, Kei & Compact',
              },
              steering: {type: Type.STRING, description: 'RHD or LHD'},
              exteriorColor: {type: Type.STRING, description: 'Factory exterior color name'},
              overallGrade: {type: Type.STRING, description: 'One of: 5.0, 4.5, 4.0, 3.5, 3.0, R'},
              engineCode: {type: Type.STRING, description: 'Factory engine code, e.g. 1GD-FTV, 2JZ-GTE, RB26DETT'},
              displacementCc: {type: Type.INTEGER, description: 'Engine displacement in cc (0 for EV)'},
              fuel: {
                type: Type.STRING,
                description: 'One of: Petrol, Petrol Turbo, Diesel, Diesel Turbo, Hybrid, Diesel Plug-in Hybrid, Electric',
              },
              aspiration: {
                type: Type.STRING,
                description: 'One of: Naturally Aspirated, Single Turbo, Twin Turbo, Supercharged, Dual-Motor AWD',
              },
              horsepowerPs: {type: Type.INTEGER, description: 'Factory output in PS'},
              torqueNm: {type: Type.INTEGER, description: 'Factory torque in Nm'},
              transmission: {type: Type.STRING, description: 'Transmission description, e.g. 6-Speed Automatic'},
              drivetrain: {type: Type.STRING, description: 'Drivetrain, e.g. Full-Time 4WD, RWD, AWD'},
              lengthMm: {type: Type.INTEGER, description: 'Official exterior length in mm'},
              widthMm: {type: Type.INTEGER, description: 'Official exterior width in mm'},
              heightMm: {type: Type.INTEGER, description: 'Official exterior height in mm'},
              curbWeightKg: {type: Type.INTEGER, description: 'Official curb weight in kg'},
              confidenceNote: {type: Type.STRING, description: 'Brief 1-sentence visual cue summary'},
            },
            required: [
              'make',
              'model',
              'trim',
              'year',
              'chassisCode',
              'category',
              'steering',
              'exteriorColor',
              'overallGrade',
              'engineCode',
              'displacementCc',
              'fuel',
              'aspiration',
              'horsepowerPs',
              'torqueNm',
              'transmission',
              'drivetrain',
              'lengthMm',
              'widthMm',
              'heightMm',
              'curbWeightKg',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        res.status(502).json({error: 'Gemini returned an empty identification response. Please try another photo.'});
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const validCategories = new Set([
        '4x4 & SUV',
        'Luxury & Executive',
        'Performance',
        'Commercial',
        'Kei & Compact',
      ]);
      const validGrades = new Set(['5.0', '4.5', '4.0', '3.5', '3.0', 'R']);
      const validFuels = new Set([
        'Petrol',
        'Petrol Turbo',
        'Diesel',
        'Diesel Turbo',
        'Hybrid',
        'Diesel Plug-in Hybrid',
        'Electric',
      ]);
      const validAspirations = new Set([
        'Naturally Aspirated',
        'Single Turbo',
        'Twin Turbo',
        'Supercharged',
        'Dual-Motor AWD',
      ]);

      const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, Math.round(n)));
      };

      const detected = {
        make: sanitizeString(parsed.make, 40) || 'Toyota',
        model: sanitizeString(parsed.model, 60) || 'Land Cruiser',
        trim: sanitizeString(parsed.trim, 60) || 'Export Grade',
        year: clampInt(parsed.year, 1975, 2027, 2019),
        chassisCode: (sanitizeString(parsed.chassisCode, 32) || 'JDM-VERIFY').toUpperCase(),
        mileageKm: clampInt(parsed.mileageKm, 0, 999999, 0),
        category: validCategories.has(String(parsed.category))
          ? String(parsed.category)
          : '4x4 & SUV',
        steering: String(parsed.steering) === 'LHD' ? 'LHD' : 'RHD',
        exteriorColor: sanitizeString(parsed.exteriorColor, 60) || 'Factory Paint',
        overallGrade: validGrades.has(String(parsed.overallGrade)) ? String(parsed.overallGrade) : '4.5',
        engineCode: (sanitizeString(parsed.engineCode, 32) || 'OEM-ENG').toUpperCase(),
        displacementCc: clampInt(parsed.displacementCc, 0, 8000, 2000),
        fuel: validFuels.has(String(parsed.fuel)) ? String(parsed.fuel) : 'Petrol',
        aspiration: validAspirations.has(String(parsed.aspiration))
          ? String(parsed.aspiration)
          : 'Naturally Aspirated',
        horsepowerPs: clampInt(parsed.horsepowerPs, 40, 1200, 180),
        torqueNm: clampInt(parsed.torqueNm, 50, 1500, 250),
        transmission: sanitizeString(parsed.transmission, 60) || 'Automatic',
        drivetrain: sanitizeString(parsed.drivetrain, 60) || 'AWD',
        lengthMm: clampInt(parsed.lengthMm, 2500, 6500, 4650),
        widthMm: clampInt(parsed.widthMm, 1300, 2300, 1840),
        heightMm: clampInt(parsed.heightMm, 1100, 2800, 1620),
        curbWeightKg: clampInt(parsed.curbWeightKg, 600, 4000, 1680),
        confidenceNote: sanitizeString(parsed.confidenceNote, 200),
      };

      appendAuditEntry({
        actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
        actorUid: req.adminUser?.uid || 'admin',
        action: 'VEHICLE_AI_IDENTIFIED',
        entityType: 'vehicle',
        targetId: detected.chassisCode,
        summary: `Auto-identified ${detected.year} ${detected.make} ${detected.model} ${detected.trim} from uploaded photo`,
      });

      res.json({vehicle: detected});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to identify vehicle from photo.';
      res.status(502).json({
        error: `Auto-identification failed: ${msg}`,
      });
    }
  });

  app.post('/api/admin/team', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const uid = sanitizeString(body.uid, 128);
    const email = sanitizeString(body.email, 180).toLowerCase();

    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(uid)) {
      res.status(400).json({error: 'Invalid Firebase User UID format.'});
      return;
    }
    if (!email.includes('@') || email.length < 5) {
      res.status(400).json({error: 'Valid administrator email is required.'});
      return;
    }

    const current = readSettings();
    const filtered = current.teamAdmins.filter((m) => m.uid !== uid);
    const nextMember: AdminTeamMember = {
      uid,
      email,
      addedAt: new Date().toISOString(),
      addedBy: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
    };
    const updated: CompanySettings = {
      ...current,
      teamAdmins: [nextMember, ...filtered],
      updatedAt: new Date().toISOString(),
    };
    writeSettings(updated);

    appendAuditEntry({
      actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
      actorUid: req.adminUser?.uid || 'admin',
      action: 'TEAM_ADMIN_ADDED',
      entityType: 'admin',
      targetId: uid,
      summary: `Authorized team administrator ${email} (${uid})`,
    });

    res.json({teamAdmins: updated.teamAdmins});
  });

  app.delete('/api/admin/team/:uid', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const uid = sanitizeString(req.params.uid, 128);
    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(uid)) {
      res.status(400).json({error: 'Invalid UID.'});
      return;
    }
    const current = readSettings();
    const nextList = current.teamAdmins.filter((m) => m.uid !== uid);
    const updated: CompanySettings = {
      ...current,
      teamAdmins: nextList,
      updatedAt: new Date().toISOString(),
    };
    writeSettings(updated);

    appendAuditEntry({
      actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
      actorUid: req.adminUser?.uid || 'admin',
      action: 'TEAM_ADMIN_REMOVED',
      entityType: 'admin',
      targetId: uid,
      summary: `Revoked backend admin authorization for UID ${uid}`,
    });

    res.json({teamAdmins: updated.teamAdmins});
  });

  app.get('/api/admin/uploads', requireAdminAuth, (_req, res) => {
    res.json({files: listUploadedFiles()});
  });

  app.post('/api/admin/uploads', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const mimeType = sanitizeString(body.mimeType, 40).toLowerCase();
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      res.status(400).json({error: 'Only JPEG, PNG, and WebP images are supported.'});
      return;
    }
    const stripped = dataBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    if (!stripped || stripped.length > 7_000_000) {
      res.status(400).json({error: 'Image payload is empty or exceeds 5 MB limit.'});
      return;
    }

    const buffer = Buffer.from(stripped, 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({error: 'Decoded image exceeds 5 MB limit.'});
      return;
    }

    const ext = detectImageExtension(buffer, mimeType);
    if (!ext) {
      res.status(400).json({error: 'Image file header does not match declared MIME type.'});
      return;
    }

    const fileName = `divian-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({error: 'Invalid destination path.'});
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    const publicUrl = `/uploads/${fileName}`;

    appendAuditEntry({
      actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
      actorUid: req.adminUser?.uid || 'admin',
      action: 'MEDIA_UPLOADED',
      entityType: 'upload',
      targetId: fileName,
      summary: `Uploaded ${ext.toUpperCase()} media (${Math.round(buffer.length / 1024)} KB) → ${publicUrl}`,
    });

    res.json({fileName, url: publicUrl, sizeBytes: buffer.length});
  });

  app.delete('/api/admin/uploads/:filename', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const fileName = sanitizeString(req.params.filename, 120);
    if (!/^divian-[a-z0-9-]+\.(jpg|png|webp)$/i.test(fileName)) {
      res.status(400).json({error: 'Invalid uploaded filename.'});
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({error: 'Invalid file path.'});
      return;
    }
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({error: 'Uploaded file not found.'});
      return;
    }
    fs.unlinkSync(targetPath);

    appendAuditEntry({
      actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
      actorUid: req.adminUser?.uid || 'admin',
      action: 'MEDIA_DELETED',
      entityType: 'upload',
      targetId: fileName,
      summary: `Deleted uploaded file ${fileName}`,
    });

    res.json({ok: true, files: listUploadedFiles()});
  });

  app.get('/api/admin/audit-log', requireAdminAuth, (_req, res) => {
    res.json({entries: readAuditLog()});
  });

  app.post('/api/admin/audit-log', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const action = sanitizeString(body.action, 48).toUpperCase() || 'ADMIN_ACTION';
    const entityType = sanitizeString(body.entityType, 32) || 'record';
    const targetId = sanitizeString(body.targetId, 128) || 'unknown';
    const summary = sanitizeString(body.summary, 240) || `${action} on ${targetId}`;

    const entry = appendAuditEntry({
      actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
      actorUid: req.adminUser?.uid || 'admin',
      action,
      entityType,
      targetId,
      summary,
    });
    res.json({entry});
  });

  app.post('/api/admin/export-csv', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const reportName = sanitizeString(body.reportName, 40).replace(/[^a-zA-Z0-9_-]/g, '-') || 'divian-report';
    const headers = Array.isArray(body.headers) ? body.headers.slice(0, 20) : [];
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000) : [];

    if (headers.length === 0) {
      res.status(400).json({error: 'CSV headers are required.'});
      return;
    }

    const lines = [
      headers.map((h) => escapeCsvCell(h)).join(','),
      ...rows.map((row) =>
        Array.isArray(row) ? row.slice(0, headers.length).map((cell) => escapeCsvCell(cell)).join(',') : ''
      ),
    ];

    appendAuditEntry({
      actorEmail: req.adminUser?.email || PRIMARY_ADMIN_EMAIL,
      actorUid: req.adminUser?.uid || 'admin',
      action: 'CSV_EXPORTED',
      entityType: 'report',
      targetId: reportName,
      summary: `Exported ${rows.length} rows to ${reportName}.csv`,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${reportName}.csv"`);
    res.send(lines.join('\r\n'));
  });

  const httpServer = http.createServer(app);

  // Separate Admin Site & User Storefront Serving
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get(['/admin', '/admin/', '/admin/*'], (_req, res) => {
      res.sendFile(path.resolve(distDir, 'admin.html'));
    });
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr
          ? false
          : {
              server: httpServer,
            },
        ws: disableHmr
          ? false
          : {
              server: httpServer,
            },
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) {
            next();
            return;
          }
          const patchedCode = result.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket connection skipped when DISABLE_HMR=true */'
          );
          res
            .status(200)
            .set({
              'Content-Type': 'application/javascript; charset=utf-8',
              'Cache-Control': 'no-cache',
            })
            .send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
    }

    // Serve standalone admin.html site cleanly at /admin before SPA fallback
    app.get(['/admin', '/admin/', '/admin.html'], async (req, res, next) => {
      try {
        const adminHtmlPath = path.resolve(ROOT_DIR, 'admin.html');
        const rawHtml = fs.readFileSync(adminHtmlPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(200).set({'Content-Type': 'text/html'}).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Divian Auto Imports server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
