import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {SAMPLE_SHIPMENTS, SAMPLE_VERIFIABLE_DOCUMENTS} from '../data/inventory';
import {auth, db, handleFirestoreError, OperationType} from '../firebase';
import {
  CartEntry,
  CurrencyCode,
  ShipmentRecord,
  ShipmentStatus,
  SourcingRequest,
  SparePartItem,
  VehicleItem,
  VerifiableDocumentRecord,
} from '../types/catalog';
import {
  computeDocumentVerificationHash,
  maskConsigneeName,
} from './verificationHash';

export interface PersistedSourcingRequest extends SourcingRequest {
  ownerId: string;
  status: 'Submitted' | 'Shortlisting' | 'Completed' | 'Cancelled';
}

export interface PersistedExportOrder {
  orderNumber: string;
  ownerId: string;
  consigneeName: string;
  consigneeEmail: string;
  consigneePhone: string;
  consigneeAddress: string;
  portId: string;
  portName: string;
  shippingMethod: string;
  totalUsd: number;
  items: Array<{id: string; kind: 'vehicle' | 'part'; title: string; qty: number; usd: number}>;
  status: 'Confirmed' | 'Cleared' | 'Shipped' | 'Delivered' | 'Cancelled';
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
}

export function subscribeVehicles(
  onData: (vehicles: VehicleItem[]) => void,
  onPermissionError?: (err: Error) => void
) {
  const q = query(collection(db, 'vehicles'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: VehicleItem[] = [];
      snap.forEach((d) => {
        const data = d.data() as VehicleItem;
        if (data && data.id && data.make) {
          items.push(data);
        }
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'vehicles');
      } catch (e) {
        if (onPermissionError && e instanceof Error) onPermissionError(e);
      }
    }
  );
}

export function subscribeSpareParts(
  onData: (parts: SparePartItem[]) => void,
  onPermissionError?: (err: Error) => void
) {
  const q = query(collection(db, 'spareParts'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: SparePartItem[] = [];
      snap.forEach((d) => {
        const data = d.data() as SparePartItem;
        if (data && data.id && data.name) {
          items.push(data);
        }
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'spareParts');
      } catch (e) {
        if (onPermissionError && e instanceof Error) onPermissionError(e);
      }
    }
  );
}

export async function saveVehicleToFirestore(vehicle: VehicleItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin sign-in is required to persist vehicles.');
  const id = sanitizeId(vehicle.id);
  const path = `vehicles/${id}`;

  const boundedImages = (vehicle.images || [])
    .filter((s) => typeof s === 'string' && s.length <= 345000)
    .slice(0, 6);

  const baseFields = {
    ...vehicle,
    id,
    make: vehicle.make.slice(0, 60),
    model: vehicle.model.slice(0, 80),
    trim: vehicle.trim.slice(0, 80),
    chassisCode: vehicle.chassisCode.slice(0, 40),
    engineCode: vehicle.engineCode.slice(0, 40),
    transmission: vehicle.transmission.slice(0, 60),
    drivetrain: vehicle.drivetrain.slice(0, 60),
    fuel: vehicle.fuel.slice(0, 40),
    exteriorColor: vehicle.exteriorColor.slice(0, 60),
    images: boundedImages,
    ...(boundedImages[0] ? {imageSrc: boundedImages[0]} : {}),
  };

  if (!baseFields.imageSrc) {
    delete (baseFields as Partial<typeof baseFields>).imageSrc;
  }

  try {
    const docRef = doc(db, 'vehicles', id);
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      const existingData = existing.data() as {ownerId?: string; createdAt?: unknown};
      await updateDoc(docRef, {
        ...baseFields,
        ownerId: existingData.ownerId || user.uid,
        createdAt: existingData.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...baseFields,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteVehicleFromFirestore(vehicleId: string): Promise<void> {
  const id = sanitizeId(vehicleId);
  try {
    await deleteDoc(doc(db, 'vehicles', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vehicles/${id}`);
  }
}

export async function saveSparePartToFirestore(part: SparePartItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin sign-in is required to persist spare parts.');
  const id = sanitizeId(part.id);
  const path = `spareParts/${id}`;

  const boundedImage =
    part.imageSrc && part.imageSrc.length <= 345000 ? part.imageSrc : undefined;

  const baseFields = {
    ...part,
    id,
    brand: part.brand.slice(0, 60),
    name: part.name.slice(0, 120),
    oemNumber: part.oemNumber.slice(0, 48),
    crossRefNumbers: part.crossRefNumbers.slice(0, 10).map((c) => c.slice(0, 48)),
    compatibleChassis: part.compatibleChassis.slice(0, 12).map((c) => c.slice(0, 60)),
    hsCode: part.hsCode.slice(0, 24),
    specs: part.specs.slice(0, 600),
    ...(boundedImage ? {imageSrc: boundedImage} : {}),
  };

  if (!boundedImage) {
    delete (baseFields as Partial<typeof baseFields>).imageSrc;
  }

  try {
    const docRef = doc(db, 'spareParts', id);
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      const existingData = existing.data() as {ownerId?: string; createdAt?: unknown};
      await updateDoc(docRef, {
        ...baseFields,
        ownerId: existingData.ownerId || user.uid,
        createdAt: existingData.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...baseFields,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSparePartFromFirestore(partId: string): Promise<void> {
  const id = sanitizeId(partId);
  try {
    await deleteDoc(doc(db, 'spareParts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `spareParts/${id}`);
  }
}

export async function saveSourcingRequestToFirestore(req: SourcingRequest): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to save sourcing requests.');
  const id = sanitizeId(req.referenceId);
  const path = `sourcingRequests/${id}`;

  const payload = {
    referenceId: id,
    ownerId: user.uid,
    requestType: req.requestType,
    makeModelOrPart: req.makeModelOrPart.slice(0, 160),
    chassisOrOem: req.chassisOrOem.slice(0, 80),
    minGradeOrCondition: req.minGradeOrCondition.slice(0, 80),
    budgetUsd: Number(req.budgetUsd),
    portId: req.portId.slice(0, 40),
    buyerEmail: req.buyerEmail.slice(0, 180),
    status: 'Submitted' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'sourcingRequests', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveOrderAndShipmentToFirestore(params: {
  orderNumber: string;
  consigneeName: string;
  consigneeEmail: string;
  consigneePhone: string;
  consigneeAddress: string;
  portId: string;
  portName: string;
  shippingMethod: string;
  currency: CurrencyCode;
  totalUsd: number;
  entries: CartEntry[];
  etaDate: string;
  issuedAt: string;
}): Promise<{shipment: ShipmentRecord; invoiceDoc: VerifiableDocumentRecord}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to persist export orders & verifiable invoices.');

  const orderId = sanitizeId(params.orderNumber);
  const invoiceDocNumber = sanitizeId(`INV-${orderId}`);

  const lineItems = params.entries.slice(0, 20).map((e) => {
    if (e.kind === 'vehicle') {
      return {
        id: e.item.id,
        kind: 'vehicle' as const,
        title: `${e.item.year} ${e.item.make} ${e.item.model}`,
        qty: 1,
        usd: e.paymentMode === 'deposit' ? e.item.depositUsd : e.item.fobUsd,
      };
    }
    return {
      id: e.item.id,
      kind: 'part' as const,
      title: `${e.item.brand} ${e.item.name}`,
      qty: e.quantity,
      usd: e.item.unitPriceUsd * e.quantity,
    };
  });

  const firstItemTitle = lineItems[0]?.title || 'Divian Export Manifest';
  const summaryLabel =
    lineItems.length > 1
      ? `${firstItemTitle} + ${lineItems.length - 1} more`
      : firstItemTitle;

  const invoiceHash = await computeDocumentVerificationHash({
    docNumber: invoiceDocNumber,
    orderNumber: orderId,
    docType: 'Proforma Invoice',
    totalUsd: params.totalUsd,
    portName: params.portName,
    issuedAt: params.issuedAt,
  });

  const orderPayload = {
    orderNumber: orderId,
    ownerId: user.uid,
    consigneeName: params.consigneeName.slice(0, 120),
    consigneeEmail: params.consigneeEmail.slice(0, 180),
    consigneePhone: params.consigneePhone.slice(0, 40),
    consigneeAddress: params.consigneeAddress.slice(0, 240),
    portId: params.portId.slice(0, 40),
    portName: params.portName.slice(0, 80),
    shippingMethod: params.shippingMethod.slice(0, 80),
    totalUsd: Number(params.totalUsd),
    items: lineItems,
    status: 'Confirmed' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const shipmentPayload = {
    trackingCode: orderId,
    ownerId: user.uid,
    summaryLabel: summaryLabel.slice(0, 160),
    portOfLoading: 'Yokohama Daikoku Pier, Japan',
    destinationPort: params.portName.slice(0, 80),
    shippingMethod: params.shippingMethod.slice(0, 80),
    vesselName: 'Pending Ro-Ro / Vessel Allocation',
    billOfLading: `BL-${orderId}`,
    status: 'Order Confirmed' as const,
    milestoneStep: 1,
    etaDate: params.etaDate.slice(0, 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const verifiableInvoicePayload = {
    docNumber: invoiceDocNumber,
    docType: 'Proforma Invoice' as const,
    orderNumber: orderId,
    ownerId: user.uid,
    consigneeInitials: maskConsigneeName(params.consigneeName).slice(0, 32),
    portName: params.portName.slice(0, 80),
    shippingMethod: params.shippingMethod.slice(0, 80),
    itemCount: lineItems.reduce((sum, i) => sum + i.qty, 0),
    itemSummary: summaryLabel.slice(0, 160),
    totalUsd: Number(params.totalUsd),
    currency: params.currency,
    verificationHash: invoiceHash,
    status: 'Issued' as const,
    issuedAt: params.issuedAt.slice(0, 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'exportOrders', orderId), orderPayload);
    batch.set(doc(db, 'shipments', orderId), shipmentPayload);
    batch.set(doc(db, 'verifiableDocuments', invoiceDocNumber), verifiableInvoicePayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `exportOrders/${orderId}`);
  }

  return {
    shipment: {
      ...shipmentPayload,
      updatedLabel: 'Proforma issued — export yard booking initiated',
    },
    invoiceDoc: verifiableInvoicePayload,
  };
}

export async function issueOfficialReceiptInFirestore(params: {
  order: PersistedExportOrder;
  paymentMethod: string;
  paymentRef: string;
  currency: CurrencyCode;
}): Promise<VerifiableDocumentRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin sign-in is required to issue official payment receipts.');

  const orderId = sanitizeId(params.order.orderNumber);
  const receiptDocNumber = sanitizeId(`RCT-${orderId}`);
  const invoiceDocNumber = sanitizeId(`INV-${orderId}`);
  const issuedAt = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const cleanPaymentRef = params.paymentRef.trim().toUpperCase().slice(0, 64);
  const receiptHash = await computeDocumentVerificationHash({
    docNumber: receiptDocNumber,
    orderNumber: orderId,
    docType: 'Official Payment Receipt',
    totalUsd: params.order.totalUsd,
    portName: params.order.portName,
    issuedAt,
    paymentRef: cleanPaymentRef,
  });

  const firstTitle = params.order.items[0]?.title || 'Divian Export Manifest';
  const summaryLabel =
    params.order.items.length > 1
      ? `${firstTitle} + ${params.order.items.length - 1} more`
      : firstTitle;

  const receiptPayload = {
    docNumber: receiptDocNumber,
    docType: 'Official Payment Receipt' as const,
    orderNumber: orderId,
    ownerId: params.order.ownerId,
    consigneeInitials: maskConsigneeName(params.order.consigneeName).slice(0, 32),
    portName: params.order.portName.slice(0, 80),
    shippingMethod: params.order.shippingMethod.slice(0, 80),
    itemCount: Math.max(
      1,
      params.order.items.reduce((sum, item) => sum + item.qty, 0)
    ),
    itemSummary: summaryLabel.slice(0, 160),
    totalUsd: Number(params.order.totalUsd),
    currency: params.currency,
    verificationHash: receiptHash,
    status: 'Paid & Settled' as const,
    paymentMethod: params.paymentMethod.slice(0, 64),
    paymentRef: cleanPaymentRef,
    issuedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'verifiableDocuments', receiptDocNumber), receiptPayload);
    batch.update(doc(db, 'exportOrders', orderId), {
      status: 'Cleared',
      updatedAt: serverTimestamp(),
    });
    const invSnap = await getDoc(doc(db, 'verifiableDocuments', invoiceDocNumber));
    if (invSnap.exists()) {
      batch.update(doc(db, 'verifiableDocuments', invoiceDocNumber), {
        status: 'Paid & Settled',
        paymentMethod: params.paymentMethod.slice(0, 64),
        paymentRef: cleanPaymentRef,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `verifiableDocuments/${receiptDocNumber}`);
  }

  return receiptPayload;
}

export async function adminCreateDirectInvoiceOrReceipt(params: {
  consigneeName: string;
  consigneeEmail: string;
  consigneePhone: string;
  consigneeAddress: string;
  portId: string;
  portName: string;
  shippingMethod: string;
  itemTitle: string;
  itemKind: 'vehicle' | 'part';
  qty: number;
  totalUsd: number;
  currency: CurrencyCode;
  issueAsReceipt: boolean;
  paymentMethod?: string;
  paymentRef?: string;
}): Promise<{
  order: PersistedExportOrder;
  shipment: ShipmentRecord;
  invoiceDoc: VerifiableDocumentRecord;
  receiptDoc?: VerifiableDocumentRecord;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin sign-in is required to create sales documents.');

  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
  const orderId = sanitizeId(`DAI-${new Date().getFullYear()}-${stamp}${rand}`);
  const invoiceDocNumber = sanitizeId(`INV-${orderId}`);
  const receiptDocNumber = sanitizeId(`RCT-${orderId}`);
  const issuedAt = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const cleanQty = Math.max(1, Math.round(params.qty || 1));
  const cleanTotalUsd = Math.max(1, Math.round(params.totalUsd));
  const cleanTitle = params.itemTitle.trim().slice(0, 140) || 'Divian Export Sale';
  const cleanPaymentRef = (params.paymentRef || '').trim().toUpperCase().slice(0, 64);
  const cleanPaymentMethod = (params.paymentMethod || 'Telegraphic Transfer (T/T)').trim().slice(0, 64);

  const orderPayload: PersistedExportOrder & {createdAt: unknown; updatedAt: unknown} = {
    orderNumber: orderId,
    ownerId: user.uid,
    consigneeName: params.consigneeName.trim().slice(0, 120) || 'Export Buyer',
    consigneeEmail: params.consigneeEmail.trim().slice(0, 180) || 'buyer@divianauto.jp',
    consigneePhone: params.consigneePhone.trim().slice(0, 40),
    consigneeAddress: params.consigneeAddress.trim().slice(0, 240),
    portId: params.portId.slice(0, 40),
    portName: params.portName.slice(0, 80),
    shippingMethod: params.shippingMethod.slice(0, 80),
    totalUsd: cleanTotalUsd,
    items: [
      {
        id: `manual-${orderId}`,
        kind: params.itemKind,
        title: cleanTitle,
        qty: cleanQty,
        usd: cleanTotalUsd,
      },
    ],
    status: params.issueAsReceipt ? 'Cleared' : 'Confirmed',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const etaDate = new Date(Date.now() + 28 * 86400000).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const shipmentPayload = {
    trackingCode: orderId,
    ownerId: user.uid,
    summaryLabel: cleanTitle.slice(0, 160),
    portOfLoading: 'Yokohama Daikoku Pier, Japan',
    destinationPort: params.portName.slice(0, 80),
    shippingMethod: params.shippingMethod.slice(0, 80),
    vesselName: params.issueAsReceipt ? 'Vessel Allocation Scheduled' : 'Pending Ro-Ro Allocation',
    billOfLading: `BL-${orderId}`,
    status: (params.issueAsReceipt ? 'JEVIC & Deregistration' : 'Order Confirmed') as ShipmentStatus,
    milestoneStep: params.issueAsReceipt ? 2 : 1,
    etaDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const invoiceHash = await computeDocumentVerificationHash({
    docNumber: invoiceDocNumber,
    orderNumber: orderId,
    docType: 'Proforma Invoice',
    totalUsd: cleanTotalUsd,
    portName: params.portName,
    issuedAt,
  });

  const invoiceDocPayload: VerifiableDocumentRecord & {createdAt: unknown; updatedAt: unknown} = {
    docNumber: invoiceDocNumber,
    docType: 'Proforma Invoice',
    orderNumber: orderId,
    ownerId: user.uid,
    consigneeInitials: maskConsigneeName(orderPayload.consigneeName).slice(0, 32),
    portName: orderPayload.portName,
    shippingMethod: orderPayload.shippingMethod,
    itemCount: cleanQty,
    itemSummary: cleanTitle.slice(0, 160),
    totalUsd: cleanTotalUsd,
    currency: params.currency,
    verificationHash: invoiceHash,
    status: params.issueAsReceipt ? 'Paid & Settled' : 'Issued',
    ...(params.issueAsReceipt
      ? {paymentMethod: cleanPaymentMethod, paymentRef: cleanPaymentRef}
      : {}),
    issuedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  let receiptDocPayload:
    | (VerifiableDocumentRecord & {createdAt: unknown; updatedAt: unknown})
    | undefined;

  if (params.issueAsReceipt) {
    const receiptHash = await computeDocumentVerificationHash({
      docNumber: receiptDocNumber,
      orderNumber: orderId,
      docType: 'Official Payment Receipt',
      totalUsd: cleanTotalUsd,
      portName: params.portName,
      issuedAt,
      paymentRef: cleanPaymentRef,
    });

    receiptDocPayload = {
      docNumber: receiptDocNumber,
      docType: 'Official Payment Receipt',
      orderNumber: orderId,
      ownerId: user.uid,
      consigneeInitials: maskConsigneeName(orderPayload.consigneeName).slice(0, 32),
      portName: orderPayload.portName,
      shippingMethod: orderPayload.shippingMethod,
      itemCount: cleanQty,
      itemSummary: cleanTitle.slice(0, 160),
      totalUsd: cleanTotalUsd,
      currency: params.currency,
      verificationHash: receiptHash,
      status: 'Paid & Settled',
      paymentMethod: cleanPaymentMethod,
      paymentRef: cleanPaymentRef,
      issuedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'exportOrders', orderId), orderPayload);
    batch.set(doc(db, 'shipments', orderId), shipmentPayload);
    batch.set(doc(db, 'verifiableDocuments', invoiceDocNumber), invoiceDocPayload);
    if (receiptDocPayload) {
      batch.set(doc(db, 'verifiableDocuments', receiptDocNumber), receiptDocPayload);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `exportOrders/${orderId}`);
  }

  return {
    order: orderPayload,
    shipment: {
      ...shipmentPayload,
      updatedLabel: params.issueAsReceipt
        ? 'Settled sale registered via Admin Console'
        : 'Proforma invoice registered via Admin Console',
    },
    invoiceDoc: invoiceDocPayload,
    receiptDoc: receiptDocPayload,
  };
}

export async function lookupShipmentByCode(rawCode: string): Promise<ShipmentRecord | null> {
  const cleaned = sanitizeId(rawCode.trim().toUpperCase());
  if (!cleaned || cleaned.length < 2) return null;

  const sampleMatch = SAMPLE_SHIPMENTS.find(
    (s) =>
      s.trackingCode.toUpperCase() === cleaned ||
      (s.billOfLading && s.billOfLading.toUpperCase() === cleaned)
  );

  try {
    const snap = await getDoc(doc(db, 'shipments', cleaned));
    if (snap.exists()) {
      return snap.data() as ShipmentRecord;
    }
  } catch (error) {
    if (sampleMatch) return sampleMatch;
    handleFirestoreError(error, OperationType.GET, `shipments/${cleaned}`);
  }

  return sampleMatch ?? null;
}

export async function lookupVerifiableDocument(
  rawDocNumber: string
): Promise<{record: VerifiableDocumentRecord; source: 'firestore' | 'sample'; digestValid: boolean} | null> {
  const cleaned = sanitizeId(rawDocNumber.trim().toUpperCase());
  if (!cleaned || cleaned.length < 4) return null;

  const candidates =
    cleaned.startsWith('INV-') || cleaned.startsWith('RCT-')
      ? [cleaned]
      : [cleaned, `RCT-${cleaned}`, `INV-${cleaned}`];

  let record: VerifiableDocumentRecord | null = null;
  let source: 'firestore' | 'sample' = 'sample';

  for (const candidate of candidates) {
    try {
      const snap = await getDoc(doc(db, 'verifiableDocuments', candidate));
      if (snap.exists()) {
        record = snap.data() as VerifiableDocumentRecord;
        source = 'firestore';
        break;
      }
    } catch (error) {
      const hasSampleFallback = SAMPLE_VERIFIABLE_DOCUMENTS.some((d) =>
        candidates.includes(d.docNumber.toUpperCase())
      );
      if (!hasSampleFallback && candidate === candidates[candidates.length - 1]) {
        handleFirestoreError(error, OperationType.GET, `verifiableDocuments/${candidate}`);
      }
    }
  }

  if (!record) {
    const sampleMatch = candidates
      .map((cand) =>
        SAMPLE_VERIFIABLE_DOCUMENTS.find((d) => d.docNumber.toUpperCase() === cand)
      )
      .find(Boolean);
    if (sampleMatch) {
      record = sampleMatch;
      source = 'sample';
    }
  }

  if (!record) return null;

  const expectedHash = await computeDocumentVerificationHash({
    docNumber: record.docNumber,
    orderNumber: record.orderNumber,
    docType: record.docType,
    totalUsd: record.totalUsd,
    portName: record.portName,
    issuedAt: record.issuedAt,
    paymentRef: record.docType === 'Official Payment Receipt' ? record.paymentRef : '',
  });

  return {
    record,
    source,
    digestValid: expectedHash === record.verificationHash,
  };
}

export function subscribeAuthorizedRequests(
  uid: string,
  isAdmin: boolean,
  onData: (list: PersistedSourcingRequest[]) => void
) {
  const colRef = collection(db, 'sourcingRequests');
  const q = isAdmin
    ? query(colRef, orderBy('createdAt', 'desc'))
    : query(colRef, where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list: PersistedSourcingRequest[] = [];
      snap.forEach((d) => list.push(d.data() as PersistedSourcingRequest));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sourcingRequests');
    }
  );
}

export function subscribeAuthorizedOrders(
  uid: string,
  isAdmin: boolean,
  onData: (list: PersistedExportOrder[]) => void
) {
  const colRef = collection(db, 'exportOrders');
  const q = isAdmin
    ? query(colRef, orderBy('createdAt', 'desc'))
    : query(colRef, where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list: PersistedExportOrder[] = [];
      snap.forEach((d) => list.push(d.data() as PersistedExportOrder));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'exportOrders');
    }
  );
}

export function subscribeAuthorizedShipments(
  uid: string,
  isAdmin: boolean,
  onData: (list: ShipmentRecord[]) => void
) {
  const colRef = collection(db, 'shipments');
  const q = isAdmin
    ? query(colRef, orderBy('createdAt', 'desc'))
    : query(colRef, where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list: ShipmentRecord[] = [];
      snap.forEach((d) => list.push(d.data() as ShipmentRecord));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'shipments');
    }
  );
}

export function subscribeAuthorizedVerifiableDocs(
  uid: string,
  isAdmin: boolean,
  onData: (list: VerifiableDocumentRecord[]) => void
) {
  const colRef = collection(db, 'verifiableDocuments');
  const q = isAdmin
    ? query(colRef, orderBy('createdAt', 'desc'))
    : query(colRef, where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list: VerifiableDocumentRecord[] = [];
      snap.forEach((d) => list.push(d.data() as VerifiableDocumentRecord));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'verifiableDocuments');
    }
  );
}

const STATUS_TO_STEP: Record<ShipmentStatus, number> = {
  'Order Confirmed': 1,
  'JEVIC & Deregistration': 2,
  'Loaded on Vessel': 3,
  'In Transit': 4,
  'Arrived at Destination Port': 5,
};

export async function adminUpdateShipmentStatus(
  trackingCode: string,
  status: ShipmentStatus,
  vesselName?: string
): Promise<void> {
  const id = sanitizeId(trackingCode);
  const path = `shipments/${id}`;
  try {
    await updateDoc(doc(db, 'shipments', id), {
      status,
      milestoneStep: STATUS_TO_STEP[status],
      ...(vesselName ? {vesselName: vesselName.slice(0, 80)} : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateShipmentDetails(params: {
  trackingCode: string;
  status: ShipmentStatus;
  vesselName?: string;
  billOfLading?: string;
  etaDate?: string;
}): Promise<void> {
  const id = sanitizeId(params.trackingCode);
  const path = `shipments/${id}`;
  try {
    const patch: Record<string, unknown> = {
      status: params.status,
      milestoneStep: STATUS_TO_STEP[params.status],
      updatedAt: serverTimestamp(),
    };
    if (typeof params.vesselName === 'string' && params.vesselName.trim()) {
      patch.vesselName = params.vesselName.trim().slice(0, 80);
    }
    if (typeof params.billOfLading === 'string' && params.billOfLading.trim()) {
      patch.billOfLading = params.billOfLading.trim().toUpperCase().slice(0, 64);
    }
    if (typeof params.etaDate === 'string' && params.etaDate.trim().length >= 2) {
      patch.etaDate = params.etaDate.trim().slice(0, 40);
    }
    await updateDoc(doc(db, 'shipments', id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function voidVerifiableDocumentInFirestore(docNumber: string): Promise<void> {
  const id = sanitizeId(docNumber);
  try {
    await updateDoc(doc(db, 'verifiableDocuments', id), {
      status: 'Voided',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `verifiableDocuments/${id}`);
  }
}

export interface FirestoreAdminRecord {
  uid: string;
  email: string;
}

export function subscribeAdmins(
  onData: (admins: FirestoreAdminRecord[]) => void,
  onPermissionError?: (err: Error) => void
) {
  const q = query(collection(db, 'admins'));
  return onSnapshot(
    q,
    (snap) => {
      const list: FirestoreAdminRecord[] = [];
      snap.forEach((d) => {
        const data = d.data() as {uid?: string; email?: string};
        if (data?.uid && data?.email) {
          list.push({uid: data.uid, email: data.email});
        }
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'admins');
      } catch (e) {
        if (onPermissionError && e instanceof Error) onPermissionError(e);
      }
    }
  );
}

export async function addAdminToFirestore(uid: string, email: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const cleanEmail = email.trim().toLowerCase().slice(0, 180);
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${cleanUid}`);
  }
}

export async function removeAdminFromFirestore(uid: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${cleanUid}`);
  }
}

export async function adminUpdateRequestStatus(
  referenceId: string,
  status: PersistedSourcingRequest['status']
): Promise<void> {
  const id = sanitizeId(referenceId);
  try {
    await updateDoc(doc(db, 'sourcingRequests', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sourcingRequests/${id}`);
  }
}
