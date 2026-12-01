import React from 'react';
import { MobileBrand } from '../types/store';
import { formatMoney } from '../utils/pricing';
import { BrandLogo } from './BrandLogos';

interface BrandMonolithProps {
  brand: MobileBrand;
  isFront: boolean;
  isGrid: boolean;
  isDimmed: boolean;
  tabIndex: number;
  onSelect: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  itemRef?: (el: HTMLDivElement | null) => void;
  figureRef?: (el: HTMLDivElement | null) => void;
}

/**
 * Awwwards-grade rounded-corner sculptural Brand + Flagship Mobile Monolith
 * standing in the 3D carousel ring and 3x3 exhibition grid.
 * Full-bleed studio hardware photography seamlessly crowned with each brand's
 * architectural logo and grounded by a nested frosted glass pricing dock.
 */
export const BrandMonolith: React.FC<BrandMonolithProps> = ({
  brand,
  isFront,
  isGrid,
  isDimmed,
  tabIndex,
  onSelect,
  onMouseEnter,
  onMouseLeave,
  itemRef,
  figureRef,
}) => {
  const lowestModel = [...brand.models].sort((a, b) => a.secondHandPrice - b.secondHandPrice)[0];
  const maxSavingsPct = Math.max(
    ...brand.models.map((m) =>
      Math.round(((m.firstHandPrice - m.secondHandPrice) / m.firstHandPrice) * 100)
    )
  );

  return (
    <div
      ref={itemRef}
      className="ring-item absolute left-0 bottom-0 origin-[50%_100%] select-none"
      style={{
        opacity: 0,
      }}
    >
      <div
        ref={figureRef}
        className="relative transition-opacity duration-500 group"
        style={{
          height: 'var(--model-h, 460px)',
          aspectRatio: '4 / 7',
          opacity: isDimmed ? 0.35 : 1,
        }}
      >
        {/* Soft studio floor contact shadow */}
        <span className="monolith-shadow" aria-hidden="true" />

        {/* Sculptural Rounded-Corner Monolith Shell (32px outer radius) */}
        <div
          className={`relative w-full h-full rounded-[32px] overflow-hidden bg-[#EAE5DC] transition-all duration-500 ${
            isFront && !isGrid
              ? 'shadow-[0_38px_72px_-26px_rgba(17,17,17,0.28),0_6px_18px_-6px_rgba(17,17,17,0.12)] ring-1 ring-black/14'
              : 'shadow-[0_22px_44px_-22px_rgba(17,17,17,0.20),0_2px_8px_rgba(17,17,17,0.06)] ring-1 ring-black/10'
          }`}
        >
          {/* Full-Bleed Seamless Studio Flagship Phone Photography */}
          <img
            src={brand.heroImage}
            alt={`${brand.name} certified pre-owned smartphones`}
            referrerPolicy="no-referrer"
            loading={brand.index === 0 ? 'eager' : 'lazy'}
            className="absolute inset-0 w-full h-full object-cover object-[50%_62%] transition-transform duration-700 group-hover:scale-[1.05]"
            style={{
              filter: brand.models[0]?.imageAccent ?? 'none',
              transform: isFront && !isGrid ? 'scale(1.03)' : 'scale(1)',
            }}
          />

          {/* Sculpted Top Studio Gradient Veil for Razor-Sharp Brand Logo Legibility */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[44%] pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.97) 0%, rgba(250,248,244,0.88) 46%, rgba(244,241,234,0) 100%)',
            }}
          />

          {/* Subtle Bottom Tonal Anchor */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[34%] pointer-events-none"
            style={{
              background:
                'linear-gradient(0deg, rgba(17,17,17,0.14) 0%, rgba(17,17,17,0.03) 48%, rgba(17,17,17,0) 100%)',
            }}
          />

          {/* Precision Machined Inner Specular Rim Highlight */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-[32px] pointer-events-none ring-1 ring-inset ring-white/80"
          />

          {/* Floating Architectural Header: Index + Dominant Brand Logo */}
          <div className="relative z-10 flex flex-col items-center pt-3 md:pt-5 px-3 md:px-5">
            <div className="w-full flex items-center justify-between text-[9px] md:text-[11px] font-cap">
              <span className="text-black/55">{brand.code}</span>
              <span className="text-black/75">UP TO −{maxSavingsPct}%</span>
            </div>

            {/* Hero Brand Emblem Lockup */}
            <div className="mt-1.5 md:mt-2.5 flex flex-col items-center">
              <div className="h-[32px] md:h-[52px] w-[88px] md:w-[124px] flex items-center justify-center text-black">
                <BrandLogo brandId={brand.id} className="w-full h-full" />
              </div>
              {brand.id !== 'samsung' && brand.id !== 'sony' && brand.id !== 'asus' && (
                <div className="mt-1 md:mt-1.5 font-display-light text-[12px] md:text-[17px] leading-none tracking-[-0.03em] text-black">
                  {brand.name}
                </div>
              )}
            </div>
          </div>

          {/* Floating Nested Frosted Glass Dock (20px inner radius = 32px - 12px inset) */}
          <div className="absolute left-2 right-2 bottom-2 md:left-3 md:right-3 md:bottom-3 z-10 rounded-[16px] md:rounded-[20px] bg-white/90 backdrop-blur-md border border-black/10 px-2.5 py-1.5 md:px-3.5 md:py-2.5 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.18)] flex items-center justify-between gap-1.5 md:gap-2">
            <div className="min-w-0">
              <div className="font-cap text-[7.5px] md:text-[10px] text-[#625E58] leading-tight truncate">
                {brand.models.length} PHONES
              </div>
              <div className="font-cap text-[9.5px] md:text-[12px] text-[#111111] leading-tight mt-0.5 truncate">
                {brand.models[0]?.shortName ?? brand.name}
              </div>
            </div>

            {lowestModel && (
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-[8.5px] md:text-[10px] text-[#625E58] line-through leading-3">
                  {formatMoney(lowestModel.firstHandPrice)}
                </div>
                <div className="text-[12px] md:text-[16px] italic font-normal text-[#111111] leading-4 md:leading-5">
                  {formatMoney(lowestModel.secondHandPrice)}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Full Accessible Hit Button */}
        <button
          type="button"
          tabIndex={tabIndex}
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          aria-label={`Brand ${brand.code}: ${brand.name} — ${brand.models.length} certified second-hand mobiles${lowestModel ? ` starting at ${formatMoney(lowestModel.secondHandPrice)}` : ''}`}
          className="absolute inset-0 bg-transparent border-0 rounded-[32px]"
        />
      </div>
    </div>
  );
};
