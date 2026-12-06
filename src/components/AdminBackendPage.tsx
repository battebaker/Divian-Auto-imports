import React, {useEffect, useMemo, useState} from 'react';
import {User} from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Car,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  ImagePlus,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  Package,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Ship,
  Sliders,
  Star,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DESTINATION_PORTS,
  formatMoney,
  SAMPLE_VERIFIABLE_DOCUMENTS,
} from '../data/inventory';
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
  DEFAULT_WHY_CHOOSE_PILLARS,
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
  adminCreateDirectInvoiceOrReceipt,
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
import {
  downloadProformaInvoice,
  printProformaInvoice,
} from '../utils/proformaExport';
import {buildVerifyDocumentUrl} from '../utils/verificationHash';
import {AdminSalesAnalyticsCharts, LiveDocumentQrThumbnail} from './AdminAnalyticsCharts';
import {PWAInstallButton} from './PWAInstallButton';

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
  adminDarkTheme?: boolean;
  onAdminDarkThemeChange?: (next: boolean) => void;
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
  adminDarkTheme = false,
  onAdminDarkThemeChange,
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

  const [createSaleOpen, setCreateSaleOpen] = useState(false);
  const [saleConsigneeName, setSaleConsigneeName] = useState('');
  const [saleConsigneeEmail, setSaleConsigneeEmail] = useState('');
  const [saleConsigneePhone, setSaleConsigneePhone] = useState('');
  const [salePortId, setSalePortId] = useState('mombasa');
  const [saleItemKind, setSaleItemKind] = useState<'vehicle' | 'part'>('vehicle');
  const [saleItemTitle, setSaleItemTitle] = useState('');
  const [saleTotalUsd, setSaleTotalUsd] = useState('');
  const [saleDocType, setSaleDocType] = useState<'Proforma Invoice' | 'Official Payment Receipt'>(
    'Proforma Invoice'
  );
  const [salePaymentMethod, setSalePaymentMethod] = useState('Telegraphic Transfer (T/T)');
  const [salePaymentRef, setSalePaymentRef] = useState('');

  const [settingsForm, setSettingsForm] = useState<CompanyWireSettings>({
    companyName: 'Divian Auto Imports',
    legalEntity: 'Divian Auto Imports Co., Ltd.',
    yardAddress: 'Daikoku Pier Export Yard, Tsurumi-ku, Yokohama 230-0054, Japan',
    whatsappNumber: '81455001920',
    contactEmail: 'battebaker1@gmail.com',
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
      const nextSf = {...DEFAULT_STOREFRONT_CONTROLS, ...(status.settings.storefront || {})};
      setStorefrontForm(nextSf);
      onAdminDarkThemeChange?.(Boolean(nextSf.adminDarkTheme));
      setAuditLogs(logs);
      setUploadedMedia(media);
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Unable to reach Express admin backend.');
    }
  };

  useEffect(() => {
    void loadBackendData();
  }, [user, isAdmin]);

  useEffect(() => {
    setStorefrontForm((prev) =>
      prev.adminDarkTheme === adminDarkTheme ? prev : {...prev, adminDarkTheme}
    );
  }, [adminDarkTheme]);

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
    if (typeof patch.adminDarkTheme === 'boolean') {
      onAdminDarkThemeChange?.(patch.adminDarkTheme);
    }
    setBusyId('storefront');
    try {
      const updated = await updateAdminCompanySettings({storefront: merged});
      setSettingsForm(updated);
      const nextSf = {...DEFAULT_STOREFRONT_CONTROLS, ...(updated.storefront || {})};
      setStorefrontForm(nextSf);
      onAdminDarkThemeChange?.(Boolean(nextSf.adminDarkTheme));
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

  const buildOrderPrintablePayload = (
    order: PersistedExportOrder,
    docType: 'Proforma Invoice' | 'Official Payment Receipt',
    docRecord?: VerifiableDocumentRecord
  ) => {
    const docNum =
      docRecord?.docNumber ||
      (docType === 'Official Payment Receipt'
        ? `RCT-${order.orderNumber}`
        : `INV-${order.orderNumber}`);

    return {
      invoiceNumber: docNum,
      orderNumber: order.orderNumber,
      docType,
      status:
        docRecord?.status ||
        (docType === 'Official Payment Receipt' ? 'Paid & Settled' : 'Issued'),
      issuedDate:
        docRecord?.issuedAt ||
        new Date().toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }),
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
      paymentMethod: docRecord?.paymentMethod,
      paymentRef: docRecord?.paymentRef,
      verificationHash: docRecord?.verificationHash,
    };
  };

  const handlePrintOrderDocument = async (
    order: PersistedExportOrder,
    docType: 'Proforma Invoice' | 'Official Payment Receipt',
    docRecord?: VerifiableDocumentRecord
  ) => {
    await printProformaInvoice(buildOrderPrintablePayload(order, docType, docRecord));
  };

  const handleDownloadOrderDocument = async (
    order: PersistedExportOrder,
    docType: 'Proforma Invoice' | 'Official Payment Receipt',
    docRecord?: VerifiableDocumentRecord
  ) => {
    await downloadProformaInvoice(buildOrderPrintablePayload(order, docType, docRecord));
  };

  const handleStandaloneDocumentAction = async (
    docRecord: VerifiableDocumentRecord,
    mode: 'print' | 'download'
  ) => {
    const linkedOrder = orders.find((o) => o.orderNumber === docRecord.orderNumber);
    const payload = linkedOrder
      ? buildOrderPrintablePayload(linkedOrder, docRecord.docType, docRecord)
      : {
          invoiceNumber: docRecord.docNumber,
          orderNumber: docRecord.orderNumber,
          docType: docRecord.docType,
          status: docRecord.status,
          issuedDate: docRecord.issuedAt,
          consigneeName: docRecord.consigneeInitials,
          portLabel: docRecord.portName,
          shippingMethod: docRecord.shippingMethod,
          currency,
          rows: [
            {
              description: docRecord.itemSummary,
              code: `Order ${docRecord.orderNumber} · ${docRecord.itemCount} unit(s)`,
              qty: docRecord.itemCount,
              unitUsd: Math.round(docRecord.totalUsd / Math.max(1, docRecord.itemCount)),
              totalUsd: docRecord.totalUsd,
            },
          ],
          freightUsd: 0,
          totalUsd: docRecord.totalUsd,
          paymentMethod: docRecord.paymentMethod,
          paymentRef: docRecord.paymentRef,
          verificationHash: docRecord.verificationHash,
          notes: `Divian Auto Imports Admin Copy (${docRecord.docNumber}).`,
        };

    if (mode === 'print') {
      await printProformaInvoice(payload);
    } else {
      await downloadProformaInvoice(payload);
    }
  };

  const handleCreateDirectSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericUsd = Number(saleTotalUsd);
    if (!saleConsigneeName.trim() || !saleItemTitle.trim() || !Number.isFinite(numericUsd) || numericUsd <= 0) {
      onShowToast('Enter buyer name, vehicle/part description, and a valid USD total.');
      return;
    }
    const issueAsReceipt = saleDocType === 'Official Payment Receipt';
    if (issueAsReceipt && !salePaymentRef.trim()) {
      onShowToast('Enter bank T/T wire reference to issue an Official Payment Receipt.');
      return;
    }

    const selectedPort = DESTINATION_PORTS.find((p) => p.id === salePortId) ?? DESTINATION_PORTS[0];
    setBusyId('create-sale');
    try {
      const created = await adminCreateDirectInvoiceOrReceipt({
        consigneeName: saleConsigneeName,
        consigneeEmail: saleConsigneeEmail || settingsForm.contactEmail,
        consigneePhone: saleConsigneePhone,
        consigneeAddress: `${selectedPort.city}, ${selectedPort.country}`,
        portId: selectedPort.id,
        portName: `${selectedPort.city}, ${selectedPort.country}`,
        shippingMethod: saleItemKind === 'vehicle' ? 'Ro-Ro Vessel' : 'DHL Air Express',
        itemTitle: saleItemTitle,
        itemKind: saleItemKind,
        qty: 1,
        totalUsd: numericUsd,
        currency,
        issueAsReceipt,
        paymentMethod: salePaymentMethod,
        paymentRef: salePaymentRef,
      });

      const primaryDoc = created.receiptDoc || created.invoiceDoc;
      await postAdminAuditEvent({
        action: issueAsReceipt ? 'DIRECT_RECEIPT_ISSUED' : 'DIRECT_INVOICE_ISSUED',
        entityType: 'verifiableDocument',
        targetId: primaryDoc.docNumber,
        summary: `Created ${primaryDoc.docNumber} for ${created.order.consigneeName} ($${created.order.totalUsd.toLocaleString()})`,
      });

      setCreateSaleOpen(false);
      setSaleConsigneeName('');
      setSaleConsigneeEmail('');
      setSaleConsigneePhone('');
      setSaleItemTitle('');
      setSaleTotalUsd('');
      setSalePaymentRef('');
      onShowToast(`${primaryDoc.docNumber} saved with QR verification seal`);
      void loadBackendData();

      await printProformaInvoice({
        invoiceNumber: primaryDoc.docNumber,
        orderNumber: created.order.orderNumber,
        docType: primaryDoc.docType,
        status: primaryDoc.status,
        issuedDate: primaryDoc.issuedAt,
        consigneeName: created.order.consigneeName,
        consigneeEmail: created.order.consigneeEmail,
        consigneePhone: created.order.consigneePhone,
        consigneeAddress: created.order.consigneeAddress,
        portLabel: created.order.portName,
        shippingMethod: created.order.shippingMethod,
        currency,
        rows: created.order.items.map((i) => ({
          description: i.title,
          code: `Order ${created.order.orderNumber} · ${i.kind.toUpperCase()}`,
          qty: i.qty,
          unitUsd: i.usd,
          totalUsd: i.usd,
        })),
        freightUsd: 0,
        totalUsd: created.order.totalUsd,
        paymentMethod: primaryDoc.paymentMethod,
        paymentRef: primaryDoc.paymentRef,
        verificationHash: primaryDoc.verificationHash,
      });
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to create verifiable sale document.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintSalesReport = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return;
    }
    const orderRows = orders
      .map(
        (o) =>
          `<tr>
            <td>${o.orderNumber}</td>
            <td>${o.consigneeName}</td>
            <td>${o.portName}</td>
            <td>${o.items.map((i) => `${i.qty}x ${i.title}`).join(', ')}</td>
            <td style="text-align:right;font-family:monospace;">$${o.totalUsd.toLocaleString()}</td>
            <td>${o.status}</td>
          </tr>`
      )
      .join('');

    doc.open();
    doc.write(`<!doctype html><html><head><title>Divian Sales & Inventory Report</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 28px; color: #141619; font-size: 12px; }
        h1 { margin: 0 0 4px 0; font-size: 20px; }
        .sub { color: #5A606A; margin-bottom: 20px; }
        .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
        .kpi { border: 1px solid #E4E4E0; padding: 12px; border-radius: 4px; background: #F7F7F5; }
        .kpi strong { display: block; font-size: 16px; margin-top: 4px; font-family: monospace; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border-bottom: 1px solid #E4E4E0; padding: 8px 6px; text-align: left; }
        th { text-transform: uppercase; font-size: 10px; color: #5A606A; border-bottom: 2px solid #141619; }
      </style></head><body>
      <h1>Divian Auto Imports — Executive Sales &amp; Stock Report</h1>
      <div class="sub">Generated ${new Date().toLocaleString()} · Contact: ${settingsForm.contactEmail} · WhatsApp: +${settingsForm.whatsappNumber}</div>
      <div class="kpis">
        <div class="kpi"><span>Live Vehicles</span><strong>${kpis.visibleVehiclesCount} / ${vehicles.length}</strong></div>
        <div class="kpi"><span>Stock Valuation</span><strong>$${kpis.fleetValueUsd.toLocaleString()}</strong></div>
        <div class="kpi"><span>Orders Revenue</span><strong>$${kpis.ordersRevenueUsd.toLocaleString()}</strong></div>
        <div class="kpi"><span>Paid QR Receipts</span><strong>${kpis.paidReceiptsCount}</strong></div>
      </div>
      <h2>Orders &amp; Sales Ledger (${orders.length})</h2>
      <table>
        <thead><tr><th>Order #</th><th>Consignee</th><th>Port</th><th>Items</th><th style="text-align:right">Total USD</th><th>Status</th></tr></thead>
        <tbody>${orderRows || '<tr><td colspan="6">No export orders recorded yet.</td></tr>'}</tbody>
      </table>
      </body></html>`);
    doc.close();
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => iframe.remove(), 1500);
    }, 200);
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
      onShowToast('Divian company, bank T/T, WhatsApp & Gmail settings saved');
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
      <div className="min-h-screen bg-[#0F172A] dark:bg-[#09080F] flex flex-col justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md rounded-xl border border-slate-800 dark:border-[#2E2748] bg-white dark:bg-[#141022] p-8 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2E2748] pb-4">
            <div className="h-12 w-36 overflow-hidden rounded-md bg-white px-2 py-0.5">
              <img
                src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
                alt="Divian Auto Imports"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">ADMIN SITE</span>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Divian Storefront Control &amp; Upload Console
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Sign in with your authorized Google administrator account to upload cars and OEM spare
              parts, upload banners, and control what buyers see on the main storefront.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0F172A] dark:bg-[#6D28D9] px-5 text-sm font-semibold text-white hover:bg-[#C83228] dark:hover:bg-[#7C3AED] transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Sign In as Divian Admin</span>
            </button>

            <a
              href="/"
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1630] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-[#8B5CF6] transition-colors"
            >
              <span>Return to User Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            <div className="flex justify-center pt-1">
              <PWAInstallButton
                variant="admin"
                appName="Divian Admin"
                label="Install Divian Admin App"
                alwaysShowHelper
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#0F172A] dark:bg-[#09080F] flex flex-col justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-lg rounded-xl border border-slate-800 dark:border-[#2E2748] bg-white dark:bg-[#141022] p-8 text-center shadow-2xl space-y-5">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#C83228]" aria-hidden="true" />
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Account Not Authorized for Admin Site
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Signed in as <span className="font-mono text-slate-900 dark:text-white">{user.email}</span>. This separate
              operations site is restricted to Divian export administrators.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1630] p-3 font-mono text-xs text-slate-900 dark:text-slate-100 select-all">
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
    <div className="min-h-screen flex bg-[#F4F5F7] dark:bg-[#09080F] text-[#0F172A] dark:text-slate-100">
      {/* Left Enterprise Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0D0A1A] text-slate-200 border-r border-[#2C2446]">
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
          <div className="flex justify-center">
            <PWAInstallButton
              variant="admin"
              appName="Divian Admin"
              label="Install Admin App"
              alwaysShowHelper
            />
          </div>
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
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#110D1D] px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarMobileOpen(true)}
              aria-label="Open admin navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 dark:border-[#2E2748] text-slate-700 dark:text-slate-200 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                <span>Divian Admin</span>
                <span aria-hidden="true"> / </span>
                <span className="font-semibold text-slate-900 dark:text-white">{currentSectionLabel}</span>
                {backendStatus ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-emerald-700 dark:text-emerald-400">Verified ({user.email})</span>
                  </>
                ) : backendError ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#C83228] dark:text-red-400">{backendError}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton
              variant="admin"
              appName="Divian Admin"
              label="Install App"
              alwaysShowHelper
            />
            <button
              type="button"
              onClick={() =>
                void persistStorefrontPatch(
                  {adminDarkTheme: !storefrontForm.adminDarkTheme},
                  `Admin Dark Theme turned ${!storefrontForm.adminDarkTheme ? 'ON' : 'OFF'}`
                )
              }
              title="Toggle Admin Console Dark Theme"
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                storefrontForm.adminDarkTheme
                  ? 'border-[#7C3AED]/60 bg-[#6D28D9] text-white hover:bg-[#7C3AED]'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#6D28D9]'
              }`}
            >
              {storefrontForm.adminDarkTheme ? (
                <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#6D28D9]" aria-hidden="true" />
              )}
              <span className="hidden md:inline">
                {storefrontForm.adminDarkTheme ? 'Dark On' : 'Dark Off'}
              </span>
            </button>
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
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#231A40] px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Part</span>
            </button>
            <button
              type="button"
              onClick={() => void loadBackendData()}
              aria-label="Sync admin console"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#19142B] text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* SECTION 1: OVERVIEW, STATISTICS & GRAPHS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    Sales Analytics, Statistics &amp; Control Overview
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Real-time revenue charts, stock metrics, QR receipts, and live storefront publishing.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintSalesReport}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-3.5 text-xs font-semibold text-slate-800 dark:text-white hover:border-slate-400 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Print Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('orders');
                      setCreateSaleOpen(true);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C83228] px-3.5 text-xs font-semibold text-white hover:bg-[#AE2920] cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Issue QR Invoice / Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('storefront')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                  >
                    <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Storefront</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5">
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">User Site Vehicles</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {kpis.visibleVehiclesCount} / {vehicles.length} Live
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Total stock {formatMoney(kpis.fleetValueUsd, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5">
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">Spare Parts Catalog</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {parts.length - hiddenPartsSet.size} / {parts.length} Live
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {kpis.partsStockUnits} ready pieces in stock
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5">
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">Orders &amp; Receipts</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(kpis.ordersRevenueUsd, currency)}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {kpis.paidReceiptsCount} settled · {orders.length} orders
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5">
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">Server Media &amp; Queue</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {uploadedMedia.length} files
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {kpis.pendingRequestsCount} open sourcing requests
                  </p>
                </div>
              </div>

              {/* Interactive SVG Analytics & Sales Charts */}
              <AdminSalesAnalyticsCharts
                vehicles={vehicles}
                parts={parts}
                orders={orders}
                shipments={shipments}
                verifiableDocs={verifiableDocs}
                currency={currency}
              />

              <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#2C2446] pb-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Server Activity &amp; Audit Trail
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Every upload, user-site toggle, receipt issuance, and CSV export recorded on the backend.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleExportInventoryCsv()}
                      className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1530] px-3 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Vehicles CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportOrdersCsv()}
                      className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1530] px-3 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Orders CSV
                    </button>
                  </div>
                </div>

                {auditLogs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No server audit entries yet. Actions taken in this console are logged automatically.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#27203F]">
                    {auditLogs.slice(0, 15).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-mono text-[11px] font-semibold text-[#C83228] dark:text-purple-400 mr-2">
                            {entry.action}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-slate-100">{entry.summary}</span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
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
                  <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    User Storefront Control Center
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Control what buyers see on the customer storefront, plus toggle Admin Console Dark Theme.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/"
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-4 text-xs font-semibold text-slate-800 dark:text-white hover:border-slate-400"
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
                  <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#27203F] pb-3">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          Top Announcement Banner
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Display a live vessel schedule or promo banner across the user site.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={storefrontForm.announcementEnabled}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, announcementEnabled: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#6D28D9]"
                        />
                        <span>Enabled</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Announcement Message
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.announcementText}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, announcementText: e.target.value})
                          }
                          className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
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
                          className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-2.5 text-xs font-medium text-slate-900 dark:text-white"
                        >
                          <option value="dark">Charcoal</option>
                          <option value="crimson">Divian Crimson</option>
                          <option value="emerald">Port Green</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-4">
                    <div className="border-b border-slate-100 dark:border-[#27203F] pb-3">
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        User Homepage Hero &amp; Banner Image
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Upload a new banner photo or edit the headline shown to customers on `/`.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Eyebrow Location Kicker
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.heroKicker}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, heroKicker: e.target.value})
                          }
                          className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Main Storefront Headline
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.heroHeadline}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, heroHeadline: e.target.value})
                          }
                          className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm font-medium text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Subheadline Copy
                        </label>
                        <textarea
                          rows={3}
                          value={storefrontForm.heroSubheadline}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, heroSubheadline: e.target.value})
                          }
                          className="w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] p-3 text-sm text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Hero Primary CTA Label
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.heroCtaLabel}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, heroCtaLabel: e.target.value})
                          }
                          className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] p-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-white">
                            Active Hero Image
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setStorefrontForm({
                                  ...storefrontForm,
                                  heroImageUrl:
                                    '/src/assets/images/hero_studio_performance_car_1796512868384.jpg',
                                })
                              }
                              className="h-8 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                            >
                              Studio Coupe Preset
                            </button>
                            <label className="inline-flex h-8 items-center gap-1.5 rounded bg-[#0F172A] dark:bg-[#6D28D9] px-3 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer">
                              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{uploadingMedia ? 'Uploading...' : 'Upload Banner Photo'}</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="sr-only"
                                onChange={(e) => void handleUploadMediaFiles(e.target.files, true)}
                              />
                            </label>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <img
                            src={storefrontForm.heroImageUrl}
                            alt="Hero preview"
                            className="h-16 w-28 rounded border border-slate-200 dark:border-[#2E2748] object-cover bg-white"
                          />
                          <input
                            type="text"
                            value={storefrontForm.heroImageUrl}
                            onChange={(e) =>
                              setStorefrontForm({...storefrontForm, heroImageUrl: e.target.value})
                            }
                            placeholder="/uploads/..."
                            className="h-9 flex-1 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-2.5 font-mono text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Full Storefront Copy, Sections & 4 Trust Pillars Editor */}
                  <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-4">
                    <div className="border-b border-slate-100 dark:border-[#27203F] pb-3">
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Homepage Sections, Why Choose Us &amp; Footer Copy
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Edit every customer-facing heading, trust pillar, and footer statement live.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Featured Section Title
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.featuredSectionTitle}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, featuredSectionTitle: e.target.value})
                          }
                          className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Why Choose Us Heading
                        </label>
                        <input
                          type="text"
                          value={storefrontForm.whyChooseTitle}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, whyChooseTitle: e.target.value})
                          }
                          className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(storefrontForm.whyChoosePillars && storefrontForm.whyChoosePillars.length === 4
                        ? storefrontForm.whyChoosePillars
                        : DEFAULT_WHY_CHOOSE_PILLARS
                      ).map((pillar, idx) => (
                        <div
                          key={idx}
                          className="rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] p-3 space-y-2"
                        >
                          <p className="font-mono text-[10px] uppercase text-slate-500 dark:text-slate-400">
                            Trust Pillar {idx + 1}
                          </p>
                          <input
                            type="text"
                            value={pillar.title}
                            onChange={(e) => {
                              const base =
                                storefrontForm.whyChoosePillars?.length === 4
                                  ? [...storefrontForm.whyChoosePillars]
                                  : [...DEFAULT_WHY_CHOOSE_PILLARS];
                              base[idx] = {...base[idx], title: e.target.value};
                              setStorefrontForm({...storefrontForm, whyChoosePillars: base});
                            }}
                            className="h-8 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                          />
                          <textarea
                            rows={2}
                            value={pillar.description}
                            onChange={(e) => {
                              const base =
                                storefrontForm.whyChoosePillars?.length === 4
                                  ? [...storefrontForm.whyChoosePillars]
                                  : [...DEFAULT_WHY_CHOOSE_PILLARS];
                              base[idx] = {...base[idx], description: e.target.value};
                              setStorefrontForm({...storefrontForm, whyChoosePillars: base});
                            }}
                            className="w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] p-2 text-xs text-slate-700 dark:text-slate-200"
                          />
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Footer Tagline Copy
                      </label>
                      <input
                        type="text"
                        value={storefrontForm.footerTagline}
                        onChange={(e) =>
                          setStorefrontForm({...storefrontForm, footerTagline: e.target.value})
                        }
                        className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Right: Modules, Spotlight, Admin Dark Theme & Maintenance */}
                <div className="space-y-6 lg:col-span-5">
                  <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-4">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-[#27203F] pb-3">
                      Admin Theme &amp; User Site Sections
                    </h2>

                    <div className="space-y-2.5 text-sm">
                      <label className="flex items-center justify-between rounded border border-[#6D28D9]/40 bg-[#FAF8FF] dark:bg-[#1D1536] px-3 py-2.5 cursor-pointer">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Admin Console Dark Theme
                        </span>
                        <input
                          type="checkbox"
                          checked={storefrontForm.adminDarkTheme}
                          onChange={(e) => {
                            const nextDark = e.target.checked;
                            setStorefrontForm({...storefrontForm, adminDarkTheme: nextDark});
                            onAdminDarkThemeChange?.(nextDark);
                          }}
                          className="h-4 w-4 accent-[#6D28D9]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded border border-slate-200 dark:border-[#2E2748] px-3 py-2.5 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Floating WhatsApp &amp; Gmail Buttons
                        </span>
                        <input
                          type="checkbox"
                          checked={storefrontForm.showContactDock}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, showContactDock: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#C83228]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded border border-slate-200 dark:border-[#2E2748] px-3 py-2.5 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200">Cars Catalog Page</span>
                        <input
                          type="checkbox"
                          checked={storefrontForm.carsEnabled}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, carsEnabled: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#C83228]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded border border-slate-200 dark:border-[#2E2748] px-3 py-2.5 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200">Spare Parts Catalog</span>
                        <input
                          type="checkbox"
                          checked={storefrontForm.partsEnabled}
                          onChange={(e) =>
                            setStorefrontForm({...storefrontForm, partsEnabled: e.target.checked})
                          }
                          className="h-4 w-4 accent-[#C83228]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded border border-slate-200 dark:border-[#2E2748] px-3 py-2.5 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200">Custom Sourcing Requests</span>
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
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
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
                          className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-2.5 font-mono text-xs font-semibold text-slate-900 dark:text-white"
                        >
                          {CURRENCY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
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
                          className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          Storefront Maintenance Pause
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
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
                      className="w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] p-2.5 text-xs text-slate-700 dark:text-slate-200"
                    />
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Homepage Spotlight Vehicles ({storefrontForm.spotlightVehicleIds.length}/3)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Choose up to 3 featured vehicles pinned to the User Homepage hero strip.
                    </p>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-[#27203F] rounded border border-slate-200 dark:border-[#2E2748]">
                      {vehicles.slice(0, 12).map((v) => {
                        const checked = spotlightSet.has(v.id);
                        return (
                          <label
                            key={v.id}
                            className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-[#1C1630] cursor-pointer"
                          >
                            <span className="truncate font-medium text-slate-800 dark:text-slate-200 pr-2">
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
                  <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    Media Upload Center
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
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
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#352C57] bg-white dark:bg-[#151123] p-12 text-center space-y-3">
                  <ImagePlus className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    No custom uploaded files yet
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Upload photos here or inside the Add Vehicle / Add Spare Part forms to host them on
                    your Divian backend server.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {uploadedMedia.map((item) => (
                    <div
                      key={item.fileName}
                      className="overflow-hidden rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] flex flex-col"
                    >
                      <div className="aspect-[16/10] bg-slate-100 dark:bg-[#0D0A1A] overflow-hidden">
                        <img
                          src={item.url}
                          alt={item.fileName}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-white">
                            {item.fileName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {Math.round(item.sizeBytes / 1024)} KB · {new Date(item.uploadedAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-[#27203F]">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(item.url);
                              onShowToast(`Copied URL ${item.url}`);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1530] px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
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
                            className="inline-flex h-8 items-center gap-1 rounded bg-[#0F172A] dark:bg-[#6D28D9] px-2.5 text-xs font-medium text-white hover:bg-[#C83228] cursor-pointer"
                          >
                            Use as Hero
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `media-${item.fileName}`}
                            onClick={() => void handleDeleteMediaFile(item.fileName)}
                            aria-label={`Delete ${item.fileName}`}
                            className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 dark:border-[#2E2748] text-[#C83228] hover:border-[#C83228] cursor-pointer"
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
                    className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] pl-9 pr-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportInventoryCsv()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-4 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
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

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-[#2C2446] bg-slate-50 dark:bg-[#110D1D] font-mono uppercase text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Unit</th>
                      <th className="px-4 py-3">Chassis / Grade</th>
                      <th className="px-4 py-3">User Site Status</th>
                      <th className="px-4 py-3 text-right">FOB</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#27203F]">
                    {filteredVehicles.map((v) => {
                      const isCloud = cloudVehicleIds.has(v.id);
                      const isHidden = hiddenVehiclesSet.has(v.id);
                      const isSpotlight = spotlightSet.has(v.id);
                      return (
                        <tr key={v.id} className={`hover:bg-slate-50 dark:hover:bg-[#1C1630] ${isHidden ? 'opacity-60' : ''}`}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {v.imageSrc ? (
                                <img
                                  src={v.imageSrc}
                                  alt={`${v.make} ${v.model}`}
                                  className="h-10 w-14 rounded object-cover border border-slate-200 dark:border-[#2E2748]"
                                />
                              ) : (
                                <div className="flex h-10 w-14 items-center justify-center rounded border border-slate-200 dark:border-[#2E2748] bg-slate-100 dark:bg-[#100C1C] font-mono text-[10px] text-slate-500">
                                  SPEC
                                </div>
                              )}
                              <div>
                                <p className="font-display font-semibold text-slate-900 dark:text-white">
                                  {v.year} {v.make} {v.model}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {v.trim} · {v.mileageKm.toLocaleString()} km · {v.portLocation}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <p className="text-slate-900 dark:text-slate-200">{v.chassisCode}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatMoney(v.fobUsd, currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditVehicle(v)}
                                className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#1B1530] px-2.5 font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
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
                                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#1B1530] text-[#C83228] hover:border-[#C83228] cursor-pointer"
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
                    className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] pl-9 pr-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={onOpenAddPart}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload Spare Part
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-[#2C2446] bg-slate-50 dark:bg-[#110D1D] font-mono uppercase text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Part / Brand</th>
                      <th className="px-4 py-3">OEM Number</th>
                      <th className="px-4 py-3">User Site Visibility</th>
                      <th className="px-4 py-3 text-right">Unit Price</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#27203F]">
                    {filteredParts.map((p) => {
                      const isCloud = cloudPartIds.has(p.id);
                      const isHidden = hiddenPartsSet.has(p.id);
                      return (
                        <tr key={p.id} className={`hover:bg-slate-50 dark:hover:bg-[#1C1630] ${isHidden ? 'opacity-60' : ''}`}>
                          <td className="px-4 py-3">
                            <p className="font-display font-semibold text-slate-900 dark:text-white">
                              {p.brand} · {p.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {p.category} · {p.warehouse} ({p.stockQty} pcs)
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-900 dark:text-slate-200">
                            {p.oemNumber}
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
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

          {/* SECTION 6: ORDERS, SALES & VERIFIABLE QR RECEIPTS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Sales, Verifiable QR Invoices &amp; Official Receipts
                  </h1>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Issue new verifiable QR documents, print PDFs, copy verification links, or mark wire payments settled.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateSaleOpen((prev) => !prev)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C83228] px-3.5 text-xs font-semibold text-white hover:bg-[#AE2920] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{createSaleOpen ? 'Close Generator' : 'Issue New QR Invoice / Receipt'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintSalesReport}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Print Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportOrdersCsv()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Orders CSV</span>
                  </button>
                </div>
              </div>

              {/* Direct Admin QR Invoice & Official Receipt Creator */}
              {createSaleOpen && (
                <form
                  onSubmit={(e) => void handleCreateDirectSale(e)}
                  className="rounded-lg border border-[#C83228]/40 bg-white dark:bg-[#151123] p-5 space-y-4 shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#27203F] pb-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Create &amp; Sign Verifiable QR Document
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Automatically writes a SHA-256 hash &amp; QR verification code to the public ledger and prints PDF.
                      </p>
                    </div>
                    <QrCode className="h-5 w-5 text-[#C83228]" aria-hidden="true" />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Document Type
                      </label>
                      <select
                        value={saleDocType}
                        onChange={(e) =>
                          setSaleDocType(
                            e.target.value as 'Proforma Invoice' | 'Official Payment Receipt'
                          )
                        }
                        className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                      >
                        <option value="Proforma Invoice">Proforma Invoice (INV-...)</option>
                        <option value="Official Payment Receipt">
                          Official Payment Receipt (RCT-... Paid)
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Consignee / Buyer Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={saleConsigneeName}
                        onChange={(e) => setSaleConsigneeName(e.target.value)}
                        placeholder="e.g. Samuel Kamau"
                        className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Buyer Email / Phone
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="email"
                          value={saleConsigneeEmail}
                          onChange={(e) => setSaleConsigneeEmail(e.target.value)}
                          placeholder="buyer@email.com"
                          className="h-9 flex-1 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-2.5 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={saleConsigneePhone}
                          onChange={(e) => setSaleConsigneePhone(e.target.value)}
                          placeholder="+254..."
                          className="h-9 w-28 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-2.5 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Vehicle or Spare Part Description *
                      </label>
                      <input
                        type="text"
                        required
                        value={saleItemTitle}
                        onChange={(e) => setSaleItemTitle(e.target.value)}
                        placeholder="e.g. 2021 Toyota Land Cruiser Prado TX-L (GDJ150W)"
                        list="admin-sale-item-suggestions"
                        className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs text-slate-900 dark:text-white"
                      />
                      <datalist id="admin-sale-item-suggestions">
                        {vehicles.map((v) => (
                          <option key={v.id} value={`${v.year} ${v.make} ${v.model} (${v.chassisCode})`} />
                        ))}
                        {parts.map((p) => (
                          <option key={p.id} value={`${p.brand} ${p.name} (OEM ${p.oemNumber})`} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Destination Port
                      </label>
                      <select
                        value={salePortId}
                        onChange={(e) => setSalePortId(e.target.value)}
                        className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-2.5 text-xs text-slate-900 dark:text-white"
                      >
                        {DESTINATION_PORTS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.city}, {p.country}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Total Amount (USD) *
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Sale item type"
                          value={saleItemKind}
                          onChange={(e) => setSaleItemKind(e.target.value as 'vehicle' | 'part')}
                          className="h-9 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-2 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="vehicle">Car</option>
                          <option value="part">Part</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          required
                          value={saleTotalUsd}
                          onChange={(e) => setSaleTotalUsd(e.target.value)}
                          placeholder="34500"
                          className="h-9 flex-1 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-2.5 font-mono text-xs tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {saleDocType === 'Official Payment Receipt' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Payment Method
                        </label>
                        <input
                          type="text"
                          value={salePaymentMethod}
                          onChange={(e) => setSalePaymentMethod(e.target.value)}
                          className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Bank T/T Wire Reference *
                        </label>
                        <input
                          type="text"
                          required
                          value={salePaymentRef}
                          onChange={(e) => setSalePaymentRef(e.target.value)}
                          placeholder="e.g. MUFG-TT-2026-9914"
                          className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-xs uppercase text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCreateSaleOpen(false)}
                      className="h-9 rounded border border-slate-200 dark:border-[#2E2748] px-4 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busyId === 'create-sale'}
                      className="inline-flex h-9 items-center gap-1.5 rounded bg-[#0F172A] dark:bg-[#6D28D9] px-5 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {busyId === 'create-sale'
                          ? 'Signing & Saving...'
                          : 'Sign, Save & Print QR Document'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {orders.length === 0 ? (
                <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No export orders recorded yet. Click &ldquo;Issue New QR Invoice / Receipt&rdquo; above or await buyer checkout.
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((ord) => {
                    const invoiceDoc = verifiableDocs.find((d) => d.docNumber === `INV-${ord.orderNumber}`);
                    const receiptDoc = verifiableDocs.find((d) => d.docNumber === `RCT-${ord.orderNumber}`);
                    const primaryDocNumber =
                      receiptDoc?.docNumber || invoiceDoc?.docNumber || `INV-${ord.orderNumber}`;
                    const primaryDoc = receiptDoc || invoiceDoc;
                    const isIssuingHere = receiptTargetOrder === ord.orderNumber;

                    return (
                      <div
                        key={ord.orderNumber}
                        className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5">
                            <LiveDocumentQrThumbnail docNumber={primaryDocNumber} />
                            <div className="space-y-0.5">
                              <p className="font-mono text-xs text-[#C83228] dark:text-purple-400">
                                #{ord.orderNumber} · {ord.status}
                                {receiptDoc ? ` · Paid Ref ${receiptDoc.paymentRef}` : ''}
                              </p>
                              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                                {ord.consigneeName} ({ord.consigneeEmail}) → {ord.portName}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {ord.items.map((i) => `${i.qty}x ${i.title}`).join(', ')}
                              </p>
                              {primaryDoc && (
                                <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                                  SHA-256: {primaryDoc.verificationHash.slice(0, 28)}…
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                              {formatMoney(ord.totalUsd, currency)}
                            </span>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{ord.shippingMethod}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-[#27203F] pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              void handlePrintOrderDocument(ord, 'Proforma Invoice', invoiceDoc)
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1530] px-3 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Print Proforma</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleDownloadOrderDocument(ord, 'Proforma Invoice', invoiceDoc)
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#1B1530] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>HTML</span>
                          </button>

                          {invoiceDoc && (
                            <>
                              <a
                                href={`/#/logistics?verify=${encodeURIComponent(invoiceDoc.docNumber)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1530] px-3 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400"
                              >
                                <span>Verify {invoiceDoc.docNumber}</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                              {invoiceDoc.status !== 'Voided' && (
                                <button
                                  type="button"
                                  disabled={busyId === invoiceDoc.docNumber}
                                  onClick={() => void handleVoidDoc(invoiceDoc.docNumber)}
                                  className="h-8 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#1B1530] px-3 text-xs font-medium text-[#C83228] hover:border-[#C83228] cursor-pointer"
                                >
                                  Void
                                </button>
                              )}
                            </>
                          )}

                          {receiptDoc ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePrintOrderDocument(
                                    ord,
                                    'Official Payment Receipt',
                                    receiptDoc
                                  )
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Print Official Receipt</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDownloadOrderDocument(
                                    ord,
                                    'Official Payment Receipt',
                                    receiptDoc
                                  )
                                }
                                className="inline-flex h-8 items-center gap-1 rounded border border-emerald-600 bg-white dark:bg-[#1B1530] px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>HTML</span>
                              </button>
                              <a
                                href={`/#/logistics?verify=${encodeURIComponent(receiptDoc.docNumber)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1 rounded border border-emerald-600 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50"
                              >
                                <span>Verify {receiptDoc.docNumber}</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReceiptTargetOrder(isIssuingHere ? null : ord.orderNumber)}
                              className="h-8 rounded bg-[#0F172A] dark:bg-[#6D28D9] px-3 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                            >
                              {isIssuingHere ? 'Cancel' : 'Issue Official Receipt'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              const url = buildVerifyDocumentUrl(primaryDocNumber);
                              void navigator.clipboard?.writeText(url);
                              onShowToast(`Copied verification link for ${primaryDocNumber}`);
                            }}
                            className="ml-auto inline-flex h-8 items-center gap-1 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#1B1530] px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copy QR Link</span>
                          </button>
                        </div>

                        {isIssuingHere && (
                          <div className="rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] p-3.5 space-y-2.5">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                value={paymentMethodInput}
                                onChange={(e) => setPaymentMethodInput(e.target.value)}
                                placeholder="Payment method"
                                className="h-9 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-2.5 text-xs text-slate-900 dark:text-white"
                              />
                              <input
                                type="text"
                                value={paymentRefInput}
                                onChange={(e) => setPaymentRefInput(e.target.value)}
                                placeholder="Bank T/T wire ref (e.g. MUFG-TT-88412)"
                                className="h-9 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#151123] px-2.5 font-mono text-xs uppercase text-slate-900 dark:text-white"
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

              {/* Verifiable QR Documents Registry (Direct Admin Print & Download) */}
              <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#2C2446] px-5 py-3.5">
                  <div>
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Issued QR Invoices &amp; Official Receipts Registry
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Print QR-sealed PDFs or download offline HTML copies for any issued document (Admin-only printing).
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {verifiableDocs.length +
                      SAMPLE_VERIFIABLE_DOCUMENTS.filter(
                        (s) => !verifiableDocs.some((d) => d.docNumber === s.docNumber)
                      ).length}{' '}
                    documents
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-[#2C2446] bg-slate-50 dark:bg-[#110D1D] font-mono uppercase text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Doc Number</th>
                        <th className="px-4 py-2.5">Type &amp; Status</th>
                        <th className="px-4 py-2.5">Consignee &amp; Item</th>
                        <th className="px-4 py-2.5 text-right">Amount</th>
                        <th className="px-4 py-2.5 text-right">Admin Print &amp; QR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#27203F]">
                      {[
                        ...verifiableDocs,
                        ...SAMPLE_VERIFIABLE_DOCUMENTS.filter(
                          (s) => !verifiableDocs.some((d) => d.docNumber === s.docNumber)
                        ),
                      ].map((docRec) => (
                        <tr key={docRec.docNumber} className="hover:bg-slate-50 dark:hover:bg-[#1C1630]">
                          <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white">
                            {docRec.docNumber}
                            <p className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                              {docRec.issuedAt}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">{docRec.docType}</p>
                            <p
                              className={`font-mono text-[11px] ${
                                docRec.status === 'Voided'
                                  ? 'text-[#C83228] font-semibold'
                                  : docRec.status === 'Paid & Settled'
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {docRec.status}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">
                              {docRec.consigneeInitials} → {docRec.portName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                              {docRec.itemSummary}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatMoney(docRec.totalUsd, currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleStandaloneDocumentAction(docRec, 'print')}
                                className="inline-flex h-8 items-center gap-1 rounded bg-[#0F172A] dark:bg-[#6D28D9] px-2.5 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                              >
                                <Printer className="h-3 w-3" aria-hidden="true" />
                                <span>Print</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleStandaloneDocumentAction(docRec, 'download')}
                                className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#1B1530] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>HTML</span>
                              </button>
                              <a
                                href={`/#/logistics?verify=${encodeURIComponent(docRec.docNumber)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1530] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400"
                              >
                                <QrCode className="h-3 w-3" aria-hidden="true" />
                                <span>Verify</span>
                              </a>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 7: SHIPMENTS & B/L */}
          {activeTab === 'shipments' && (
            <div className="space-y-3">
              {shipments.length === 0 ? (
                <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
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
                      className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#C83228] dark:text-purple-400">
                            {s.trackingCode} · Step {s.milestoneStep}/5 · {s.portOfLoading} →{' '}
                            {s.destinationPort}
                          </p>
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            {s.summaryLabel}
                          </h3>
                        </div>
                        <a
                          href={`/#/logistics?track=${encodeURIComponent(s.trackingCode)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1530] px-3 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400"
                        >
                          <span>Public Tracker</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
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
                            className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-2.5 text-xs font-medium text-slate-900 dark:text-white"
                          >
                            {SHIPMENT_STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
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
                            className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-2.5 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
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
                            className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-2.5 font-mono text-xs uppercase text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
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
                              className="h-9 flex-1 rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-2.5 font-mono text-xs text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={busyId === s.trackingCode}
                              onClick={() => void handleSaveShipment(s)}
                              className="h-9 rounded bg-[#0F172A] dark:bg-[#6D28D9] px-3 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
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
                <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No buyer custom sourcing briefs submitted yet.
                </div>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.referenceId}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-4"
                  >
                    <div>
                      <p className="font-mono text-xs text-[#C83228] dark:text-purple-400">
                        {req.referenceId} · {req.requestType} · {req.minGradeOrCondition}
                      </p>
                      <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {req.makeModelOrPart}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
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
                      className="h-9 rounded border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] px-3 text-xs font-semibold text-slate-900 dark:text-white"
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
                className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-4 lg:col-span-7"
              >
                <div className="border-b border-slate-100 dark:border-[#27203F] pb-3">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Divian Export Desk, Bank Wire, WhatsApp &amp; Gmail Configuration
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    WhatsApp number and Gmail account set here power all buttons on the user storefront and printable QR invoices.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">Brand Name</label>
                    <input
                      type="text"
                      value={settingsForm.companyName}
                      onChange={(e) => setSettingsForm({...settingsForm, companyName: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                      JUMVEA License #
                    </label>
                    <input
                      type="text"
                      value={settingsForm.jumveaNumber}
                      onChange={(e) => setSettingsForm({...settingsForm, jumveaNumber: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                      Export Yard Address
                    </label>
                    <input
                      type="text"
                      value={settingsForm.yardAddress}
                      onChange={(e) => setSettingsForm({...settingsForm, yardAddress: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                      WhatsApp Number (Country Code + Digits)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.whatsappNumber}
                      onChange={(e) =>
                        setSettingsForm({...settingsForm, whatsappNumber: e.target.value})
                      }
                      placeholder="81455001920"
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                      Official Gmail Desk Account
                    </label>
                    <input
                      type="email"
                      value={settingsForm.contactEmail || ''}
                      onChange={(e) =>
                        setSettingsForm({...settingsForm, contactEmail: e.target.value})
                      }
                      placeholder="sales@gmail.com"
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                      SWIFT / BIC Code
                    </label>
                    <input
                      type="text"
                      value={settingsForm.swiftCode}
                      onChange={(e) => setSettingsForm({...settingsForm, swiftCode: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                      Remittance Bank Name
                    </label>
                    <input
                      type="text"
                      value={settingsForm.bankName}
                      onChange={(e) => setSettingsForm({...settingsForm, bankName: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                      Beneficiary Account Name
                    </label>
                    <input
                      type="text"
                      value={settingsForm.accountName}
                      onChange={(e) => setSettingsForm({...settingsForm, accountName: e.target.value})}
                      className="h-10 w-full rounded-md border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] p-3 text-xs">
                  <span className="font-mono text-slate-500 dark:text-slate-400">Live Storefront Links:</span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />+{settingsForm.whatsappNumber}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#C83228] dark:text-purple-300">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    {settingsForm.contactEmail || 'battebaker1@gmail.com'}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={busyId === 'settings'}
                  className="h-10 rounded-md bg-[#C83228] px-5 text-xs font-semibold text-white hover:bg-[#AE2920] cursor-pointer"
                >
                  {busyId === 'settings' ? 'Saving...' : 'Save Company, WhatsApp & Gmail Settings'}
                </button>
              </form>

              <div className="rounded-lg border border-slate-200 dark:border-[#2C2446] bg-white dark:bg-[#151123] p-6 space-y-4 lg:col-span-5">
                <div className="border-b border-slate-100 dark:border-[#27203F] pb-3">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Authorized Team Administrators
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Syncs both Firestore permissions and backend admin API authorization.
                  </p>
                </div>

                <div className="rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#100C1C] p-3 text-xs">
                  <p className="font-mono font-semibold text-slate-900 dark:text-white">Primary Root Admin</p>
                  <p className="text-slate-600 dark:text-slate-400">battebaker1@gmail.com (Always active)</p>
                </div>

                <form onSubmit={handleAddTeamAdmin} className="space-y-2.5">
                  <input
                    type="text"
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="Staff Firebase User UID"
                    className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="staff@divianauto.jp"
                    className="h-9 w-full rounded border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'team-add'}
                    className="inline-flex h-9 items-center gap-1.5 rounded bg-[#0F172A] dark:bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#C83228] cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Authorize Team Admin
                  </button>
                </form>

                <div className="divide-y divide-slate-100 dark:divide-[#27203F]">
                  {firestoreAdmins.map((adm) => (
                    <div key={adm.uid} className="flex items-center justify-between py-2 text-xs">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">{adm.email}</p>
                        <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">{adm.uid}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === `team-del-${adm.uid}`}
                        onClick={() => void handleRemoveTeamAdmin(adm.uid)}
                        aria-label={`Remove ${adm.email}`}
                        className="rounded border border-slate-200 dark:border-[#2E2748] p-1.5 text-[#C83228] hover:border-[#C83228] cursor-pointer"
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
