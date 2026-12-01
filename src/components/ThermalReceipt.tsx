import React, { useState } from 'react';
import {
  ConditionGradeId,
  ConfiguredSelection,
  MobileBrand,
  PhoneModel,
} from '../types/store';
import {
  BUNDLE_DISCOUNT_RATE,
  CONDITION_GRADES,
  computeConfiguredPrices,
  formatMoney,
} from '../utils/pricing';

interface ThermalReceiptProps {
  brand: MobileBrand;
  selectedModelId: string;
  hoveredModelId: string | null;
  configsByModel: Record<string, ConfiguredSelection>;
  inBagModelIds: Set<string>;
  onSelectModel: (modelId: string) => void;
  onHoverModel: (modelId: string | null) => void;
  onChangeConfig: (modelId: string, config: ConfiguredSelection) => void;
  onAddToBag: (model: PhoneModel, config: ConfiguredSelection) => void;
  onOrderSingleNow: (model: PhoneModel, config: ConfiguredSelection) => void;
  onAddBrandLineupToBag: () => void;
  onMouseEnterReceipt?: () => void;
  onMouseLeaveReceipt?: () => void;
}

/**
 * Iconic 18-step printing thermal receipt drawer on the right edge (desktop) or bottom sheet (mobile).
 * Lists all 3 certified second-hand smartphones for the active brand with struck-through 1st-hand retail
 * price vs certified 2nd-hand price, inline storage/grade configuration, and instant Order Now / Add to Bag.
 */
export const ThermalReceipt: React.FC<ThermalReceiptProps> = ({
  brand,
  selectedModelId,
  hoveredModelId,
  configsByModel,
  inBagModelIds,
  onSelectModel,
  onHoverModel,
  onChangeConfig,
  onAddToBag,
  onOrderSingleNow,
  onAddBrandLineupToBag,
  onMouseEnterReceipt,
  onMouseLeaveReceipt,
}) => {
  const [expandedConfigId, setExpandedConfigId] = useState<string | null>(null);

  const getConfig = (model: PhoneModel): ConfiguredSelection => {
    return (
      configsByModel[model.id] ?? {
        storageCapacity: model.storageOptions[model.defaultStorageIndex]?.capacity ?? model.storageOptions[0].capacity,
        gradeId: 'A+',
      }
    );
  };

  // Compute lineup totals across all 3 models of this brand
  const lineupPrices = brand.models.map((m) => {
    const cfg = getConfig(m);
    return {
      model: m,
      cfg,
      pricing: computeConfiguredPrices(m, cfg.storageCapacity, cfg.gradeId),
    };
  });

  const selectedEntry =
    lineupPrices.find((e) => e.model.id === selectedModelId) ?? lineupPrices[0];

  const lineupFirstHandTotal = lineupPrices.reduce((s, e) => s + e.pricing.firstHandPrice, 0);
  const lineupSecondHandTotal = lineupPrices.reduce((s, e) => s + e.pricing.secondHandPrice, 0);
  const lineupBundleDiscount = Math.round(lineupSecondHandTotal * BUNDLE_DISCOUNT_RATE * 100) / 100;
  const lineupSavingsVsNew = lineupFirstHandTotal - (lineupSecondHandTotal - lineupBundleDiscount);

  const allThreeInBag = brand.models.every((m) => inBagModelIds.has(m.id));

  return (
    <aside
      aria-label={`${brand.name} certified second-hand price receipt`}
      onMouseEnter={onMouseEnterReceipt}
      onMouseLeave={() => {
        onHoverModel(null);
        onMouseLeaveReceipt?.();
      }}
      className="anim-receipt-down receipt-torn bg-white text-black flex flex-col w-full md:w-[var(--receipt-w)] md:max-h-[calc(100%-24px)] shadow-[0_24px_48px_-20px_rgba(0,0,0,0.25)] pb-4"
    >
      {/* Receipt Header */}
      <div className="text-center pt-6 pb-4 mx-6 border-b border-dashed border-black/35">
        <div className="inline-flex items-start">
          <span className="font-display-light text-[34px] md:text-[38px] leading-none">
            REDIAL
          </span>
          <span className="text-[11px] ml-[2px] leading-none">®</span>
        </div>
        <div className="font-cap text-[11px] text-[#6f6f6f] mt-1.5">
          CERTIFIED 2ND-HAND · TILL 0004 · 12-MO WARRANTY
        </div>
        <div className="font-cap text-[12px] text-black mt-1">
          BRAND {brand.code} — {brand.name}
        </div>
      </div>

      {/* Scrollable 3-Mobile Lineup List */}
      <div className="flex-1 overflow-y-auto receipt-scroll px-6 py-1">
        {lineupPrices.map(({ model, cfg, pricing }, idx) => {
          const isSelected = model.id === selectedModelId;
          const isHot = isSelected || hoveredModelId === model.id;
          const isExpanded = expandedConfigId === model.id;
          const isInBag = inBagModelIds.has(model.id);

          return (
            <div
              key={model.id}
              onMouseEnter={() => onHoverModel(model.id)}
              className="relative py-3.5 border-b border-dashed border-black/25"
            >
              {/* Animated hot-line solid rule */}
              <span
                aria-hidden="true"
                className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-black origin-left transition-transform duration-500"
                style={{
                  transitionTimingFunction: 'var(--ease)',
                  transform: isHot ? 'scaleX(1)' : 'scaleX(0)',
                }}
              />

              {/* 3-column receipt grid */}
              <div className="grid grid-cols-[24px_1fr_auto] gap-x-2 gap-y-1 items-start">
                <span className="font-cap text-[#625E58] pt-[2px]">
                  {String(idx + 1).padStart(2, '0')}
                </span>

                {/* Clickable model title to inspect on main stage */}
                <button
                  type="button"
                  onClick={() => onSelectModel(model.id)}
                  className="text-left bg-transparent border-0 p-0 min-w-0"
                >
                  <div className="font-cap text-black text-[12px] leading-4 truncate">
                    {model.name}
                  </div>
                  <div className="text-[11px] text-[#6f6f6f] leading-4 mt-0.5 truncate">
                    {cfg.storageCapacity} · Grade {cfg.gradeId} · {model.specs.batteryHealth.split(' ')[0]} Batt
                  </div>
                </button>

                {/* 1st-hand vs 2nd-hand Prices */}
                <div className="text-right tabular-nums">
                  <div className="text-[11px] text-[#6f6f6f] line-through leading-3">
                    {formatMoney(pricing.firstHandPrice)}
                  </div>
                  <div className="text-[15px] italic font-normal text-black leading-5">
                    {formatMoney(pricing.secondHandPrice)}
                  </div>
                </div>

                {/* Second row: Save tag + Config / Add chip */}
                <span aria-hidden="true" />
                <div className="font-cap text-[10px] text-black/75 self-center">
                  SAVE {formatMoney(pricing.savingsAmount)} ({pricing.savingsPercent}% OFF)
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectModel(model.id);
                      setExpandedConfigId(isExpanded ? null : model.id);
                    }}
                    aria-expanded={isExpanded}
                    className={`h-[24px] px-2.5 rounded-full font-cap text-[10px] transition-colors ${
                      isInBag && !isExpanded
                        ? 'bg-black text-white border border-black'
                        : 'bg-white text-black border border-dashed border-black hover:bg-black hover:text-white hover:border-solid'
                    }`}
                  >
                    {isExpanded ? 'CLOSE' : isInBag ? 'IN BAG' : 'CONFIG'}
                  </button>
                </div>
              </div>

              {/* Drop-in Storage & Grade Picker inside Receipt Line */}
              {isExpanded && (
                <div className="anim-picker-drop mt-3 pt-2.5 border-t border-black/10 space-y-2.5">
                  <div>
                    <div className="font-cap text-[10px] text-[#6f6f6f] mb-1.5">
                      STORAGE CAPACITY
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {model.storageOptions.map((opt) => {
                        const active = cfg.storageCapacity === opt.capacity;
                        return (
                          <button
                            key={opt.capacity}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onChangeConfig(model.id, {
                                ...cfg,
                                storageCapacity: opt.capacity,
                              })
                            }
                            className={`min-w-[50px] h-[26px] px-2 rounded-full font-cap text-[10px] transition-all active:scale-95 ${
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
                    <div className="font-cap text-[10px] text-[#6f6f6f] mb-1.5">
                      2ND-HAND GRADE
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CONDITION_GRADES.map((g) => {
                        const active = cfg.gradeId === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onChangeConfig(model.id, {
                                ...cfg,
                                gradeId: g.id as ConditionGradeId,
                              })
                            }
                            className={`h-[26px] px-2.5 rounded-full font-cap text-[10px] transition-all active:scale-95 ${
                              active
                                ? 'bg-black text-white border border-black'
                                : 'bg-white text-black border border-dashed border-black hover:bg-black/5'
                            }`}
                          >
                            {g.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onAddToBag(model, cfg);
                        setExpandedConfigId(null);
                      }}
                      className="h-[32px] bg-white text-black border border-black font-cap text-[10px] hover:bg-black hover:text-white transition-colors"
                    >
                      ADD TO BAG
                    </button>
                    <button
                      type="button"
                      onClick={() => onOrderSingleNow(model, cfg)}
                      className="h-[32px] bg-black text-white border border-black font-cap text-[10px] hover:bg-black/85 transition-colors"
                    >
                      ORDER NOW
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Receipt Totals & Primary Order Actions */}
      <div className="px-6 pt-3 pb-2 space-y-2.5">
        <div className="space-y-1 text-[12px] tabular-nums">
          <div className="flex justify-between text-[#6f6f6f]">
            <span className="font-cap text-[11px]">SELECTED 1ST-HAND MSRP</span>
            <span className="line-through">{formatMoney(selectedEntry.pricing.firstHandPrice)}</span>
          </div>
          <div className="flex justify-between text-black">
            <span className="font-cap text-[11px]">YOU SAVE VS NEW</span>
            <span className="italic">
              −{formatMoney(selectedEntry.pricing.savingsAmount)} ({selectedEntry.pricing.savingsPercent}%)
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-dashed border-black/35 flex items-baseline justify-between gap-2">
          <div>
            <div className="font-cap text-[10px] text-[#6f6f6f]">2ND-HAND PRICE</div>
            <div className="font-cap text-[11px] text-black truncate max-w-[140px]">
              {selectedEntry.model.shortName}
            </div>
          </div>
          <div className="font-display-light text-[32px] md:text-[38px] leading-none tabular-nums">
            {formatMoney(selectedEntry.pricing.secondHandPrice)}
          </div>
        </div>

        {/* Primary Order Now CTA */}
        <button
          type="button"
          onClick={() => onOrderSingleNow(selectedEntry.model, selectedEntry.cfg)}
          className="group w-full min-h-[46px] px-4 bg-black text-white font-cap text-[12px] flex items-center justify-between hover:bg-black/88 transition-colors"
        >
          <span>ORDER {selectedEntry.model.shortName} NOW</span>
          <span className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true">
            →
          </span>
        </button>

        {/* Secondary Whole-Brand Multi-Device Bundle CTA */}
        <button
          type="button"
          onClick={onAddBrandLineupToBag}
          className={`w-full min-h-[36px] px-3 font-cap text-[11px] border transition-colors ${
            allThreeInBag
              ? 'bg-white text-black border-black'
              : 'bg-white text-black border-dashed border-black hover:bg-black hover:text-white hover:border-solid'
          }`}
        >
          {allThreeInBag
            ? `ALL ${brand.models.length} BRAND MODELS IN BAG`
            : `ADD ALL ${brand.models.length} TO BAG · SAVE ${formatMoney(lineupSavingsVsNew)} TOTAL`}
        </button>
      </div>

      {/* Thermal Receipt Barcode Footer */}
      <div className="hidden md:block px-6 pt-3 pb-3">
        <div className="receipt-barcode" aria-hidden="true" />
        <div className="font-cap text-[10px] text-[#6f6f6f] text-center mt-2">
          IMEI VERIFIED · 30-DAY RETURNS · REDIAL®
        </div>
      </div>
    </aside>
  );
};
