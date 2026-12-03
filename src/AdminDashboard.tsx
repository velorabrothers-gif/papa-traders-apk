import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  FolderTree,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  QrCode,
  Route,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../lib/storeContext';
import {
  compressImageFileToDataUrl,
  formatINR,
  sanitizeId,
  sortDistanceSlabs,
} from '../lib/defaults';
import {
  PRODUCT_UNITS,
  type DistanceSlab,
  type Order,
  type OrderStatus,
  type Product,
  type ProductUnit,
  type StoreSettings,
} from '../types';
import { ProductVisual } from './ProductVisual';
import { OwnerStoreMapPicker } from './LocationMaps';

type AdminTab =
  | 'orders'
  | 'overview'
  | 'products'
  | 'categories'
  | 'customers'
  | 'location'
  | 'delivery'
  | 'settings'
  | 'android';

export const AdminDashboard: React.FC<{ onBackToStore: () => void }> = ({
  onBackToStore,
}) => {
  const {
    user,
    isCloudDbAuthorized,
    ownerSession,
    mapsApiKey,
    isSeeded,
    signIn,
    signOut,
    setupOwnerAccount,
    loginOwnerAccount,
    changeOwnerPassword,
    logoutOwnerAccount,
    settings,
    categories,
    products,
    orders,
    customers,
    seedInitialCatalog,
    saveStoreSettings,
    saveCategory,
    deleteCategory,
    saveProduct,
    deleteProduct,
    updateOrderAdmin,
    toggleCustomerBlock,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [statusNoteMap, setStatusNoteMap] = useState<Record<string, string>>({});
  const [orderDistOverride, setOrderDistOverride] = useState<
    Record<string, { km: string; charge: string }>
  >({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Single-Owner Setup & Login State
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  // Change Owner Password State
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  // Product Form State
  const [showProdForm, setShowProdForm] = useState(false);
  const [editingProdId, setEditingProdId] = useState<string | undefined>(undefined);
  const [pName, setPName] = useState('');
  const [pCatId, setPCatId] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState('100');
  const [pUnit, setPUnit] = useState<ProductUnit>('per bag');
  const [pMinQty, setPMinQty] = useState('1');
  const [pStockQty, setPStockQty] = useState('100');
  const [pInStock, setPInStock] = useState(true);
  const [pFeatured, setPFeatured] = useState(true);
  const [pImageUrl, setPImageUrl] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  // Category Form State
  const [catEditId, setCatEditId] = useState<string | undefined>(undefined);
  const [catName, setCatName] = useState('');
  const [catOrder, setCatOrder] = useState('1');
  const [catActive, setCatActive] = useState(true);

  // Settings Draft State
  const [formSettings, setFormSettings] = useState<StoreSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const activeSettings = formSettings || settings;

  // Distance Slab Add/Edit State
  const [slabEditId, setSlabEditId] = useState<string | undefined>(undefined);
  const [slabMinKm, setSlabMinKm] = useState('');
  const [slabMaxKm, setSlabMaxKm] = useState('');
  const [slabCharge, setSlabCharge] = useState('');
  const [slabLabel, setSlabLabel] = useState('');

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  // --- Computed Reports ---
  const reports = useMemo(() => {
    const validOrders = orders.filter(
      (o) => o.orderStatus !== 'rejected' && o.orderStatus !== 'cancelled'
    );
    const totalRevenue = validOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const verifiedUpiRevenue = validOrders
      .filter((o) => o.paymentMethod === 'UPI_QR' && o.paymentStatus === 'verified')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const pendingUpiCount = orders.filter(
      (o) =>
        o.paymentMethod === 'UPI_QR' &&
        o.paymentStatus === 'pending_verification' &&
        o.orderStatus !== 'cancelled' &&
        o.orderStatus !== 'rejected'
    ).length;
    const pendingOrdersCount = orders.filter((o) => o.orderStatus === 'pending').length;

    const itemMap: Record<string, { name: string; qty: number; revenue: number; unit: string }> = {};
    for (const o of validOrders) {
      for (const item of o.items || []) {
        const existing = itemMap[item.name] || {
          name: item.name,
          qty: 0,
          revenue: 0,
          unit: item.unit,
        };
        existing.qty += item.quantity;
        existing.revenue += item.subtotal;
        itemMap[item.name] = existing;
      }
    }
    const topProducts = Object.values(itemMap).sort((a, b) => b.revenue - a.revenue);

    return {
      totalOrders: orders.length,
      validOrdersCount: validOrders.length,
      totalRevenue,
      verifiedUpiRevenue,
      pendingUpiCount,
      pendingOrdersCount,
      topProducts,
    };
  }, [orders]);

  const customerStatsMap = useMemo(() => {
    const map: Record<string, { count: number; spent: number }> = {};
    for (const o of orders) {
      if (o.orderStatus === 'rejected' || o.orderStatus === 'cancelled') continue;
      const prev = map[o.customerId] || { count: 0, spent: 0 };
      prev.count += 1;
      prev.spent += o.totalAmount || 0;
      map[o.customerId] = prev;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    if (orderFilter === 'upi_verify') {
      return orders.filter(
        (o) => o.paymentMethod === 'UPI_QR' && o.paymentStatus === 'pending_verification'
      );
    }
    return orders.filter((o) => o.orderStatus === orderFilter);
  }, [orders, orderFilter]);

  // --- Single-Owner Auth Handlers ---
  const handleOwnerSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (authIdentifier.trim().length < 3) {
      setAuthError('Please enter an owner email or username (min 3 characters).');
      return;
    }
    if (authPassword.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (authPassword !== authConfirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      await setupOwnerAccount(authIdentifier.trim(), authPassword);
      setAuthPassword('');
      setAuthConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create owner account.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleOwnerLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      await loginOwnerAccount(authIdentifier.trim(), authPassword);
      setAuthPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  // --- Single-Owner Auth Gate ---
  if (ownerSession.loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 text-violet-400 animate-spin mx-auto" />
        <p className="text-sm text-zinc-400">Checking store owner security status...</p>
      </div>
    );
  }

  if (!ownerSession.isSetupComplete) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <form
          onSubmit={handleOwnerSetupSubmit}
          className="rounded-2xl bg-[#131318] border border-violet-500/30 p-6 sm:p-8 space-y-5"
        >
          <div className="w-12 h-12 rounded-2xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center mx-auto text-violet-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="text-center space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-white">
              Create Single Owner Account
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              One-time setup for <strong>PAPA TRADERS</strong>. Only one owner admin account can
              ever exist. Customers cannot register as admins.
            </p>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-400 mb-1" htmlFor="setup-owner-id">
                Owner Email or Username *
              </label>
              <input
                id="setup-owner-id"
                type="text"
                required
                minLength={3}
                value={authIdentifier}
                onChange={(e) => setAuthIdentifier(e.target.value)}
                placeholder="Choose your admin email or username"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1" htmlFor="setup-owner-pass">
                Owner Password (min 8 chars) *
              </label>
              <input
                id="setup-owner-pass"
                type="password"
                required
                minLength={8}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1" htmlFor="setup-owner-pass2">
                Confirm Password *
              </label>
              <input
                id="setup-owner-pass2"
                type="password"
                required
                minLength={8}
                value={authConfirmPassword}
                onChange={(e) => setAuthConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </div>
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={authSubmitting}
            className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-colors"
          >
            {authSubmitting ? 'Securing Owner Account...' : 'Create Owner Admin Account'}
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full text-xs text-zinc-400 hover:text-zinc-200"
          >
            Back to Storefront
          </button>
        </form>
      </div>
    );
  }

  if (!ownerSession.isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <form
          onSubmit={handleOwnerLoginSubmit}
          className="rounded-2xl bg-[#131318] border border-white/10 p-6 sm:p-8 space-y-5"
        >
          <div className="w-12 h-12 rounded-2xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center mx-auto text-violet-400">
            <Lock className="w-6 h-6" />
          </div>
          <div className="text-center space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-white">Owner Admin Login</h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              Authorized single-owner access for PAPA TRADERS store controls.
            </p>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-400 mb-1" htmlFor="login-owner-id">
                Owner Email or Username
              </label>
              <input
                id="login-owner-id"
                type="text"
                required
                value={authIdentifier}
                onChange={(e) => setAuthIdentifier(e.target.value)}
                placeholder="Enter your owner email or username"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1" htmlFor="login-owner-pass">
                Password
              </label>
              <input
                id="login-owner-pass"
                type="password"
                required
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Enter owner password"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </div>
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={authSubmitting}
            className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-colors"
          >
            {authSubmitting ? 'Verifying...' : 'Sign In as Store Owner'}
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full text-xs text-zinc-400 hover:text-zinc-200"
          >
            Back to Storefront
          </button>
        </form>
      </div>
    );
  }

  // --- Handlers ---
  const openCreateProduct = () => {
    setEditingProdId(undefined);
    setPName('');
    setPCatId(categories[0]?.id || 'cat_sand');
    setPDesc('');
    setPPrice('100');
    setPUnit('per bag');
    setPMinQty('1');
    setPStockQty('100');
    setPInStock(true);
    setPFeatured(false);
    setPImageUrl('');
    setShowProdForm(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProdId(prod.id);
    setPName(prod.name);
    setPCatId(prod.categoryId);
    setPDesc(prod.description);
    setPPrice(String(prod.price));
    setPUnit(prod.unit);
    setPMinQty(String(prod.minQty));
    setPStockQty(String(prod.stockQty));
    setPInStock(prod.inStock);
    setPFeatured(prod.isFeatured);
    setPImageUrl(prod.imageUrl);
    setShowProdForm(true);
  };

  const handleProductFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 720, 240000);
      setPImageUrl(compressed);
      notify('ok', 'Product image compressed and attached.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 640, 260000);
      setFormSettings({ ...activeSettings, upiQrImageData: compressed });
      notify('ok', 'UPI QR image attached. Tap Save Settings to publish.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to process QR code.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.id === pCatId) || categories[0];
    if (!cat) {
      notify('err', 'Create a category first.');
      return;
    }
    setSavingProd(true);
    try {
      await saveProduct({
        id: editingProdId,
        name: pName,
        categoryId: cat.id,
        categoryName: cat.name,
        description: pDesc,
        price: Number(pPrice),
        unit: pUnit,
        minQty: Number(pMinQty),
        stockQty: Number(pStockQty),
        inStock: pInStock,
        imageUrl: pImageUrl,
        isFeatured: pFeatured,
      });
      setShowProdForm(false);
      notify('ok', editingProdId ? 'Product updated.' : 'Product added to store.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSavingProd(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      await saveCategory({
        id: catEditId,
        name: catName,
        sortOrder: Number(catOrder) || 1,
        isActive: catActive,
      });
      setCatEditId(undefined);
      setCatName('');
      setCatOrder(String(categories.length + 1));
      setCatActive(true);
      notify('ok', 'Category saved.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save category.');
    }
  };

  const persistSettings = async (nextSettings: StoreSettings, message: string) => {
    setSavingSettings(true);
    try {
      await saveStoreSettings(nextSettings);
      setFormSettings(null);
      notify('ok', message);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistSettings(activeSettings, 'Store, Contact & UPI settings saved permanently.');
  };

  const handleSaveLocationSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSettings.location.trim() && !activeSettings.hasStoreCoordinates) {
      notify('err', 'Enter your store address or pin your location on the map before saving.');
      return;
    }
    await persistSettings(
      activeSettings,
      'Store location & map coordinates saved permanently to database.'
    );
  };

  const handleAddOrUpdateSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    const minKm = Number(slabMinKm);
    const maxKm = Number(slabMaxKm);
    const charge = Number(slabCharge);

    if (!Number.isFinite(minKm) || minKm < 0) {
      notify('err', 'Minimum distance (km) must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(maxKm) || maxKm <= minKm) {
      notify('err', 'Maximum distance (km) must be greater than minimum distance.');
      return;
    }
    if (!Number.isFinite(charge) || charge < 0) {
      notify('err', 'Delivery price must be 0 or greater.');
      return;
    }

    const nextSlab: DistanceSlab = {
      id: slabEditId || sanitizeId('slab', `${minKm}_${maxKm}`),
      minKm,
      maxKm,
      charge,
      label: slabLabel.trim().slice(0, 60),
    };

    const existingSlabs = activeSettings.deliverySlabs || [];
    const updatedSlabs = slabEditId
      ? existingSlabs.map((s) => (s.id === slabEditId ? nextSlab : s))
      : [...existingSlabs, nextSlab];

    const sorted = sortDistanceSlabs(updatedSlabs);
    const updatedSettings = { ...activeSettings, deliverySlabs: sorted };
    setFormSettings(updatedSettings);

    setSlabEditId(undefined);
    setSlabMinKm('');
    setSlabMaxKm('');
    setSlabCharge('');
    setSlabLabel('');

    if (isCloudDbAuthorized) {
      await persistSettings(
        updatedSettings,
        slabEditId
          ? 'Distance slab updated and saved permanently.'
          : 'Distance slab added and saved permanently.'
      );
    } else {
      notify('ok', 'Slab updated in draft. Connect Cloud DB to save permanently.');
    }
  };

  const handleDeleteSlab = async (slabId: string) => {
    const updatedSlabs = (activeSettings.deliverySlabs || []).filter((s) => s.id !== slabId);
    const updatedSettings = { ...activeSettings, deliverySlabs: updatedSlabs };
    setFormSettings(updatedSettings);
    if (isCloudDbAuthorized) {
      await persistSettings(updatedSettings, 'Distance slab deleted and saved.');
    }
  };

  const handleChangeOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 8) {
      notify('err', 'New password must be at least 8 characters.');
      return;
    }
    if (newPwd !== confirmNewPwd) {
      notify('err', 'New passwords do not match.');
      return;
    }
    setPwdBusy(true);
    try {
      await changeOwnerPassword(curPwd, newPwd);
      setCurPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      notify('ok', 'Owner password updated securely.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setPwdBusy(false);
    }
  };

  const handleSaveManualOrderDelivery = async (order: Order) => {
    const draft = orderDistOverride[order.id];
    const km = Number(draft?.km ?? order.distanceKm ?? 0);
    const charge = Number(draft?.charge ?? order.deliveryCharge ?? 0);
    if (!Number.isFinite(km) || km < 0 || !Number.isFinite(charge) || charge < 0) {
      notify('err', 'Enter valid distance (km) and delivery charge (₹).');
      return;
    }
    const newTotal = order.subtotal + charge;
    try {
      await updateOrderAdmin(order.id, {
        distanceKm: Math.round(km * 10) / 10,
        distanceSource: 'admin_override',
        deliveryCharge: Math.round(charge),
        totalAmount: Math.round(newTotal),
      });
      notify('ok', `Updated distance & delivery charge for ${order.orderNumber}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to update order delivery.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'OrderNumber',
      'Customer',
      'Phone',
      'Address',
      'DistanceKm',
      'DeliveryChargeINR',
      'PaymentMethod',
      'PaymentStatus',
      'UTR',
      'OrderStatus',
      'TotalINR',
    ];
    const rows = orders.map((o) => [
      o.orderNumber,
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.customerPhone,
      `"${o.deliveryAddress.replace(/"/g, '""')}"`,
      o.distanceKm ?? 0,
      o.deliveryCharge ?? 0,
      o.paymentMethod,
      o.paymentStatus,
      o.upiRefNumber || '',
      o.orderStatus,
      o.totalAmount,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `papa-traders-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'orders', label: `Orders (${reports.pendingOrdersCount})`, icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'location', label: 'Store Location', icon: <MapPin className="w-4 h-4" /> },
    { id: 'delivery', label: 'Distance Charges', icon: <Route className="w-4 h-4" /> },
    { id: 'products', label: `Products (${products.length})`, icon: <Package className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'overview', label: 'Sales Reports', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'settings', label: 'Store, UPI & Security', icon: <Settings className="w-4 h-4" /> },
    { id: 'android', label: 'Free APK Guide', icon: <Smartphone className="w-4 h-4" /> },
  ];

  const sortedSlabs = sortDistanceSlabs(activeSettings.deliverySlabs || []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            PAPA TRADERS — Owner Admin
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
            Single Owner: <strong className="text-zinc-200">{ownerSession.ownerIdentifier}</strong>
            {isCloudDbAuthorized ? ' · Cloud DB Connected' : ' · Cloud DB Sync Pending'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isSeeded && isCloudDbAuthorized && (
            <button
              type="button"
              onClick={() => seedInitialCatalog()}
              className="min-h-[40px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
            >
              Sync Catalog to DB
            </button>
          )}
          <button
            type="button"
            onClick={onBackToStore}
            className="min-h-[40px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-medium"
          >
            View Storefront
          </button>
          <button
            type="button"
            onClick={() => logoutOwnerAccount()}
            className="min-h-[40px] px-3.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/30 text-rose-200 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Admin</span>
          </button>
        </div>
      </div>

      {/* Firebase Owner Cloud Sync Authorization Banner */}
      {!isCloudDbAuthorized && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-amber-100 space-y-0.5">
            <p className="font-semibold">Connect Authorized Owner Google Account for Database Sync</p>
            <p className="text-amber-200/80 text-xs">
              {user
                ? `Signed into Google as ${user.email}. Switch to the authorized owner Google account to read orders and save changes permanently to Firestore.`
                : 'Sign in with the authorized owner Google account so Firestore database permissions allow saving changes.'}
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (user) await signOut();
              await signIn();
            }}
            className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0"
          >
            {user ? 'Switch Google Account' : 'Connect Google DB'}
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Navigation Tabs (Mobile-Scrollable) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar border-b border-white/10">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-violet-600 text-white'
                : 'bg-[#131318] text-zinc-300 border border-white/10 hover:border-violet-500/40'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ORDERS & MANUAL PAYMENT VERIFICATION */}
      {tab === 'orders' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'all', label: 'All Orders' },
                { key: 'pending', label: 'Pending' },
                { key: 'upi_verify', label: `Verify UPI (${reports.pendingUpiCount})` },
                { key: 'accepted', label: 'Accepted' },
                { key: 'dispatched', label: 'Dispatched' },
                { key: 'delivered', label: 'Delivered' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setOrderFilter(f.key)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                    orderFilter === f.key
                      ? 'bg-violet-600 text-white'
                      : 'bg-[#131318] border border-white/10 text-zinc-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl bg-[#131318] border border-white/10 p-10 text-center text-sm text-zinc-400">
              No orders in this filter yet.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order: Order) => {
                const distDraft = orderDistOverride[order.id] || {
                  km: String(order.distanceKm ?? 0),
                  charge: String(order.deliveryCharge ?? 0),
                };

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl bg-[#131318] border border-white/10 p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-white/10">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono tabular-nums font-bold text-white text-base">
                            {order.orderNumber}
                          </span>
                          <span className="text-xs text-zinc-400 capitalize">
                            · Status: <strong className="text-violet-300">{order.orderStatus}</strong>
                          </span>
                          <span className="text-xs text-zinc-400">
                            · Payment: <strong className="text-zinc-200">{order.paymentMethod}</strong>
                          </span>
                        </div>
                        <p className="text-sm text-zinc-200 font-medium">
                          {order.customerName} ·{' '}
                          <a
                            href={`tel:${order.customerPhone}`}
                            className="font-mono text-violet-300 hover:underline"
                          >
                            {order.customerPhone}
                          </a>
                        </p>
                        <p className="text-xs text-zinc-400">
                          {order.deliveryAddress} (Landmark: {order.landmark})
                        </p>
                        <p className="text-xs text-violet-300">
                          Distance:{' '}
                          <strong className="font-mono">
                            {order.distanceKm && order.distanceKm > 0
                              ? `${order.distanceKm} km`
                              : 'Not auto-measured'}
                          </strong>
                          {order.distanceSource ? ` (${order.distanceSource.replace('_', ' ')})` : ''}
                        </p>
                      </div>

                      <div className="md:text-right">
                        <p className="font-mono tabular-nums text-xl font-bold text-white">
                          {formatINR(order.totalAmount)}
                        </p>
                        <p className="text-xs text-zinc-400">
                          Items {formatINR(order.subtotal)} + Delivery {formatINR(order.deliveryCharge)}
                        </p>
                      </div>
                    </div>

                    {/* Ordered Items */}
                    <div className="text-xs sm:text-sm space-y-1 text-zinc-300">
                      {order.items.map((item, i) => (
                        <div key={i} className="flex justify-between gap-3">
                          <span>
                            {item.name} — {item.quantity} × {formatINR(item.price)} ({item.unit})
                          </span>
                          <span className="font-mono tabular-nums text-white">
                            {formatINR(item.subtotal)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Manual Distance & Delivery Charge Adjustment */}
                    <div className="rounded-xl bg-[#09090B] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-end gap-2.5">
                      <div className="flex-1 grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Manual Distance (km)
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            value={distDraft.km}
                            onChange={(e) =>
                              setOrderDistOverride((prev) => ({
                                ...prev,
                                [order.id]: { ...distDraft, km: e.target.value },
                              }))
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#131318] border border-white/10 text-xs font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Delivery Fee (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={distDraft.charge}
                            onChange={(e) =>
                              setOrderDistOverride((prev) => ({
                                ...prev,
                                [order.id]: { ...distDraft, charge: e.target.value },
                              }))
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#131318] border border-white/10 text-xs font-mono text-white"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveManualOrderDelivery(order)}
                        className="min-h-[38px] px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-violet-300 whitespace-nowrap"
                      >
                        Update Distance &amp; Fee
                      </button>
                    </div>

                    {/* Manual UPI Payment Verification Block */}
                    {order.paymentMethod === 'UPI_QR' && (
                      <div className="rounded-xl bg-[#09090B] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs space-y-1">
                          <p className="text-zinc-400">
                            Customer Submitted UTR:{' '}
                            <strong className="font-mono text-sm text-white">
                              {order.upiRefNumber || 'Not provided'}
                            </strong>
                          </p>
                          <p className="text-zinc-400">
                            Verification Status:{' '}
                            <strong
                              className={
                                order.paymentStatus === 'verified'
                                  ? 'text-emerald-400'
                                  : order.paymentStatus === 'rejected'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                              }
                            >
                              {order.paymentStatus.replace('_', ' ').toUpperCase()}
                            </strong>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateOrderAdmin(order.id, { paymentStatus: 'verified' }).then(() =>
                                notify('ok', `Payment verified for ${order.orderNumber}.`)
                              )
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Verify Payment</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateOrderAdmin(order.id, { paymentStatus: 'rejected' }).then(() =>
                                notify('err', `Payment marked rejected for ${order.orderNumber}.`)
                              )
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-200 text-xs font-medium inline-flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject UTR</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Order Workflow Controls */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-white/10">
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={statusNoteMap[order.id] ?? order.adminNote ?? ''}
                          onChange={(e) =>
                            setStatusNoteMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="Add driver / dispatch note for customer..."
                          className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateOrderAdmin(order.id, {
                              adminNote: statusNoteMap[order.id] ?? order.adminNote ?? '',
                            }).then(() => notify('ok', 'Order note saved.'))
                          }
                          className="min-h-[38px] px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200"
                        >
                          Save Note
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          [
                            { st: 'accepted', label: 'Accept', cls: 'bg-violet-600 hover:bg-violet-500 text-white' },
                            { st: 'dispatched', label: 'Dispatch', cls: 'bg-sky-600 hover:bg-sky-500 text-white' },
                            { st: 'delivered', label: 'Delivered', cls: 'bg-emerald-600 hover:bg-emerald-500 text-white' },
                            { st: 'rejected', label: 'Reject', cls: 'bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-200' },
                          ] as { st: OrderStatus; label: string; cls: string }[]
                        ).map((btn) => (
                          <button
                            key={btn.st}
                            type="button"
                            onClick={() =>
                              updateOrderAdmin(order.id, { orderStatus: btn.st }).then(() =>
                                notify('ok', `${order.orderNumber} marked ${btn.st}.`)
                              )
                            }
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${btn.cls}`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OWNER-CONTROLLED STORE LOCATION & MAP */}
      {tab === 'location' && (
        <form
          onSubmit={handleSaveLocationSettings}
          className="rounded-2xl bg-[#131318] border border-white/10 p-5 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Store Location &amp; Dispatch Yard Pin
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Set and update your PAPA TRADERS store address and coordinates anytime. Delivery
              distances to customer sites are calculated directly from this saved pin.
            </p>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="loc-address">
              Store Address Displayed to Customers *
            </label>
            <input
              id="loc-address"
              type="text"
              value={activeSettings.location}
              onChange={(e) =>
                setFormSettings({ ...activeSettings, location: e.target.value })
              }
              placeholder="Enter your yard / shop full address"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <OwnerStoreMapPicker
            mapsApiKey={mapsApiKey}
            address={activeSettings.location}
            lat={activeSettings.storeLat}
            lng={activeSettings.storeLng}
            hasCoordinates={activeSettings.hasStoreCoordinates}
            onChangeLocation={(next) =>
              setFormSettings({
                ...activeSettings,
                location: next.address,
                storeLat: next.lat,
                storeLng: next.lng,
                hasStoreCoordinates: next.hasCoordinates,
              })
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <span className="text-xs text-zinc-400">
              {activeSettings.hasStoreCoordinates
                ? `Pinned at ${activeSettings.storeLat.toFixed(5)}, ${activeSettings.storeLng.toFixed(5)}`
                : 'No map pin saved yet'}
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
            >
              {savingSettings ? 'Saving Location...' : 'Save Store Location'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: DISTANCE-BASED DELIVERY CHARGE SLABS */}
      {tab === 'delivery' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Add / Edit Distance Slab Form */}
            <form
              onSubmit={handleAddOrUpdateSlab}
              className="lg:col-span-5 rounded-2xl bg-[#131318] border border-white/10 p-5 sm:p-6 space-y-4 self-start"
            >
              <h2 className="font-display text-lg font-bold text-white">
                {slabEditId ? 'Edit Distance Slab' : 'Add Distance Slab (km)'}
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Define your own delivery prices per kilometer range (for example 0–5 km, 5–10 km,
                10–20 km, 20–50 km). No prices are hardcoded.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1" htmlFor="slab-min">
                    From (km) *
                  </label>
                  <input
                    id="slab-min"
                    type="number"
                    step="0.1"
                    min={0}
                    required
                    value={slabMinKm}
                    onChange={(e) => setSlabMinKm(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1" htmlFor="slab-max">
                    To (km) *
                  </label>
                  <input
                    id="slab-max"
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    value={slabMaxKm}
                    onChange={(e) => setSlabMaxKm(e.target.value)}
                    placeholder="5"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1" htmlFor="slab-charge">
                  Delivery Price (₹ INR) *
                </label>
                <input
                  id="slab-charge"
                  type="number"
                  min={0}
                  required
                  value={slabCharge}
                  onChange={(e) => setSlabCharge(e.target.value)}
                  placeholder="Enter delivery charge"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1" htmlFor="slab-label">
                  Zone / Label (Optional)
                </label>
                <input
                  id="slab-label"
                  type="text"
                  value={slabLabel}
                  onChange={(e) => setSlabLabel(e.target.value)}
                  placeholder="e.g. Local Zone / Highway Zone"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="flex-1 min-h-[46px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
                >
                  {slabEditId ? 'Update Distance Slab' : 'Add & Save Slab'}
                </button>
                {slabEditId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSlabEditId(undefined);
                      setSlabMinKm('');
                      setSlabMaxKm('');
                      setSlabCharge('');
                      setSlabLabel('');
                    }}
                    className="min-h-[46px] px-4 rounded-xl bg-white/5 text-zinc-300 text-sm"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Existing Distance Slabs & Fallback Rules */}
            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-2xl bg-[#131318] border border-white/10 overflow-hidden">
                <div className="p-5 border-b border-white/10 flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-white">
                    Configured Distance Slabs ({sortedSlabs.length})
                  </h2>
                </div>
                {sortedSlabs.length === 0 ? (
                  <p className="p-8 text-center text-sm text-zinc-400">
                    No distance slabs configured yet. Add your first km range on the left to
                    calculate distance-based delivery charges.
                  </p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {sortedSlabs.map((slab) => (
                      <div
                        key={slab.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-white font-mono">
                            {slab.minKm} – {slab.maxKm} km
                            {slab.label ? (
                              <span className="font-sans font-normal text-zinc-400 ml-2">
                                · {slab.label}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-violet-300 font-mono mt-0.5">
                            {slab.charge === 0 ? 'Free Delivery' : `${formatINR(slab.charge)} delivery charge`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSlabEditId(slab.id);
                              setSlabMinKm(String(slab.minKm));
                              setSlabMaxKm(String(slab.maxKm));
                              setSlabCharge(String(slab.charge));
                              setSlabLabel(slab.label || '');
                            }}
                            className="min-h-[38px] px-3.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSlab(slab.id)}
                            className="min-h-[38px] px-3.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs text-rose-300"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Fallback & Free Delivery Threshold */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void persistSettings(
                    activeSettings,
                    'Fallback delivery rate and threshold saved permanently.'
                  );
                }}
                className="rounded-2xl bg-[#131318] border border-white/10 p-5 space-y-4"
              >
                <h3 className="font-display text-base font-bold text-white">
                  Fallback &amp; Free Delivery Threshold
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Default / Fallback Delivery Charge (₹ INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={activeSettings.deliveryCharge}
                      onChange={(e) =>
                        setFormSettings({
                          ...activeSettings,
                          deliveryCharge: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                    />
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Used if automatic distance is unavailable or outside configured slabs.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Free Delivery Threshold (₹ INR, 0 = disabled)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={activeSettings.freeDeliveryAbove}
                      onChange={(e) =>
                        setFormSettings({
                          ...activeSettings,
                          freeDeliveryAbove: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
                >
                  Save Delivery Rules
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SALES REPORTS */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#131318] border border-white/10 p-5">
              <p className="text-xs text-zinc-400">Total Orders</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white mt-1">
                {reports.totalOrders}
              </p>
              <p className="text-xs text-zinc-500 mt-1">{reports.validOrdersCount} active/completed</p>
            </div>
            <div className="rounded-2xl bg-[#131318] border border-white/10 p-5">
              <p className="text-xs text-zinc-400">Gross Order Value</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-violet-300 mt-1">
                {formatINR(reports.totalRevenue)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">Excluding rejected/cancelled</p>
            </div>
            <div className="rounded-2xl bg-[#131318] border border-white/10 p-5">
              <p className="text-xs text-zinc-400">Verified UPI Sales</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-400 mt-1">
                {formatINR(reports.verifiedUpiRevenue)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">{reports.pendingUpiCount} awaiting check</p>
            </div>
            <div className="rounded-2xl bg-[#131318] border border-white/10 p-5">
              <p className="text-xs text-zinc-400">Registered Customers</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white mt-1">
                {customers.length}
              </p>
              <p className="text-xs text-zinc-500 mt-1">{products.length} catalog items</p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#131318] border border-white/10 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">
              Material Sales Breakdown
            </h2>
            {reports.topProducts.length === 0 ? (
              <p className="text-sm text-zinc-400">No material sales recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-zinc-400 border-b border-white/10">
                    <tr>
                      <th className="py-2.5 pr-4">Material</th>
                      <th className="py-2.5 pr-4">Unit</th>
                      <th className="py-2.5 pr-4 text-right">Qty Sold</th>
                      <th className="py-2.5 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {reports.topProducts.map((row) => (
                      <tr key={row.name}>
                        <td className="py-3 pr-4 text-white font-medium">{row.name}</td>
                        <td className="py-3 pr-4 text-zinc-400">{row.unit}</td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums text-zinc-200">
                          {row.qty}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums text-violet-300 font-semibold">
                          {formatINR(row.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PRODUCTS MANAGEMENT */}
      {tab === 'products' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold text-white">Manage Catalog Products</h2>
            <button
              type="button"
              onClick={openCreateProduct}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          </div>

          {showProdForm && (
            <form
              onSubmit={handleSaveProduct}
              className="rounded-2xl bg-[#131318] border border-violet-500/40 p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  {editingProdId ? 'Edit Product' : 'Add New Construction Material'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowProdForm(false)}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="e.g. Ultratech PPC Cement 50kg"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Category *</label>
                  <select
                    value={pCatId}
                    onChange={(e) => setPCatId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Price (₹ INR) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Selling Unit *</label>
                  <select
                    value={pUnit}
                    onChange={(e) => setPUnit(e.target.value as ProductUnit)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Minimum Order Qty *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={pMinQty}
                    onChange={(e) => setPMinQty(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Available Stock Qty *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={pStockQty}
                    onChange={(e) => setPStockQty(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Description *</label>
                <textarea
                  rows={2}
                  required
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Upload Product Image (or paste URL)
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white cursor-pointer">
                      <Upload className="w-4 h-4 text-violet-400" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProductFileUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={pImageUrl}
                      onChange={(e) => setPImageUrl(e.target.value)}
                      placeholder="/src/assets/... or https://..."
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-6 pt-2 sm:pt-0">
                  <label className="inline-flex items-center gap-2 text-sm text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pInStock}
                      onChange={(e) => setPInStock(e.target.checked)}
                      className="accent-violet-600 w-4 h-4"
                    />
                    <span>In Stock</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pFeatured}
                      onChange={(e) => setPFeatured(e.target.checked)}
                      className="accent-violet-600 w-4 h-4"
                    />
                    <span>Featured</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProdForm(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-white/5 text-zinc-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProd}
                  className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
                >
                  {savingProd ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((prod) => (
              <div
                key={prod.id}
                className="rounded-2xl bg-[#131318] border border-white/10 overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-[#09090B]">
                  <ProductVisual
                    imageUrl={prod.imageUrl}
                    name={prod.name}
                    categoryName={prod.categoryName}
                    className="w-full h-full"
                  />
                </div>
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-zinc-400">
                      {prod.categoryName} · Stock: {prod.stockQty}
                    </p>
                    <h3 className="font-display font-semibold text-white mt-0.5">{prod.name}</h3>
                    <p className="font-mono tabular-nums text-sm text-violet-300 font-bold mt-1">
                      {formatINR(prod.price)} {prod.unit}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => openEditProduct(prod)}
                      className="flex-1 min-h-[38px] rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        deleteProduct(prod.id).then(() => notify('ok', 'Product deleted.'))
                      }
                      className="min-h-[38px] px-3 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 text-xs font-medium inline-flex items-center justify-center"
                      aria-label={`Delete ${prod.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: CATEGORIES MANAGEMENT */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveCategory}
            className="lg:col-span-5 rounded-2xl bg-[#131318] border border-white/10 p-6 space-y-4 self-start"
          >
            <h2 className="font-display text-lg font-bold text-white">
              {catEditId ? 'Edit Category' : 'Add Product Category'}
            </h2>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Category Name *</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Waterproofing & Paints"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Sort Order</label>
              <input
                type="number"
                value={catOrder}
                onChange={(e) => setCatOrder(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-zinc-200">
              <input
                type="checkbox"
                checked={catActive}
                onChange={(e) => setCatActive(e.target.checked)}
                className="accent-violet-600 w-4 h-4"
              />
              <span>Visible on Storefront</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
              >
                {catEditId ? 'Update Category' : 'Create Category'}
              </button>
              {catEditId && (
                <button
                  type="button"
                  onClick={() => {
                    setCatEditId(undefined);
                    setCatName('');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-white/5 text-zinc-300 text-sm"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 rounded-2xl bg-[#131318] border border-white/10 divide-y divide-white/10">
            {categories.map((cat) => (
              <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">{cat.name}</p>
                  <p className="text-xs text-zinc-400">
                    Order #{cat.sortOrder} · {cat.isActive ? 'Active' : 'Hidden'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCatEditId(cat.id);
                      setCatName(cat.name);
                      setCatOrder(String(cat.sortOrder));
                      setCatActive(cat.isActive);
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      deleteCategory(cat.id).then(() => notify('ok', 'Category removed.'))
                    }
                    className="min-h-[38px] px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs text-rose-300"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: CUSTOMERS MANAGEMENT */}
      {tab === 'customers' && (
        <div className="rounded-2xl bg-[#131318] border border-white/10 overflow-hidden">
          <div className="p-5 border-b border-white/10">
            <h2 className="font-display text-lg font-bold text-white">
              Registered Customers ({customers.length})
            </h2>
          </div>
          {customers.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-400">
              Customer profiles appear here automatically after they save their address or place an
              order.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {customers.map((c) => {
                const stats = customerStatsMap[c.uid] || { count: 0, spent: 0 };
                return (
                  <div
                    key={c.uid}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">
                        {c.name}{' '}
                        {c.isBlocked && (
                          <span className="text-xs text-rose-400 ml-2">(Blocked)</span>
                        )}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {c.phone || 'No phone'} · {c.email}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {c.address} {c.landmark ? `(${c.landmark})` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right text-xs">
                        <p className="font-mono tabular-nums text-white font-semibold">
                          {stats.count} orders
                        </p>
                        <p className="font-mono tabular-nums text-violet-300">
                          {formatINR(stats.spent)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          toggleCustomerBlock(c.uid, !c.isBlocked).then(() =>
                            notify('ok', c.isBlocked ? 'Customer unblocked.' : 'Customer blocked.')
                          )
                        }
                        className={`min-h-[38px] px-3 rounded-lg text-xs font-medium ${
                          c.isBlocked
                            ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-rose-600/15 text-rose-300 border border-rose-500/30'
                        }`}
                      >
                        {c.isBlocked ? 'Unblock' : 'Block'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 8: STORE, CONTACT, UPI QR & OWNER PASSWORD SECURITY */}
      {tab === 'settings' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl bg-[#131318] border border-white/10 p-5 sm:p-6 space-y-6"
          >
            <h2 className="font-display text-xl font-bold text-white">
              Store Contact, Minimum Order &amp; UPI QR Code
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Store Name</label>
                <input
                  type="text"
                  required
                  value={activeSettings.storeName}
                  onChange={(e) =>
                    setFormSettings({ ...activeSettings, storeName: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Minimum Order Amount (₹ INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={activeSettings.minOrderAmount}
                  onChange={(e) =>
                    setFormSettings({
                      ...activeSettings,
                      minOrderAmount: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Support Call Number</label>
                <input
                  type="text"
                  required
                  value={activeSettings.contactNumber}
                  onChange={(e) =>
                    setFormSettings({ ...activeSettings, contactNumber: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">WhatsApp Support Number</label>
                <input
                  type="text"
                  required
                  value={activeSettings.whatsappNumber}
                  onChange={(e) =>
                    setFormSettings({ ...activeSettings, whatsappNumber: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-400 mb-1">Owner UPI ID</label>
                <input
                  type="text"
                  value={activeSettings.upiId}
                  onChange={(e) => setFormSettings({ ...activeSettings, upiId: e.target.value })}
                  placeholder="Enter your UPI ID (e.g. 8544214141@ybl)"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2 border-t border-white/10">
              <label className="inline-flex items-center gap-2.5 text-sm text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeSettings.codEnabled}
                  onChange={(e) =>
                    setFormSettings({ ...activeSettings, codEnabled: e.target.checked })
                  }
                  className="accent-violet-600 w-4 h-4"
                />
                <span>Enable Cash on Delivery (COD)</span>
              </label>
              <label className="inline-flex items-center gap-2.5 text-sm text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeSettings.onlineUpiEnabled}
                  onChange={(e) =>
                    setFormSettings({ ...activeSettings, onlineUpiEnabled: e.target.checked })
                  }
                  className="accent-violet-600 w-4 h-4"
                />
                <span>Enable Online UPI QR Code Payment</span>
              </label>
            </div>

            {/* UPI QR Code Upload */}
            <div className="rounded-2xl bg-[#09090B] border border-white/10 p-5 flex flex-col sm:flex-row items-center gap-6">
              <div className="w-40 h-40 rounded-xl bg-white p-2 flex items-center justify-center shrink-0">
                {activeSettings.upiQrImageData ? (
                  <img
                    src={activeSettings.upiQrImageData}
                    alt="Uploaded Store UPI QR Code"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center text-zinc-500 text-xs space-y-1">
                    <QrCode className="w-8 h-8 mx-auto text-zinc-400" />
                    <p>No QR Uploaded</p>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white">Store Owner UPI QR Code Image</h3>
                <p className="text-xs text-zinc-400 max-w-md leading-relaxed">
                  Upload your PhonePe, Google Pay, Paytm, or BharatPe QR code image. Customers see
                  this QR code at checkout and submit their 12-digit UTR reference for your manual
                  verification.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{activeSettings.upiQrImageData ? 'Replace UPI QR' : 'Upload UPI QR'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileUpload}
                      className="hidden"
                    />
                  </label>
                  {activeSettings.upiQrImageData && (
                    <button
                      type="button"
                      onClick={() =>
                        setFormSettings({ ...activeSettings, upiQrImageData: '' })
                      }
                      className="min-h-[42px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-rose-300"
                    >
                      Remove QR
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
            >
              {savingSettings ? 'Saving...' : 'Save Store & Payment Settings'}
            </button>
          </form>

          {/* Single-Owner Password Management */}
          <form
            onSubmit={handleChangeOwnerPassword}
            className="rounded-2xl bg-[#131318] border border-white/10 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-violet-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Single Owner Account Security
              </h2>
            </div>
            <p className="text-xs text-zinc-400">
              Owner Login ID: <strong className="text-zinc-200">{ownerSession.ownerIdentifier}</strong>{' '}
              (Single-owner mode active — additional admin registration disabled).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Current Password *</label>
                <input
                  type="password"
                  required
                  value={curPwd}
                  onChange={(e) => setCurPwd(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">New Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Confirm New Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPwd}
                  onChange={(e) => setConfirmNewPwd(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={pwdBusy}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-sm font-semibold"
            >
              {pwdBusy ? 'Updating Password...' : 'Change Owner Password'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 9: FREE ANDROID APK GENERATION & DEPLOYMENT GUIDE */}
      {tab === 'android' && (
        <div className="rounded-2xl bg-[#131318] border border-white/10 p-5 sm:p-6 space-y-6 text-sm text-zinc-300 leading-relaxed">
          <div className="flex items-center gap-3">
            <Truck className="w-5 h-5 text-violet-400" />
            <h2 className="font-display text-xl font-bold text-white">
              Free Android APK Generation &amp; Installation Guide
            </h2>
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-semibold text-white">
              Step 1: Deploy PAPA TRADERS Live on HTTPS
            </h3>
            <p>
              Deploy your app to Firebase Hosting (Free Spark tier) or Cloud Run / any HTTPS host:
            </p>
            <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 font-mono text-xs text-violet-200 overflow-x-auto">
{`npm install
npm run build
npx firebase-tools deploy --only hosting,firestore:rules`}
            </pre>
            <p className="text-xs text-zinc-400">
              In Firebase Console → Authentication → Settings → Authorized Domains, ensure your
              live HTTPS domain is listed.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-semibold text-white">
              Method A (100% Free, Easiest — No Coding Tools Needed): PWABuilder
            </h3>
            <ol className="list-decimal pl-5 space-y-1.5 text-zinc-300">
              <li>
                Open <strong>pwabuilder.com</strong> (free, Microsoft open-source tool) in your browser.
              </li>
              <li>Paste your deployed PAPA TRADERS HTTPS URL and click <strong>Start</strong>.</li>
              <li>Click <strong>Package For Stores</strong> → select <strong>Android</strong>.</li>
              <li>
                Keep Package ID (e.g. <code>com.papatraders.app</code>) and App Name{' '}
                <strong>PAPA TRADERS</strong>, then click <strong>Download Package</strong>.
              </li>
              <li>
                Unzip the downloaded ZIP — inside is a signed <code>.apk</code> file ready for any
                Android phone, completely free!
              </li>
            </ol>
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-semibold text-white">
              Method B (100% Free CLI): Google Bubblewrap (Trusted Web Activity APK)
            </h3>
            <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 font-mono text-xs text-violet-200 overflow-x-auto">
{`npm install -g @bubblewrap/cli
bubblewrap init --manifest https://YOUR_DEPLOYED_DOMAIN/manifest.webmanifest
bubblewrap build`}
            </pre>
            <p className="text-xs text-zinc-400">
              Free &amp; official Google tool. Generates <code>app-release-signed.apk</code> for
              direct WhatsApp/USB sharing and installation.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-semibold text-white">
              Method C (100% Free Offline Bundle): Capacitor + Android Studio
            </h3>
            <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 font-mono text-xs text-violet-200 overflow-x-auto">
{`npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "PAPA TRADERS" "com.papatraders.app" --web-dir dist
npm run build
npx cap add android
npx cap sync android
npx cap open android`}
            </pre>
            <p className="text-xs text-zinc-400">
              In free Android Studio: click <strong>Build → Build Bundle(s) / APK(s) → Build APK(s)</strong>.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
