export type ProductUnit =
  | 'per truck'
  | 'per ton'
  | 'per bag'
  | 'per piece'
  | 'per cubic foot'
  | 'per tractor';

export const PRODUCT_UNITS: ProductUnit[] = [
  'per truck',
  'per ton',
  'per bag',
  'per piece',
  'per cubic foot',
  'per tractor',
];

export type PaymentMethod = 'COD' | 'UPI_QR';

export type PaymentStatus =
  | 'cod_pending'
  | 'pending_verification'
  | 'verified'
  | 'rejected';

export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'dispatched'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export interface DistanceSlab {
  id: string;
  minKm: number;
  maxKm: number;
  charge: number;
  label: string;
}

export type DistanceSource =
  | 'google_routes'
  | 'gps_haversine'
  | 'manual_slab'
  | 'admin_override'
  | 'unavailable';

export interface DeliveryEstimate {
  deliveryLat: number;
  deliveryLng: number;
  distanceKm: number;
  distanceSource: DistanceSource;
  selectedSlabId?: string;
  durationText?: string;
  formattedAddress?: string;
}

export interface StoreSettings {
  storeName: string;
  location: string;
  storeLat: number;
  storeLng: number;
  hasStoreCoordinates: boolean;
  contactNumber: string;
  whatsappNumber: string;
  deliveryCharge: number;
  freeDeliveryAbove: number;
  minOrderAmount: number;
  deliverySlabs: DistanceSlab[];
  codEnabled: boolean;
  onlineUpiEnabled: boolean;
  upiId: string;
  upiQrImageData: string;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  description: string;
  price: number;
  unit: ProductUnit;
  minQty: number;
  stockQty: number;
  inStock: boolean;
  imageUrl: string;
  isFeatured: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  unit: ProductUnit;
  price: number;
  minQty: number;
  stockQty: number;
  imageUrl: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  unit: ProductUnit;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface CustomerProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  landmark: string;
  isBlocked: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  landmark: string;
  deliveryLat?: number;
  deliveryLng?: number;
  distanceKm?: number;
  distanceSource?: DistanceSource;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  upiRefNumber: string;
  orderStatus: OrderStatus;
  adminNote: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface OwnerSessionState {
  loading: boolean;
  isSetupComplete: boolean;
  isAuthenticated: boolean;
  ownerIdentifier: string;
}
