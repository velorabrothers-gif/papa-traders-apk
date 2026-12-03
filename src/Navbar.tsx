import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { BrandMark } from './BrandMark';

export type AppView = 'storefront' | 'orders' | 'account' | 'admin';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  storeName: string;
  isAdmin: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onNavigate,
  cartCount,
  onOpenCart,
  storeName,
  isAdmin,
}) => {
  const linkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      active
        ? 'text-white border-violet-500'
        : 'text-zinc-400 border-transparent hover:text-zinc-100'
    }`;

  return (
    <header className="sticky top-0 z-40 h-14 md:h-16 bg-[#09090B]/90 backdrop-blur-md border-b border-white/10">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Title */}
        <button
          type="button"
          onClick={() => onNavigate('storefront')}
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-lg"
        >
          <BrandMark className="w-7 h-7 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-white">
            {storeName || 'PAPA TRADERS'}
          </span>
        </button>

        {/* Zone 2: 5 concise single-line text nav links (Desktop) */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary Navigation">
          <button
            type="button"
            onClick={() => onNavigate('storefront', 'catalog-section')}
            className={linkClass(activeView === 'storefront')}
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className={linkClass(activeView === 'orders')}
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => onNavigate('storefront', 'location-section')}
            className={linkClass(false)}
          >
            Support
          </button>
          <button
            type="button"
            onClick={() => onNavigate('account')}
            className={linkClass(activeView === 'account')}
          >
            Account
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={linkClass(activeView === 'admin')}
          >
            {isAdmin ? 'Admin Panel' : 'Owner Login'}
          </button>
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 active:scale-[0.98] text-white text-sm font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>Cart</span>
            <span className="font-mono tabular-nums text-xs bg-black/25 px-1.5 py-0.5 rounded-md">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
