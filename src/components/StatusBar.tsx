import React from 'react';

export type PublicSectionId = 'brands' | 'budget' | 'catalog' | 'guarantee';

interface StatusBarProps {
  bagCount: number;
  bagBumpKey: number;
  onOpenBag: () => void;
  onResetHome: () => void;
  onNavigateSection: (sectionId: PublicSectionId) => void;
}

const NAV_ITEMS: Array<{ id: PublicSectionId; label: string }> = [
  { id: 'brands', label: 'BRANDS' },
  { id: 'budget', label: 'BUDGET' },
  { id: 'catalog', label: 'CATALOG' },
  { id: 'guarantee', label: 'GUARANTEE' },
];

export const StatusBar: React.FC<StatusBarProps> = ({
  bagCount,
  bagBumpKey,
  onOpenBag,
  onResetHome,
  onNavigateSection,
}) => {
  return (
    <header
      className="fixed top-0 left-0 right-0 z-[60] flex items-center justify-between px-3 sm:px-6 md:px-8 gap-2 sm:gap-3 select-none bg-[#F4F1EA]/92 backdrop-blur-md border-b border-black/10"
      style={{ height: 'var(--bar-h)' }}
    >
      {/* Zone 1 (Left): Brand Wordmark */}
      <button
        type="button"
        onClick={onResetHome}
        className="inline-flex items-start bg-transparent border-0 p-0 text-[#111111] whitespace-nowrap shrink-0"
        aria-label="REDIAL Certified Second-Hand Mobile Store — scroll to top"
      >
        <span className="font-display-light text-[20px] sm:text-[22px] md:text-[24px] leading-[24px]">
          REDIAL
        </span>
        <span className="text-[11px] leading-none ml-[2px] mt-[1px] font-normal tracking-normal not-italic">
          ®
        </span>
      </button>

      {/* Zone 2 (Center): Public Customer Navigation (No Admin Link Exposed) */}
      <nav
        aria-label="Primary store sections"
        className="flex items-center justify-center gap-3 sm:gap-6 md:gap-8 min-w-0"
      >
        {NAV_ITEMS.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection(item.id);
            }}
            className={`${
              item.id === 'guarantee' ? 'hidden sm:inline-block' : 'inline-block'
            } font-cap text-[10.5px] sm:text-[11px] md:text-[12px] text-[#625E58] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 no-underline py-1`}
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Zone 3 (Right): Primary Bag Action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenBag}
          className="redial-pill !min-h-[32px] sm:!min-h-[34px] !px-2.5 sm:!px-4 !text-[11px] sm:!text-[12px] md:min-w-[96px]"
          aria-label={`Open shopping bag with ${bagCount} items`}
        >
          <span>BAG (</span>
          <span key={bagBumpKey} className={bagBumpKey > 0 ? 'anim-tally-bump' : ''}>
            {bagCount}
          </span>
          <span>)</span>
        </button>
      </div>
    </header>
  );
};
