import React, {useEffect, useMemo, useState} from 'react';
import {onAuthStateChanged, User} from 'firebase/auth';
import {doc, getDoc} from 'firebase/firestore';
import {ArrowUp, Check, ShieldCheck} from 'lucide-react';
import {AdminDeskModal} from './components/AdminDeskModal';
import {CarsPage} from './components/CarsPage';
import {ExportBagDrawer} from './components/ExportBagDrawer';
import {HomePage} from './components/HomePage';
import {InventoryManagerModal} from './components/InventoryManagerModal';
import {ItemDetailModal} from './components/ItemDetailModal';
import {LogisticsPage} from './components/LogisticsPage';
import {Navbar} from './components/Navbar';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {RequestPage} from './components/RequestPage';
import {SparePartManagerModal} from './components/SparePartManagerModal';
import {SparePartsPage} from './components/SparePartsPage';
import {SPARE_PARTS_INVENTORY, VEHICLE_INVENTORY} from './data/inventory';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  signInWithGooglePopup,
  signOutFirebase,
} from './firebase';
import {
  AppPage,
  CartEntry,
  CatalogItem,
  CurrencyCode,
  ShipmentRecord,
  SparePartItem,
  VehicleItem,
  VerifiableDocumentRecord,
} from './types/catalog';
import {
  PersistedExportOrder,
  PersistedSourcingRequest,
  saveSparePartToFirestore,
  saveVehicleToFirestore,
  subscribeAuthorizedOrders,
  subscribeAuthorizedRequests,
  subscribeAuthorizedShipments,
  subscribeAuthorizedVerifiableDocs,
  subscribeSpareParts,
  subscribeVehicles,
} from './utils/firestoreService';

const PAGE_TO_HASH: Record<AppPage, string> = {
  home: '#/',
  cars: '#/cars',
  'spare-parts': '#/spare-parts',
  request: '#/request',
  logistics: '#/logistics',
};

function parseHashState(hash: string): {
  page: AppPage;
  trackCode: string;
  verifyDocCode: string;
} {
  const raw = hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const cleaned = pathPart.toLowerCase();
  const params = new URLSearchParams(queryPart);

  let page: AppPage = 'home';
  if (cleaned === 'cars') page = 'cars';
  else if (cleaned === 'spare-parts' || cleaned === 'parts') page = 'spare-parts';
  else if (cleaned === 'request' || cleaned === 'sourcing') page = 'request';
  else if (cleaned === 'logistics') page = 'logistics';

  return {
    page,
    trackCode: (params.get('track') || '').toUpperCase(),
    verifyDocCode: (params.get('verify') || '').toUpperCase(),
  };
}

export default function App() {
  const initialHash = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseHashState(window.location.hash)
        : {page: 'home' as AppPage, trackCode: '', verifyDocCode: ''},
    []
  );

  const [cloudVehicles, setCloudVehicles] = useState<VehicleItem[]>([]);
  const [localVehicles, setLocalVehicles] = useState<VehicleItem[]>([]);
  const [cloudParts, setCloudParts] = useState<SparePartItem[]>([]);
  const [localParts, setLocalParts] = useState<SparePartItem[]>([]);

  const [activePage, setActivePage] = useState<AppPage>(initialHash.page);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [selectedPortId, setSelectedPortId] = useState<string>('mombasa');
  const [trackingCodeFocus, setTrackingCodeFocus] = useState<string>(initialHash.trackCode);
  const [verifyDocFocus, setVerifyDocFocus] = useState<string>(initialHash.verifyDocCode);

  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [persistedRequests, setPersistedRequests] = useState<PersistedSourcingRequest[]>([]);
  const [persistedOrders, setPersistedOrders] = useState<PersistedExportOrder[]>([]);
  const [persistedShipments, setPersistedShipments] = useState<ShipmentRecord[]>([]);
  const [persistedVerifiableDocs, setPersistedVerifiableDocs] = useState<
    VerifiableDocumentRecord[]
  >([]);

  const [activeItem, setActiveItem] = useState<CatalogItem | null>(null);
  const [modalList, setModalList] = useState<CatalogItem[]>([]);
  const [inventoryModalOpen, setInventoryModalOpen] = useState(false);
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [deskModalOpen, setDeskModalOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [bagEntries, setBagEntries] = useState<CartEntry[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const vehicles = useMemo(() => {
    const merged = [...cloudVehicles, ...localVehicles, ...VEHICLE_INVENTORY];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [cloudVehicles, localVehicles]);

  const spareParts = useMemo(() => {
    const merged = [...cloudParts, ...localParts, ...SPARE_PARTS_INVENTORY];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [cloudParts, localParts]);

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
        return;
      }
      if (nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        setIsAdmin(true);
        return;
      }
      try {
        const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdmin(adminDoc.exists());
      } catch {
        setIsAdmin(false);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!user || !user.emailVerified) {
      setPersistedRequests([]);
      setPersistedOrders([]);
      setPersistedShipments([]);
      setPersistedVerifiableDocs([]);
      return;
    }

    const unsubReq = subscribeAuthorizedRequests(user.uid, isAdmin, setPersistedRequests);
    const unsubOrd = subscribeAuthorizedOrders(user.uid, isAdmin, setPersistedOrders);
    const unsubShip = subscribeAuthorizedShipments(user.uid, isAdmin, setPersistedShipments);
    const unsubDocs = subscribeAuthorizedVerifiableDocs(
      user.uid,
      isAdmin,
      setPersistedVerifiableDocs
    );

    return () => {
      unsubReq();
      unsubOrd();
      unsubShip();
      unsubDocs();
    };
  }, [user, isAdmin]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashState(window.location.hash);
      setActivePage(parsed.page);
      if (parsed.trackCode) setTrackingCodeFocus(parsed.trackCode);
      if (parsed.verifyDocCode) setVerifyDocFocus(parsed.verifyDocCode);
      window.scrollTo({top: 0});
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 560);
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navigateToPage = (page: AppPage) => {
    setActivePage(page);
    setActiveItem(null);
    const targetHash = PAGE_TO_HASH[page];
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const navigateToTrackCode = (code: string) => {
    setVerifyDocFocus('');
    setTrackingCodeFocus(code);
    setActivePage('logistics');
    setActiveItem(null);
    window.location.hash = `#/logistics?track=${encodeURIComponent(code)}`;
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const navigateToVerifyDoc = (docNumber: string) => {
    setTrackingCodeFocus('');
    setVerifyDocFocus(docNumber);
    setActivePage('logistics');
    setActiveItem(null);
    window.location.hash = `#/logistics?verify=${encodeURIComponent(docNumber)}`;
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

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
    showToast('Signed out of Divian Auto Imports');
  };

  const handleAddVehicleToCatalog = async (newVehicle: VehicleItem) => {
    if (isAdmin) {
      await saveVehicleToFirestore(newVehicle);
      navigateToPage('cars');
      showToast(`${newVehicle.year} ${newVehicle.make} ${newVehicle.model} saved to cloud inventory`);
    } else {
      setLocalVehicles((prev) => [newVehicle, ...prev]);
      navigateToPage('cars');
      showToast(
        `${newVehicle.year} ${newVehicle.make} ${newVehicle.model} added to session preview (Admin sign-in saves permanently)`
      );
    }
  };

  const handleAddPartToCatalog = async (newPart: SparePartItem) => {
    if (isAdmin) {
      await saveSparePartToFirestore(newPart);
      navigateToPage('spare-parts');
      showToast(`${newPart.brand} ${newPart.name} saved to cloud spare parts catalog`);
    } else {
      setLocalParts((prev) => [newPart, ...prev]);
      navigateToPage('spare-parts');
      showToast(
        `${newPart.name} added to session preview (Admin sign-in saves permanently)`
      );
    }
  };

  const handleAddVehicle = (vehicle: VehicleItem, paymentMode: 'deposit' | 'full') => {
    setBagEntries((prev) => {
      const existing = prev.find((e) => e.item.id === vehicle.id);
      if (existing) {
        return prev.map((e) =>
          e.item.id === vehicle.id && e.kind === 'vehicle'
            ? {...e, paymentMode}
            : e
        );
      }
      return [...prev, {kind: 'vehicle', item: vehicle, paymentMode}];
    });
    showToast(`${vehicle.year} ${vehicle.make} ${vehicle.model} added to Export Bag`);
  };

  const handleAddPart = (part: SparePartItem, quantity = 1) => {
    setBagEntries((prev) => {
      const existing = prev.find((e) => e.item.id === part.id);
      if (existing && existing.kind === 'part') {
        const nextQty = Math.min(part.stockQty, existing.quantity + quantity);
        return prev.map((e) =>
          e.item.id === part.id && e.kind === 'part' ? {...e, quantity: nextQty} : e
        );
      }
      return [...prev, {kind: 'part', item: part, quantity}];
    });
    showToast(`${part.name} added to Export Bag`);
  };

  const handleUpdatePartQty = (partId: string, delta: number) => {
    setBagEntries((prev) =>
      prev
        .map((e) => {
          if (e.kind === 'part' && e.item.id === partId) {
            const nextQty = e.quantity + delta;
            if (nextQty <= 0) return null;
            return {...e, quantity: Math.min(e.item.stockQty, nextQty)};
          }
          return e;
        })
        .filter((e): e is CartEntry => e !== null)
    );
  };

  const handleToggleVehicleMode = (vehicleId: string) => {
    setBagEntries((prev) =>
      prev.map((e) => {
        if (e.kind === 'vehicle' && e.item.id === vehicleId) {
          return {...e, paymentMode: e.paymentMode === 'deposit' ? 'full' : 'deposit'};
        }
        return e;
      })
    );
  };

  const handleRemoveEntry = (id: string) => {
    setBagEntries((prev) => prev.filter((e) => e.item.id !== id));
  };

  const bagCount = bagEntries.reduce(
    (count, e) => count + (e.kind === 'part' ? e.quantity : 1),
    0
  );

  const openDetailModal = (item: CatalogItem, siblingList: CatalogItem[]) => {
    setModalList(siblingList);
    setActiveItem(item);
  };

  const activeItemIndex = activeItem
    ? modalList.findIndex((entry) => entry.id === activeItem.id)
    : -1;

  const handleNavigateModalItem = (direction: 'prev' | 'next') => {
    if (modalList.length <= 1 || activeItemIndex === -1) return;
    const delta = direction === 'prev' ? -1 : 1;
    const nextIdx = (activeItemIndex + delta + modalList.length) % modalList.length;
    setActiveItem(modalList[nextIdx]);
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#141619]">
      <Navbar
        bagCount={bagCount}
        activePage={activePage}
        onOpenBag={() => setBagOpen(true)}
        onNavigate={navigateToPage}
      />

      <main className="flex-1">
        {activePage === 'home' && (
          <HomePage
            vehicles={vehicles}
            parts={spareParts}
            currency={currency}
            onNavigatePage={navigateToPage}
            onSelectVehicle={(vehicle, list) => openDetailModal(vehicle, list)}
          />
        )}

        {activePage === 'cars' && (
          <CarsPage
            vehicles={vehicles}
            currency={currency}
            onChangeCurrency={setCurrency}
            onSelectVehicle={(vehicle, visibleVehicles) => openDetailModal(vehicle, visibleVehicles)}
            onHoldVehicle={(vehicle) => handleAddVehicle(vehicle, 'deposit')}
            onOpenInventoryManager={() => setInventoryModalOpen(true)}
            onOpenAccountDesk={() => setDeskModalOpen(true)}
            onNavigatePage={navigateToPage}
          />
        )}

        {activePage === 'spare-parts' && (
          <SparePartsPage
            parts={spareParts}
            currency={currency}
            onChangeCurrency={setCurrency}
            onSelectPart={(part, visibleParts) => openDetailModal(part, visibleParts)}
            onAddPart={(part) => handleAddPart(part, 1)}
            onOpenPartManager={() => setPartModalOpen(true)}
            onOpenAccountDesk={() => setDeskModalOpen(true)}
            onNavigatePage={navigateToPage}
          />
        )}

        {activePage === 'request' && (
          <RequestPage
            currency={currency}
            selectedPortId={selectedPortId}
            user={user}
            onRequestSignIn={handleSignIn}
            onOpenAccountDesk={() => setDeskModalOpen(true)}
            onChangeCurrency={setCurrency}
            onChangePortId={setSelectedPortId}
            onNavigatePage={navigateToPage}
          />
        )}

        {activePage === 'logistics' && (
          <LogisticsPage
            currency={currency}
            selectedPortId={selectedPortId}
            initialTrackingCode={trackingCodeFocus}
            initialVerifyDocCode={verifyDocFocus}
            onChangeCurrency={setCurrency}
            onSelectPortForRequest={(portId) => {
              setSelectedPortId(portId);
              navigateToPage('request');
            }}
            onNavigatePage={navigateToPage}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[#E4E4E0] bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <img
                src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
                alt="Divian Auto Imports"
                className="h-14 w-auto object-contain mix-blend-multiply"
              />
              <p className="mt-3 max-w-sm text-sm text-[#5A606A]">
                Licensed Japanese Used Vehicle &amp; Genuine Parts Exporter · Daikoku Pier Yard, Tsurumi-ku,
                Yokohama 230-0054, Japan.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeskModalOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
                  <span>
                    {user
                      ? `${isAdmin ? 'Admin Console' : 'Buyer Portal'} (${user.email})`
                      : 'Buyer & Admin Account Portal'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateToVerifyDoc('INV-DAI-2026-1042')}
                  className="inline-flex h-9 items-center rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] cursor-pointer"
                >
                  Verify Invoice / Receipt
                </button>
                <PWAInstallButton variant="subtle" />
              </div>
            </div>
            <div>
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-[#141619] mb-3">
                Export Hubs
              </p>
              <ul className="space-y-1.5 text-sm text-[#5A606A]">
                <li>Yokohama Daikoku Yard</li>
                <li>Kobe Rokko Island Depot</li>
                <li>Osaka Genuine Parts Hub</li>
              </ul>
            </div>
            <div>
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-[#141619] mb-3">
                Site Pages
              </p>
              <ul className="space-y-1.5 text-sm text-[#5A606A]">
                <li>
                  <button
                    type="button"
                    onClick={() => navigateToPage('home')}
                    className="hover:text-[#141619] cursor-pointer"
                  >
                    Home Overview
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigateToPage('cars')}
                    className="hover:text-[#141619] cursor-pointer"
                  >
                    Cars Inventory
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigateToPage('spare-parts')}
                    className="hover:text-[#141619] cursor-pointer"
                  >
                    OEM Spare Parts
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigateToPage('request')}
                    className="hover:text-[#141619] cursor-pointer"
                  >
                    Custom Sourcing Request
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigateToPage('logistics')}
                    className="hover:text-[#141619] cursor-pointer"
                  >
                    Track, Verify &amp; Ports
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[#E4E4E0] pt-6 text-xs text-[#5A606A] sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} Divian Auto Imports. All rights reserved.</p>
            <p className="font-mono">JUMVEA Member Export Desk · Yokohama / Kobe</p>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <ItemDetailModal
        item={activeItem}
        currency={currency}
        selectedPortId={selectedPortId}
        onChangePortId={setSelectedPortId}
        onClose={() => setActiveItem(null)}
        onAddVehicle={handleAddVehicle}
        onAddPart={handleAddPart}
        onNavigateItem={modalList.length > 1 ? handleNavigateModalItem : undefined}
        positionLabel={
          activeItemIndex >= 0 ? `${activeItemIndex + 1} / ${modalList.length}` : undefined
        }
      />

      <InventoryManagerModal
        isOpen={inventoryModalOpen}
        onClose={() => setInventoryModalOpen(false)}
        onAddVehicleToCatalog={(v) => void handleAddVehicleToCatalog(v)}
      />

      <SparePartManagerModal
        isOpen={partModalOpen}
        isAdmin={isAdmin}
        onClose={() => setPartModalOpen(false)}
        onAddPartToCatalog={(p) => handleAddPartToCatalog(p)}
        onRequestSignIn={() => {
          setPartModalOpen(false);
          setDeskModalOpen(true);
        }}
      />

      <AdminDeskModal
        isOpen={deskModalOpen}
        user={user}
        isAdmin={isAdmin}
        currency={currency}
        requests={persistedRequests}
        orders={persistedOrders}
        shipments={persistedShipments}
        verifiableDocs={persistedVerifiableDocs}
        onClose={() => setDeskModalOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenAddVehicle={() => setInventoryModalOpen(true)}
        onOpenAddPart={() => setPartModalOpen(true)}
        onTrackCode={navigateToTrackCode}
        onVerifyDocument={navigateToVerifyDoc}
      />

      <ExportBagDrawer
        isOpen={bagOpen}
        onClose={() => setBagOpen(false)}
        entries={bagEntries}
        currency={currency}
        selectedPortId={selectedPortId}
        user={user}
        onRequestSignIn={handleSignIn}
        onChangePortId={setSelectedPortId}
        onUpdatePartQty={handleUpdatePartQty}
        onToggleVehicleMode={handleToggleVehicleMode}
        onRemoveEntry={handleRemoveEntry}
        onClearBag={() => setBagEntries([])}
        onOrderPersisted={(shipment) => {
          showToast(`Verifiable Proforma INV-${shipment.trackingCode} registered to ledger`);
        }}
        onTrackOrder={navigateToTrackCode}
        onVerifyDocument={navigateToVerifyDoc}
      />

      {/* Scroll-to-Top Shortcut */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
          aria-label="Scroll back to top"
          className="fixed bottom-5 left-5 z-30 inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white/95 px-3 text-xs font-semibold text-[#141619] shadow-md backdrop-blur-sm hover:border-[#141619] hover:bg-white transition-colors cursor-pointer"
        >
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Top</span>
        </button>
      )}

      {/* Non-intrusive Action Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-md border border-zinc-800 bg-[#141619] px-4 py-3 text-sm text-white shadow-lg"
        >
          <Check className="h-4 w-4 text-[#C83228] shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => {
              setToastMessage(null);
              setBagOpen(true);
            }}
            className="ml-2 font-medium text-white underline underline-offset-4 hover:text-zinc-300 whitespace-nowrap cursor-pointer"
          >
            View Bag
          </button>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
