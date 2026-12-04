import React, {useEffect, useMemo, useState} from 'react';
import {User} from 'firebase/auth';
import {
  Activity,
  Car,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  ImagePlus,
  LogOut,
  Menu,
  Package,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Ship,
  Sliders,
  Star,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {formatMoney} from '../data/inventory';
import {
  CurrencyCode,
  ShipmentRecord,
  ShipmentStatus,
  SparePartItem,
  VehicleItem,
  VerifiableDocumentRecord,
} from '../types/catalog';
import {
  AdminBackendStatus,
  CompanyWireSettings,
  DEFAULT_STOREFRONT_CONTROLS,
  deleteAdminUploadedMedia,
  downloadAdminCsvReport,
  fetchAdminAuditLog,
  fetchAdminBackendStatus,
  listAdminUploadedMedia,
  postAdminAuditEvent,
  registerBackendTeamAdmin,
  revokeBackendTeamAdmin,
  ServerAuditEntry,
  StorefrontControls,
  updateAdminCompanySettings,
  uploadAdminMediaFile,
  UploadedMediaItem,
} from '../utils/adminApi';
import {
  addAdminToFirestore,
  adminUpdateRequestStatus,
  adminUpdateShipmentDetails,
  deleteSparePartFromFirestore,
  deleteVehicleFromFirestore,
  FirestoreAdminRecord,
  issueOfficialReceiptInFirestore,
  PersistedExportOrder,
  PersistedSourcingRequest,
  removeAdminFromFirestore,
  voidVerifiableDocumentInFirestore,
} from '../utils/firestoreService';
import {printProformaInvoice} from '../utils/proformaExport';

export type AdminSectionId =
  | 'overview'
  | 'storefront'
  | 'media'
  | 'vehicles'
  | 'parts'
  | 'orders'
  | 'shipments'
  | 'requests'
  | 'settings';

interface AdminBackendPageProps {
  user: User | null;
  isAdmin: boolean;
  currency: CurrencyCode;
  vehicles: VehicleItem[];
  cloudVehicleIds: Set<string>;
  parts: SparePartItem[];
  cloudPartIds: Set<string>;
  orders: PersistedExportOrder[];
  shipments: ShipmentRecord[];
  requests: PersistedSourcingRequest[];
  verifiableDocs: VerifiableDocumentRecord[];
  firestoreAdmins: FirestoreAdminRecord[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenAddVehicle: () => void;
  onEditVehicle: (vehicle: VehicleItem) => void;
  onOpenAddPart: () => void;
  onEditPart: (part: SparePartItem) => void;
  onShowToast: (msg: string) => void;
}

const SHIPMENT_STATUS_OPTIONS: ShipmentStatus[] = [
  'Order Confirmed',
  'JEVIC & Deregistration',
  'Loaded on Vessel',
  'In Transit',
  'Arrived at Destination Port',
];

const REQUEST_STATUS_OPTIONS: PersistedSourcingRequest['status'][] = [
  'Submitted',
  'Shortlisting',
  'Completed',
  'Cancelled',
];

const CURRENCY_OPTIONS: CurrencyCode[] = ['USD', 'JPY', 'GBP', 'KES', 'TZS', 'AED', 'AUD'];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const AdminBackendPage: React.FC<AdminBackendPageProps> = ({
  user,
  isAdmin,
  currency,
  vehicles,
  cloudVehicleIds,
  parts,
  cloudPartIds,
  orders,
  shipments,
  requests,
  verifiableDocs,
  firestoreAdmins,
  onSignIn,
  onSignOut,
  onOpenAddVehicle,
  onEditVehicle,
  onOpenAddPart,
  onEditPart,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<AdminSectionId>('overview');
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<AdminBackendStatus | null>(null);
  const [backendError, setBackendError] = useState('');
  const [auditLogs, setAuditLogs] = useState<ServerAuditEntry[]>([]);
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMediaItem[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [shipmentEdits, setShipmentEdits] = useState<
    Record<string, {status: ShipmentStatus; vesselName: string; billOfLading: string; etaDate: string}>
  >({});

  const [receiptTargetOrder, setReceiptTargetOrder] = useState<string | null>(null);
  const [paymentMethodInput, setPaymentMethodInput] = useState('Telegraphic Transfer (T/T)');
  const [paymentRefInput, setPaymentRefInput] = useState('');

  const [settingsForm, setSettingsForm] = useState<CompanyWireSettings>({
    companyName: 'Divian Auto Imports',
    legalEntity: 'Divian Auto Imports Co., Ltd.',
    yardAddress: 'Daikoku Pier Export Yard, Tsurumi-ku, Yokohama 230-0054, Japan',
    whatsappNumber: '81455001920',
    bankName: 'MUFG Bank, Yokohama Branch',
    swiftCode: 'BOTKJPJT',
    accountName: 'Divian Auto Imports Co., Ltd.',
    jumveaNumber: 'YK-40918',
    storefront: DEFAULT_STOREFRONT_CONTROLS,
  });

  const [storefrontForm, setStorefrontForm] = useState<StorefrontControls>(DEFAULT_STOREFRONT_CONTROLS);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  const loadBackendData = async () => {
    if (!user || !isAdmin) return;
    setBackendError('');
    try {
      const [status, logs, media] = await Promise.all([
        fetchAdminBackendStatus(),
        fetchAdminAuditLog(),
        listAdminUploadedMedia(),
      ]);
      setBackendStatus(status);
      setSettingsForm(status.settings);
      setStorefrontForm({...DEFAULT_STOREFRONT_CONTROLS, ...(status.settings.storefront || {})});
      setAuditLogs(logs);
      setUploadedMedia(media);
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Unable to reach Express admin backend.');
    }
  };

  useEffect(() => {
    void loadBackendData();
  }, [user, isAdmin]);

  const kpis = useMemo(() => {
    const hiddenVehSet = new Set(storefrontForm.hiddenVehicleIds);
    const visibleVehiclesCount = vehicles.filter((v) => !hiddenVehSet.has(v.id)).length;
    const fleetValueUsd = vehicles.reduce((sum, v) => sum + v.fobUsd, 0);
    const partsStockUnits = parts.reduce((sum, p) => sum + p.stockQty, 0);
    const ordersRevenueUsd = orders.reduce((sum, o) => sum + o.totalUsd, 0);
    const paidReceiptsCount = verifiableDocs.filter(
      (d) => d.docType === 'Official Payment Receipt' && d.status === 'Paid & Settled'
    ).length;
    const pendingRequestsCount = requests.filter(
      (r) => r.status === 'Submitted' || r.status === 'Shortlisting'
    ).length;
    return {
      visibleVehiclesCount,
      fleetValueUsd,
      partsStockUnits,
      ordersRevenueUsd,
      paidReceiptsCount,
      pendingRequestsCount,
    };
  }, [vehicles, parts, orders, verifiableDocs, requests, storefrontForm.hiddenVehicleIds]);

  const filteredVehicles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) =>
      `${v.year} ${v.make} ${v.model} ${v.chassisCode} ${v.portLocation}`.toLowerCase().includes(q)
    );
  }, [vehicles, searchTerm]);

  const filteredParts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return parts;
    return parts.filter((p) =>
      `${p.brand} ${p.name} ${p.oemNumber} ${p.category} ${p.warehouse}`.toLowerCase().includes(q)
    );
  }, [parts, searchTerm]);

  const persistStorefrontPatch = async (
    patch: Partial<StorefrontControls>,
    toastLabel: string
  ) => {
    const merged: StorefrontControls = {...storefrontForm, ...patch};
    setStorefrontForm(merged);
    setBusyId('storefront');
    try {
      const updated = await updateAdminCompanySettings({storefront: merged});
      setSettingsForm(updated);
      setStorefrontForm({...DEFAULT_STOREFRONT_CONTROLS, ...(updated.storefront || {})});
      onShowToast(toastLabel);
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to update user storefront controls.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleVehicleVisibility = async (vehicleId: string) => {
    const hiddenSet = new Set(storefrontForm.hiddenVehicleIds);
    const currentlyHidden = hiddenSet.has(vehicleId);
    if (currentlyHidden) hiddenSet.delete(vehicleId);
    else hiddenSet.add(vehicleId);
    await persistStorefrontPatch(
      {hiddenVehicleIds: Array.from(hiddenSet)},
      currentlyHidden
        ? 'Vehicle restored on User Storefront'
        : 'Vehicle hidden from User Storefront'
    );
  };

  const handleToggleSpotlightVehicle = async (vehicleId: string) => {
    const current = [...storefrontForm.spotlightVehicleIds];
    const exists = current.includes(vehicleId);
    let next: string[];
    if (exists) {
      next = current.filter((id) => id !== vehicleId);
    } else {
      next = [vehicleId, ...current].slice(0, 3);
    }
    await persistStorefrontPatch(
      {spotlightVehicleIds: next},
      exists ? 'Removed from User Homepage Spotlight' : 'Pinned to User Homepage Spotlight (max 3)'
    );
  };

  const handleTogglePartVisibility = async (partId: string) => {
    const hiddenSet = new Set(storefrontForm.hiddenPartIds);
    const currentlyHidden = hiddenSet.has(partId);
    if (currentlyHidden) hiddenSet.delete(partId);
    else hiddenSet.add(partId);
    await persistStorefrontPatch(
      {hiddenPartIds: Array.from(hiddenSet)},
      currentlyHidden
        ? 'Spare part restored on User Storefront'
        : 'Spare part hidden from User Storefront'
    );
  };

  const handleUploadMediaFiles = async (files: FileList | null, assignToHero = false) => {
    if (!files || files.length === 0) return;
    setUploadingMedia(true);
    try {
      let lastUrl = '';
      let uploadedCount = 0;
      for (const file of Array.from(files).slice(0, 8)) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) continue;
        const dataUrl = await readFileAsDataUrl(file);
        const url = await uploadAdminMediaFile({
          fileName: file.name,
          mimeType: file.type,
          dataBase64: dataUrl,
        });
        lastUrl = url;
        uploadedCount += 1;
      }
      if (uploadedCount === 0) {
        onShowToast('Please choose JPEG, PNG, or WebP images.');
        return;
      }
      if (assignToHero && lastUrl) {
        await persistStorefrontPatch(
          {heroImageUrl: lastUrl},
          'Hero banner photo uploaded and applied to User Storefront'
        );
      } else {
        onShowToast(`Uploaded ${uploadedCount} image${uploadedCount === 1 ? '' : 's'} to server`);
        void loadBackendData();
      }
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDeleteMediaFile = async (fileName: string) => {
    setBusyId(`media-${fileName}`);
    try {
      const next = await deleteAdminUploadedMedia(fileName);
      setUploadedMedia(next);
      onShowToast(`Deleted ${fileName} from server storage`);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to delete file.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteVehicle = async (vehicle: VehicleItem) => {
    if (!cloudVehicleIds.has(vehicle.id)) {
      onShowToast('Base catalog vehicles cannot be permanently deleted — use Hide on User Site instead.');
      return;
    }
    setBusyId(vehicle.id);
    try {
      await deleteVehicleFromFirestore(vehicle.id);
      await postAdminAuditEvent({
        action: 'VEHICLE_DELETED',
        entityType: 'vehicle',
        targetId: vehicle.id,
        summary: `Deleted ${vehicle.year} ${vehicle.make} ${vehicle.model} (${vehicle.chassisCode})`,
      });
      onShowToast(`Removed ${vehicle.year} ${vehicle.make} ${vehicle.model} from cloud inventory`);
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to delete vehicle.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePart = async (part: SparePartItem) => {
    if (!cloudPartIds.has(part.id)) {
      onShowToast('Base catalog SKUs cannot be deleted — use Hide on User Site instead.');
      return;
    }
    setBusyId(part.id);
    try {
      await deleteSparePartFromFirestore(part.id);
      await postAdminAuditEvent({
        action: 'PART_DELETED',
        entityType: 'part',
        targetId: part.id,
        summary: `Deleted ${part.brand} ${part.name} (OEM ${part.oemNumber})`,
      });
      onShowToast(`Removed ${part.name} from cloud spare parts catalog`);
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to delete spare part.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveShipment = async (s: ShipmentRecord) => {
    const draft = shipmentEdits[s.trackingCode] || {
      status: s.status,
      vesselName: s.vesselName || '',
      billOfLading: s.billOfLading || '',
      etaDate: s.etaDate,
    };
    setBusyId(s.trackingCode);
    try {
      await adminUpdateShipmentDetails({
        trackingCode: s.trackingCode,
        status: draft.status,
        vesselName: draft.vesselName,
        billOfLading: draft.billOfLading,
        etaDate: draft.etaDate,
      });
      await postAdminAuditEvent({
        action: 'SHIPMENT_UPDATED',
        entityType: 'shipment',
        targetId: s.trackingCode,
        summary: `Updated ${s.trackingCode} → ${draft.status} (${draft.vesselName || 'TBD'})`,
      });
      onShowToast(`Shipment ${s.trackingCode} updated to "${draft.status}"`);
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to update shipment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleIssueReceipt = async (order: PersistedExportOrder) => {
    if (!paymentRefInput.trim()) {
      onShowToast('Enter the T/T wire or bank remittance reference number.');
      return;
    }
    setBusyId(order.orderNumber);
    try {
      const receipt = await issueOfficialReceiptInFirestore({
        order,
        paymentMethod: paymentMethodInput,
        paymentRef: paymentRefInput,
        currency,
      });
      await postAdminAuditEvent({
        action: 'RECEIPT_ISSUED',
        entityType: 'verifiableDocument',
        targetId: receipt.docNumber,
        summary: `Issued official receipt ${receipt.docNumber} (Ref ${receipt.paymentRef})`,
      });
      setReceiptTargetOrder(null);
      setPaymentRefInput('');
      onShowToast(`Official Receipt ${receipt.docNumber} signed & issued`);
      void loadBackendData();
      await printProformaInvoice({
        invoiceNumber: receipt.docNumber,
        orderNumber: order.orderNumber,
        docType: 'Official Payment Receipt',
        status: 'Paid & Settled',
        issuedDate: receipt.issuedAt,
        consigneeName: order.consigneeName,
        consigneeEmail: order.consigneeEmail,
        consigneePhone: order.consigneePhone,
        consigneeAddress: order.consigneeAddress,
        portLabel: order.portName,
        shippingMethod: order.shippingMethod,
        currency,
        rows: order.items.map((i) => ({
          description: i.title,
          code: `Order ${order.orderNumber} · ${i.kind.toUpperCase()}`,
          qty: i.qty,
          unitUsd: Math.round(i.usd / Math.max(1, i.qty)),
          totalUsd: i.usd,
        })),
        freightUsd: 0,
        totalUsd: order.totalUsd,
        paymentMethod: receipt.paymentMethod,
        paymentRef: receipt.paymentRef,
        verificationHash: receipt.verificationHash,
      });
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to issue official receipt.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVoidDoc = async (docNumber: string) => {
    setBusyId(docNumber);
    try {
      await voidVerifiableDocumentInFirestore(docNumber);
      await postAdminAuditEvent({
        action: 'DOCUMENT_VOIDED',
        entityType: 'verifiableDocument',
        targetId: docNumber,
        summary: `Voided verifiable document ${docNumber}`,
      });
      onShowToast(`Document ${docNumber} marked Voided in ledger`);
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to void document.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('settings');
    try {
      const updated = await updateAdminCompanySettings({
        ...settingsForm,
        storefront: storefrontForm,
      });
      setSettingsForm(updated);
      onShowToast('Divian company, bank T/T & WhatsApp settings saved');
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddTeamAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
    setBusyId('team-add');
    try {
      await addAdminToFirestore(newAdminUid.trim(), newAdminEmail.trim());
      await registerBackendTeamAdmin(newAdminUid.trim(), newAdminEmail.trim());
      setNewAdminUid('');
      setNewAdminEmail('');
      onShowToast(`Added ${newAdminEmail.trim()} as authorized Divian admin`);
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to add team admin.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveTeamAdmin = async (uid: string) => {
    setBusyId(`team-del-${uid}`);
    try {
      await removeAdminFromFirestore(uid);
      await revokeBackendTeamAdmin(uid);
      onShowToast(`Removed admin authorization for ${uid}`);
      void loadBackendData();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to remove team admin.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportOrdersCsv = async () => {
    try {
      await downloadAdminCsvReport({
        reportName: `divian-export-orders-${new Date().toISOString().slice(0, 10)}`,
        headers: ['Order Number', 'Consignee', 'Email', 'Port', 'Shipping', 'Total USD', 'Status'],
        rows: orders.map((o) => [
          o.orderNumber,
          o.consigneeName,
          o.consigneeEmail,
          o.portName,
          o.shippingMethod,
          o.totalUsd,
          o.status,
        ]),
      });
      onShowToast('Export Orders CSV downloaded from backend');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleExportInventoryCsv = async () => {
    try {
      const hiddenVehSet = new Set(storefrontForm.hiddenVehicleIds);
      await downloadAdminCsvReport({
        reportName: `divian-vehicle-inventory-${new Date().toISOString().slice(0, 10)}`,
        headers: [
          'ID',
          'Year',
          'Make',
          'Model',
          'Chassis',
          'Mileage Km',
          'Grade',
          'Yard',
          'FOB USD',
          'User Site Visibility',
        ],
        rows: vehicles.map((v) => [
          v.id,
          v.year,
          v.make,
          v.model,
          v.chassisCode,
          v.mileageKm,
          v.inspection.overallGrade,
          v.portLocation,
          v.fobUsd,
          hiddenVehSet.has(v.id) ? 'Hidden' : 'Published',
        ]),
      });
      onShowToast('Vehicle Inventory CSV downloaded from backend');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex flex-col justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md rounded-xl border border-slate-800 bg-white p-8 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="h-12 w-36 overflow-hidden">
              <img
                src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
                alt="Divian Auto Imports"
                className="h-full w-full object-cover object-center mix-blend-multiply"
              />
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-500">ADMIN SITE</span>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Divian Storefront Control &amp; Upload Console
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Sign in with your authorized Google administrator account to upload cars and OEM spare
              parts, upload banners, and control what buyers see on the main storefront.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0F172A] px-5 text-sm font-semibold text-white hover:bg-[#C83228] transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Sign In as Divian Admin</span>
            </button>

            <a
              href="/"
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:border-slate-400 transition-colors"
            >
              <span>Return to User Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex flex-col justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-lg rounded-xl border border-slate-800 bg-white p-8 text-center shadow-2xl space-y-5">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#C83228]" aria-hidden="true" />
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-slate-900">
              Account Not Authorized for Admin Site
            </h1>
            <p className="text-sm text-slate-600">
              Signed in as <span className="font-mono text-slate-900">{user.email}</span>. This separate
              operations site is restricted to Divian export administrators.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 select-all">
            UID: {user.uid}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="h-10 rounded-md bg-[#0F172A] px-5 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
            >
              Sign Out &amp; Switch Account
            </button>
            <a
              href="/"
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-800 hover:border-slate-400"
            >
              <span>Go to User Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{id: AdminSectionId; label: string; icon: React.FC<{className?: string}>; count?: number}> = [
    {id: 'overview', label: 'Overview & Audit', icon: Activity},
    {id: 'storefront', label: 'User Site Controls', icon: Sliders},
    {id: 'media', label: 'Media & Uploads', icon: ImagePlus, count: uploadedMedia.length},
    {id: 'vehicles', label: 'Vehicles Stock', icon: Car, count: vehicles.length},
    {id: 'parts', label: 'Spare Parts SKUs', icon: Package, count: parts.length},
    {id: 'orders', label: 'Orders & Receipts', icon: FileCheck2, count: orders.length},
    {id: 'shipments', label: 'Shipments & B/L', icon: Ship, count: shipments.length},
    {id: 'requests', label: 'Buyer Requests', icon: Search, count: requests.length},
    {id: 'settings', label: 'Company & Team', icon: Settings},
  ];

  const currentSectionLabel = navItems.find((n) => n.id === activeTab)?.label || 'Overview';
  const hiddenVehiclesSet = new Set(storefrontForm.hiddenVehicleIds);
  const hiddenPartsSet = new Set(storefrontForm.hiddenPartIds);
  const spotlightSet = new Set(storefrontForm.spotlightVehicleIds);

  return (
    <div className="min-h-screen flex bg-[#F4F5F7] text-[#0F172A]">
      {/* Left Enterprise Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F172A] text-slate-200 border-r border-slate-800">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-5">
          <div className="h-9 w-9 shrink-0 rounded-md bg-white p-1 flex items-center justify-center overflow-hidden">
            <img
              src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
              alt="Divian"
              className="h-full w-full object-cover object-center"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-white">Divian Admin</p>
            <p className="truncate font-mono text-[10px] text-slate-400">Operations Console</p>
          </div>
        </div>

        <nav aria-label="Admin sections" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C83228] text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="font-mono text-[11px] tabular-nums opacity-75">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4 space-y-2.5">
          <a
            href="/"
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/60 px-3 text-xs font-medium text-white hover:border-slate-500 transition-colors"
          >
            <span>Open User Storefront</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-slate-800 px-3 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarMobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSidebarMobileOpen(false);
          }}
        >
          <aside className="flex w-72 flex-col bg-[#0F172A] text-slate-200 h-full">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
              <span className="font-display text-sm font-bold text-white">Divian Admin Console</span>
              <button
                type="button"
                onClick={() => setSidebarMobileOpen(false)}
                aria-label="Close admin menu"
                className="p-2 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarMobileOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-xs font-medium ${
                      active ? 'bg-[#C83228] text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span className="font-mono text-[11px] tabular-nums">{item.count}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-800 p-4 space-y-2">
              <a
                href="/"
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-slate-800 text-xs font-medium text-white"
              >
                <span>Open User Storefront</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on Left, Primary Actions on Right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarMobileOpen(true)}
              aria-label="Open admin navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate font-mono text-xs text-slate-500">
                <span>Divian Admin</span>
                <span aria-hidden="true"> / </span>
                <span className="font-semibold text-slate-900">{currentSectionLabel}</span>
                {backendStatus ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-emerald-700">Verified ({user.email})</span>
                  </>
                ) : backendError ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#C83228]">{backendError}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAddVehicle}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C83228] px-3.5 text-xs font-semibold text-white hover:bg-[#AE2920] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Vehicle</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddPart}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F172A] px-3.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Part</span>
            </button>
            <button
              type="button"
              onClick={() => void loadBackendData()}
              aria-label="Sync admin console"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:border-slate-400 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* SECTION 1: OVERVIEW & AUDIT */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    Storefront &amp; Export Control Overview
                  </h1>
                  <p className="text-sm text-slate-600">
                    Changes made here apply live to the separate Divian Auto Imports user storefront.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('storefront')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F172A] px-4 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open User Site Controls</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <p className="font-mono text-xs text-slate-500">User Site Vehicles</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {kpis.visibleVehiclesCount} / {vehicles.length} Live
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Total stock {formatMoney(kpis.fleetValueUsd, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <p className="font-mono text-xs text-slate-500">Spare Parts Catalog</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {parts.length - hiddenPartsSet.size} / {parts.length} Live
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {kpis.partsStockUnits} ready pieces in stock
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <p className="font-mono text-xs text-slate-500">Orders &amp; Receipts</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {formatMoney(kpis.ordersRevenueUsd, currency)}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {kpis.paidReceiptsCount} settled · {orders.length} orders
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <p className="font-mono text-xs text-slate-500">Server Media &amp; Queue</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {uploadedMedia.length} files
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {kpis.pendingRequestsCount} open sourcing requests
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Server Activity &amp; Audit Trail
                    </h2>
                    <p className="text-xs text-slate-500">
                      Every upload, user-site toggle, receipt issuance, and CSV export recorded on the backend.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleExportInventoryCsv()}
                      className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:border-slate-400 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Vehicles CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportOrdersCsv()}
                      className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:border-slate-400 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Orders CSV
                    </button>
                  </div>
                </div>

                {auditLogs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    No server audit entries yet. Actions taken in this console are logged automatically.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {auditLogs.slice(0, 15).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-mono text-[11px] font-semibold text-[#C83228] mr-2">
                            {entry.action}
                          </span>
                          <span className="font-medium text-slate-900">{entry.summary}</span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {entry.actorEmail} · {new Date(entry.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: USER SITE REMOTE CONTROLS */}
          {activeTab === 'storefront' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void persistStorefrontPatch(storefrontForm, 'User Storefront updated and published live');
              }}
              className="space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    User Storefront Control Center
                  </h1>
                  <p className="text-sm text-slate-600">
                    Control what buyers see on the customer storefront: hero copy &amp; photo, spotlight
                    cars, announcement bar, section availability, and deposit terms.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/"
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-slate-400"
                  >
                    <span>View Live User Site</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="submit"
                    disabled={busyId === 'storefront'}
                    className="h-10 rounded-md bg-[#C83228] px-5 text-xs font-semibold text-white hover:bg-[#AE2920] cursor-pointer"
                  >
                    {busyId === 'storefront' ? 'Publishing...' : 'Publish Changes to User Site'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left: Hero & Announcement Controls */}
                <div className="space-y-6 lg:col-span-7">
                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Top Announcement Banner
                        </h2>
                        <p className="text-xs text-slate-500">
                          Display a live vessel schedule or promo banner across the user site.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={storefrontForm.announcementEnabled}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, announcementEnabled: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#C83228]"
                        />
                        <span>Enabled</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Announcement Message
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.announcementText}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, announcementText: e.target.value})
                          }
                          className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Banner Style
                        </label>
                        <select
                          value={storefrontForm.announcementTone}
                          onChange={(e) =>
                            setStorefrontForm({
                              ...storefrontForm,
                              announcementTone: e.target.value as StorefrontControls['announcementTone'],
                            })
                          }
                          className="h-10 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium"
                        >
                          <option value="dark">Charcoal</option>
                          <option value="crimson">Divian Crimson</option>
                          <option value="emerald">Port Green</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                    <div className="border-b border-slate-100 pb-3">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        User Homepage Hero &amp; Banner Image
                      </h2>
                      <p className="text-xs text-slate-500">
                        Upload a new banner photo or edit the headline shown to customers on `/`.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Eyebrow Location Kicker
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.heroKicker}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, heroKicker: e.target.value})
                          }
                          className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Main Storefront Headline
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.heroHeadline}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, heroHeadline: e.target.value})
                          }
                          className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Subheadline Copy
                        </label>
                        <textarea
                          rows={3}
                          value={storefrontForm.heroSubheadline}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, heroSubheadline: e.target.value})
                          }
                          className="w-full rounded-md border border-slate-200 p-3 text-sm"
                        />
                      </div>

                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">
                            Active Hero Image
                          </span>
                          <label className="inline-flex h-8 items-center gap-1.5 rounded bg-[#0F172A] px-3 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer">
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{uploadingMedia ? 'Uploading...' : 'Upload New Banner Photo'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              onChange={(e) => void handleUploadMediaFiles(e.target.files, true)}
                            />
                          </label>
                        </div>
                        <div className="flex items-center gap-3">
                          <img
                            src={storefrontForm.heroImageUrl}
                            alt="Hero preview"
                            className="h-16 w-28 rounded border border-slate-200 object-cover bg-white"
                          />
                          <input
                            type="text"
                            value={storefrontForm.heroImageUrl}
                            onChange={(e) =>
                              setStorefrontForm({...storefrontForm, heroImageUrl: e.target.value})
                            }
                            placeholder="/uploads/..."
                            className="h-9 flex-1 rounded border border-slate-200 bg-white px-2.5 font-mono text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Modules, Spotlight & Maintenance */}
                <div className="space-y-6 lg:col-span-5">
                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                    <h2 className="font-display text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                      User Site Sections &amp; Terms
                    </h2>

                    <div className="space-y-2.5 text-sm">
                      <label className="flex items-center justify-between rounded border border-slate-200 px-3 py-2.5 cursor-pointer">
                        <span className="font-medium text-slate-800">Cars Catalog Page</span>
                        <input
                          type="checkbox"
                          checked={storefrontForm.carsEnabled}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, carsEnabled: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#C83228]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded border border-slate-200 px-3 py-2.5 cursor-pointer">
                        <span className="font-medium text-slate-800">Spare Parts Catalog</span>
                        <input
                          type="checkbox"
                          checked={storefrontForm.partsEnabled}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, partsEnabled: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#C83228]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded border border-slate-200 px-3 py-2.5 cursor-pointer">
                        <span className="font-medium text-slate-800">Custom Sourcing Requests</span>
                        <input
                          type="checkbox"
                          checked={storefrontForm.requestsEnabled}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, requestsEnabled: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#C83228]"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Default Currency
                        </label>
                        <select
                          value={storefrontForm.defaultCurrency}
                          onChange={(e) =>
                            setStorefrontForm({
                              ...storefrontForm,
                              defaultCurrency: e.target.value as CurrencyCode,
                            })
                          }
                          className="h-10 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold"
                        >
                          {CURRENCY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Hold Deposit %
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={100}
                          value={storefrontForm.depositPercent}
                          onChange={(e) =>
                            setStorefrontForm({
                              ...storefrontForm,
                              depositPercent: Number(e.target.value) || 5,
                            })
                          }
                          className="h-10 w-full rounded-md border border-slate-200 px-3 font-mono text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Storefront Maintenance Pause
                        </h2>
                        <p className="text-xs text-slate-500">
                          Temporarily pauses customer browsing during inventory audits.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={storefrontForm.maintenanceMode}
                        onChange={(e) =>
                          setStorefrontForm({...storefrontForm, maintenanceMode: e.target.checked})
                        }
                        className="h-4 w-4 accent-[#C83228] cursor-pointer"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={storefrontForm.maintenanceMessage}
                      onChange={(e) =>
                        setStorefrontForm({...storefrontForm, maintenanceMessage: e.target.value})
                      }
                      className="w-full rounded-md border border-slate-200 p-2.5 text-xs text-slate-700"
                    />
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Homepage Spotlight Vehicles ({storefrontForm.spotlightVehicleIds.length}/3)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Choose up to 3 featured vehicles pinned to the User Homepage hero strip.
                    </p>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 rounded border border-slate-200">
                      {vehicles.slice(0, 12).map((v) => {
                        const checked = spotlightSet.has(v.id);
                        return (
                          <label
                            key={v.id}
                            className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                          >
                            <span className="truncate font-medium text-slate-800 pr-2">
                              {v.year} {v.make} {v.model}
                            </span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const curr = [...storefrontForm.spotlightVehicleIds];
                                const next = checked
                                  ? curr.filter((id) => id !== v.id)
                                  : [v.id, ...curr].slice(0, 3);
                                setStorefrontForm({...storefrontForm, spotlightVehicleIds: next});
                              }}
                              className="h-4 w-4 accent-[#C83228]"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* SECTION 3: MEDIA & UPLOAD CENTER */}
          {activeTab === 'media' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    Media Upload Center
                  </h1>
                  <p className="text-sm text-slate-600">
                    Upload photos directly to the server ({uploadedMedia.length} stored files) for
                    vehicles, spare parts, or the User Site Hero Banner.
                  </p>
                </div>
                <label className="inline-flex h-10 items-center gap-2 rounded-md bg-[#C83228] px-4 text-xs font-semibold text-white hover:bg-[#AE2920] cursor-pointer">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{uploadingMedia ? 'Uploading Files...' : 'Upload Images (JPEG / PNG / WebP)'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleUploadMediaFiles(e.target.files, false)}
                  />
                </label>
              </div>

              {uploadedMedia.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
                  <ImagePlus className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                  <p className="font-display text-base font-semibold text-slate-900">
                    No custom uploaded files yet
                  </p>
                  <p className="text-sm text-slate-500">
                    Upload photos here or inside the Add Vehicle / Add Spare Part forms to host them on
                    your Divian backend server.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {uploadedMedia.map((item) => (
                    <div
                      key={item.fileName}
                      className="overflow-hidden rounded-lg border border-slate-200 bg-white flex flex-col"
                    >
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                        <img
                          src={item.url}
                          alt={item.fileName}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="truncate font-mono text-xs font-semibold text-slate-900">
                            {item.fileName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {Math.round(item.sizeBytes / 1024)} KB · {new Date(item.uploadedAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(item.url);
                              onShowToast(`Copied URL ${item.url}`);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 hover:border-slate-400 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copy URL</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void persistStorefrontPatch(
                                {heroImageUrl: item.url},
                                'Hero banner image updated on User Storefront'
                              )
                            }
                            className="inline-flex h-8 items-center gap-1 rounded bg-[#0F172A] px-2.5 text-xs font-medium text-white hover:bg-[#C83228] cursor-pointer"
                          >
                            Use as Hero
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `media-${item.fileName}`}
                            onClick={() => void handleDeleteMediaFile(item.fileName)}
                            aria-label={`Delete ${item.fileName}`}
                            className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 text-[#C83228] hover:border-[#C83228] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 4: VEHICLES CRUD + USER SITE VISIBILITY */}
          {activeTab === 'vehicles' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter by make, model, chassis, or yard..."
                    className="h-10 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportInventoryCsv()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-slate-400 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAddVehicle}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#C83228] px-4 text-xs font-semibold text-white hover:bg-[#AE2920] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload New Vehicle
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-mono uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Unit</th>
                      <th className="px-4 py-3">Chassis / Grade</th>
                      <th className="px-4 py-3">User Site Status</th>
                      <th className="px-4 py-3 text-right">FOB</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredVehicles.map((v) => {
                      const isCloud = cloudVehicleIds.has(v.id);
                      const isHidden = hiddenVehiclesSet.has(v.id);
                      const isSpotlight = spotlightSet.has(v.id);
                      return (
                        <tr key={v.id} className={`hover:bg-slate-50 ${isHidden ? 'opacity-60' : ''}`}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {v.imageSrc ? (
                                <img
                                  src={v.imageSrc}
                                  alt={`${v.make} ${v.model}`}
                                  className="h-10 w-14 rounded object-cover border border-slate-200"
                                />
                              ) : (
                                <div className="flex h-10 w-14 items-center justify-center rounded border border-slate-200 bg-slate-100 font-mono text-[10px] text-slate-500">
                                  SPEC
                                </div>
                              )}
                              <div>
                                <p className="font-display font-semibold text-slate-900">
                                  {v.year} {v.make} {v.model}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {v.trim} · {v.mileageKm.toLocaleString()} km · {v.portLocation}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <p className="text-slate-900">{v.chassisCode}</p>
                            <p className="text-[11px] text-slate-500">
                              Grade {v.inspection.overallGrade} · {v.steering}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === 'storefront'}
                                onClick={() => void handleToggleVehicleVisibility(v.id)}
                                className={`inline-flex h-7 items-center gap-1 rounded border px-2 font-mono text-[11px] font-medium cursor-pointer ${
                                  isHidden
                                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                }`}
                              >
                                {isHidden ? (
                                  <>
                                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                                    <span>Hidden</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                    <span>Visible</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === 'storefront'}
                                onClick={() => void handleToggleSpotlightVehicle(v.id)}
                                title="Feature on User Homepage Spotlight"
                                className={`inline-flex h-7 items-center gap-1 rounded border px-2 font-mono text-[11px] cursor-pointer ${
                                  isSpotlight
                                    ? 'border-[#C83228] bg-[#C83228]/10 text-[#C83228] font-semibold'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-slate-400'
                                }`}
                              >
                                <Star className="h-3 w-3" aria-hidden="true" />
                                <span>{isSpotlight ? 'Spotlight' : 'Pin'}</span>
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {formatMoney(v.fobUsd, currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditVehicle(v)}
                                className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 font-medium text-slate-800 hover:border-slate-400 cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              {isCloud && (
                                <button
                                  type="button"
                                  disabled={busyId === v.id}
                                  onClick={() => void handleDeleteVehicle(v)}
                                  aria-label={`Delete ${v.make} ${v.model}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-[#C83228] hover:border-[#C83228] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 5: SPARE PARTS CRUD + USER SITE VISIBILITY */}
          {activeTab === 'parts' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter by brand, part title, or OEM code..."
                    className="h-10 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={onOpenAddPart}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#0F172A] px-4 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload Spare Part
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-mono uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Part / Brand</th>
                      <th className="px-4 py-3">OEM Number</th>
                      <th className="px-4 py-3">User Site Visibility</th>
                      <th className="px-4 py-3 text-right">Unit Price</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredParts.map((p) => {
                      const isCloud = cloudPartIds.has(p.id);
                      const isHidden = hiddenPartsSet.has(p.id);
                      return (
                        <tr key={p.id} className={`hover:bg-slate-50 ${isHidden ? 'opacity-60' : ''}`}>
                          <td className="px-4 py-3">
                            <p className="font-display font-semibold text-slate-900">
                              {p.brand} · {p.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {p.category} · {p.warehouse} ({p.stockQty} pcs)
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-900">
                            {p.oemNumber}
                            <p className="text-[11px] text-slate-500">
                              HS {p.hsCode} · {p.weightKg} kg
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={busyId === 'storefront'}
                              onClick={() => void handleTogglePartVisibility(p.id)}
                              className={`inline-flex h-7 items-center gap-1 rounded border px-2 font-mono text-[11px] font-medium cursor-pointer ${
                                isHidden
                                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {isHidden ? (
                                <>
                                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                                  <span>Hidden</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3" aria-hidden="true" />
                                  <span>Visible</span>
                                </>
                              )}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {formatMoney(p.unitPriceUsd, currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditPart(p)}
                                className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 font-medium text-slate-800 hover:border-slate-400 cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              {isCloud && (
                                <button
                                  type="button"
                                  disabled={busyId === p.id}
                                  onClick={() => void handleDeletePart(p)}
                                  aria-label={`Delete ${p.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-[#C83228] hover:border-[#C83228] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 6: ORDERS & RECEIPTS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  Confirm wire settlements, issue QR/SHA-256 Official Payment Receipts, or void documents.
                </p>
                <button
                  type="button"
                  onClick={() => void handleExportOrdersCsv()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-slate-400 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download Orders CSV
                </button>
              </div>

              {orders.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No export orders recorded yet. Orders placed by buyers on the storefront appear here live.
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((ord) => {
                    const invoiceDoc = verifiableDocs.find((d) => d.docNumber === `INV-${ord.orderNumber}`);
                    const receiptDoc = verifiableDocs.find((d) => d.docNumber === `RCT-${ord.orderNumber}`);
                    const isIssuingHere = receiptTargetOrder === ord.orderNumber;

                    return (
                      <div
                        key={ord.orderNumber}
                        className="rounded-lg border border-slate-200 bg-white p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="font-mono text-xs text-[#C83228]">
                              #{ord.orderNumber} · {ord.status}
                              {receiptDoc ? ` · Paid Ref ${receiptDoc.paymentRef}` : ''}
                            </p>
                            <p className="font-display text-base font-semibold text-slate-900">
                              {ord.consigneeName} ({ord.consigneeEmail}) → {ord.portName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {ord.items.map((i) => `${i.qty}x ${i.title}`).join(', ')}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="font-mono text-base font-bold tabular-nums text-slate-900">
                              {formatMoney(ord.totalUsd, currency)}
                            </span>
                            <p className="text-xs text-slate-500">{ord.shippingMethod}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                          {invoiceDoc && (
                            <>
                              <a
                                href={`/#/logistics?verify=${encodeURIComponent(invoiceDoc.docNumber)}`}
                                className="inline-flex h-8 items-center rounded border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:border-slate-400"
                              >
                                Verify {invoiceDoc.docNumber}
                              </a>
                              {invoiceDoc.status !== 'Voided' && (
                                <button
                                  type="button"
                                  disabled={busyId === invoiceDoc.docNumber}
                                  onClick={() => void handleVoidDoc(invoiceDoc.docNumber)}
                                  className="h-8 rounded border border-slate-200 bg-white px-3 text-xs font-medium text-[#C83228] hover:border-[#C83228] cursor-pointer"
                                >
                                  Void Proforma
                                </button>
                              )}
                            </>
                          )}

                          {receiptDoc ? (
                            <a
                              href={`/#/logistics?verify=${encodeURIComponent(receiptDoc.docNumber)}`}
                              className="inline-flex h-8 items-center rounded bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              Verify Official Receipt ({receiptDoc.docNumber})
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReceiptTargetOrder(isIssuingHere ? null : ord.orderNumber)}
                              className="h-8 rounded bg-[#0F172A] px-3 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                            >
                              {isIssuingHere ? 'Cancel' : 'Issue Official Receipt'}
                            </button>
                          )}
                        </div>

                        {isIssuingHere && (
                          <div className="rounded border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                value={paymentMethodInput}
                                onChange={(e) => setPaymentMethodInput(e.target.value)}
                                placeholder="Payment method"
                                className="h-9 rounded border border-slate-200 bg-white px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                value={paymentRefInput}
                                onChange={(e) => setPaymentRefInput(e.target.value)}
                                placeholder="Bank T/T wire ref (e.g. MUFG-TT-88412)"
                                className="h-9 rounded border border-slate-200 bg-white px-2.5 font-mono text-xs uppercase"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={busyId === ord.orderNumber}
                              onClick={() => void handleIssueReceipt(ord)}
                              className="h-9 rounded bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                            >
                              {busyId === ord.orderNumber
                                ? 'Signing & Issuing...'
                                : 'Confirm Settlement & Print Official Receipt'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 7: SHIPMENTS & B/L */}
          {activeTab === 'shipments' && (
            <div className="space-y-3">
              {shipments.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No persisted shipments yet.
                </div>
              ) : (
                shipments.map((s) => {
                  const draft = shipmentEdits[s.trackingCode] || {
                    status: s.status,
                    vesselName: s.vesselName || '',
                    billOfLading: s.billOfLading || '',
                    etaDate: s.etaDate,
                  };
                  return (
                    <div
                      key={s.trackingCode}
                      className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#C83228]">
                            {s.trackingCode} · Step {s.milestoneStep}/5 · {s.portOfLoading} →{' '}
                            {s.destinationPort}
                          </p>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {s.summaryLabel}
                          </h3>
                        </div>
                        <a
                          href={`/#/logistics?track=${encodeURIComponent(s.trackingCode)}`}
                          className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:border-slate-400"
                        >
                          <span>Public Tracker</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Milestone Status
                          </label>
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setShipmentEdits((prev) => ({
                                ...prev,
                                [s.trackingCode]: {...draft, status: e.target.value as ShipmentStatus},
                              }))
                            }
                            className="h-9 w-full rounded border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium"
                          >
                            {SHIPMENT_STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Vessel / Carrier
                          </label>
                          <input
                            type="text"
                            value={draft.vesselName}
                            onChange={(e) =>
                              setShipmentEdits((prev) => ({
                                ...prev,
                                [s.trackingCode]: {...draft, vesselName: e.target.value},
                              }))
                            }
                            placeholder="MV Hoegh Tracer"
                            className="h-9 w-full rounded border border-slate-200 px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Bill of Lading (B/L)
                          </label>
                          <input
                            type="text"
                            value={draft.billOfLading}
                            onChange={(e) =>
                              setShipmentEdits((prev) => ({
                                ...prev,
                                [s.trackingCode]: {...draft, billOfLading: e.target.value},
                              }))
                            }
                            placeholder="BL-DAI-..."
                            className="h-9 w-full rounded border border-slate-200 px-2.5 font-mono text-xs uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            ETA Date
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={draft.etaDate}
                              onChange={(e) =>
                                setShipmentEdits((prev) => ({
                                  ...prev,
                                  [s.trackingCode]: {...draft, etaDate: e.target.value},
                                }))
                              }
                              className="h-9 flex-1 rounded border border-slate-200 px-2.5 font-mono text-xs"
                            />
                            <button
                              type="button"
                              disabled={busyId === s.trackingCode}
                              onClick={() => void handleSaveShipment(s)}
                              className="h-9 rounded bg-[#0F172A] px-3 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SECTION 8: REQUESTS */}
          {activeTab === 'requests' && (
            <div className="space-y-3">
              {requests.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No buyer custom sourcing briefs submitted yet.
                </div>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.referenceId}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4"
                  >
                    <div>
                      <p className="font-mono text-xs text-[#C83228]">
                        {req.referenceId} · {req.requestType} · {req.minGradeOrCondition}
                      </p>
                      <p className="font-display text-sm font-bold text-slate-900">
                        {req.makeModelOrPart}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {req.buyerEmail} · Code: {req.chassisOrOem} · Cap {formatMoney(req.budgetUsd, currency)}
                      </p>
                    </div>
                    <select
                      aria-label={`Status for ${req.referenceId}`}
                      value={req.status}
                      disabled={busyId === req.referenceId}
                      onChange={async (e) => {
                        const next = e.target.value as PersistedSourcingRequest['status'];
                        setBusyId(req.referenceId);
                        try {
                          await adminUpdateRequestStatus(req.referenceId, next);
                          await postAdminAuditEvent({
                            action: 'REQUEST_STATUS_UPDATED',
                            entityType: 'sourcingRequest',
                            targetId: req.referenceId,
                            summary: `Request ${req.referenceId} moved to ${next}`,
                          });
                          onShowToast(`Request ${req.referenceId} updated to ${next}`);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="h-9 rounded border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900"
                    >
                      {REQUEST_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SECTION 9: COMPANY, WIRE & TEAM ADMINS */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleSaveSettings}
                className="rounded-lg border border-slate-200 bg-white p-6 space-y-4 lg:col-span-7"
              >
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Divian Export Desk, Bank Wire &amp; WhatsApp Configuration
                  </h2>
                  <p className="text-xs text-slate-500">
                    Synced across Proforma Invoices, Official Receipts, and buyer WhatsApp inquiry links.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">Brand Name</label>
                    <input
                      type="text"
                      value={settingsForm.companyName}
                      onChange={(e) => setSettingsForm({...settingsForm, companyName: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      JUMVEA License #
                    </label>
                    <input
                      type="text"
                      value={settingsForm.jumveaNumber}
                      onChange={(e) => setSettingsForm({...settingsForm, jumveaNumber: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 px-3 font-mono text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      Export Yard Address
                    </label>
                    <input
                      type="text"
                      value={settingsForm.yardAddress}
                      onChange={(e) => setSettingsForm({...settingsForm, yardAddress: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      WhatsApp Export Desk (Digits)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.whatsappNumber}
                      onChange={(e) =>
                        setSettingsForm({...settingsForm, whatsappNumber: e.target.value})
                      }
                      className="h-10 w-full rounded-md border border-slate-200 px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      SWIFT / BIC Code
                    </label>
                    <input
                      type="text"
                      value={settingsForm.swiftCode}
                      onChange={(e) => setSettingsForm({...settingsForm, swiftCode: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 px-3 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      Remittance Bank Name
                    </label>
                    <input
                      type="text"
                      value={settingsForm.bankName}
                      onChange={(e) => setSettingsForm({...settingsForm, bankName: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      Beneficiary Account Name
                    </label>
                    <input
                      type="text"
                      value={settingsForm.accountName}
                      onChange={(e) => setSettingsForm({...settingsForm, accountName: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyId === 'settings'}
                  className="h-10 rounded-md bg-[#C83228] px-5 text-xs font-semibold text-white hover:bg-[#AE2920] cursor-pointer"
                >
                  {busyId === 'settings' ? 'Saving...' : 'Save Company & Wire Settings'}
                </button>
              </form>

              <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4 lg:col-span-5">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Authorized Team Administrators
                  </h2>
                  <p className="text-xs text-slate-500">
                    Syncs both Firestore permissions and backend admin API authorization.
                  </p>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-mono font-semibold text-slate-900">Primary Root Admin</p>
                  <p className="text-slate-600">battebaker1@gmail.com (Always active)</p>
                </div>

                <form onSubmit={handleAddTeamAdmin} className="space-y-2.5">
                  <input
                    type="text"
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="Staff Firebase User UID"
                    className="h-9 w-full rounded border border-slate-200 px-3 font-mono text-xs"
                  />
                  <input
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="staff@divianauto.jp"
                    className="h-9 w-full rounded border border-slate-200 px-3 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'team-add'}
                    className="inline-flex h-9 items-center gap-1.5 rounded bg-[#0F172A] px-4 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Authorize Team Admin
                  </button>
                </form>

                <div className="divide-y divide-slate-100">
                  {firestoreAdmins.map((adm) => (
                    <div key={adm.uid} className="flex items-center justify-between py-2 text-xs">
                      <div>
                        <p className="font-medium text-slate-900">{adm.email}</p>
                        <p className="font-mono text-[10px] text-slate-500">{adm.uid}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === `team-del-${adm.uid}`}
                        onClick={() => void handleRemoveTeamAdmin(adm.uid)}
                        aria-label={`Remove ${adm.email}`}
                        className="rounded border border-slate-200 p-1.5 text-[#C83228] hover:border-[#C83228] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
