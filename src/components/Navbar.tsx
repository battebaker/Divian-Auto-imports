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
    `transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer underline-offset-8 decoration-[#C83228] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C83228] ${
      isActive ? 'text-[#141619] underline font-semibold' : 'text-[#5A606A] hover:text-[#141619] hover:underline'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E4E0] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Prominent Divian Auto Imports brand logo */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          aria-label="Divian Auto Imports Home"
          className="flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C83228]"
        >
          <div className="h-[72px] w-[166px] sm:h-[76px] sm:w-[192px] overflow-hidden flex items-center justify-center">
            <img
              src="/assets/aistudio/1796317162101_b3fb16cf.jpg"
              alt="Divian Auto Imports"
              className="h-full w-full object-cover object-center mix-blend-multiply"
            />
          </div>
        </button>

        {/* Zone 2: 5 concise single-line page navigation links */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7 text-sm font-medium">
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

        {/* Zone 3: Single primary Export Bag action + mobile drawer trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenBag}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-[#141619] px-4 py-2 text-sm font-medium text-white hover:bg-[#C83228] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C83228]"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>Export Bag</span>
            <span className="font-mono text-xs tabular-nums text-zinc-300">({bagCount})</span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] bg-white text-[#141619] lg:hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C83228]"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile nav drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#E4E4E0] bg-white px-4 py-3 lg:hidden">
          <nav className="flex flex-col gap-1 text-sm font-medium text-[#141619]">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNavClick(item.page)}
                className={`flex h-11 items-center justify-between px-3 text-left rounded ${
                  activePage === item.page
                    ? 'bg-[#141619] text-white'
                    : 'hover:bg-[#F7F7F5] text-[#141619]'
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
