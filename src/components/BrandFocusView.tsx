import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, ExternalLink, ShieldCheck, X } from 'lucide-react';
import {
  ConditionGradeId,
  ConfiguredSelection,
  MobileBrand,
  PhoneModel,
} from '../types/store';
import { getPhoneGallery } from '../utils/gallery';
import {
  CONDITION_GRADES,
  buildPurchaseLink,
  computeConfiguredPrices,
  formatMoney,
  getConditionGrade,
} from '../utils/pricing';
import { BrandLogo } from './BrandLogos';
import { ThermalReceipt } from './ThermalReceipt';

interface BrandFocusViewProps {
  brand: MobileBrand;
  selectedModelId: string;
  configsByModel: Record<string, ConfiguredSelection>;
  inBagModelIds: Set<string>;
  onSelectModel: (modelId: string) => void;
  onChangeConfig: (modelId: string, config: ConfiguredSelection) => void;
  onAddToBag: (model: PhoneModel, config: ConfiguredSelection) => void;
  onOrderSingleNow: (model: PhoneModel, config: ConfiguredSelection) => void;
  onAddBrandLineupToBag: () => void;
  onCopyPurchaseLink: (url: string) => void;
  onClose: () => void;
  onMouseEnterReceipt?: () => void;
  onMouseLeaveReceipt?: () => void;
}

export const BrandFocusView: React.FC<BrandFocusViewProps> = ({
  brand,
  selectedModelId,
  configsByModel,
  inBagModelIds,
  onSelectModel,
  onChangeConfig,
  onAddToBag,
  onOrderSingleNow,
  onAddBrandLineupToBag,
  onCopyPurchaseLink,
  onClose,
  onMouseEnterReceipt,
  onMouseLeaveReceipt,
}) => {
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [linkCopied, setLinkCopied] = useState(false);

  const selectedModel =
    brand.models.find((m) => m.id === selectedModelId) ?? brand.models[0];

  const gallery = useMemo(() => getPhoneGallery(selectedModel), [selectedModel]);
  const activePhoto = gallery[activePhotoIdx] ?? gallery[0];

  useEffect(() => {
    setActivePhotoIdx(0);
  }, [selectedModel.id]);

  const currentConfig: ConfiguredSelection = useMemo(() => {
    return (
      configsByModel[selectedModel.id] ?? {
        storageCapacity:
          selectedModel.storageOptions[selectedModel.defaultStorageIndex]?.capacity ??
          selectedModel.storageOptions[0].capacity,
        gradeId: 'A+',
      }
    );
  }, [configsByModel, selectedModel]);

  const pricing = useMemo(
    () =>
      computeConfiguredPrices(
        selectedModel,
        currentConfig.storageCapacity,
        currentConfig.gradeId
      ),
    [selectedModel, currentConfig]
  );

  const gradeMeta = getConditionGrade(currentConfig.gradeId);

  const purchaseUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin !== 'null'
        ? window.location.origin
        : 'https://redial.store';
    return buildPurchaseLink(
      origin,
      brand.id,
      selectedModel.id,
      currentConfig.storageCapacity,
      currentConfig.gradeId
    );
  }, [brand.id, selectedModel.id, currentConfig.storageCapacity, currentConfig.gradeId]);

  const handleCopyLink = () => {
    onCopyPurchaseLink(purchaseUrl);
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  };

  const isSelectedInBag = inBagModelIds.has(selectedModel.id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${brand.name} certified second-hand mobile showcase`}
      className="fixed inset-0 z-[50] bg-[#F4F1EA] flex flex-col md:flex-row overflow-y-auto md:overflow-hidden"
      style={{ paddingTop: 'var(--bar-h)' }}
    >
      {/* Left Main Brand & Phone Showcase Area */}
      <div
        className="flex-1 flex flex-col min-w-0 px-4 sm:px-6 lg:px-10 pt-3 pb-6 md:pb-6 md:overflow-y-auto receipt-scroll"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {/* Top Row: Brand Number + Italic Name + Close Button */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-dashed border-black/25">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 shrink-0 rounded-[14px] text-black flex items-center justify-center border border-black/12 bg-white p-2 shadow-xs">
              <BrandLogo brandId={brand.id} className="w-full h-full" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display-light text-[28px] md:text-[38px] leading-none">
                  {brand.code}.
                </span>
                <h2 className="font-display-light italic text-[28px] md:text-[38px] leading-none m-0 truncate">
                  {brand.name}
                </h2>
              </div>
              <p className="font-cap text-[11px] text-[#625E58] mt-1 m-0 truncate">
                {brand.origin} · {brand.tagline}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close brand showcase and return to carousel"
            className="group w-[44px] h-[44px] md:w-[48px] md:h-[48px] shrink-0 rounded-full border border-dashed border-black bg-white text-black flex items-center justify-center hover:bg-black hover:text-white hover:border-solid transition-colors"
          >
            <X className="w-5 h-5 transition-transform duration-300 group-hover:rotate-90" />
          </button>
        </div>

        {/* Brand Models Selector Tabs (All Certified Models of this Brand) */}
        <div
          role="tablist"
          aria-label={`${brand.name} available second-hand models`}
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 py-4"
        >
          {brand.models.map((model, idx) => {
            const cfg = configsByModel[model.id] ?? {
              storageCapacity:
                model.storageOptions[model.defaultStorageIndex]?.capacity ??
                model.storageOptions[0].capacity,
              gradeId: 'A+' as ConditionGradeId,
            };
            const p = computeConfiguredPrices(model, cfg.storageCapacity, cfg.gradeId);
            const active = model.id === selectedModel.id;
            const highlighted = hoveredModelId === model.id;

            return (
              <button
                key={model.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  onSelectModel(model.id);
                  setActivePinId(null);
                  setActivePhotoIdx(0);
                }}
                onMouseEnter={() => setHoveredModelId(model.id)}
                onMouseLeave={() => setHoveredModelId(null)}
                className={`text-left px-3.5 py-2.5 rounded-[18px] border transition-all flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-[#111111] text-white border-[#111111] shadow-[0_12px_24px_-12px_rgba(0,0,0,0.45)]'
                    : highlighted
                    ? 'bg-white text-[#111111] border-[#111111]'
                    : 'bg-white text-[#111111] border-dashed border-black/30 hover:border-solid hover:border-black'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`font-cap text-[10px] ${
                      active ? 'text-white/70' : 'text-[#625E58]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')} · {model.category}
                  </div>
                  <div className="font-cap text-[12px] truncate mt-0.5">{model.name}</div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div
                    className={`text-[10px] line-through leading-3 ${
                      active ? 'text-white/60' : 'text-[#625E58]'
                    }`}
                  >
                    {formatMoney(p.firstHandPrice)}
                  </div>
                  <div className="text-[14px] italic leading-4 mt-0.5">
                    {formatMoney(p.secondHandPrice)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Main 2-Column Hardware Showcase & Configuration Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(260px,340px)_1fr] gap-6 items-start flex-1">
          {/* Left Column: Multi-Image Verification Stage + 3 Thumbnail Strip */}
          <div className="flex flex-col">
            <div className="relative w-full aspect-[3/4] rounded-[28px] bg-[#EAE5DC] ring-1 ring-black/12 shadow-[0_28px_56px_-24px_rgba(0,0,0,0.22)] overflow-hidden">
              <img
                src={activePhoto.url}
                alt={`${brand.name} ${selectedModel.name} — ${activePhoto.label}`}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-all duration-500 ${
                  activePhoto.zoomClass ?? ''
                }`}
                style={{
                  filter: activePhoto.accent ?? selectedModel.imageAccent,
                  objectPosition: activePhoto.objectPosition ?? '50% 50%',
                }}
              />

              {/* Subtle Top Studio Specular Rim */}
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-[28px] pointer-events-none ring-1 ring-inset ring-white/70"
              />

              {/* Floating Frosted Brand Emblem & Stock Caption */}
              <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
                <div className="bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-black/10">
                  <span className="font-cap text-[10px] text-[#111111]">
                    {selectedModel.inStockCount} IN STOCK · {selectedModel.specs.colorFinish}
                  </span>
                </div>
                <div className="w-9 h-9 rounded-full bg-white/90 backdrop-blur-md border border-black/10 p-2 flex items-center justify-center text-[#111111] shrink-0">
                  <BrandLogo brandId={brand.id} className="w-full h-full" />
                </div>
              </div>

              {/* Prev / Next Photo Arrows */}
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePhotoIdx((idx) => (idx - 1 + gallery.length) % gallery.length)
                    }
                    aria-label="Previous verification photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/88 backdrop-blur-md border border-black/15 text-[#111111] flex items-center justify-center hover:bg-[#111111] hover:text-white transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePhotoIdx((idx) => (idx + 1) % gallery.length)}
                    aria-label="Next verification photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/88 backdrop-blur-md border border-black/15 text-[#111111] flex items-center justify-center hover:bg-[#111111] hover:text-white transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {/* 3 Interactive Hardware Hotspot Pins (shown on primary studio overview) */}
              {activePhotoIdx === 0 &&
                selectedModel.hotspots.map((pin, idx) => {
                  const isPinOpen = activePinId === pin.id;
                  return (
                    <div
                      key={pin.id}
                      className="anim-pin-pop absolute z-20"
                      style={{
                        left: `${pin.xPercent}%`,
                        top: `${pin.yPercent}%`,
                        animationDelay: `${0.35 + idx * 0.1}s`,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setActivePinId(isPinOpen ? null : pin.id)}
                        onMouseEnter={() => setActivePinId(pin.id)}
                        aria-expanded={isPinOpen}
                        aria-label={`Inspect ${pin.label}: ${pin.detail}`}
                        className={`w-[36px] h-[36px] rounded-full font-cap text-[11px] flex items-center justify-center shadow-md transition-all duration-300 ${
                          isPinOpen
                            ? 'bg-white text-[#111111] ring-2 ring-[#111111] scale-110'
                            : 'bg-[#111111] text-white hover:bg-white hover:text-[#111111] hover:ring-2 hover:ring-[#111111] hover:scale-110'
                        }`}
                      >
                        {pin.number}
                      </button>
                    </div>
                  );
                })}

              {/* Docked Bottom Tooltip Card OR Active Photo Verification Caption */}
              {activePinId ? (
                (() => {
                  const activePin = selectedModel.hotspots.find((p) => p.id === activePinId);
                  if (!activePin) return null;
                  return (
                    <div className="anim-picker-drop absolute left-3.5 right-3.5 bottom-3.5 z-30 rounded-[18px] bg-white/94 backdrop-blur-md border border-dashed border-black px-3.5 py-2.5 shadow-lg">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-cap text-[11px] text-[#111111]">
                          {activePin.number} · {activePin.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActivePinId(null)}
                          aria-label="Dismiss hardware pin detail"
                          className="text-[10px] font-cap text-[#625E58] hover:text-black bg-transparent border-0 p-0"
                        >
                          HIDE
                        </button>
                      </div>
                      <div className="text-[12px] text-[#625E58] leading-4 mt-0.5">
                        {activePin.detail}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="absolute left-3.5 right-3.5 bottom-3.5 z-20 flex items-center justify-between pointer-events-none">
                  <span className="font-cap text-[10px] bg-white/90 backdrop-blur-md text-[#111111] px-3 py-1 rounded-full border border-black/10">
                    PHOTO 0{activePhotoIdx + 1} / 0{gallery.length} · {activePhoto.label}
                  </span>
                </div>
              )}
            </div>

            {/* 3-Image Verification Thumbnail Strip */}
            <div
              role="group"
              aria-label={`Verification photos for ${selectedModel.name}`}
              className="grid grid-cols-3 gap-2.5 mt-3"
            >
              {gallery.map((photo, idx) => {
                const isSelected = activePhotoIdx === idx;
                return (
                  <button
                    key={`${selectedModel.id}-thumb-${idx}`}
                    type="button"
                    onClick={() => {
                      setActivePhotoIdx(idx);
                      if (idx !== 0) setActivePinId(null);
                    }}
                    aria-pressed={isSelected}
                    className={`group rounded-[14px] overflow-hidden border p-1 bg-white transition-all text-left ${
                      isSelected
                        ? 'border-[#111111] ring-1 ring-[#111111]'
                        : 'border-black/15 opacity-80 hover:opacity-100 hover:border-black/45'
                    }`}
                  >
                    <div className="w-full aspect-[4/3] rounded-[10px] overflow-hidden bg-[#EAE5DC]">
                      <img
                        src={photo.url}
                        alt={`${selectedModel.name} — ${photo.label}`}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${photo.zoomClass ?? ''}`}
                        style={{
                          filter: photo.accent ?? selectedModel.imageAccent,
                          objectPosition: photo.objectPosition ?? '50% 50%',
                        }}
                      />
                    </div>
                    <div className="font-cap text-[9px] text-[#111111] truncate px-1 pt-1 pb-0.5">
                      0{idx + 1} · {photo.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: 1st-Hand vs 2nd-Hand Price Matrix, Configurators, Full Specs & Purchase Link */}
          <div className="flex flex-col gap-4 min-w-0">
            {/* Title + Explicit 1st-Hand vs 2nd-Hand Price Comparison Panel */}
            <div className="bg-white rounded-[24px] border border-black/12 p-4 sm:p-5 shadow-[0_12px_28px_-20px_rgba(0,0,0,0.16)]">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="font-cap text-[11px] text-[#6f6f6f]">
                    {brand.name} · RELEASED {selectedModel.releaseYear} · IMEI CLEAN
                  </div>
                  <h3 className="font-display-light text-[28px] sm:text-[32px] leading-tight m-0 mt-1">
                    {selectedModel.name}
                  </h3>
                </div>
                <div className="inline-flex items-center gap-1.5 text-[12px] text-black">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="font-cap text-[11px]">42-POINT CERTIFIED</span>
                </div>
              </div>

              {/* Explicit 1st-Hand vs 2nd-Hand Comparison Grid */}
              <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-dashed border-black/25 tabular-nums">
                <div>
                  <div className="font-cap text-[10px] text-[#6f6f6f]">1ST-HAND RETAIL</div>
                  <div className="text-[20px] sm:text-[22px] font-light text-[#6f6f6f] line-through mt-0.5">
                    {formatMoney(pricing.firstHandPrice)}
                  </div>
                </div>
                <div>
                  <div className="font-cap text-[10px] text-black">2ND-HAND REDIAL</div>
                  <div className="text-[24px] sm:text-[28px] font-light italic text-black leading-none mt-0.5">
                    {formatMoney(pricing.secondHandPrice)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-cap text-[10px] text-[#6f6f6f]">INSTANT SAVINGS</div>
                  <div className="text-[18px] sm:text-[20px] font-normal text-black mt-0.5">
                    −{formatMoney(pricing.savingsAmount)}
                  </div>
                  <div className="font-cap text-[10px] text-black">
                    {pricing.savingsPercent}% BELOW NEW
                  </div>
                </div>
              </div>

              {/* Interactive Storage & Condition Grade Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-dashed border-black/25">
                <div>
                  <div className="font-cap text-[11px] text-[#6f6f6f] mb-2">
                    STORAGE CONFIGURATION
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedModel.storageOptions.map((opt) => {
                      const active = currentConfig.storageCapacity === opt.capacity;
                      return (
                        <button
                          key={opt.capacity}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onChangeConfig(selectedModel.id, {
                              ...currentConfig,
                              storageCapacity: opt.capacity,
                            })
                          }
                          className={`min-h-[34px] px-3.5 rounded-full font-cap text-[11px] transition-all active:scale-95 ${
                            active
                              ? 'bg-black text-white border border-black'
                              : 'bg-white text-black border border-dashed border-black hover:bg-black/5'
                          }`}
                        >
                          {opt.capacity}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="font-cap text-[11px] text-[#6f6f6f] mb-2">
                    COSMETIC GRADE ({gradeMeta.batteryFloor} BATT)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CONDITION_GRADES.map((grade) => {
                      const active = currentConfig.gradeId === grade.id;
                      return (
                        <button
                          key={grade.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onChangeConfig(selectedModel.id, {
                              ...currentConfig,
                              gradeId: grade.id,
                            })
                          }
                          className={`min-h-[34px] px-3.5 rounded-full font-cap text-[11px] transition-all active:scale-95 ${
                            active
                              ? 'bg-black text-white border border-black'
                              : 'bg-white text-black border border-dashed border-black hover:bg-black/5'
                          }`}
                        >
                          {grade.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <p className="text-[12px] text-[#6f6f6f] mt-2.5 m-0">
                <strong className="font-medium text-black">{gradeMeta.label}:</strong>{' '}
                {gradeMeta.description}
              </p>

              {/* Direct Action Buttons: Order Now + Add to Bag */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
                <button
                  type="button"
                  onClick={() => onOrderSingleNow(selectedModel, currentConfig)}
                  className="group min-h-[46px] px-5 rounded-[14px] bg-black text-white font-cap text-[12px] flex items-center justify-between hover:bg-black/88 transition-colors"
                >
                  <span>ORDER NOW · {formatMoney(pricing.secondHandPrice)}</span>
                  <span
                    className="transition-transform duration-300 group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onAddToBag(selectedModel, currentConfig)}
                  className={`min-h-[46px] px-5 rounded-[14px] font-cap text-[12px] border transition-colors ${
                    isSelectedInBag
                      ? 'bg-[#f4f4f4] text-black border-black'
                      : 'bg-white text-black border-dashed border-black hover:bg-black hover:text-white hover:border-solid'
                  }`}
                >
                  {isSelectedInBag ? 'ADD ANOTHER TO BAG' : 'ADD TO BAG'}
                </button>
              </div>
            </div>

            {/* Direct Purchase Link Bar */}
            <div className="bg-white rounded-[20px] border border-dashed border-black/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="font-cap text-[10px] text-[#6f6f6f]">
                  DIRECT PURCHASE LINK (SAVES EXACT STORAGE & GRADE)
                </div>
                <div className="text-[12px] font-mono text-black truncate mt-0.5 select-all">
                  {purchaseUrl}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="redial-pill !min-h-[32px] !px-3 gap-1.5"
                >
                  {linkCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>COPIED</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>COPY LINK</span>
                    </>
                  )}
                </button>
                <a
                  href={purchaseUrl}
                  onClick={(e) => {
                    e.preventDefault();
                    window.history.replaceState({}, '', purchaseUrl);
                    onOrderSingleNow(selectedModel, currentConfig);
                  }}
                  className="redial-pill !min-h-[32px] !px-3 gap-1.5 no-underline"
                  aria-label="Open direct purchase checkout for this configuration"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>BUY LINK</span>
                </a>
              </div>
            </div>

            {/* Complete Hardware Configurations & Pre-Owned Spec Sheet */}
            <div className="bg-white rounded-[24px] border border-black/12 p-4 sm:p-5">
              <div className="flex items-center justify-between pb-2.5 border-b border-dashed border-black/25">
                <span className="font-cap text-[11px] text-black">
                  HARDWARE CONFIGURATIONS & INSPECTION DETAILS
                </span>
                <span className="font-cap text-[10px] text-[#6f6f6f]">
                  {selectedModel.specs.warranty}
                </span>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 mt-3 m-0 text-[13px]">
                {[
                  { k: 'DISPLAY', v: selectedModel.specs.display },
                  { k: 'PROCESSOR', v: selectedModel.specs.processor },
                  { k: 'MEMORY & STORAGE', v: `${selectedModel.specs.ram} · ${currentConfig.storageCapacity}` },
                  { k: 'CAMERA SYSTEM', v: selectedModel.specs.camera },
                  { k: 'BATTERY HEALTH', v: `${selectedModel.specs.batteryHealth} (${selectedModel.specs.batteryCapacity})` },
                  { k: 'NETWORK & SIM', v: selectedModel.specs.network },
                  { k: 'OPERATING SYSTEM', v: selectedModel.specs.os },
                  { k: 'VERIFICATION', v: 'Clean IMEI · Original Display · 30-Day Returns' },
                ].map((row) => (
                  <div key={row.k} className="border-b border-black/8 pb-2">
                    <dt className="font-cap text-[10px] text-[#6f6f6f]">{row.k}</dt>
                    <dd className="m-0 text-black text-[13px] leading-snug mt-0.5">{row.v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: 18-Step Printing Thermal Receipt */}
      <div className="px-4 pb-6 md:px-0 md:pr-6 md:pt-0 md:pb-4 md:w-[calc(var(--receipt-w)+24px)] shrink-0 flex items-start justify-end">
        <ThermalReceipt
          brand={brand}
          selectedModelId={selectedModel.id}
          hoveredModelId={hoveredModelId}
          configsByModel={configsByModel}
          inBagModelIds={inBagModelIds}
          onSelectModel={(id) => {
            onSelectModel(id);
            setActivePinId(null);
          }}
          onHoverModel={setHoveredModelId}
          onChangeConfig={onChangeConfig}
          onAddToBag={onAddToBag}
          onOrderSingleNow={onOrderSingleNow}
          onAddBrandLineupToBag={onAddBrandLineupToBag}
          onMouseEnterReceipt={onMouseEnterReceipt}
          onMouseLeaveReceipt={onMouseLeaveReceipt}
        />
      </div>
    </div>
  );
};
