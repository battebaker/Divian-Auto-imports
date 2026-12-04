import React from 'react';
import {User} from 'firebase/auth';
import {ArrowRight, ShieldCheck} from 'lucide-react';
import {AppPage, CurrencyCode} from '../types/catalog';
import {CurrencySelector} from './CurrencySelector';
import {SourcingWorkbench} from './SourcingWorkbench';

interface RequestPageProps {
  currency: CurrencyCode;
  selectedPortId: string;
  user: User | null;
  onRequestSignIn: () => Promise<void>;
  onOpenAccountDesk: () => void;
  onChangeCurrency: (code: CurrencyCode) => void;
  onChangePortId: (portId: string) => void;
  onNavigatePage: (page: AppPage) => void;
}

export const RequestPage: React.FC<RequestPageProps> = ({
  currency,
  selectedPortId,
  user,
  onRequestSignIn,
  onOpenAccountDesk,
  onChangeCurrency,
  onChangePortId,
  onNavigatePage,
}) => {
  return (
    <div className="bg-white">
      {/* Dedicated Request Page Header Bar */}
      <div className="border-b border-[#E4E4E0] bg-[#F7F7F5]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#C83228]">
              Bespoke Auction &amp; Parts Desk
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
              Submit a Sourcing Request &amp; Estimate CIF
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CurrencySelector currency={currency} onChangeCurrency={onChangeCurrency} />

            <button
              type="button"
              onClick={onOpenAccountDesk}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
              <span>{user ? 'Portal' : 'Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigatePage('cars')}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3.5 text-xs font-medium text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Ready Cars</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('spare-parts')}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3.5 text-xs font-medium text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Ready Spare Parts</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Sourcing Request Form + Live CIF Calculator */}
      <SourcingWorkbench
        currency={currency}
        selectedPortId={selectedPortId}
        user={user}
        onRequestSignIn={onRequestSignIn}
        onChangePortId={onChangePortId}
      />

      {/* How Custom Bidding Works */}
      <section className="border-t border-[#E4E4E0] bg-[#F7F7F5] py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="border-t border-[#141619] pt-4">
              <p className="font-mono text-xs text-[#5A606A]">01. Brief &amp; Deposit</p>
              <h2 className="mt-1 font-display text-base font-semibold text-[#141619]">
                Target Grade &amp; Bid Ceiling
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                Specify your target chassis, OEM part number, or half-cut configuration with your maximum FOB
                ceiling before auction day.
              </p>
            </div>
            <div className="border-t border-[#141619] pt-4">
              <p className="font-mono text-xs text-[#5A606A]">02. Floor Inspection</p>
              <h2 className="mt-1 font-display text-base font-semibold text-[#141619]">
                Live Sheet Translation &amp; Photos
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                Our Yokohama and Osaka inspectors send English sheet translations plus 20+ close-up photos for your
                approval prior to bidding.
              </p>
            </div>
            <div className="border-t border-[#141619] pt-4">
              <p className="font-mono text-xs text-[#5A606A]">03. Export Dispatch</p>
              <h2 className="mt-1 font-display text-base font-semibold text-[#141619]">
                JEVIC Clearance &amp; Vessel Booking
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5A606A]">
                Winning lots move straight to Daikoku Pier or Kobe Rokko Island for radiation testing, export
                deregistration, and Ro-Ro or container sailing.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
