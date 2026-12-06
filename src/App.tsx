import React, {useEffect, useMemo, useRef, useState} from 'react';
import {onAuthStateChanged, User} from 'firebase/auth';
import {ArrowUp, Check, Mail, MessageCircle} from 'lucide-react';
import {CarsPage} from './components/CarsPage';
import {ExportBagDrawer} from './components/ExportBagDrawer';
import {HomeCarSearchPayload, HomePage} from './components/HomePage';
import {ItemDetailModal} from './components/ItemDetailModal';
import {LogisticsPage} from './components/LogisticsPage';
import {Navbar} from './components/Navbar';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {RequestPage} from './components/RequestPage';
import {SparePartsPage} from './components/SparePartsPage';
import {SPARE_PARTS_INVENTORY, VEHICLE_INVENTORY} from './data/inventory';
import {auth, signInWithGooglePopup} from './firebase';
import {
  AppPage,
  CartEntry,
  CatalogItem,
  CurrencyCode,
  SparePartItem,
  VehicleItem,
} from './types/catalog';
import {
  DEFAULT_STOREFRONT_CONTROLS,
  fetchPublicCompanySettings,
  StorefrontControls,
} from './utils/adminApi';
import {subscribeSpareParts, subscribeVehicles} from './utils/firestoreService';
import {
  buildGmailInquiryUrl,
  buildWhatsAppInquiryUrl,
  EXPORT_DESK_EMAIL,
  EXPORT_DESK_WHATSAPP_NUMBER,
} from './utils/proformaExport';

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
  const [cloudParts, setCloudParts] = useState<SparePartItem[]>([]);
  const [storefront, setStorefront] = useState<StorefrontControls>(DEFAULT_STOREFRONT_CONTROLS);
  const [whatsappNumber, setWhatsappNumber] = useState(EXPORT_DESK_WHATSAPP_NUMBER);
  const [contactEmail, setContactEmail] = useState(EXPORT_DESK_EMAIL);
  const [yardAddress, setYardAddress] = useState(
    'Daikoku Pier Yard, Tsurumi-ku, Yokohama 230-0054, Japan'
  );

  const [activePage, setActivePage] = useState<AppPage>(initialHash.page);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const currencyInitializedRef = useRef(false);
  const [selectedPortId, setSelectedPortId] = useState<string>('mombasa');
  const [trackingCodeFocus, setTrackingCodeFocus] = useState<string>(initialHash.trackCode);
  const [verifyDocFocus, setVerifyDocFocus] = useState<string>(initialHash.verifyDocCode);
  const [carSearchTransfer, setCarSearchTransfer] = useState<
    (HomeCarSearchPayload & {nonce: number}) | null
  >(null);
  const [partSearchTransfer, setPartSearchTransfer] = useState<
    {query: string; nonce: number} | null
  >(null);

  const [user, setUser] = useState<User | null>(null);
  const [activeItem, setActiveItem] = useState<CatalogItem | null>(null);
  const [modalList, setModalList] = useState<CatalogItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [bagEntries, setBagEntries] = useState<CartEntry[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Sync live Storefront Controls & WhatsApp/Gmail Contact Details from Express Backend
  useEffect(() => {
    const syncStorefront = async () => {
      const settings = await fetchPublicCompanySettings(true);
      if (!settings) return;
      setWhatsappNumber(settings.whatsappNumber || EXPORT_DESK_WHATSAPP_NUMBER);
      setContactEmail(settings.contactEmail || EXPORT_DESK_EMAIL);
      if (settings.yardAddress) setYardAddress(settings.yardAddress);

      const nextStorefront = {
        ...DEFAULT_STOREFRONT_CONTROLS,
        ...(settings.storefront || {}),
      };
      setStorefront(nextStorefront);
      if (!currencyInitializedRef.current && nextStorefront.defaultCurrency) {
        setCurrency(nextStorefront.defaultCurrency);
        currencyInitializedRef.current = true;
      }
    };

    void syncStorefront();
    const interval = window.setInterval(() => void syncStorefront(), 15000);
    const onFocus = () => void syncStorefront();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const vehicles = useMemo(() => {
    const hiddenSet = new Set(storefront.hiddenVehicleIds || []);
    const depositRatio = Math.min(1, Math.max(0.05, (storefront.depositPercent || 5) / 100));
    const merged = [...cloudVehicles, ...VEHICLE_INVENTORY];
    const seen = new Set<string>();
    return merged
      .filter((item) => {
        if (seen.has(item.id) || hiddenSet.has(item.id)) return false;
        seen.add(item.id);
        return true;
      })
      .map((item) => ({
        ...item,
        depositUsd: Math.max(500, Math.round(item.fobUsd * depositRatio)),
      }));
  }, [cloudVehicles, storefront.hiddenVehicleIds, storefront.depositPercent]);

  const spareParts = useMemo(() => {
    const hiddenSet = new Set(storefront.hiddenPartIds || []);
    const merged = [...cloudParts, ...SPARE_PARTS_INVENTORY];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.id) || hiddenSet.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [cloudParts, storefront.hiddenPartIds]);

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
    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    return () => unsubAuth();
  }, []);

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

  const handleHomeCarSearch = (filters: HomeCarSearchPayload) => {
    setCarSearchTransfer({...filters, nonce: Date.now()});
    navigateToPage('cars');
  };

  const handleHomePartSearch = (query: string) => {
    setPartSearchTransfer({query, nonce: Date.now()});
    navigateToPage('spare-parts');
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

  const announcementClass =
    storefront.announcementTone === 'crimson'
      ? 'bg-[#C83228] text-white'
      : storefront.announcementTone === 'emerald'
        ? 'bg-emerald-800 text-white'
        : 'bg-[#141619] text-white';

  const whatsappDirectUrl = buildWhatsAppInquiryUrl(
    'Hello Divian Auto Imports Yokohama Desk, I would like export details.',
    whatsappNumber
  );
  const gmailDirectUrl = buildGmailInquiryUrl(
    'Export Inquiry — Divian Auto Imports Japan',
    'Hello Divian Auto Imports Desk,\n\nI would like to inquire about vehicle / OEM spare parts pricing and CIF shipping.',
    contactEmail
  );

  // Storefront Maintenance Pause Controlled by Admin Site (Zero Admin Links on Customer Side)
  if (storefront.maintenanceMode) {
    return (
      <div className="min-h-screen flex flex-col justify-center bg-[#F7F7F5] text-[#141619] px-4 py-12">
        <div className="mx-auto max-w-xl rounded-lg border border-[#E4E4E0] bg-white p-8 text-center space-y-5">
          <div className="mx-auto h-20 w-48 overflow-hidden">
            <img
              src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
              alt="Divian Auto Imports"
              className="h-full w-full object-cover object-center mix-blend-multiply"
            />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#141619]">
            Scheduled Port Inventory Update
          </h1>
          <p className="text-sm leading-relaxed text-[#5A606A]">
            {storefront.maintenanceMessage}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-emerald-700 px-5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>WhatsApp (+{whatsappNumber})</span>
            </a>
            <a
              href={gmailDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-[#141619] px-5 text-xs font-semibold text-white hover:bg-[#C83228]"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>Gmail ({contactEmail})</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#141619]">
      <Navbar
        bagCount={bagCount}
        activePage={activePage}
        onOpenBag={() => setBagOpen(true)}
        onNavigate={navigateToPage}
      />

      {/* Admin-Controlled Storefront Announcement Strip */}
      {storefront.announcementEnabled && storefront.announcementText && (
        <div className={`${announcementClass} border-b border-black/10 px-4 py-2 text-center text-xs font-medium`}>
          <p className="mx-auto max-w-7xl">{storefront.announcementText}</p>
        </div>
      )}

      <main className="flex-1">
        {activePage === 'home' && (
          <HomePage
            vehicles={vehicles}
            parts={spareParts}
            currency={currency}
            storefront={storefront}
            whatsappNumber={whatsappNumber}
            contactEmail={contactEmail}
            onNavigatePage={navigateToPage}
            onSearchCars={handleHomeCarSearch}
            onSearchParts={handleHomePartSearch}
            onSelectVehicle={(vehicle, list) => openDetailModal(vehicle, list)}
          />
        )}

        {activePage === 'cars' && (
          storefront.carsEnabled ? (
            <CarsPage
              vehicles={vehicles}
              currency={currency}
              initialFilterPayload={carSearchTransfer}
              onChangeCurrency={setCurrency}
              onSelectVehicle={(vehicle, visibleVehicles) => openDetailModal(vehicle, visibleVehicles)}
              onHoldVehicle={(vehicle) => handleAddVehicle(vehicle, 'deposit')}
              onNavigatePage={navigateToPage}
            />
          ) : (
            <section className="mx-auto max-w-2xl px-4 py-20 text-center space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#141619]">
                Vehicle Catalog Temporarily Paused
              </h1>
              <p className="text-sm text-[#5A606A]">
                Vehicle reservations are currently paused while our Yokohama yard updates allocations.
              </p>
              <button
                type="button"
                onClick={() => navigateToPage('request')}
                className="inline-flex h-10 items-center rounded-md bg-[#C83228] px-5 text-xs font-semibold text-white cursor-pointer"
              >
                Submit Custom Vehicle Request
              </button>
            </section>
          )
        )}

        {activePage === 'spare-parts' && (
          storefront.partsEnabled ? (
            <SparePartsPage
              parts={spareParts}
              currency={currency}
              initialSearchPayload={partSearchTransfer}
              onChangeCurrency={setCurrency}
              onSelectPart={(part, visibleParts) => openDetailModal(part, visibleParts)}
              onAddPart={(part) => handleAddPart(part, 1)}
              onNavigatePage={navigateToPage}
            />
          ) : (
            <section className="mx-auto max-w-2xl px-4 py-20 text-center space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#141619]">
                Spare Parts Dispatch Temporarily Paused
              </h1>
              <p className="text-sm text-[#5A606A]">
                Our Osaka parts warehouse is conducting stock count. Please contact our desk or submit a sourcing inquiry.
              </p>
              <button
                type="button"
                onClick={() => navigateToPage('request')}
                className="inline-flex h-10 items-center rounded-md bg-[#141619] px-5 text-xs font-semibold text-white cursor-pointer"
              >
                Submit Parts Sourcing Request
              </button>
            </section>
          )
        )}

        {activePage === 'request' && (
          storefront.requestsEnabled ? (
            <RequestPage
              currency={currency}
              selectedPortId={selectedPortId}
              user={user}
              onRequestSignIn={handleSignIn}
              onChangeCurrency={setCurrency}
              onChangePortId={setSelectedPortId}
              onNavigatePage={navigateToPage}
            />
          ) : (
            <section className="mx-auto max-w-2xl px-4 py-20 text-center space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#141619]">
                Custom Auction Requests Temporarily Paused
              </h1>
              <p className="text-sm text-[#5A606A]">
                New custom auction bidding requests are closed between Japanese auction sessions. Browse ready port stock instead.
              </p>
              <button
                type="button"
                onClick={() => navigateToPage('cars')}
                className="inline-flex h-10 items-center rounded-md bg-[#141619] px-5 text-xs font-semibold text-white cursor-pointer"
              >
                Browse Ready Stock
              </button>
            </section>
          )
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

      {/* Clean Customer Storefront Footer (Zero Admin Links) */}
      <footer className="border-t border-[#E4E4E0] bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="h-24 w-56 overflow-hidden">
                <img
                  src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
                  alt="Divian Auto Imports"
                  className="h-full w-full object-cover object-center mix-blend-multiply"
                />
              </div>
              <p className="mt-3 max-w-md text-sm text-[#5A606A]">
                {storefront.footerTagline ||
                  'Licensed Japanese Used Vehicle & Genuine Parts Exporter.'}{' '}
                <span className="block mt-1 font-mono text-xs text-[#5A606A]">{yardAddress}</span>
              </p>

              {/* Direct Customer Support: WhatsApp + Gmail configured by Admin */}
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <a
                  href={whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>WhatsApp +{whatsappNumber}</span>
                </a>
                <a
                  href={gmailDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3.5 text-xs font-semibold text-[#141619] hover:border-[#C83228] hover:text-[#C83228] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
                  <span>{contactEmail}</span>
                </a>
                <button
                  type="button"
                  onClick={() => navigateToVerifyDoc('INV-DAI-2026-1042')}
                  className="inline-flex h-9 items-center rounded-md border border-[#141619] bg-white px-3.5 text-xs font-semibold text-[#141619] hover:bg-[#141619] hover:text-white transition-colors cursor-pointer"
                >
                  Verify Invoice / Receipt QR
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
            <span className="font-mono">JUMVEA Member Export Desk · Yokohama / Kobe</span>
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

      {/* Floating WhatsApp & Gmail Quick Contact Dock (Admin-Controlled Accounts) */}
      {storefront.showContactDock && !toastMessage && (
        <div
          aria-label="Direct Export Desk Contact"
          className="fixed bottom-5 right-5 z-30 flex items-center gap-2"
        >
          <a
            href={gmailDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Email ${contactEmail} on Gmail`}
            title={`Gmail: ${contactEmail}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#E4E4E0] bg-white px-4 text-xs font-semibold text-[#141619] shadow-lg hover:border-[#C83228] hover:text-[#C83228] transition-colors whitespace-nowrap"
          >
            <Mail className="h-4 w-4 text-[#C83228]" aria-hidden="true" />
            <span className="hidden sm:inline">Gmail Desk</span>
          </a>
          <a
            href={whatsappDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Chat on WhatsApp +${whatsappNumber}`}
            title={`WhatsApp: +${whatsappNumber}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white shadow-lg hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>
        </div>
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
