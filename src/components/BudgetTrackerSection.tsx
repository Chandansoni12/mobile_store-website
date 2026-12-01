import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Sliders, Sparkles, TrendingUp, Wallet } from 'lucide-react';
import {
  BrandId,
  ConfiguredSelection,
  MobileBrand,
  PhoneModel,
} from '../types/store';
import {
  BudgetPriority,
  BudgetRecommendationItem,
  BudgetSortKey,
  recommendByBudget,
} from '../utils/budget';
import { getPhoneGallery } from '../utils/gallery';
import { computeConfiguredPrices, formatMoney } from '../utils/pricing';
import { BrandLogo } from './BrandLogos';

interface BudgetTrackerSectionProps {
  brands: MobileBrand[];
  configsByModel: Record<string, ConfiguredSelection>;
  inBagModelIds: Set<string>;
  onInspectModel: (brandIndex: number, modelId: string) => void;
  onAddToBag: (model: PhoneModel, config: ConfiguredSelection) => void;
  onOrderSingleNow: (model: PhoneModel, config: ConfiguredSelection) => void;
}

const BUDGET_PRESETS = [25000, 35000, 50000, 70000, 90000];

const PRIORITY_OPTIONS: Array<{ id: BudgetPriority; label: string }> = [
  { id: 'balanced', label: 'BEST OVERALL' },
  { id: 'savings', label: 'MAX SAVINGS' },
  { id: 'camera', label: 'CAMERA PRO' },
  { id: 'flagship', label: 'FLAGSHIP TIER' },
  { id: 'newest', label: 'NEWEST RELEASE' },
];

interface RecommendationCardProps {
  item: BudgetRecommendationItem;
  variant: 'within' | 'above';
  config: ConfiguredSelection;
  inBag: boolean;
  onInspect: () => void;
  onAdd: () => void;
  onOrder: () => void;
}

const RecommendationCard: React.FC<RecommendationCardProps> = ({
  item,
  variant,
  config,
  inBag,
  onInspect,
  onAdd,
  onOrder,
}) => {
  const { brand, model } = item;
  const gallery = useMemo(() => getPhoneGallery(model), [model]);
  const [photoIdx, setPhotoIdx] = useState(0);
  const activePhoto = gallery[photoIdx] ?? gallery[0];
  const prices = computeConfiguredPrices(model, config.storageCapacity, config.gradeId);

  return (
    <article
      className={`group rounded-[14px] sm:rounded-[18px] overflow-hidden flex flex-col transition-all duration-300 ${
        variant === 'above'
          ? 'bg-[#FAF8F4] border border-dashed border-black/35 hover:border-solid hover:border-black'
          : 'bg-white border border-black/10 shadow-[0_8px_20px_-18px_rgba(17,17,17,0.2)] hover:border-black/25'
      }`}
    >
      {/* Multi-Image Verification Stage */}
      <div className="relative w-full h-[120px] sm:h-[152px] bg-[#EAE5DC] overflow-hidden">
        <button
          type="button"
          onClick={onInspect}
          className="w-full h-full border-0 p-0 bg-transparent block overflow-hidden"
          aria-label={`Inspect ${brand.name} ${model.name} verification photos and specs`}
        >
          <img
            src={activePhoto.url}
            alt={`${brand.name} ${model.name} — ${activePhoto.label}`}
            referrerPolicy="no-referrer"
            loading="lazy"
            className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04] ${
              activePhoto.zoomClass ?? ''
            }`}
            style={{
              filter: activePhoto.accent ?? model.imageAccent,
              objectPosition: activePhoto.objectPosition ?? '50% 50%',
            }}
          />
        </button>

        {/* Top Corner Badges */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5 pointer-events-none">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/92 backdrop-blur-md border border-black/10 p-1 sm:p-1.5 flex items-center justify-center text-[#111111]">
            <BrandLogo brandId={brand.id} className="w-full h-full" />
          </div>

          <span
            className={`font-cap text-[8px] sm:text-[9px] px-1.5 sm:px-2 py-0.5 rounded-full border tabular-nums ${
              variant === 'above'
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-white/92 backdrop-blur-md text-[#111111] border-black/12'
            }`}
          >
            {variant === 'above' ? `+${formatMoney(item.overBy)}` : `−${item.savingsPercent}%`}
          </span>
        </div>

        {/* Interactive 3-Photo Verification Strip */}
        <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
          <span className="hidden sm:inline-block font-cap text-[8px] bg-white/90 backdrop-blur-md text-[#111111] px-2 py-0.5 rounded-full border border-black/10 truncate max-w-[120px]">
            0{photoIdx + 1}/0{gallery.length} · {activePhoto.label}
          </span>

          <div className="ml-auto flex items-center gap-1 bg-white/90 backdrop-blur-md p-0.5 rounded-full border border-black/10">
            {gallery.map((img, idx) => (
              <button
                key={`${model.id}-bimg-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoIdx(idx);
                }}
                aria-label={`View photo ${idx + 1} (${img.label}) of ${model.name}`}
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

      {/* Content */}
      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <div className="font-cap text-[8px] sm:text-[9px] text-[#625E58] truncate">
            {brand.name} · {model.releaseYear}
          </div>
          <button
            type="button"
            onClick={onInspect}
            className="w-full text-left bg-transparent border-0 p-0 mt-0.5"
          >
            <h4 className="font-medium sm:font-display-light text-[13px] sm:text-[17px] leading-snug text-[#111111] m-0 truncate">
              {model.name}
            </h4>
          </button>
          <p className="text-[10px] sm:text-[11px] text-[#111111] m-0 mt-0.5 font-medium truncate">
            {item.highlightNote}
          </p>
          <p className="hidden sm:block text-[11px] text-[#625E58] m-0 mt-0.5 truncate">
            {model.specs.processor} · {config.storageCapacity} · {model.specs.batteryHealth.split(' ')[0]} Batt
          </p>

          <div className="mt-2 pt-2 border-t border-dashed border-black/15 flex items-baseline justify-between gap-1 flex-wrap tabular-nums">
            <span className="font-semibold sm:font-display-light sm:italic text-[15px] sm:text-[20px] leading-none text-[#111111]">
              {formatMoney(prices.secondHandPrice)}
            </span>
            <span className="text-[10px] sm:text-[11.5px] text-[#625E58] line-through leading-none">
              {formatMoney(prices.firstHandPrice)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-[auto_1fr_1fr] gap-1.5">
          <button
            type="button"
            onClick={onInspect}
            className="hidden sm:inline-flex h-[34px] px-2 rounded-[9px] border border-black/15 bg-[#F4F1EA] text-[#111111] font-cap text-[9.5px] hover:border-black transition-colors items-center justify-center gap-1"
          >
            <span>PHOTOS</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={onAdd}
            className={`h-[30px] sm:h-[34px] px-1.5 sm:px-2 rounded-[8px] sm:rounded-[9px] font-cap text-[9px] sm:text-[9.5px] border transition-colors ${
              inBag
                ? 'bg-[#EAE5DC] text-[#111111] border-[#111111]'
                : 'bg-white text-[#111111] border-dashed border-black/45 hover:bg-[#111111] hover:text-white hover:border-solid'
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

export const BudgetTrackerSection: React.FC<BudgetTrackerSectionProps> = ({
  brands,
  configsByModel,
  inBagModelIds,
  onInspectModel,
  onAddToBag,
  onOrderSingleNow,
}) => {
  const [budget, setBudget] = useState<number>(45000);
  const [priority, setPriority] = useState<BudgetPriority>('balanced');
  const [brandFilter, setBrandFilter] = useState<BrandId | 'all'>('all');
  const [sortBy, setSortBy] = useState<BudgetSortKey>('recommended');

  const recommendation = useMemo(
    () =>
      recommendByBudget(brands, {
        budget,
        stretchAmount: 20000,
        brandId: brandFilter,
        priority,
        sortBy,
        maxWithin: 4,
        maxAbove: 4,
      }),
    [brands, budget, brandFilter, priority, sortBy]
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

  return (
    <section
      id="budget"
      aria-label="Customer budget tracker and certified mobile recommendations"
      className="w-full bg-[#EAE5DC]/55 border-t border-black/10 scroll-mt-[var(--bar-h)]"
    >
      <div className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-10 py-8 sm:py-14 md:py-18 space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-6 pb-5 sm:pb-8 border-b border-dashed border-black/25">
          <div>
            <div className="font-cap text-[10px] sm:text-[11px] text-[#625E58]">
              BUDGET TRACKER &amp; SMART MATCH · INR (₹)
            </div>
            <h2 className="font-display-light text-[26px] sm:text-[42px] lg:text-[50px] leading-[1.04] text-[#111111] mt-1.5 m-0">
              SET YOUR <span className="italic">BUDGET</span>, SEE EVERY MATCH
            </h2>
          </div>

          <p className="hidden sm:block text-[14px] text-[#625E58] max-w-[460px] m-0 leading-relaxed">
            Enter your target spend in Indian Rupees to discover certified second-hand phones
            inside your budget — plus curated stretch upgrades just above your budget.
          </p>
        </div>

        {/* Interactive Budget Tracker Control Deck */}
        <div className="rounded-[20px] sm:rounded-[26px] bg-white border border-black/12 p-3.5 sm:p-6 shadow-[0_14px_32px_-24px_rgba(17,17,17,0.18)] space-y-4 sm:space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4 sm:gap-6 items-center">
            {/* Left: Slider + Direct Budget Input + Quick Presets */}
            <div className="space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#111111]" />
                  <label htmlFor="customer-budget-input" className="font-cap text-[10px] sm:text-[11px] text-[#111111]">
                    YOUR TARGET BUDGET (₹)
                  </label>
                </div>

                <div className="flex items-center gap-1 rounded-full bg-[#F4F1EA] border border-black/20 px-3 py-1">
                  <span className="font-display-light text-[18px] text-[#625E58]">₹</span>
                  <input
                    id="customer-budget-input"
                    type="number"
                    min={15000}
                    max={150000}
                    step={1000}
                    value={budget}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) setBudget(Math.max(15000, Math.min(150000, val)));
                    }}
                    aria-label="Enter your budget in Indian Rupees"
                    className="w-[96px] bg-transparent border-0 p-0 font-display-light italic text-[22px] sm:text-[25px] leading-none text-[#111111] tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              {/* Single Clean Budget Range Slider */}
              <div className="space-y-2 pt-0.5">
                <input
                  type="range"
                  min={15000}
                  max={120000}
                  step={1000}
                  value={Math.min(120000, budget)}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  aria-label="Adjust target mobile budget slider"
                  className="w-full h-2 rounded-full accent-[#111111] cursor-pointer"
                />
                <div className="flex items-center justify-between font-cap text-[9px] sm:text-[10px] text-[#625E58] tabular-nums">
                  <span>₹15,000 ENTRY</span>
                  <span className="hidden sm:inline">STRETCH UP TO {formatMoney(recommendation.stretchCeiling)}</span>
                  <span>₹1,20,000+ ULTRA</span>
                </div>
              </div>

              {/* Quick Budget Presets */}
              <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {BUDGET_PRESETS.map((preset) => {
                  const active = budget === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setBudget(preset)}
                      className={`h-[30px] sm:h-[32px] px-3 rounded-full font-cap text-[10px] sm:text-[11px] border tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-[#FAF8F4] text-[#111111] border-dashed border-black/30 hover:border-solid hover:border-black'
                      }`}
                    >
                      {formatMoney(preset)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Priority, Brand & Sort + Live Budget Metrics */}
            <div className="space-y-3 sm:space-y-4 lg:border-l lg:border-dashed lg:border-black/20 lg:pl-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-cap text-[9.5px] sm:text-[10px] text-[#625E58]">
                  <Sliders className="w-3.5 h-3.5" />
                  <span>PRIORITY &amp; SORT</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Sort budget recommendations"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as BudgetSortKey)}
                    className="h-[30px] sm:h-[32px] px-2.5 rounded-full bg-[#F4F1EA] border border-black/15 font-cap text-[9.5px] sm:text-[10px] text-[#111111]"
                  >
                    <option value="recommended">SORT: BEST MATCH</option>
                    <option value="price-asc">PRICE: LOW → HIGH</option>
                    <option value="price-desc">PRICE: HIGH → LOW</option>
                    <option value="savings">BIGGEST SAVINGS</option>
                  </select>

                  <select
                    aria-label="Filter budget recommendations by brand"
                    value={brandFilter}
                    onChange={(e) => setBrandFilter(e.target.value as BrandId | 'all')}
                    className="h-[30px] sm:h-[32px] px-2.5 rounded-full bg-[#F4F1EA] border border-black/15 font-cap text-[9.5px] sm:text-[10px] text-[#111111]"
                  >
                    <option value="all">ALL BRANDS</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {PRIORITY_OPTIONS.map((opt) => {
                  const active = priority === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPriority(opt.id)}
                      className={`h-[28px] sm:h-[30px] px-2.5 sm:px-3 rounded-[8px] sm:rounded-[10px] font-cap text-[9.5px] sm:text-[10px] border whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-[#F4F1EA] text-[#625E58] border-transparent hover:text-[#111111] hover:border-black/20'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* 3 Compact Live Budget Stats */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-dashed border-black/20 tabular-nums">
                <div className="rounded-[12px] bg-[#FAF8F4] p-2.5 sm:p-3">
                  <div className="font-cap text-[8.5px] sm:text-[9px] text-[#625E58]">IN BUDGET</div>
                  <div className="font-display-light text-[20px] sm:text-[24px] leading-none text-[#111111] mt-1">
                    {recommendation.stats.totalMatchingWithin}
                  </div>
                </div>
                <div className="rounded-[12px] bg-[#FAF8F4] p-2.5 sm:p-3">
                  <div className="font-cap text-[8.5px] sm:text-[9px] text-[#625E58]">AVG MRP</div>
                  <div className="font-display-light text-[16px] sm:text-[22px] leading-none text-[#111111] mt-1 truncate">
                    {recommendation.stats.avgFirstHandValueUnlocked > 0
                      ? formatMoney(recommendation.stats.avgFirstHandValueUnlocked)
                      : '—'}
                  </div>
                </div>
                <div className="rounded-[12px] bg-[#FAF8F4] p-2.5 sm:p-3">
                  <div className="font-cap text-[8.5px] sm:text-[9px] text-[#625E58]">TOP SAVE</div>
                  <div className="font-display-light italic text-[16px] sm:text-[22px] leading-none text-[#111111] mt-1 truncate">
                    {recommendation.stats.maxSavingsInsideBudget > 0
                      ? formatMoney(recommendation.stats.maxSavingsInsideBudget)
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* SHELF 1: RECOMMENDED WITHIN YOUR BUDGET */}
        <div className="space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#111111]" />
              <h3 className="font-display-light text-[20px] sm:text-[28px] leading-none text-[#111111] m-0">
                BEST PICKS WITHIN <span className="italic">{formatMoney(budget)}</span>
              </h3>
            </div>
            <span className="font-cap text-[10px] sm:text-[11px] text-[#625E58] tabular-nums">
              {recommendation.stats.totalMatchingWithin} MOBILES IN BUDGET
            </span>
          </div>

          {recommendation.withinBudget.length === 0 ? (
            <div className="rounded-[20px] bg-white border border-dashed border-black/25 p-6 text-center">
              <p className="text-[13px] text-[#625E58] m-0">
                No certified mobiles match {brandFilter !== 'all' ? `${brandFilter.toUpperCase()} ` : ''}under{' '}
                <strong>{formatMoney(budget)}</strong>. Check the stretch upgrades below or raise
                your budget slider.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
              {recommendation.withinBudget.map((item) => {
                const cfg = getModelConfig(item.model);
                return (
                  <RecommendationCard
                    key={`within-${item.model.id}`}
                    item={item}
                    variant="within"
                    config={cfg}
                    inBag={inBagModelIds.has(item.model.id)}
                    onInspect={() => onInspectModel(item.brand.index, item.model.id)}
                    onAdd={() => onAddToBag(item.model, cfg)}
                    onOrder={() => onOrderSingleNow(item.model, cfg)}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* SHELF 2: WORTH THE STRETCH — ABOVE YOUR BUDGET */}
        {recommendation.aboveBudget.length > 0 && (
          <div className="space-y-3 sm:space-y-4 pt-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#111111]" />
                <h3 className="font-display-light text-[20px] sm:text-[28px] leading-none text-[#111111] m-0">
                  WORTH THE STRETCH — <span className="italic">ABOVE</span> {formatMoney(budget)}
                </h3>
              </div>
              <span className="font-cap text-[10px] sm:text-[11px] text-[#625E58] tabular-nums">
                STEP-UP UPGRADES (+₹1 TO +₹20,000)
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
              {recommendation.aboveBudget.map((item) => {
                const cfg = getModelConfig(item.model);
                return (
                  <RecommendationCard
                    key={`above-${item.model.id}`}
                    item={item}
                    variant="above"
                    config={cfg}
                    inBag={inBagModelIds.has(item.model.id)}
                    onInspect={() => onInspectModel(item.brand.index, item.model.id)}
                    onAdd={() => onAddToBag(item.model, cfg)}
                    onOrder={() => onOrderSingleNow(item.model, cfg)}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
