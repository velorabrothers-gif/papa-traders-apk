import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './firebase';
import {
  calculateDeliveryForDistance,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
  sanitizeId,
  slugify,
} from './defaults';
import type {
  CartItem,
  Category,
  CustomerProfile,
  DeliveryEstimate,
  DistanceSlab,
  DistanceSource,
  Order,
  OrderStatus,
  OwnerSessionState,
  PaymentMethod,
  PaymentStatus,
  Product,
  StoreSettings,
} from '../types';

const CART_STORAGE_KEY = 'papa_traders_cart_v1';

const DEFAULT_DELIVERY_ESTIMATE: DeliveryEstimate = {
  deliveryLat: 0,
  deliveryLng: 0,
  distanceKm: 0,
  distanceSource: 'unavailable',
};

interface StoreContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isCloudDbAuthorized: boolean;
  ownerSession: OwnerSessionState;
  mapsApiKey: string;
  isSeeded: boolean;
  loadingCatalog: boolean;
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  orders: Order[];
  customers: CustomerProfile[];
  myProfile: CustomerProfile | null;
  cart: CartItem[];
  cartSubtotal: number;
  deliveryEstimate: DeliveryEstimate;
  setDeliveryEstimate: (next: DeliveryEstimate) => void;
  deliveryFee: number;
  matchedSlab: DistanceSlab | null;
  isFreeByThreshold: boolean;
  beyondMaxSlab: boolean;
  cartTotal: number;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshOwnerStatus: () => Promise<void>;
  setupOwnerAccount: (identifier: string, password: string) => Promise<void>;
  loginOwnerAccount: (identifier: string, password: string) => Promise<void>;
  changeOwnerPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logoutOwnerAccount: () => Promise<void>;
  addToCart: (product: Product, qty?: number) => void;
  updateCartQty: (productId: string, qty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  saveCustomerProfile: (data: {
    name: string;
    phone: string;
    address: string;
    landmark: string;
  }) => Promise<void>;
  placeOrder: (payload: {
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    landmark: string;
    paymentMethod: PaymentMethod;
    upiRefNumber: string;
  }) => Promise<string>;
  cancelMyOrder: (orderId: string) => Promise<void>;
  resubmitUpiRef: (orderId: string, upiRefNumber: string) => Promise<void>;
  // Admin Operations
  seedInitialCatalog: () => Promise<void>;
  saveStoreSettings: (next: StoreSettings) => Promise<void>;
  saveCategory: (cat: { id?: string; name: string; sortOrder: number; isActive: boolean }) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  saveProduct: (prod: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  updateOrderAdmin: (
    orderId: string,
    updates: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      adminNote?: string;
      distanceKm?: number;
      distanceSource?: DistanceSource;
      deliveryCharge?: number;
      totalAmount?: number;
    }
  ) => Promise<void>;
  toggleCustomerBlock: (customerId: string, isBlocked: boolean) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [ownerSession, setOwnerSession] = useState<OwnerSessionState>({
    loading: true,
    isSetupComplete: false,
    isAuthenticated: false,
    ownerIdentifier: '',
  });
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );

  const [settingsDoc, setSettingsDoc] = useState<StoreSettings | null>(null);
  const [categoriesDocs, setCategoriesDocs] = useState<Category[]>([]);
  const [productsDocs, setProductsDocs] = useState<Product[]>([]);
  const [hasLoadedSettings, setHasLoadedSettings] = useState(false);
  const [hasLoadedCatalog, setHasLoadedCatalog] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [myProfile, setMyProfile] = useState<CustomerProfile | null>(null);
  const [seedingAttempted, setSeedingAttempted] = useState(false);
  const [deliveryEstimate, setDeliveryEstimate] = useState<DeliveryEstimate>(
    DEFAULT_DELIVERY_ESTIMATE
  );

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore corrupt storage
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const refreshOwnerStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/status', { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as {
          isSetupComplete?: boolean;
          isAuthenticated?: boolean;
          ownerIdentifier?: string;
        };
        setOwnerSession({
          loading: false,
          isSetupComplete: Boolean(data.isSetupComplete),
          isAuthenticated: Boolean(data.isAuthenticated),
          ownerIdentifier: data.ownerIdentifier || '',
        });
        return;
      }
    } catch {
      // Server status check failed gracefully
    }
    setOwnerSession((prev) => ({ ...prev, loading: false }));
  }, []);

  useEffect(() => {
    refreshOwnerStatus();
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (data?.apiKey) {
          setMapsApiKey(data.apiKey);
        }
      })
      .catch(() => {
        // Ignore config fetch errors
      });
  }, [refreshOwnerStatus]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isCloudDbAuthorized = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    return user.email === PRIMARY_ADMIN_EMAIL;
  }, [user]);

  const isAdmin = ownerSession.isAuthenticated && isCloudDbAuthorized;

  // Lock single-owner identity into Firestore /ownerConfig/single when both Owner session & Firebase Owner Auth are active
  useEffect(() => {
    if (!authReady || !user || !isCloudDbAuthorized || !ownerSession.isAuthenticated || !ownerSession.ownerIdentifier) {
      return;
    }
    setDoc(doc(db, 'ownerConfig', 'single'), {
      ownerUid: user.uid,
      ownerEmail: user.email || PRIMARY_ADMIN_EMAIL,
      ownerIdentifier: ownerSession.ownerIdentifier.slice(0, 100),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Ignore silent lock sync errors
    });
  }, [authReady, user, isCloudDbAuthorized, ownerSession.isAuthenticated, ownerSession.ownerIdentifier]);

  // Public listeners: storeSettings, categories, products
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'storeSettings', 'main'),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data() as Partial<StoreSettings>;
          setSettingsDoc({
            ...DEFAULT_STORE_SETTINGS,
            ...raw,
            storeLat: Number(raw.storeLat) || 0,
            storeLng: Number(raw.storeLng) || 0,
            hasStoreCoordinates: Boolean(raw.hasStoreCoordinates),
            deliverySlabs: Array.isArray(raw.deliverySlabs) ? raw.deliverySlabs : [],
          });
        } else {
          setSettingsDoc(null);
        }
        setHasLoadedSettings(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'storeSettings/main');
      }
    );

    const unsubCategories = onSnapshot(
      query(collection(db, 'categories'), orderBy('sortOrder', 'asc')),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Category, 'id'>), id: d.id }));
        setCategoriesDocs(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'categories');
      }
    );

    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Product, 'id'>), id: d.id }));
        setProductsDocs(list);
        setHasLoadedCatalog(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'products');
      }
    );

    return () => {
      unsubSettings();
      unsubCategories();
      unsubProducts();
    };
  }, []);

  // Authenticated listener: customer profile
  useEffect(() => {
    if (!authReady || !user) {
      setMyProfile(null);
      return;
    }
    const unsubProfile = onSnapshot(
      doc(db, 'customers', user.uid),
      (snap) => {
        setMyProfile(snap.exists() ? (snap.data() as CustomerProfile) : null);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `customers/${user.uid}`);
      }
    );
    return () => unsubProfile();
  }, [authReady, user]);

  // Authenticated listener: orders (authorized owner sees all, customer sees own)
  useEffect(() => {
    if (!authReady || !user) {
      setOrders([]);
      return;
    }
    const q = isCloudDbAuthorized
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'))
      : query(
          collection(db, 'orders'),
          where('customerId', '==', user.uid),
          orderBy('createdAt', 'desc')
        );
    const unsubOrders = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Order, 'id'>), id: d.id }));
        setOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return () => unsubOrders();
  }, [authReady, user, isCloudDbAuthorized]);

  // Admin listener: all customers
  useEffect(() => {
    if (!authReady || !user || !isCloudDbAuthorized) {
      setCustomers([]);
      return;
    }
    const unsubCustomers = onSnapshot(
      collection(db, 'customers'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CustomerProfile);
        setCustomers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'customers');
      }
    );
    return () => unsubCustomers();
  }, [authReady, user, isCloudDbAuthorized]);

  const seedInitialCatalog = async () => {
    if (!isCloudDbAuthorized) return;
    try {
      const batch = writeBatch(db);
      const settingsRef = doc(db, 'storeSettings', 'main');
      const settingsSnap = await getDoc(settingsRef);
      if (!settingsSnap.exists()) {
        batch.set(settingsRef, {
          ...DEFAULT_STORE_SETTINGS,
          updatedAt: serverTimestamp(),
        });
      }

      if (categoriesDocs.length === 0) {
        for (const cat of DEFAULT_CATEGORIES) {
          batch.set(doc(db, 'categories', cat.id), {
            name: cat.name,
            slug: cat.slug,
            sortOrder: cat.sortOrder,
            isActive: cat.isActive,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (productsDocs.length === 0) {
        for (const prod of DEFAULT_PRODUCTS) {
          batch.set(doc(db, 'products', prod.id), {
            name: prod.name,
            categoryId: prod.categoryId,
            categoryName: prod.categoryName,
            description: prod.description,
            price: prod.price,
            unit: prod.unit,
            minQty: prod.minQty,
            stockQty: prod.stockQty,
            inStock: prod.inStock,
            imageUrl: prod.imageUrl,
            isFeatured: prod.isFeatured,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/catalog_seed');
    }
  };

  // Auto-seed once when authorized owner connects Cloud DB on a fresh database
  useEffect(() => {
    if (
      authReady &&
      isCloudDbAuthorized &&
      hasLoadedSettings &&
      hasLoadedCatalog &&
      !seedingAttempted &&
      (!settingsDoc || categoriesDocs.length === 0 || productsDocs.length === 0)
    ) {
      setSeedingAttempted(true);
      seedInitialCatalog();
    }
  }, [
    authReady,
    isCloudDbAuthorized,
    hasLoadedSettings,
    hasLoadedCatalog,
    seedingAttempted,
    settingsDoc,
    categoriesDocs.length,
    productsDocs.length,
  ]);

  const settings: StoreSettings = settingsDoc || DEFAULT_STORE_SETTINGS;
  const isSeeded = Boolean(settingsDoc && productsDocs.length > 0);
  const categories: Category[] =
    categoriesDocs.length > 0
      ? categoriesDocs
      : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  const products: Product[] =
    productsDocs.length > 0
      ? productsDocs
      : hasLoadedCatalog
      ? DEFAULT_PRODUCTS.map((p) => ({ ...p }))
      : [];

  const signIn = async () => {
    await signInWithGoogle();
  };

  const signOut = async () => {
    await signOutUser();
  };

  // --- Single Owner Account Auth Methods ---
  const setupOwnerAccount = async (identifier: string, password: string) => {
    const res = await fetch('/api/owner/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ identifier, password }),
    });
    const data = (await res.json()) as { ok?: boolean; ownerIdentifier?: string; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Failed to create owner account.');
    }
    setOwnerSession({
      loading: false,
      isSetupComplete: true,
      isAuthenticated: true,
      ownerIdentifier: data.ownerIdentifier || identifier,
    });
  };

  const loginOwnerAccount = async (identifier: string, password: string) => {
    const res = await fetch('/api/owner/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ identifier, password }),
    });
    const data = (await res.json()) as { ok?: boolean; ownerIdentifier?: string; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Invalid login credentials.');
    }
    setOwnerSession({
      loading: false,
      isSetupComplete: true,
      isAuthenticated: true,
      ownerIdentifier: data.ownerIdentifier || identifier,
    });
  };

  const changeOwnerPassword = async (currentPassword: string, newPassword: string) => {
    const res = await fetch('/api/owner/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Unable to change password.');
    }
  };

  const logoutOwnerAccount = async () => {
    await fetch('/api/owner/logout', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    setOwnerSession((prev) => ({
      ...prev,
      isAuthenticated: false,
      ownerIdentifier: '',
    }));
  };

  const addToCart = (product: Product, qty?: number) => {
    if (!product.inStock || product.stockQty <= 0) return;
    const addAmt = Math.max(product.minQty, qty ?? product.minQty);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = Math.min(product.stockQty, existing.quantity + addAmt);
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: nextQty, price: product.price } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          price: product.price,
          minQty: product.minQty,
          stockQty: product.stockQty,
          imageUrl: product.imageUrl,
          quantity: Math.min(product.stockQty, addAmt),
        },
      ];
    });
  };

  const updateCartQty = (productId: string, qty: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          if (qty <= 0) return null;
          const clamped = Math.max(item.minQty, Math.min(item.stockQty, Math.round(qty)));
          return { ...item, quantity: clamped };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setDeliveryEstimate(DEFAULT_DELIVERY_ESTIMATE);
  };

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const deliveryCalculation = useMemo(() => {
    if (cart.length === 0) {
      return {
        fee: 0,
        matchedSlab: null,
        isFreeByThreshold: false,
        beyondMaxSlab: false,
      };
    }
    const hasCalculatedDist =
      deliveryEstimate.distanceSource !== 'unavailable' && deliveryEstimate.distanceKm >= 0;
    return calculateDeliveryForDistance({
      distanceKm: hasCalculatedDist ? deliveryEstimate.distanceKm : null,
      selectedSlabId: deliveryEstimate.selectedSlabId,
      subtotal: cartSubtotal,
      settings,
    });
  }, [cart.length, cartSubtotal, deliveryEstimate, settings]);

  const deliveryFee = deliveryCalculation.fee;
  const cartTotal = cartSubtotal + deliveryFee;

  const saveCustomerProfile = async (data: {
    name: string;
    phone: string;
    address: string;
    landmark: string;
  }) => {
    if (!user) throw new Error('Please sign in to save your profile.');
    const path = `customers/${user.uid}`;
    const ref = doc(db, 'customers', user.uid);
    const cleanName = data.name.trim().slice(0, 100);
    const cleanPhone = data.phone.trim().slice(0, 20);
    const cleanAddress = data.address.trim().slice(0, 350);
    const cleanLandmark = data.landmark.trim().slice(0, 150);

    try {
      if (myProfile) {
        await updateDoc(ref, {
          name: cleanName,
          phone: cleanPhone,
          address: cleanAddress,
          landmark: cleanLandmark,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid: user.uid,
          name: cleanName,
          email: (user.email || '').slice(0, 150),
          phone: cleanPhone,
          address: cleanAddress,
          landmark: cleanLandmark,
          isBlocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const placeOrder = async (payload: {
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    landmark: string;
    paymentMethod: PaymentMethod;
    upiRefNumber: string;
  }): Promise<string> => {
    if (!user) throw new Error('Please sign in with Google before placing an order.');
    if (myProfile?.isBlocked) {
      throw new Error('Your account is currently restricted from placing orders. Contact store support.');
    }
    if (cart.length === 0) throw new Error('Your cart is empty.');
    if (cartSubtotal < settings.minOrderAmount) {
      throw new Error(`Minimum order subtotal is ₹${settings.minOrderAmount}.`);
    }

    const orderId = sanitizeId('ord', user.uid.slice(0, 8));
    const randDigits = Math.floor(1000 + Math.random() * 9000);
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const orderNumber = `PT-${ymd}-${randDigits}`;

    const cleanItems = cart.slice(0, 30).map((item) => ({
      productId: item.productId,
      name: item.name.slice(0, 120),
      unit: item.unit,
      price: item.price,
      quantity: item.quantity,
      subtotal: item.price * item.quantity,
    }));

    const isUpi = payload.paymentMethod === 'UPI_QR';
    const cleanRef = isUpi ? payload.upiRefNumber.trim().slice(0, 60) : '';
    if (isUpi && cleanRef.length < 6) {
      throw new Error('Please enter a valid UPI Transaction / UTR Reference Number (minimum 6 characters).');
    }

    const safeLat = Math.max(-90, Math.min(90, Number(deliveryEstimate.deliveryLat) || 0));
    const safeLng = Math.max(-180, Math.min(180, Number(deliveryEstimate.deliveryLng) || 0));
    const safeDistKm = Math.max(0, Math.min(2000, Number(deliveryEstimate.distanceKm) || 0));

    const orderDoc = {
      orderNumber,
      customerId: user.uid,
      customerName: payload.customerName.trim().slice(0, 100),
      customerPhone: payload.customerPhone.trim().slice(0, 20),
      deliveryAddress: payload.deliveryAddress.trim().slice(0, 350),
      landmark: payload.landmark.trim().slice(0, 150),
      deliveryLat: safeLat,
      deliveryLng: safeLng,
      distanceKm: safeDistKm,
      distanceSource: deliveryEstimate.distanceSource,
      items: cleanItems,
      subtotal: cartSubtotal,
      deliveryCharge: deliveryFee,
      totalAmount: cartTotal,
      paymentMethod: payload.paymentMethod,
      paymentStatus: isUpi ? ('pending_verification' as const) : ('cod_pending' as const),
      upiRefNumber: cleanRef,
      orderStatus: 'pending' as const,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'orders', orderId), orderDoc);
      await saveCustomerProfile({
        name: payload.customerName,
        phone: payload.customerPhone,
        address: payload.deliveryAddress,
        landmark: payload.landmark,
      });
      clearCart();
      return orderNumber;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const cancelMyOrder = async (orderId: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        orderStatus: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const resubmitUpiRef = async (orderId: string, upiRefNumber: string) => {
    const clean = upiRefNumber.trim().slice(0, 60);
    if (clean.length < 6) {
      throw new Error('UPI reference must be at least 6 characters.');
    }
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        upiRefNumber: clean,
        paymentStatus: 'pending_verification',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  // --- Admin Mutations ---
  const saveStoreSettings = async (next: StoreSettings) => {
    if (!isCloudDbAuthorized) {
      throw new Error('Connect the authorized owner Google account to save settings to Cloud DB.');
    }
    const cleanSlabs: DistanceSlab[] = (next.deliverySlabs || []).slice(0, 25).map((slab) => ({
      id: slab.id || sanitizeId('slab', 'range'),
      minKm: Math.max(0, Number(slab.minKm) || 0),
      maxKm: Math.max(0, Number(slab.maxKm) || 0),
      charge: Math.max(0, Number(slab.charge) || 0),
      label: String(slab.label || '').trim().slice(0, 60),
    }));

    const storeLat = Math.max(-90, Math.min(90, Number(next.storeLat) || 0));
    const storeLng = Math.max(-180, Math.min(180, Number(next.storeLng) || 0));

    try {
      await setDoc(doc(db, 'storeSettings', 'main'), {
        storeName: next.storeName.trim().slice(0, 80) || 'PAPA TRADERS',
        location: next.location.trim().slice(0, 200),
        storeLat,
        storeLng,
        hasStoreCoordinates: Boolean(next.hasStoreCoordinates && (storeLat !== 0 || storeLng !== 0)),
        contactNumber: next.contactNumber.trim().slice(0, 20),
        whatsappNumber: next.whatsappNumber.trim().slice(0, 20),
        deliveryCharge: Math.max(0, Number(next.deliveryCharge) || 0),
        freeDeliveryAbove: Math.max(0, Number(next.freeDeliveryAbove) || 0),
        minOrderAmount: Math.max(0, Number(next.minOrderAmount) || 0),
        deliverySlabs: cleanSlabs,
        codEnabled: Boolean(next.codEnabled),
        onlineUpiEnabled: Boolean(next.onlineUpiEnabled),
        upiId: next.upiId.trim().slice(0, 100),
        upiQrImageData: next.upiQrImageData.slice(0, 450000),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/main');
    }
  };

  const saveCategory = async (cat: {
    id?: string;
    name: string;
    sortOrder: number;
    isActive: boolean;
  }) => {
    const id = cat.id || sanitizeId('cat', cat.name);
    const ref = doc(db, 'categories', id);
    const cleanName = cat.name.trim().slice(0, 60);
    const cleanSlug = slugify(cleanName);
    try {
      const existing = categoriesDocs.find((c) => c.id === id);
      if (existing) {
        await updateDoc(ref, {
          name: cleanName,
          slug: cleanSlug,
          sortOrder: Math.max(0, Number(cat.sortOrder) || 0),
          isActive: Boolean(cat.isActive),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          name: cleanName,
          slug: cleanSlug,
          sortOrder: Math.max(0, Number(cat.sortOrder) || 0),
          isActive: Boolean(cat.isActive),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
    }
  };

  const deleteCategory = async (categoryId: string) => {
    try {
      await deleteDoc(doc(db, 'categories', categoryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
    }
  };

  const saveProduct = async (
    prod: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => {
    const id = prod.id || sanitizeId('prod', prod.name);
    const ref = doc(db, 'products', id);
    const payload = {
      name: prod.name.trim().slice(0, 120),
      categoryId: prod.categoryId,
      categoryName: prod.categoryName.trim().slice(0, 60),
      description: prod.description.trim().slice(0, 1000),
      price: Math.max(1, Number(prod.price) || 1),
      unit: prod.unit,
      minQty: Math.max(1, Number(prod.minQty) || 1),
      stockQty: Math.max(0, Number(prod.stockQty) || 0),
      inStock: Boolean(prod.inStock),
      imageUrl: (prod.imageUrl || '').slice(0, 450000),
      isFeatured: Boolean(prod.isFeatured),
    };
    try {
      const existing = productsDocs.find((p) => p.id === id);
      if (existing) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
    }
  };

  const deleteProduct = async (productId: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
    }
  };

  const updateOrderAdmin = async (
    orderId: string,
    updates: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      adminNote?: string;
      distanceKm?: number;
      distanceSource?: DistanceSource;
      deliveryCharge?: number;
      totalAmount?: number;
    }
  ) => {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.orderStatus !== undefined) cleanUpdates.orderStatus = updates.orderStatus;
    if (updates.paymentStatus !== undefined) cleanUpdates.paymentStatus = updates.paymentStatus;
    if (updates.adminNote !== undefined) {
      cleanUpdates.adminNote = updates.adminNote.trim().slice(0, 300);
    }
    if (updates.distanceKm !== undefined) {
      cleanUpdates.distanceKm = Math.max(0, Math.min(2000, Number(updates.distanceKm) || 0));
    }
    if (updates.distanceSource !== undefined) {
      cleanUpdates.distanceSource = updates.distanceSource;
    }
    if (updates.deliveryCharge !== undefined) {
      cleanUpdates.deliveryCharge = Math.max(0, Number(updates.deliveryCharge) || 0);
    }
    if (updates.totalAmount !== undefined) {
      cleanUpdates.totalAmount = Math.max(1, Number(updates.totalAmount) || 1);
    }
    try {
      await updateDoc(doc(db, 'orders', orderId), cleanUpdates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const toggleCustomerBlock = async (customerId: string, isBlocked: boolean) => {
    try {
      await updateDoc(doc(db, 'customers', customerId), {
        isBlocked,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `customers/${customerId}`);
    }
  };

  return (
    <StoreContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isCloudDbAuthorized,
        ownerSession,
        mapsApiKey,
        isSeeded,
        loadingCatalog: !hasLoadedCatalog,
        settings,
        categories,
        products,
        orders,
        customers,
        myProfile,
        cart,
        cartSubtotal,
        deliveryEstimate,
        setDeliveryEstimate,
        deliveryFee,
        matchedSlab: deliveryCalculation.matchedSlab,
        isFreeByThreshold: deliveryCalculation.isFreeByThreshold,
        beyondMaxSlab: deliveryCalculation.beyondMaxSlab,
        cartTotal,
        signIn,
        signOut,
        refreshOwnerStatus,
        setupOwnerAccount,
        loginOwnerAccount,
        changeOwnerPassword,
        logoutOwnerAccount,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        saveCustomerProfile,
        placeOrder,
        cancelMyOrder,
        resubmitUpiRef,
        seedInitialCatalog,
        saveStoreSettings,
        saveCategory,
        deleteCategory,
        saveProduct,
        deleteProduct,
        updateOrderAdmin,
        toggleCustomerBlock,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
