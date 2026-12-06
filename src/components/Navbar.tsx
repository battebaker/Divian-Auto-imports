import React, {useState} from 'react';
import {Menu, ShoppingBag, X} from 'lucide-react';
import {AppPage} from '../types/catalog';

interface NavbarProps {
  bagCount: number;
  activePage: AppPage;
  onOpenBag: () => void;
  onNavigate: (page: AppPage) => void;
}

const NAV_ITEMS: {page: AppPage; label: string}[] = [
  {page: 'home', label: 'Home'},
  {page: 'cars', label: 'Cars'},
  {page: 'spare-parts', label: 'Spare Parts'},
  {page: 'request', label: 'Request'},
  {page: 'logistics', label: 'Track & Ports'},
];

export const Navbar: React.FC<NavbarProps> = ({
  bagCount,
  activePage,
  onOpenBag,
  onNavigate,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (page: AppPage) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  const navLinkClass = (isActive: boolean) =>
    `relative inline-flex h-10 items-center px-3 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C83228] ${
      isActive
        ? 'text-white font-semibold after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-[#C83228]'
        : 'text-zinc-300 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0B0E] text-white">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Prominent Divian Auto Imports Brand Logo */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          aria-label="Divian Auto Imports Home"
          className="flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C83228]"
        >
          <div className="h-[60px] w-[160px] sm:h-[64px] sm:w-[180px] overflow-hidden rounded bg-white px-2 py-0.5 flex items-center justify-center">
            <img
              src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
              alt="Divian Auto Imports"
              className="h-full w-full object-cover object-center"
            />
          </div>
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-2"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.page}
              type="button"
              aria-current={activePage === item.page ? 'page' : undefined}
              onClick={() => handleNavClick(item.page)}
              className={navLinkClass(activePage === item.page)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Export Bag Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenBag}
            className="inline-flex h-10 items-center gap-2 rounded bg-[#C83228] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE2920] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ShoppingBag className="h-4 w-4 text-white" aria-hidden="true" />
            <span>Export Bag</span>
            <span className="font-mono text-xs tabular-nums text-white/90">({bagCount})</span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded border border-white/15 bg-white/5 text-white hover:bg-white/10 lg:hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C83228]"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-white/10 bg-[#0F1116] px-4 py-3 lg:hidden">
          <nav className="flex flex-col gap-1 text-sm font-medium text-white">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNavClick(item.page)}
                className={`flex h-11 items-center justify-between px-3 text-left rounded ${
                  activePage === item.page
                    ? 'bg-[#C83228] text-white'
                    : 'text-zinc-200 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
};
