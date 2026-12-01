import type {
  BrandId,
  MobileBrand,
  NewMobileInput,
  OrderConfirmation,
  OrderStatus,
  PhoneCategory,
  PhoneModel,
  UpdateMobileInput,
} from '../types/store.ts';
import { isSafeImageUrl, sanitizeGalleryImages } from './gallery.ts';

export type CatalogSortKey = 'savings' | 'price-asc' | 'price-desc' | 'newest';

export interface CatalogFilterOptions {
  brandId: BrandId | 'all';
  category: PhoneCategory | 'all';
  query: string;
  sortBy: CatalogSortKey;
}

export interface FlattenedPhoneEntry {
  brand: MobileBrand;
  model: PhoneModel;
  savingsAmount: number;
  savingsPercent: number;
}

const DEFAULT_FALLBACK_IMAGE = '/src/assets/images/phone_apple_titanium_1796014472620.jpg';

/**
 * Flattens all brands' mobile models, applies search/brand/category filtering, and sorts deterministically.
 */
export function filterAndSortCatalog(
  brands: MobileBrand[],
  options: CatalogFilterOptions
): FlattenedPhoneEntry[] {
  const q = options.query.trim().toLowerCase();
  const list: FlattenedPhoneEntry[] = [];

  for (const brand of brands) {
    if (options.brandId !== 'all' && brand.id !== options.brandId) continue;

    for (const model of brand.models) {
      if (options.category !== 'all' && model.category !== options.category) continue;

      if (q) {
        const haystack =
          `${brand.name} ${model.name} ${model.category} ${model.specs.processor} ${model.specs.display} ${model.specs.camera}`.toLowerCase();
        if (!haystack.includes(q)) continue;
      }

      const savingsAmount = Math.max(0, model.firstHandPrice - model.secondHandPrice);
      const savingsPercent =
        model.firstHandPrice > 0
          ? Math.round((savingsAmount / model.firstHandPrice) * 100)
          : 0;

      list.push({ brand, model, savingsAmount, savingsPercent });
    }
  }

  switch (options.sortBy) {
    case 'price-asc':
      return list.sort((a, b) => a.model.secondHandPrice - b.model.secondHandPrice);
    case 'price-desc':
      return list.sort((a, b) => b.model.secondHandPrice - a.model.secondHandPrice);
    case 'newest':
      return list.sort(
        (a, b) =>
          b.model.releaseYear - a.model.releaseYear ||
          a.model.secondHandPrice - b.model.secondHandPrice
      );
    case 'savings':
    default:
      return list.sort(
        (a, b) => b.savingsPercent - a.savingsPercent || b.savingsAmount - a.savingsAmount
      );
  }
}

/**
 * Creates a fully-formed PhoneModel from validated Admin form input and inserts it into the target brand.
 */
export function addMobileToBrands(
  brands: MobileBrand[],
  input: NewMobileInput
): { brands: MobileBrand[]; created: PhoneModel } {
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = `${input.brandId}-${slug || 'device'}-${Date.now().toString(36)}`;
  const shortName = input.name.length > 18 ? input.name.slice(0, 18).trim() : input.name.trim();

  const safePrimaryUrl = isSafeImageUrl(input.imageUrl) ? input.imageUrl.trim() : DEFAULT_FALLBACK_IMAGE;
  const safeGallery = sanitizeGalleryImages(input.galleryImages, safePrimaryUrl);

  const storageOptions =
    input.baseStorage === '512GB'
      ? [
          { capacity: '512GB', firstHandDelta: 0, secondHandDelta: 0 },
          { capacity: '1TB', firstHandDelta: 17000, secondHandDelta: 10000 },
        ]
      : input.baseStorage === '256GB'
      ? [
          { capacity: '256GB', firstHandDelta: 0, secondHandDelta: 0 },
          { capacity: '512GB', firstHandDelta: 12000, secondHandDelta: 7000 },
        ]
      : [
          { capacity: '128GB', firstHandDelta: 0, secondHandDelta: 0 },
          { capacity: '256GB', firstHandDelta: 8000, secondHandDelta: 5000 },
          { capacity: '512GB', firstHandDelta: 20000, secondHandDelta: 11000 },
        ];

  const safeFirst = Math.max(1000, Math.round(input.firstHandPrice));
  const safeSecond = Math.min(safeFirst, Math.max(500, Math.round(input.secondHandPrice)));

  const created: PhoneModel = {
    id,
    brandId: input.brandId,
    name: input.name.trim(),
    shortName,
    category: input.category,
    releaseYear: Math.round(input.releaseYear),
    firstHandPrice: safeFirst,
    secondHandPrice: safeSecond,
    defaultStorageIndex: 0,
    storageOptions,
    imageUrl: safeGallery?.[0]?.url ?? safePrimaryUrl,
    imageAccent: 'contrast(1.02)',
    galleryImages: safeGallery,
    specs: {
      display: input.display.trim(),
      processor: input.processor.trim(),
      ram: '12GB LPDDR5X',
      camera: input.camera.trim(),
      batteryHealth: input.batteryHealth.includes('Verified')
        ? input.batteryHealth.trim()
        : `${input.batteryHealth.trim()} Verified Peak Capacity`,
      batteryCapacity: '4,800 mAh · Fast Charge',
      network: 'Factory Unlocked · 5G Global',
      os: 'Latest OS Certified Clean',
      warranty: '12-Month Redial Hardware Warranty',
      colorFinish: input.colorFinish.trim() || 'Studio Graphite',
    },
    hotspots: [
      {
        id: `${id}-h1`,
        number: '01',
        label: 'Optics & Camera Module',
        detail: input.camera.trim(),
        xPercent: 46,
        yPercent: 30,
      },
      {
        id: `${id}-h2`,
        number: '02',
        label: 'Processor & Display',
        detail: `${input.processor.trim()} · ${input.display.trim()}`,
        xPercent: 50,
        yPercent: 54,
      },
      {
        id: `${id}-h3`,
        number: '03',
        label: `${input.batteryHealth.trim()} Peak Battery`,
        detail: '42-Point IMEI & Hardware Diagnostic Certified',
        xPercent: 52,
        yPercent: 74,
      },
    ],
    inStockCount: Math.max(1, Math.round(input.inStockCount)),
    imeiCertified: true,
  };

  const nextBrands = brands.map((brand) => {
    if (brand.id !== input.brandId) return brand;
    return {
      ...brand,
      models: [created, ...brand.models],
    };
  });

  return { brands: nextBrands, created };
}

/**
 * Updates 1st-hand retail price, 2nd-hand price, and stock count for a specific mobile model.
 */
export function updateMobilePricing(
  brands: MobileBrand[],
  modelId: string,
  patch: { firstHandPrice: number; secondHandPrice: number; inStockCount: number }
): MobileBrand[] {
  return updateMobileFull(brands, modelId, patch);
}

/**
 * Updates pricing, stock, specifications, metadata, and 2–3 verification gallery images for any mobile.
 */
export function updateMobileFull(
  brands: MobileBrand[],
  modelId: string,
  patch: UpdateMobileInput
): MobileBrand[] {
  const safeFirst = Math.max(1000, Math.round(patch.firstHandPrice));
  const safeSecond = Math.min(safeFirst, Math.max(500, Math.round(patch.secondHandPrice)));
  const safeStock = Math.max(0, Math.round(patch.inStockCount));

  return brands.map((brand) => ({
    ...brand,
    models: brand.models.map((model) => {
      if (model.id !== modelId) return model;

      const nextName = patch.name?.trim() || model.name;
      const nextShortName = nextName.length > 18 ? nextName.slice(0, 18).trim() : nextName;
      const nextPrimaryUrl =
        patch.imageUrl && isSafeImageUrl(patch.imageUrl) ? patch.imageUrl.trim() : model.imageUrl;
      const nextGallery =
        patch.galleryImages !== undefined
          ? sanitizeGalleryImages(patch.galleryImages, nextPrimaryUrl)
          : model.galleryImages;

      return {
        ...model,
        name: nextName,
        shortName: nextShortName,
        category: patch.category ?? model.category,
        releaseYear: patch.releaseYear ? Math.round(patch.releaseYear) : model.releaseYear,
        firstHandPrice: safeFirst,
        secondHandPrice: safeSecond,
        inStockCount: safeStock,
        imageUrl: nextGallery?.[0]?.url ?? nextPrimaryUrl,
        galleryImages: nextGallery,
        specs: {
          ...model.specs,
          display: patch.display?.trim() || model.specs.display,
          processor: patch.processor?.trim() || model.specs.processor,
          ram: patch.ram?.trim() || model.specs.ram,
          camera: patch.camera?.trim() || model.specs.camera,
          batteryHealth: patch.batteryHealth?.trim() || model.specs.batteryHealth,
          colorFinish: patch.colorFinish?.trim() || model.specs.colorFinish,
        },
      };
    }),
  }));
}

/**
 * Removes a mobile from its brand lineup (keeps at least 1 model per brand so brand showcase stays valid).
 */
export function removeMobileFromBrands(
  brands: MobileBrand[],
  brandId: BrandId,
  modelId: string
): { brands: MobileBrand[]; removed: boolean; reason?: string } {
  const targetBrand = brands.find((b) => b.id === brandId);
  if (!targetBrand) return { brands, removed: false, reason: 'Brand not found.' };
  if (targetBrand.models.length <= 1) {
    return {
      brands,
      removed: false,
      reason: 'Each brand must retain at least 1 active smartphone.',
    };
  }

  const nextBrands = brands.map((b) =>
    b.id === brandId
      ? { ...b, models: b.models.filter((m) => m.id !== modelId) }
      : b
  );
  return { brands: nextBrands, removed: true };
}

/**
 * Updates status on an existing customer order.
 */
export function updateOrderStatus(
  orders: OrderConfirmation[],
  orderNumber: string,
  status: OrderStatus
): OrderConfirmation[] {
  return orders.map((order) =>
    order.orderNumber === orderNumber ? { ...order, status } : order
  );
}
