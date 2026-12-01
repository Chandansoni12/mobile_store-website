import type {
  BrandId,
  CartItem,
  ConditionGradeId,
  ConditionGradeOption,
  PhoneModel,
} from '../types/store.ts';

export const CONDITION_GRADES: ConditionGradeOption[] = [
  {
    id: 'A+',
    label: 'Grade A+ · Mint',
    shortLabel: 'A+ Mint',
    description: 'Zero visible screen marks, pristine frame, peak battery health.',
    multiplier: 1.0,
    batteryFloor: '94%+',
  },
  {
    id: 'A',
    label: 'Grade A · Excellent',
    shortLabel: 'A Excel.',
    description: 'Micro-wear invisible at arm’s length, 100% original display.',
    multiplier: 0.92,
    batteryFloor: '89%+',
  },
  {
    id: 'B+',
    label: 'Grade B+ · Good',
    shortLabel: 'B+ Good',
    description: 'Light cosmetic housing signs, fully diagnostic-certified.',
    multiplier: 0.84,
    batteryFloor: '85%+',
  },
];

export const BUNDLE_DISCOUNT_RATE = 0.05; // 5% additional savings when purchasing 2+ devices

export interface PriceBreakdown {
  firstHandPrice: number;
  secondHandPrice: number;
  savingsAmount: number;
  savingsPercent: number;
}

export function getConditionGrade(gradeId: ConditionGradeId): ConditionGradeOption {
  return CONDITION_GRADES.find((g) => g.id === gradeId) ?? CONDITION_GRADES[0];
}

/**
 * Dynamically computes 1st-hand retail price, certified 2nd-hand price, and savings
 * for a given mobile model, storage capacity, and cosmetic condition grade.
 */
export function computeConfiguredPrices(
  model: PhoneModel,
  storageCapacity: string,
  gradeId: ConditionGradeId
): PriceBreakdown {
  const storage =
    model.storageOptions.find((s) => s.capacity === storageCapacity) ??
    model.storageOptions[model.defaultStorageIndex] ??
    model.storageOptions[0];

  const grade = getConditionGrade(gradeId);

  const firstHandPrice = Math.round(model.firstHandPrice + (storage?.firstHandDelta ?? 0));
  const rawSecondHand = (model.secondHandPrice + (storage?.secondHandDelta ?? 0)) * grade.multiplier;
  const secondHandPrice = Math.max(4999, Math.round(rawSecondHand));

  const savingsAmount = Math.max(0, firstHandPrice - secondHandPrice);
  const savingsPercent =
    firstHandPrice > 0 ? Math.round((savingsAmount / firstHandPrice) * 100) : 0;

  return {
    firstHandPrice,
    secondHandPrice,
    savingsAmount,
    savingsPercent,
  };
}

export interface CartTotals {
  itemCount: number;
  firstHandTotal: number;
  secondHandSubtotal: number;
  bundleDiscount: number;
  finalTotal: number;
  totalSavingsVsNew: number;
  totalSavingsPercent: number;
}

export function computeCartTotals(items: CartItem[]): CartTotals {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const firstHandTotal = items.reduce(
    (sum, item) => sum + item.firstHandPrice * item.quantity,
    0
  );
  const secondHandSubtotal = items.reduce(
    (sum, item) => sum + item.secondHandPrice * item.quantity,
    0
  );

  // 5% extra bundle discount when ordering 2 or more second-hand units
  const bundleDiscount =
    itemCount >= 2 ? Math.round(secondHandSubtotal * BUNDLE_DISCOUNT_RATE * 100) / 100 : 0;
  const finalTotal = Math.round((secondHandSubtotal - bundleDiscount) * 100) / 100;
  const totalSavingsVsNew = Math.max(0, Math.round((firstHandTotal - finalTotal) * 100) / 100);
  const totalSavingsPercent =
    firstHandTotal > 0 ? Math.round((totalSavingsVsNew / firstHandTotal) * 100) : 0;

  return {
    itemCount,
    firstHandTotal,
    secondHandSubtotal,
    bundleDiscount,
    finalTotal,
    totalSavingsVsNew,
    totalSavingsPercent,
  };
}

/**
 * Formats Indian Rupee (INR) currency: whole rupees when round, otherwise two decimal places.
 */
export function formatMoney(amount: number): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(amount);
}

/**
 * Builds a shareable direct purchase deep-link URL for a configured mobile.
 */
export function buildPurchaseLink(
  origin: string,
  brandId: BrandId,
  modelId: string,
  storageCapacity: string,
  gradeId: ConditionGradeId
): string {
  const params = new URLSearchParams({
    brand: brandId,
    model: modelId,
    storage: storageCapacity,
    grade: gradeId,
  });
  const base = origin.replace(/\/$/, '');
  return `${base}/?${params.toString()}`;
}

export interface ParsedPurchaseLink {
  brandId: BrandId;
  modelId?: string;
  storageCapacity?: string;
  gradeId?: ConditionGradeId;
}

const VALID_BRANDS: Set<string> = new Set([
  'apple',
  'samsung',
  'google',
  'oneplus',
  'nothing',
  'xiaomi',
  'sony',
  'motorola',
  'asus',
]);

const VALID_GRADES: Set<string> = new Set(['A+', 'A', 'B+']);

/**
 * Parses URL search parameters into a deep-linked brand/mobile/configuration selection.
 */
export function parsePurchaseLink(search: string): ParsedPurchaseLink | null {
  const params = new URLSearchParams(search);
  const brand = params.get('brand')?.toLowerCase();
  if (!brand || !VALID_BRANDS.has(brand)) return null;

  const modelId = params.get('model') ?? undefined;
  const storageCapacity = params.get('storage') ?? undefined;
  const rawGrade = params.get('grade');
  const gradeId = rawGrade && VALID_GRADES.has(rawGrade) ? (rawGrade as ConditionGradeId) : undefined;

  return {
    brandId: brand as BrandId,
    modelId,
    storageCapacity,
    gradeId,
  };
}

export function generateOrderNumber(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `RD-${num}`;
}
