import React, { useEffect, useRef, useState } from 'react';
import { MobileBrand } from '../types/store';
import { formatMoney } from '../utils/pricing';

interface BrandsDrawerProps {
  open: boolean;
  brands: MobileBrand[];
  activeBrandIndex: number;
  onSelectBrand: (index: number) => void;
  onClose: () => void;
}

type FilterTag = 'all' | 'flagships' | 'under-450' | 'foldables';

export const BrandsDrawer: React.FC<BrandsDrawerProps> = ({
  open,
  brands,
  activeBrandIndex,
  onSelectBrand,
  onClose,
}) => {
  const [filter, setFilter] = useState<FilterTag>('all');
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        activeBtnRef.current?.focus();
      }, 150);
    }
  }, [open]);

  const filteredBrands =
    filter === 'all'
      ? brands
      : brands.filter((b) => b.collectionTags.includes(filter));

  return (
    <>
      {/* Backdrop scrim click-to-close */}
      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/14 transition-opacity duration-500"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Browse mobile brands"
        aria-hidden={!open}
        className="fixed top-0 left-0 bottom-0 z-[75] w-full max-w-[560px] bg-white border-r border-black flex flex-col justify-between p-4 pb-6 md:p-8 transition-transform duration-700"
        style={{
          transitionTimingFunction: 'var(--ease)',
          transform: open ? 'translateX(0)' : 'translateX(-101%)',
          visibility: open ? 'visible' : 'hidden',
        }}
      >
        {/* Top Row */}
        <div className="flex items-center justify-between gap-4 pb-4">
          <div className="font-cap text-black">
            BRANDS · 9 CERTIFIED LINEUPS
          </div>
          <button
            type="button"
            onClick={onClose}
            className="redial-pill"
            aria-label="Close brands drawer"
          >
            CLOSE
          </button>
        </div>

        {/* Ordered List of Brands */}
        <ol className="flex-1 overflow-y-auto receipt-scroll list-none m-0 p-0">
          {filteredBrands.map((brand, rowIdx) => {
            const isCurrent = brand.index === activeBrandIndex;
            const lowestPrice = Math.min(...brand.models.map((m) => m.secondHandPrice));

            return (
              <li
                key={brand.id}
                className={`border-t border-dashed border-black/35 ${
                  rowIdx === filteredBrands.length - 1 ? 'border-b' : ''
                }`}
              >
                <button
                  ref={isCurrent ? activeBtnRef : undefined}
                  type="button"
                  onClick={() => onSelectBrand(brand.index)}
                  className="group w-full py-3.5 px-1 grid grid-cols-[32px_1fr_auto] items-baseline gap-3 text-left bg-transparent border-0"
                >
                  <span className="font-cap text-[#6f6f6f]">{brand.code}</span>
                  <span
                    className={`font-display-light text-[30px] md:text-[38px] leading-none truncate transition-transform duration-500 group-hover:translate-x-2 group-hover:italic ${
                      isCurrent ? 'italic' : ''
                    }`}
                    style={{ transitionTimingFunction: 'var(--ease)' }}
                  >
                    {brand.name}
                  </span>
                  <span className="text-[13px] italic text-[#625E58] whitespace-nowrap tabular-nums">
                    {brand.models.length} {brand.models.length === 1 ? 'phone' : 'phones'} · from {formatMoney(lowestPrice)}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* Footer Nav Filter Pills */}
        <nav
          aria-label="Filter brand collections"
          className="pt-5 flex flex-wrap items-center gap-2"
        >
          {(
            [
              { id: 'all', label: 'ALL BRANDS' },
              { id: 'flagships', label: 'FLAGSHIPS' },
              { id: 'under-450', label: 'UNDER $450' },
              { id: 'foldables', label: 'FOLDABLES' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-current={filter === item.id ? 'true' : undefined}
              className="redial-pill !min-h-[32px] !px-3.5"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>
    </>
  );
};
