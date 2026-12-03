import type {
  Category,
  DistanceSlab,
  Product,
  StoreSettings,
} from '../types';

export const HERO_YARD_IMAGE =
  '/src/assets/images/hero_construction_yard_1795961376656.jpg';

// Do not hardcode delivery prices or owner store location: owner sets and updates both himself.
export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'PAPA TRADERS',
  location: '',
  storeLat: 0,
  storeLng: 0,
  hasStoreCoordinates: false,
  contactNumber: '8544214141',
  whatsappNumber: '8544214141',
  deliveryCharge: 0,
  freeDeliveryAbove: 0,
  minOrderAmount: 0,
  deliverySlabs: [],
  codEnabled: true,
  onlineUpiEnabled: true,
  upiId: '',
  upiQrImageData: '',
};

export const DEFAULT_CATEGORIES: Omit<Category, 'createdAt' | 'updatedAt'>[] = [
  { id: 'cat_sand', name: 'Sand (Balu)', slug: 'sand-balu', sortOrder: 1, isActive: true },
  { id: 'cat_gravel', name: 'Gravel (Gitti)', slug: 'gravel-gitti', sortOrder: 2, isActive: true },
  { id: 'cat_cement', name: 'Cement', slug: 'cement', sortOrder: 3, isActive: true },
  { id: 'cat_steel', name: 'Steel', slug: 'steel', sortOrder: 4, isActive: true },
  { id: 'cat_bricks', name: 'Bricks', slug: 'bricks', sortOrder: 5, isActive: true },
  { id: 'cat_stone', name: 'Stone', slug: 'stone', sortOrder: 6, isActive: true },
  { id: 'cat_other', name: 'Other Materials', slug: 'other-materials', sortOrder: 7, isActive: true },
];

export const DEFAULT_PRODUCTS: Omit<Product, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'prod_sone_sand_cft',
    name: 'Koilwar Sone River Sand (Lal Balu)',
    categoryId: 'cat_sand',
    categoryName: 'Sand (Balu)',
    description:
      'Clean, coarse golden-red Sone river sand ideal for RCC slab casting, beam concrete, and heavy plastering. Screened and moisture-balanced.',
    price: 72,
    unit: 'per cubic foot',
    minQty: 100,
    stockQty: 12000,
    inStock: true,
    imageUrl: '/src/assets/images/prod_river_sand_1795961377465.jpg',
    isFeatured: true,
  },
  {
    id: 'prod_gravel_20mm',
    name: 'Black Granite Crushed Gravel 20mm (Gitti)',
    categoryId: 'cat_gravel',
    categoryName: 'Gravel (Gitti)',
    description:
      'High-strength angular 20mm crushed stone aggregate (Pakur / Mirzapur grade) for RCC columns, foundations, and structural slabs.',
    price: 78,
    unit: 'per cubic foot',
    minQty: 100,
    stockQty: 10000,
    inStock: true,
    imageUrl: '/src/assets/images/prod_stone_gravel_1795961377409.jpg',
    isFeatured: true,
  },
  {
    id: 'prod_ppc_cement',
    name: 'Heavy-Duty PPC / OPC Cement (50 kg)',
    categoryId: 'cat_cement',
    categoryName: 'Cement',
    description:
      'Fresh-batch 50 kg moisture-sealed bags suitable for structural RCC, masonry, and smooth waterproof plaster across Bihar weather conditions.',
    price: 395,
    unit: 'per bag',
    minQty: 10,
    stockQty: 1800,
    inStock: true,
    imageUrl: '/src/assets/images/prod_portland_cement_1795961377337.jpg',
    isFeatured: true,
  },
  {
    id: 'prod_tmt_steel',
    name: 'Fe-550D Ribbed TMT Steel Bars (8mm–16mm)',
    categoryId: 'cat_steel',
    categoryName: 'Steel',
    description:
      'Earthquake-resistant Fe-550D thermo-mechanically treated reinforcement bars with superior ductility and concrete bonding grip.',
    price: 64500,
    unit: 'per ton',
    minQty: 1,
    stockQty: 45,
    inStock: true,
    imageUrl: '/src/assets/images/prod_tmt_steel_1795961378805.jpg',
    isFeatured: true,
  },
  {
    id: 'prod_red_bricks',
    name: 'No. 1 Kiln-Fired Red Clay Bricks (Eent)',
    categoryId: 'cat_bricks',
    categoryName: 'Bricks',
    description:
      'First-class well-baked red clay bricks with sharp edges, metallic ring test pass, and low water absorption for load-bearing walls.',
    price: 9,
    unit: 'per piece',
    minQty: 1000,
    stockQty: 85000,
    inStock: true,
    imageUrl: '/src/assets/images/prod_red_bricks_1795961378734.jpg',
    isFeatured: true,
  },
  {
    id: 'prod_sand_tractor',
    name: 'White / Plaster Sand (Full Tractor Load)',
    categoryId: 'cat_sand',
    categoryName: 'Sand (Balu)',
    description:
      'Fine washed Gandak/plaster sand delivered directly by full hydraulic tractor trolley to your construction site.',
    price: 5400,
    unit: 'per tractor',
    minQty: 1,
    stockQty: 40,
    inStock: true,
    imageUrl: '/src/assets/images/prod_river_sand_1795961377465.jpg',
    isFeatured: false,
  },
  {
    id: 'prod_stone_boulder',
    name: 'Hard Granite Foundation Stone Boulder',
    categoryId: 'cat_stone',
    categoryName: 'Stone',
    description:
      'Heavy-grade granite boulders and soling stones for deep plinth filling, boundary retaining walls, and road base work.',
    price: 16500,
    unit: 'per truck',
    minQty: 1,
    stockQty: 25,
    inStock: true,
    imageUrl: 'svg://stone-boulder',
    isFeatured: false,
  },
  {
    id: 'prod_binding_wire',
    name: 'Annealed Steel Binding Wire & Cover Blocks',
    categoryId: 'cat_other',
    categoryName: 'Other Materials',
    description:
      '20-gauge flexible MS binding wire bundle with PVC/concrete cover blocks for clean rebar tying on site.',
    price: 95,
    unit: 'per piece',
    minQty: 5,
    stockQty: 600,
    inStock: true,
    imageUrl: 'svg://binding-wire',
    isFeatured: false,
  },
];

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'category';
}

export function sanitizeId(prefix: string, raw?: string): string {
  const base = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${base || 'item'}_${rand}`;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function sortDistanceSlabs(slabs: DistanceSlab[]): DistanceSlab[] {
  return [...slabs].sort((a, b) => a.minKm - b.minKm || a.maxKm - b.maxKm);
}

export function calculateDeliveryForDistance(params: {
  distanceKm: number | null;
  selectedSlabId?: string;
  subtotal: number;
  settings: StoreSettings;
}): {
  fee: number;
  matchedSlab: DistanceSlab | null;
  isFreeByThreshold: boolean;
  beyondMaxSlab: boolean;
} {
  const { distanceKm, selectedSlabId, subtotal, settings } = params;

  if (settings.freeDeliveryAbove > 0 && subtotal >= settings.freeDeliveryAbove) {
    return {
      fee: 0,
      matchedSlab: null,
      isFreeByThreshold: true,
      beyondMaxSlab: false,
    };
  }

  const sortedSlabs = sortDistanceSlabs(settings.deliverySlabs || []);

  if (selectedSlabId) {
    const manual = sortedSlabs.find((s) => s.id === selectedSlabId) || null;
    if (manual) {
      return {
        fee: Math.max(0, Number(manual.charge) || 0),
        matchedSlab: manual,
        isFreeByThreshold: false,
        beyondMaxSlab: false,
      };
    }
  }

  if (distanceKm !== null && Number.isFinite(distanceKm) && distanceKm >= 0 && sortedSlabs.length > 0) {
    const exact = sortedSlabs.find(
      (s) => distanceKm >= s.minKm && distanceKm <= s.maxKm
    );
    if (exact) {
      return {
        fee: Math.max(0, Number(exact.charge) || 0),
        matchedSlab: exact,
        isFreeByThreshold: false,
        beyondMaxSlab: false,
      };
    }
    const highest = sortedSlabs[sortedSlabs.length - 1];
    if (distanceKm > highest.maxKm) {
      const fallbackCharge =
        settings.deliveryCharge > 0 ? settings.deliveryCharge : highest.charge;
      return {
        fee: Math.max(0, Number(fallbackCharge) || 0),
        matchedSlab: highest,
        isFreeByThreshold: false,
        beyondMaxSlab: true,
      };
    }
  }

  return {
    fee: Math.max(0, Number(settings.deliveryCharge) || 0),
    matchedSlab: null,
    isFreeByThreshold: false,
    beyondMaxSlab: false,
  };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 720,
  maxChars = 240000
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.src = dataUrl;
  });

  let width = img.naturalWidth || maxDimension;
  let height = img.naturalHeight || maxDimension;
  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing unavailable in this browser.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.82;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > maxChars && quality > 0.35) {
    quality -= 0.12;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > maxChars) {
    throw new Error('Image is still too large after compression. Please select a smaller image.');
  }
  return result;
}
