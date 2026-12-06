import React, {useEffect, useMemo, useState} from 'react';
import {onAuthStateChanged, User} from 'firebase/auth';
import {doc, getDoc} from 'firebase/firestore';
import {Check} from 'lucide-react';
import {AdminBackendPage} from './components/AdminBackendPage';
import {InventoryManagerModal} from './components/InventoryManagerModal';
import {OfflineIndicator} from './components/OfflineIndicator';
import {SparePartManagerModal} from './components/SparePartManagerModal';
import {SPARE_PARTS_INVENTORY, VEHICLE_INVENTORY} from './data/inventory';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  signInWithGooglePopup,
  signOutFirebase,
} from './firebase';
import {
  CurrencyCode,
  ShipmentRecord,
  SparePartItem,
  VehicleItem,
  VerifiableDocumentRecord,
} from './types/catalog';
import {fetchPublicCompanySettings, postAdminAuditEvent} from './utils/adminApi';
import {
  FirestoreAdminRecord,
  PersistedExportOrder,
  PersistedSourcingRequest,
  saveSparePartToFirestore,
  saveVehicleToFirestore,
  subscribeAdmins,
  subscribeAuthorizedOrders,
  subscribeAuthorizedRequests,
  subscribeAuthorizedShipments,
  subscribeAuthorizedVerifiableDocs,
  subscribeSpareParts,
  subscribeVehicles,
} from './utils/firestoreService';

export default function AdminSiteApp() {
  const [cloudVehicles, setCloudVehicles] = useState<VehicleItem[]>([]);
  const [cloudParts, setCloudParts] = useState<SparePartItem[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [persistedRequests, setPersistedRequests] = useState<PersistedSourcingRequest[]>([]);
  const [persistedOrders, setPersistedOrders] = useState<PersistedExportOrder[]>([]);
  const [persistedShipments, setPersistedShipments] = useState<ShipmentRecord[]>([]);
  const [persistedVerifiableDocs, setPersistedVerifiableDocs] = useState<
    VerifiableDocumentRecord[]
  >([]);
  const [firestoreAdmins, setFirestoreAdmins] = useState<FirestoreAdminRecord[]>([]);

  const [currency] = useState<CurrencyCode>('USD');
  const [inventoryModalOpen, setInventoryModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleItem | null>(null);
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<SparePartItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [adminDarkTheme, setAdminDarkTheme] = useState(false);

  useEffect(() => {
    const syncTheme = async () => {
      const settings = await fetchPublicCompanySettings(true);
      if (settings?.storefront) {
        const nextDark = Boolean(settings.storefront.adminDarkTheme);
        setAdminDarkTheme(nextDark);
        document.documentElement.classList.toggle('dark', nextDark);
      }
    };
    void syncTheme();
    const timer = window.setInterval(() => void syncTheme(), 10000);
    const onFocus = () => void syncTheme();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', adminDarkTheme);
  }, [adminDarkTheme]);

  const cloudVehicleIds = useMemo(() => new Set(cloudVehicles.map((v) => v.id)), [cloudVehicles]);
  const cloudPartIds = useMemo(() => new Set(cloudParts.map((p) => p.id)), [cloudParts]);

  const vehicles = useMemo(() => {
    const merged = [...cloudVehicles, ...VEHICLE_INVENTORY];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [cloudVehicles]);

  const spareParts = useMemo(() => {
    const merged = [...cloudParts, ...SPARE_PARTS_INVENTORY];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [cloudParts]);

  useEffect(() => {
    const unsubVeh = subscribeVehicles(
      (list) => setCloudVehicles(list),
      () => {}
    );
    const unsubParts = subscribeSpareParts(
      (list) => setCloudParts(list),
      () => {}
    );
    return () => {
      unsubVeh();
      unsubParts();
    };
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser || !nextUser.emailVerified) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      if (nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }
      try {
        const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdmin(adminDoc.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!user || !user.emailVerified || !isAdmin) {
      setPersistedRequests([]);
      setPersistedOrders([]);
      setPersistedShipments([]);
      setPersistedVerifiableDocs([]);
      setFirestoreAdmins([]);
      return;
    }

    const unsubReq = subscribeAuthorizedRequests(user.uid, true, setPersistedRequests);
    const unsubOrd = subscribeAuthorizedOrders(user.uid, true, setPersistedOrders);
    const unsubShip = subscribeAuthorizedShipments(user.uid, true, setPersistedShipments);
    const unsubDocs = subscribeAuthorizedVerifiableDocs(
      user.uid,
      true,
      setPersistedVerifiableDocs
    );
    const unsubAdmins = subscribeAdmins(setFirestoreAdmins, () => {});

    return () => {
      unsubReq();
      unsubOrd();
      unsubShip();
      unsubDocs();
      unsubAdmins();
    };
  }, [user, isAdmin]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3400);
  };

  const handleSignIn = async () => {
    const cred = await signInWithGooglePopup();
    showToast(`Signed in as ${cred.user.displayName || cred.user.email}`);
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    showToast('Signed out of Divian Admin Console');
  };

  const handleSaveVehicle = async (vehicle: VehicleItem) => {
    if (!isAdmin) return;
    const isEdit = Boolean(editingVehicle);
    await saveVehicleToFirestore(vehicle);
    await postAdminAuditEvent({
      action: isEdit ? 'VEHICLE_UPDATED' : 'VEHICLE_CREATED',
      entityType: 'vehicle',
      targetId: vehicle.id,
      summary: `${isEdit ? 'Updated' : 'Published'} ${vehicle.year} ${vehicle.make} ${vehicle.model} ($${vehicle.fobUsd.toLocaleString()})`,
    });
    setEditingVehicle(null);
    showToast(
      `${vehicle.year} ${vehicle.make} ${vehicle.model} ${isEdit ? 'updated' : 'published'} live to User Storefront`
    );
  };

  const handleSavePart = async (part: SparePartItem) => {
    if (!isAdmin) return;
    const isEdit = Boolean(editingPart);
    await saveSparePartToFirestore(part);
    await postAdminAuditEvent({
      action: isEdit ? 'PART_UPDATED' : 'PART_CREATED',
      entityType: 'part',
      targetId: part.id,
      summary: `${isEdit ? 'Updated' : 'Published'} ${part.brand} ${part.name} (${part.stockQty} pcs)`,
    });
    setEditingPart(null);
    showToast(
      `${part.brand} ${part.name} ${isEdit ? 'updated' : 'published'} live to User Storefront`
    );
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex items-center justify-center text-sm font-mono text-slate-300">
        Loading Divian Admin Console...
      </div>
    );
  }

  return (
    <>
      <AdminBackendPage
        user={user}
        isAdmin={isAdmin}
        currency={currency}
        vehicles={vehicles}
        cloudVehicleIds={cloudVehicleIds}
        parts={spareParts}
        cloudPartIds={cloudPartIds}
        orders={persistedOrders}
        shipments={persistedShipments}
        requests={persistedRequests}
        verifiableDocs={persistedVerifiableDocs}
        firestoreAdmins={firestoreAdmins}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenAddVehicle={() => {
          setEditingVehicle(null);
          setInventoryModalOpen(true);
        }}
        onEditVehicle={(veh) => {
          setEditingVehicle(veh);
          setInventoryModalOpen(true);
        }}
        onOpenAddPart={() => {
          setEditingPart(null);
          setPartModalOpen(true);
        }}
        onEditPart={(part) => {
          setEditingPart(part);
          setPartModalOpen(true);
        }}
        onShowToast={showToast}
        adminDarkTheme={adminDarkTheme}
        onAdminDarkThemeChange={setAdminDarkTheme}
      />

      <InventoryManagerModal
        isOpen={inventoryModalOpen}
        isAdmin={isAdmin}
        editingVehicle={editingVehicle}
        onClose={() => {
          setInventoryModalOpen(false);
          setEditingVehicle(null);
        }}
        onAddVehicleToCatalog={(v) => void handleSaveVehicle(v)}
      />

      <SparePartManagerModal
        isOpen={partModalOpen}
        isAdmin={isAdmin}
        editingPart={editingPart}
        onClose={() => {
          setPartModalOpen(false);
          setEditingPart(null);
        }}
        onAddPartToCatalog={(p) => void handleSavePart(p)}
        onRequestSignIn={() => {
          setPartModalOpen(false);
          void handleSignIn();
        }}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-md border border-slate-700 bg-[#0F172A] px-4 py-3 text-sm text-white shadow-xl"
        >
          <Check className="h-4 w-4 text-[#C83228] shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
      <OfflineIndicator />
    </>
  );
}
