import React from 'react';
import { ClipboardList, Home, LayoutGrid, ShieldCheck, User } from 'lucide-react';
import type { AppView } from './Navbar';

interface MobileBottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  isAdmin: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  onNavigate,
  isAdmin,
}) => {
  const itemClass = (active: boolean) =>
    `flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium tracking-tight transition-colors ${
      active ? 'text-violet-400' : 'text-zinc-400 hover:text-zinc-200'
    }`;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-t border-white/10 pb-safe"
    >
      <div className="grid grid-cols-4 h-[58px] items-center">
        <button
          type="button"
          onClick={() => onNavigate('storefront')}
          className={itemClass(activeView === 'storefront')}
        >
          <Home className="w-5 h-5 mb-0.5" />
          <span className="whitespace-nowrap">Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('storefront', 'catalog-section')}
          className={itemClass(false)}
        >
          <LayoutGrid className="w-5 h-5 mb-0.5" />
          <span className="whitespace-nowrap">Materials</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className={itemClass(activeView === 'orders')}
        >
          <ClipboardList className="w-5 h-5 mb-0.5" />
          <span className="whitespace-nowrap">Orders</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isAdmin ? 'admin' : 'account')}
          className={itemClass(activeView === 'account' || activeView === 'admin')}
        >
          {isAdmin ? (
            <ShieldCheck className="w-5 h-5 mb-0.5" />
          ) : (
            <User className="w-5 h-5 mb-0.5" />
          )}
          <span className="whitespace-nowrap">{isAdmin ? 'Admin' : 'Account'}</span>
        </button>
      </div>
    </nav>
  );
};
