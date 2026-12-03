import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { StoreProvider, useStore } from './lib/storeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type AppView } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { StorefrontView } from './components/StorefrontView';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { OrdersView } from './components/OrdersView';
import { AccountView } from './components/AccountView';
import { AdminDashboard } from './components/AdminDashboard';
import { OfflineIndicator } from './components/PWAComponents';

function AppShell() {
  const { settings, cart, isAdmin, ownerSession, mapsApiKey } = useStore();
  const [activeView, setActiveView] = useState<AppView>('storefront');
  const [cartOpen, setCartOpen] = useState(false);
  const [recentOrderNumber, setRecentOrderNumber] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const handleNavigate = (view: AppView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'storefront' && sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOrderSuccess = (orderNumber: string) => {
    setCartOpen(false);
    setRecentOrderNumber(orderNumber);
    setActiveView('orders');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showAdminBadge = isAdmin || ownerSession.isAuthenticated;

  const content = (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        cartCount={cart.length}
        onOpenCart={() => setCartOpen(true)}
        storeName={settings.storeName}
        isAdmin={showAdminBadge}
      />

      <main className="flex-1">
        {activeView === 'storefront' && (
          <StorefrontView
            onOpenCart={() => setCartOpen(true)}
            onOpenAdmin={() => handleNavigate('admin')}
          />
        )}
        {activeView === 'orders' && (
          <OrdersView
            recentOrderNumber={recentOrderNumber}
            onBrowseCatalog={() => handleNavigate('storefront', 'catalog-section')}
          />
        )}
        {activeView === 'account' && (
          <AccountView onOpenAdmin={() => handleNavigate('admin')} />
        )}
        {activeView === 'admin' && (
          <AdminDashboard onBackToStore={() => handleNavigate('storefront')} />
        )}
      </main>

      <MobileBottomNav
        activeView={activeView}
        onNavigate={handleNavigate}
        isAdmin={showAdminBadge}
      />

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onOrderSuccess={handleOrderSuccess}
      />

      <OfflineIndicator />
    </div>
  );

  if (mapsApiKey) {
    return (
      <APIProvider
        apiKey={mapsApiKey}
        language="en"
        region="IN"
      >
        {content}
      </APIProvider>
    );
  }

  return content;
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
