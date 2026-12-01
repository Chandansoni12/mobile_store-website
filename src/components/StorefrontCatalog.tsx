import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BrandId,
  ConfiguredSelection,
  MobileBrand,
  PhoneCategory,
  PhoneModel,
} from '../types/store';
import { CatalogSortKey, filterAndSortCatalog } from '../utils/adminStore';
import { getPhoneGallery } from '../utils/gallery';
import { computeConfiguredPrices, formatMoney } from '../utils/pricing';
import { BrandLogo } from './BrandLogos';

interface StorefrontCatalogProps {
  brands: MobileBrand[];
  catalogUpdatedAt: string;
  configsByModel: Record<string, ConfiguredSelection>;
  inBagModelIds: Set<string>;
  onInspectModel: (brandIndex: number, modelId: string) => void;
  onAddToBag: (model: PhoneModel, config: ConfiguredSelection) => void;
  onOrderSingleNow: (model: PhoneModel, config: ConfiguredSelection) => void;
}

const CATEGORIES: Array<PhoneCategory | 'all'> = [
  'all',
  'Flagship',
  'Camera Pro',
  'Foldable',
  'Compact',
  'Gaming',
];

interface CatalogCardProps {
  brand: MobileBrand;
  model: PhoneModel;
  cfg: ConfiguredSelection;
  inBag: boolean;
  onInspect: () => void;
  onAdd: () => void;
  onOrder: () => void;
}

const CatalogProductCard: React.FC<CatalogCardProps> = ({
  brand,
  model,
  cfg,
  inBag,
  onInspect,
  onAdd,
  onOrder,
}) => {
  const gallery = useMemo(() => getPhoneGallery(model), [model]);
  const [photoIdx, setPhotoIdx] = useState(0);
  const activePhoto = gallery[photoIdx] ?? gallery[0];
  const prices = computeConfiguredPrices(model, cfg.storageCapacity, cfg.gradeId);

  return (
    <article className="group rounded-[14px] sm:rounded-[18px] bg-white border border-black/10 overflow-hidden flex flex-col shadow-[0_8px_20px_-18px_rgba(17,17,17,0.2)] hover:shadow-[0_18px_36px_-22px_rgba(17,17,17,0.24)] hover:border-black/25 transition-all duration-300">
      {/* Studio Phone Stage with 3-Image Verification Switcher */}
      <div className="relative w-full h-[126px] sm:h-[160px] bg-[#EAE5DC] overflow-hidden">
        <button
          type="button"
          onClick={onInspect}
          className="w-full h-full border-0 p-0 bg-transparent text-left block overflow-hidden"
          aria-label={`Inspect full specifications and all ${gallery.length} verification photos for ${brand.name} ${model.name}`}
        >
          <img
            src={activePhoto.url}
            alt={`${brand.name} ${model.name} — ${activePhoto.label}`}
            referrerPolicy="no-referrer"
            loading="lazy"
            className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05] ${
              activePhoto.zoomClass ?? ''
            }`}
            style={{
              filter: activePhoto.accent ?? model.imageAccent,
              objectPosition: activePhoto.objectPosition ?? '50% 50%',
            }}
          />
        </button>

        {/* Top Floating Brand Emblem & Savings Percentage */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5 pointer-events-none">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/92 backdrop-blur-md border border-black/10 p-1 sm:p-1.5 flex items-center justify-center text-[#111111]">
            <BrandLogo brandId={brand.id} className="w-full h-full" />
          </div>
          <span className="font-cap text-[8px] sm:text-[9px] bg-[#111111] text-white px-1.5 sm:px-2 py-0.5 rounded-full tabular-nums">
            −{prices.savingsPercent}%
          </span>
        </div>

        {/* Bottom Interactive 3-Photo Verification Strip */}
        <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
          <span className="hidden sm:inline-block font-cap text-[8px] bg-white/92 backdrop-blur-md text-[#111111] px-2 py-0.5 rounded-full border border-black/10 truncate max-w-[125px]">
            0{photoIdx + 1}/0{gallery.length} · {activePhoto.label}
          </span>

          <div className="ml-auto flex items-center gap-1 bg-white/92 backdrop-blur-md p-0.5 rounded-full border border-black/10">
            {gallery.map((img, idx) => (
              <button
                key={`${model.id}-cimg-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoIdx(idx);
                }}
                aria-label={`Verify image ${idx + 1} (${img.label}) for ${model.name}`}
                aria-pressed={photoIdx === idx}
                className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full overflow-hidden p-0 border transition-all ${
                  photoIdx === idx
                    ? 'border-[#111111] ring-1 ring-[#111111] scale-105'
                    : 'border-black/15 opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={img.url}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  style={{
                    filter: img.accent ?? model.imageAccent,
                    objectPosition: img.objectPosition ?? '50% 50%',
                  }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* E-Commerce Product Details & Real (1st-Hand) vs 2nd-Hand Price */}
      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <div className="flex items-center justify-between gap-1 font-cap text-[8px] sm:text-[9px] text-[#625E58] truncate">
            <span className="truncate">
              {brand.name} · {model.releaseYear}
            </span>
            <span className="shrink-0 text-[#111111]">{model.inStockCount} LEFT</span>
          </div>

          <button
            type="button"
            onClick={onInspect}
            className="w-full text-left bg-transparent border-0 p-0 mt-0.5"
          >
            <h3 className="font-medium sm:font-display-light text-[13px] sm:text-[17px] leading-snug text-[#111111] m-0 truncate">
              {model.name}
            </h3>
          </button>

          <p className="text-[10px] sm:text-[11px] text-[#625E58] m-0 mt-0.5 truncate">
            {cfg.storageCapacity} · {model.specs.batteryHealth.split(' ')[0]} Batt
            <span className="hidden sm:inline"> · {model.specs.processor}</span>
          </p>

          {/* Real 1st-Hand MRP vs 2nd-Hand Redial Price */}
          <div className="mt-2 pt-2 border-t border-dashed border-black/15 tabular-nums">
            <div className="flex items-baseline justify-between gap-1 flex-wrap">
              <span className="font-semibold sm:font-display-light sm:italic text-[15px] sm:text-[20px] leading-none text-[#111111]">
                {formatMoney(prices.secondHandPrice)}
              </span>
              <span className="text-[10px] sm:text-[11.5px] text-[#625E58] line-through leading-none">
                {formatMoney(prices.firstHandPrice)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 mt-1 text-[8.5px] sm:text-[9.5px]">
              <span className="text-emerald-800 font-medium truncate">
                Save {formatMoney(prices.savingsAmount)}
              </span>
              <span className="hidden sm:inline font-cap text-[#625E58]">MRP VS 2ND-HAND</span>
            </div>
          </div>
        </div>

        {/* E-Commerce Actions: 2 compact buttons on mobile, 3 on desktop */}
        <div className="grid grid-cols-2 sm:grid-cols-[auto_1fr_1fr] gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onInspect}
            className="hidden sm:inline-flex h-[34px] px-2.5 rounded-[9px] border border-black/15 bg-[#F4F1EA] text-[#111111] font-cap text-[9.5px] hover:border-black transition-colors items-center justify-center gap-1"
            aria-label={`View specs and purchase link for ${model.name}`}
          >
            <span>SPECS</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={onAdd}
            className={`h-[30px] sm:h-[34px] px-1.5 sm:px-2 rounded-[8px] sm:rounded-[9px] font-cap text-[9px] sm:text-[9.5px] border transition-colors ${
              inBag
                ? 'bg-[#EAE5DC] text-[#111111] border-[#111111]'
                : 'bg-white text-[#111111] border-dashed border-black/50 hover:bg-[#111111] hover:text-white hover:border-solid hover:border-[#111111]'
            }`}
          >
            {inBag ? 'IN BAG +' : '+ BAG'}
          </button>

          <button
            type="button"
            onClick={onOrder}
            className="h-[30px] sm:h-[34px] px-1.5 sm:px-2 rounded-[8px] sm:rounded-[9px] bg-[#111111] text-white font-cap text-[9px] sm:text-[9.5px] hover:bg-black/85 transition-colors"
          >
            BUY NOW
          </button>
        </div>
      </div>
    </article>
  );
};

export const StorefrontCatalog: React.FC<StorefrontCatalogProps> = ({
  brands,
  catalogUpdatedAt,
  configsByModel,
  inBagModelIds,
  onInspectModel,
  onAddToBag,
  onOrderSingleNow,
}) => {
  const [selectedBrand, setSelectedBrand] = useState<BrandId | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<PhoneCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<CatalogSortKey>('savings');

  const totalInventoryCount = useMemo(
    () => brands.reduce((sum, b) => sum + b.models.length, 0),
    [brands]
  );

  const formattedUpdated = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(catalogUpdatedAt));
    } catch {
      return 'TODAY';
    }
  }, [catalogUpdatedAt]);

  const filteredEntries = useMemo(
    () =>
      filterAndSortCatalog(brands, {
        brandId: selectedBrand,
        category: selectedCategory,
        query,
        sortBy,
      }),
    [brands, selectedBrand, selectedCategory, query, sortBy]
  );

  const getModelConfig = (model: PhoneModel): ConfiguredSelection => {
    return (
      configsByModel[model.id] ?? {
        storageCapacity:
          model.storageOptions[model.defaultStorageIndex]?.capacity ??
          model.storageOptions[0]?.capacity ??
          '256GB',
        gradeId: 'A+',
      }
    );
  };

  const hasActiveFilters =
    selectedBrand !== 'all' || selectedCategory !== 'all' || query.trim().length > 0;

  return (
    <>
      {/* SECTION 3: FULL CERTIFIED SECOND-HAND MOBILE CATALOG */}
      <section
        id="catalog"
        aria-label="Certified second-hand mobile catalog"
        className="w-full bg-[#F4F1EA] border-t border-black/10 scroll-mt-[var(--bar-h)]"
      >
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-10 py-8 sm:py-14 md:py-18">
          {/* Editorial Section Header */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-6 pb-5 sm:pb-8 border-b border-dashed border-black/25">
            <div>
              <div className="font-cap text-[10px] sm:text-[11px] text-[#625E58]">
                E-COMMERCE CATALOG · {totalInventoryCount} CERTIFIED MOBILES · INR (₹)
              </div>
              <h2 className="font-display-light text-[26px] sm:text-[42px] lg:text-[50px] leading-[1.04] text-[#111111] mt-1.5 m-0">
                SHOP ALL <span className="italic">CERTIFIED</span> MOBILES
              </h2>
            </div>

            <p className="hidden sm:block text-[14px] text-[#625E58] max-w-[440px] m-0 leading-relaxed">
              Compare real 1st-hand retail MRP vs certified 2nd-hand pricing in Indian Rupees, verify
              3 photos per device, and order with insured courier delivery.
            </p>
          </div>

          {/* Brand Filter Bar (Horizontal scroll on mobile, wrapped on desktop) */}
          <div className="pt-4 sm:pt-6 space-y-2.5 sm:space-y-4">
            <div
              role="tablist"
              aria-label="Filter catalog by mobile brand"
              className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedBrand === 'all'}
                onClick={() => setSelectedBrand('all')}
                className={`min-h-[32px] sm:min-h-[36px] px-3 sm:px-4 rounded-full font-cap text-[10px] sm:text-[11px] border whitespace-nowrap shrink-0 transition-colors ${
                  selectedBrand === 'all'
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-[#111111] border-dashed border-black/30 hover:border-solid hover:border-black'
                }`}
              >
                ALL ({totalInventoryCount})
              </button>
              {brands.map((brand) => {
                const active = selectedBrand === brand.id;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedBrand(brand.id)}
                    className={`min-h-[32px] sm:min-h-[36px] px-3 sm:px-3.5 rounded-full font-cap text-[10px] sm:text-[11px] border whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-dashed border-black/30 hover:border-solid hover:border-black'
                    }`}
                  >
                    {brand.name} ({brand.models.length})
                  </button>
                );
              })}
            </div>

            {/* Secondary Controls: Category Filters + Compact 1-Row Search & Sort */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-0.5">
              <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedCategory(cat)}
                      className={`h-[28px] sm:h-[32px] px-2.5 sm:px-3 rounded-[8px] sm:rounded-[10px] font-cap text-[9.5px] sm:text-[11px] border whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-[#EAE5DC]/75 text-[#625E58] border-transparent hover:text-[#111111] hover:border-black/20'
                      }`}
                    >
                      {cat === 'all' ? 'ALL TYPES' : cat.toUpperCase()}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-[1fr_auto] sm:flex items-center gap-2">
                <div className="relative min-w-0 sm:w-[240px]">
                  <Search
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#625E58] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search model, brand..."
                    aria-label="Search mobiles by brand, model, or chip"
                    className="w-full h-[34px] sm:h-[38px] pl-8 sm:pl-10 pr-3 rounded-full bg-white border border-black/15 text-[12px] sm:text-[13px] text-[#111111] placeholder:text-[#625E58]/70 focus:border-[#111111]"
                  />
                </div>

                <div className="relative flex items-center shrink-0">
                  <SlidersHorizontal
                    className="w-3.5 h-3.5 text-[#625E58] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <select
                    aria-label="Sort catalog"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as CatalogSortKey)}
                    className="h-[34px] sm:h-[38px] pl-8 pr-3 rounded-full bg-white border border-black/15 font-cap text-[10px] sm:text-[11px] text-[#111111] cursor-pointer"
                  >
                    <option value="savings">SORT: SAVINGS</option>
                    <option value="price-asc">PRICE: LOW → HIGH</option>
                    <option value="price-desc">PRICE: HIGH → LOW</option>
                    <option value="newest">NEWEST FIRST</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Active Result Summary */}
            <div className="flex items-center justify-between text-[12px] text-[#625E58] pt-1">
              <span className="font-cap text-[11px]">
                SHOWING {filteredEntries.length} OF {totalInventoryCount} CERTIFIED MOBILES · TAP THUMBNAILS ON ANY CARD TO VERIFY 3 PHOTOS
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBrand('all');
                    setSelectedCategory('all');
                    setQuery('');
                  }}
                  className="font-cap text-[11px] text-[#111111] underline bg-transparent border-0 p-0"
                >
                  CLEAR FILTERS
                </button>
              )}
            </div>
          </div>

          {/* Product Grid */}
          {filteredEntries.length === 0 ? (
            <div className="mt-8 rounded-[28px] bg-white border border-dashed border-black/25 p-12 text-center space-y-3">
              <div className="font-display-light text-[28px] leading-none text-[#111111]">
                NO MATCHING MOBILES FOUND
              </div>
              <p className="text-[14px] text-[#625E58] max-w-[380px] mx-auto m-0">
                Try clearing your search term or switching to another brand or category.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedBrand('all');
                  setSelectedCategory('all');
                  setQuery('');
                }}
                className="redial-pill mt-2"
              >
                RESET CATALOG FILTERS
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4 mt-4 sm:mt-5">
              {filteredEntries.map(({ brand, model }) => {
                const cfg = getModelConfig(model);
                return (
                  <CatalogProductCard
                    key={model.id}
                    brand={brand}
                    model={model}
                    cfg={cfg}
                    inBag={inBagModelIds.has(model.id)}
                    onInspect={() => onInspectModel(brand.index, model.id)}
                    onAdd={() => onAddToBag(model, cfg)}
                    onOrder={() => onOrderSingleNow(model, cfg)}
                  />
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: 42-POINT PRE-OWNED CERTIFICATION & GUARANTEE */}
      <section
        id="guarantee"
        aria-label="42-point certification and warranty guarantee"
        className="w-full bg-[#EAE5DC]/65 border-t border-black/10 scroll-mt-[var(--bar-h)]"
      >
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-14 md:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-dashed border-black/25">
            <div>
              <div className="font-cap text-[11px] text-[#625E58]">
                INSPECTION PROTOCOL · ZERO HIDDEN DEFECTS
              </div>
              <h2 className="font-display-light text-[32px] sm:text-[44px] leading-[1.04] text-[#111111] mt-2 m-0">
                CERTIFIED TO <span className="italic">FIRST-HAND</span> STANDARDS
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-6 tabular-nums shrink-0">
              <div>
                <div className="font-display-light text-[30px] leading-none text-[#111111]">42</div>
                <div className="font-cap text-[10px] text-[#625E58] mt-1">HARDWARE TESTS</div>
              </div>
              <div>
                <div className="font-display-light text-[30px] leading-none text-[#111111]">12M</div>
                <div className="font-cap text-[10px] text-[#625E58] mt-1">WARRANTY</div>
              </div>
              <div>
                <div className="font-display-light text-[30px] leading-none text-[#111111]">30D</div>
                <div className="font-cap text-[10px] text-[#625E58] mt-1">FREE RETURNS</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-8">
            <div className="rounded-[24px] bg-white border border-black/10 p-6 flex flex-col gap-3">
              <ShieldCheck className="w-6 h-6 text-[#111111]" />
              <div className="font-cap text-[11px] text-[#625E58]">01 · DIAGNOSTIC BENCH</div>
              <h3 className="font-display-light text-[24px] leading-tight text-[#111111] m-0">
                CLEAN IMEI &amp; ORIGINAL PARTS
              </h3>
              <p className="text-[14px] text-[#625E58] leading-relaxed m-0">
                Every handset passes carrier blacklist clearance, Face ID / biometric calibration,
                True Tone / OLED uniformity tests, and peak battery health verification before listing.
              </p>
            </div>

            <div className="rounded-[24px] bg-white border border-black/10 p-6 flex flex-col gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#111111]" />
              <div className="font-cap text-[11px] text-[#625E58]">02 · MULTI-ANGLE PHOTO PROOF</div>
              <h3 className="font-display-light text-[24px] leading-tight text-[#111111] m-0">
                3 VERIFIED PHOTOS &amp; 3 GRADES
              </h3>
              <p className="text-[14px] text-[#625E58] leading-relaxed m-0">
                Inspect 3 angle-by-angle verification photos per device and pick Grade A+ (Mint,
                92%+ battery), Grade A (Excellent, 88%+), or Grade B+ (Smart Saver, 85%+).
              </p>
            </div>

            <div className="rounded-[24px] bg-white border border-black/10 p-6 flex flex-col gap-3">
              <RotateCcw className="w-6 h-6 text-[#111111]" />
              <div className="font-cap text-[11px] text-[#625E58]">03 · INSURED DISPATCH</div>
              <h3 className="font-display-light text-[24px] leading-tight text-[#111111] m-0">
                12-MONTH WARRANTY INCLUDED
              </h3>
              <p className="text-[14px] text-[#625E58] leading-relaxed m-0">
                Orders ship free via insured courier with a printed thermal IMEI certificate, a 30-day
                no-questions return window, and full 12-month hardware coverage.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
