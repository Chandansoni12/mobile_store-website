export type BrandId =
  | 'apple'
  | 'samsung'
  | 'google'
  | 'oneplus'
  | 'nothing'
  | 'xiaomi'
  | 'sony'
  | 'motorola'
  | 'asus';

export type ConditionGradeId = 'A+' | 'A' | 'B+';

export interface ConditionGradeOption {
  id: ConditionGradeId;
  label: string;
  shortLabel: string;
  description: string;
  multiplier: number; // Applied to base second-hand price
  batteryFloor: string;
}

export interface StorageVariant {
  capacity: string; // e.g. '128GB', '256GB', '512GB'
  firstHandDelta: number;
  secondHandDelta: number;
}

export interface SpecHotspot {
  id: string;
  number: '01' | '02' | '03';
  label: string;
  detail: string;
  xPercent: number;
  yPercent: number;
}

export interface PhoneGalleryImage {
  url: string;
  label: string;
  accent?: string;
  objectPosition?: string;
  zoomClass?: string;
}

export interface PhoneSpecs {
  display: string;
  processor: string;
  ram: string;
  camera: string;
  batteryHealth: string;
  batteryCapacity: string;
  network: string;
  os: string;
  warranty: string;
  colorFinish: string;
}

export type PhoneCategory = 'Flagship' | 'Foldable' | 'Compact' | 'Camera Pro' | 'Gaming';

export interface PhoneModel {
  id: string;
  brandId: BrandId;
  name: string;
  shortName: string;
  category: PhoneCategory;
  releaseYear: number;
  firstHandPrice: number; // Base storage 1st-hand original retail price (USD)
  secondHandPrice: number; // Base storage Grade A+ certified 2nd-hand price (USD)
  storageOptions: StorageVariant[];
  defaultStorageIndex: number;
  imageUrl: string;
  imageAccent: string;
  galleryImages?: PhoneGalleryImage[];
  specs: PhoneSpecs;
  hotspots: [SpecHotspot, SpecHotspot, SpecHotspot];
  inStockCount: number;
  imeiCertified: boolean;
}

export interface MobileBrand {
  id: BrandId;
  index: number; // 0..8
  code: string; // "01".."09"
  name: string;
  origin: string;
  tagline: string;
  heroImage: string;
  collectionTags: Array<'flagships' | 'under-450' | 'foldables'>;
  models: PhoneModel[];
}

export interface ConfiguredSelection {
  storageCapacity: string;
  gradeId: ConditionGradeId;
}

export interface CartItem {
  key: string; // `${modelId}::${storageCapacity}::${gradeId}`
  brandId: BrandId;
  brandName: string;
  model: PhoneModel;
  storageCapacity: string;
  gradeId: ConditionGradeId;
  firstHandPrice: number;
  secondHandPrice: number;
  quantity: number;
}

export interface OrderFormState {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  paymentMethod: 'card' | 'upi' | 'cod';
}

export type OrderStatus = 'Confirmed' | 'IMEI Logged' | 'Shipped' | 'Delivered';

export interface OrderConfirmation {
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  items: CartItem[];
  firstHandTotal: number;
  secondHandSubtotal: number;
  bundleDiscount: number;
  finalTotal: number;
  totalSavings: number;
  customer: OrderFormState;
}

export interface NewMobileInput {
  brandId: BrandId;
  name: string;
  category: PhoneCategory;
  releaseYear: number;
  firstHandPrice: number;
  secondHandPrice: number;
  baseStorage: string;
  inStockCount: number;
  display: string;
  processor: string;
  camera: string;
  batteryHealth: string;
  colorFinish: string;
  imageUrl: string;
  galleryImages?: PhoneGalleryImage[];
}

export interface UpdateMobileInput {
  name?: string;
  category?: PhoneCategory;
  releaseYear?: number;
  firstHandPrice: number;
  secondHandPrice: number;
  inStockCount: number;
  display?: string;
  processor?: string;
  ram?: string;
  camera?: string;
  batteryHealth?: string;
  colorFinish?: string;
  imageUrl?: string;
  galleryImages?: PhoneGalleryImage[];
}

export type VisitorTriggerSource = 'first-visit' | 'interaction' | 'order';

export interface VisitorProfile {
  visitorId: string;
  name: string;
  phone: string;
  registeredAt: string;
}

export interface VisitorLead {
  id: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  source: VisitorTriggerSource;
  firstSeenAt: string;
  lastSeenAt: string;
  lastAction: string;
  deviceSummary: string;
  interactionsCount: number;
  orderCount: number;
}

export interface AdminAlert {
  id: string;
  visitorId: string;
  visitorName: string;
  visitorPhone: string;
  adminPhone: string;
  channel: 'sms' | 'webhook' | 'portal';
  status: 'sent' | 'queued';
  message: string;
  createdAt: string;
  read: boolean;
}
