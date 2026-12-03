import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../lib/storeContext';
import { formatINR, HERO_YARD_IMAGE, sortDistanceSlabs } from '../lib/defaults';
import type { Product } from '../types';
import { ProductVisual } from './ProductVisual';
import { PWAInstallButton } from './PWAComponents';
import { StoreLocationViewerMap } from './LocationMaps';

interface StorefrontViewProps {
  onOpenCart: () => void;
  onOpenAdmin: () => void;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  onOpenCart,
  onOpenAdmin,
}) => {
  const { settings, mapsApiKey, categories, products, cart, addToCart, loadingCatalog } = useStore();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [detailQty, setDetailQty] = useState<number>(1);
  const [addedId, setAddedId] = useState<string | null>(null);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const sortedSlabs = useMemo(
    () => sortDistanceSlabs(settings.deliverySlabs || []),
    [settings.deliverySlabs]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catMatch = selectedCategory === 'all' || p.categoryId === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, searchQuery]);

  const cleanPhone = settings.contactNumber.replace(/\D/g, '');
  const cleanWa = settings.whatsappNumber.replace(/\D/g, '');
  const waHref = `https://wa.me/${cleanWa.length === 10 ? `91${cleanWa}` : cleanWa}?text=${encodeURIComponent(
    `Hello ${settings.storeName}, I want to enquire about construction materials delivery.`
  )}`;
  const telHref = `tel:${cleanPhone.length === 10 ? `+91${cleanPhone}` : cleanPhone}`;
  const displayLocation =
    settings.location.trim() ||
    (settings.hasStoreCoordinates
      ? `${settings.storeLat.toFixed(4)}, ${settings.storeLng.toFixed(4)}`
      : 'Owner updating store yard address');
  const mapsHref = settings.hasStoreCoordinates
    ? `https://www.google.com/maps/search/?api=1&query=${settings.storeLat},${settings.storeLng}`
    : settings.location.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.location)}`
    : '';

  const handleQuickAdd = (product: Product) => {
    addToCart(product, product.minQty);
    setAddedId(product.id);
    window.setTimeout(() => {
      setAddedId((cur) => (cur === product.id ? null : cur));
    }, 1200);
  };

  const openProductModal = (product: Product) => {
    setActiveProduct(product);
    setDetailQty(product.minQty);
  };

  const handleDetailAdd = () => {
    if (!activeProduct) return;
    addToCart(activeProduct, detailQty);
    setActiveProduct(null);
    onOpenCart();
  };

  const getQtyInCart = (productId: string) =>
    cart.find((c) => c.productId === productId)?.quantity || 0;

  return (
    <div className="space-y-16 pb-16">
      {/* 1. Storefront Hero */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-zinc-400">
                <MapPin className="w-4 h-4 text-violet-400 shrink-0" />
                <span className="truncate">{displayLocation}</span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">Direct Yard Supply</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
                Bulk &amp; Retail Construction Materials Delivered to Your Site.
              </h1>

              <p className="text-base text-zinc-300 leading-relaxed max-w-xl">
                Order verified Sone River Sand (Balu), Crushed Stone Gravel (Gitti), OPC/PPC Cement,
                Fe-550D TMT Steel, Red Clay Bricks, and Foundation Stone directly from{' '}
                <strong className="text-white font-semibold">{settings.storeName}</strong>.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#catalog-section"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Shop Materials</span>
                  <ArrowRight className="w-4 h-4" />
                </a>

                <a
                  href={telHref}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#131318] hover:bg-[#1c1c24] border border-white/10 text-zinc-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <Phone className="w-4 h-4 text-violet-400" />
                  <span>Call {settings.contactNumber}</span>
                </a>

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#131318] hover:bg-[#1c1c24] border border-white/10 text-zinc-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  <span>WhatsApp</span>
                </a>

                <PWAInstallButton />
              </div>

              {/* Delivery & Payment Terms Summary Strip */}
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10 text-xs sm:text-sm">
                <div>
                  <p className="text-zinc-500">Min. Order</p>
                  <p className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {settings.minOrderAmount > 0 ? formatINR(settings.minOrderAmount) : 'No Minimum'}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Delivery Pricing</p>
                  <p className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {sortedSlabs.length > 0
                      ? `${sortedSlabs.length} Distance Slabs`
                      : settings.deliveryCharge === 0
                      ? 'Owner Quote / Free'
                      : formatINR(settings.deliveryCharge)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Free Delivery</p>
                  <p className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {settings.freeDeliveryAbove > 0
                      ? `Above ${formatINR(settings.freeDeliveryAbove)}`
                      : 'By Distance'}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[300px] rounded-2xl overflow-hidden border border-white/10 bg-[#131318]">
                <img
                  src={HERO_YARD_IMAGE}
                  alt={`${settings.storeName} Construction Supply Yard`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-[#09090B]/25 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-violet-300 font-medium">Direct Construction Supply</p>
                    <p className="text-sm sm:text-base font-display font-semibold text-white mt-0.5">
                      {settings.storeName} · {displayLocation}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-zinc-200 bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-white/10 shrink-0">
                    COD &amp; UPI QR
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Catalog: Search, Categories & Product Grid */}
      <section id="catalog-section" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Construction Materials Catalog
            </h2>
            <p className="text-sm text-zinc-400 mt-1">
              Transparent yard rates per cubic foot, bag, piece, ton, tractor, or full truckload.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sand, gitti, cement, steel..."
              aria-label="Search construction materials"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-[#131318] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>

        {/* Interactive Category Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar" role="tablist" aria-label="Product Categories">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-violet-600 text-white'
                : 'bg-[#131318] text-zinc-300 border border-white/10 hover:border-violet-500/40'
            }`}
          >
            All Materials
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-[#131318] text-zinc-300 border border-white/10 hover:border-violet-500/40'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {loadingCatalog && products.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-96 rounded-2xl bg-[#131318] border border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl bg-[#131318] border border-white/10 p-10 text-center space-y-3">
            <p className="text-base font-medium text-white">No materials match your filter.</p>
            <p className="text-sm text-zinc-400">
              Try clearing the search query or selecting another category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSearchQuery('');
              }}
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium"
            >
              Show All Materials
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => {
              const inCartQty = getQtyInCart(product.id);
              const available = product.inStock && product.stockQty > 0;
              const isJustAdded = addedId === product.id;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col rounded-2xl bg-[#131318] border border-white/10 overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-violet-500/40"
                >
                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="aspect-[4/3] w-full overflow-hidden bg-[#0e0e13] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
                  >
                    <ProductVisual
                      imageUrl={product.imageUrl}
                      name={product.name}
                      categoryName={product.categoryName}
                      className="w-full h-full group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </button>

                  <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      {/* Clean zero-pill metadata */}
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                        <span className="truncate">
                          {product.categoryName} · Min {product.minQty}
                        </span>
                        <span className={available ? 'text-emerald-400 shrink-0' : 'text-rose-400 shrink-0'}>
                          {available ? 'In Stock' : 'Out of Stock'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openProductModal(product)}
                        className="text-left block w-full"
                      >
                        <h3 className="font-display text-lg font-semibold text-white group-hover:text-violet-300 transition-colors line-clamp-1">
                          {product.name}
                        </h3>
                      </button>

                      <p className="text-sm text-zinc-400 line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-mono tabular-nums text-xl font-bold text-white">
                          {formatINR(product.price)}
                        </p>
                        <p className="text-xs text-zinc-400">{product.unit}</p>
                      </div>

                      <button
                        type="button"
                        disabled={!available}
                        onClick={() => handleQuickAdd(product)}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                          !available
                            ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                            : isJustAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                      >
                        {isJustAdded ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>Added</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4" />
                            <span>{inCartQty > 0 ? `Add (${inCartQty})` : 'Add to Cart'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Store Location & Direct Yard Support */}
      <section id="location-section" className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="rounded-2xl bg-[#131318] border border-white/10 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-violet-300">
              <Truck className="w-4 h-4" />
              <span>Dispatch Yard &amp; Distance Delivery Rates</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Visit or Contact {settings.storeName}
            </h2>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              Yard Address: <strong className="text-white">{displayLocation}</strong>. Need custom
              truckload pricing, tractor delivery scheduling, or site unloading help? Call or message
              our yard desk directly.
            </p>

            {settings.hasStoreCoordinates && (
              <StoreLocationViewerMap
                mapsApiKey={mapsApiKey}
                lat={settings.storeLat}
                lng={settings.storeLng}
                storeName={settings.storeName}
              />
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href={telHref}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium whitespace-nowrap"
              >
                <Phone className="w-4 h-4" />
                <span>Call {settings.contactNumber}</span>
              </a>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-sm font-medium whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp {settings.whatsappNumber}</span>
              </a>
              {mapsHref && (
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-sm font-medium whitespace-nowrap"
                >
                  <MapPin className="w-4 h-4 text-violet-400" />
                  <span>Open Map</span>
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-white/10 pt-6 lg:pt-0 lg:pl-8 space-y-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Location</span>
              <span className="text-white font-medium text-right">{displayLocation}</span>
            </div>
            {settings.hasStoreCoordinates && (
              <div className="flex justify-between gap-4">
                <span className="text-zinc-400">Coordinates</span>
                <span className="font-mono text-xs text-zinc-300">
                  {settings.storeLat.toFixed(4)}, {settings.storeLng.toFixed(4)}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Phone &amp; WhatsApp</span>
              <span className="font-mono tabular-nums text-white font-medium">
                +91 {settings.contactNumber}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Standard Delivery</span>
              <span className="font-mono tabular-nums text-white font-medium">
                {settings.deliveryCharge === 0 ? 'By Slab / Free' : formatINR(settings.deliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Payment Modes</span>
              <span className="text-white font-medium text-right">
                {[
                  settings.codEnabled ? 'Cash on Delivery' : null,
                  settings.onlineUpiEnabled ? 'UPI QR' : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Contact Store'}
              </span>
            </div>

            {sortedSlabs.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <p className="text-xs font-semibold text-violet-300">
                  Distance-Based Delivery Charges
                </p>
                <div className="space-y-1.5 text-xs">
                  {sortedSlabs.map((slab) => (
                    <div
                      key={slab.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#09090B] border border-white/5 px-3 py-1.5"
                    >
                      <span className="text-zinc-300">
                        {slab.minKm}–{slab.maxKm} km
                        {slab.label ? ` · ${slab.label}` : ''}
                      </span>
                      <span className="font-mono font-semibold text-white">
                        {slab.charge === 0 ? 'Free' : formatINR(slab.charge)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
        <p>
          © {new Date().getFullYear()} {settings.storeName} · {displayLocation}
        </p>
        <div className="flex items-center gap-5">
          <a href={telHref} className="hover:text-zinc-300">
            Support: {settings.contactNumber}
          </a>
          <button type="button" onClick={onOpenAdmin} className="hover:text-zinc-300">
            Store Owner Admin
          </button>
        </div>
      </footer>

      {/* Product Detail Modal */}
      {activeProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#131318] border border-white/10 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="relative aspect-[4/3] bg-[#0c0c10] shrink-0">
              <ProductVisual
                imageUrl={activeProduct.imageUrl}
                name={activeProduct.name}
                categoryName={activeProduct.categoryName}
                className="w-full h-full"
              />
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                aria-label="Close product details"
                className="absolute top-3 right-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-md text-white hover:bg-black/80"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs text-violet-300 font-medium">
                  {activeProduct.categoryName} · {activeProduct.unit}
                </p>
                <h3 id="product-modal-title" className="font-display text-xl font-bold text-white">
                  {activeProduct.name}
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">{activeProduct.description}</p>
              </div>

              <div className="flex items-center justify-between py-3 border-y border-white/10">
                <div>
                  <p className="text-xs text-zinc-400">Unit Price</p>
                  <p className="font-mono tabular-nums text-2xl font-bold text-white">
                    {formatINR(activeProduct.price)}
                    <span className="text-xs font-sans font-normal text-zinc-400 ml-1">
                      {activeProduct.unit}
                    </span>
                  </p>
                </div>
                <div className="text-right text-xs text-zinc-400">
                  <p>Min Qty: {activeProduct.minQty}</p>
                  <p className="mt-0.5">Available: {activeProduct.stockQty}</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-zinc-200">Select Quantity</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDetailQty((q) => Math.max(activeProduct.minQty, q - activeProduct.minQty))
                    }
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={activeProduct.minQty}
                    max={activeProduct.stockQty}
                    value={detailQty}
                    onChange={(e) => {
                      const val = Number(e.target.value) || activeProduct.minQty;
                      setDetailQty(
                        Math.max(activeProduct.minQty, Math.min(activeProduct.stockQty, val))
                      );
                    }}
                    className="w-24 min-h-[44px] text-center font-mono tabular-nums rounded-xl bg-[#09090B] border border-white/10 text-white text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDetailQty((q) => Math.min(activeProduct.stockQty, q + activeProduct.minQty))
                    }
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={!activeProduct.inStock || activeProduct.stockQty <= 0}
                onClick={handleDetailAdd}
                className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  Add to Cart · {formatINR(activeProduct.price * detailQty)}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
