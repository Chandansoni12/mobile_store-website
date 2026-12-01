import React, { useEffect, useRef } from 'react';

export type CursorMode = 'off' | 'drag' | 'view' | 'dot' | 'dragging';

interface FollowCursorProps {
  mode: CursorMode;
  targetPos: { x: number; y: number };
  hidden: boolean;
}

/**
 * Custom 80px fine-pointer follow circle matching the NOWHERE® brief:
 * reads DRAG over open studio space, turns solid black with VIEW over the front brand
 * (or any brand in Grid), shrinks to a dot over side brands, and scales to 0.74 while dragging.
 */
export const FollowCursor: React.FC<FollowCursorProps> = ({ mode, targetPos, hidden }) => {
  const elRef = useRef<HTMLDivElement | null>(null);
  const currentRef = useRef<{ x: number; y: number }>({ x: -200, y: -200 });
  const targetRef = useRef<{ x: number; y: number }>(targetPos);
  const rafRef = useRef<number | null>(null);

  targetRef.current = targetPos;

  useEffect(() => {
    const mediaFine = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!mediaFine.matches) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let running = true;

    const tick = () => {
      if (!running) return;
      const cur = currentRef.current;
      const tgt = targetRef.current;

      if (reducedMotion) {
        cur.x = tgt.x;
        cur.y = tgt.y;
      } else {
        cur.x += (tgt.x - cur.x) * 0.18;
        cur.y += (tgt.y - cur.y) * 0.18;
      }

      if (elRef.current) {
        elRef.current.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0)`;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      running = false;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const isVisible = !hidden && mode !== 'off';
  const isBlack = mode === 'view' || mode === 'dot' || mode === 'dragging';

  let scale = 1;
  if (!isVisible) scale = 0.3;
  else if (mode === 'dot') scale = 0.2;
  else if (mode === 'dragging') scale = 0.74;

  return (
    <div
      ref={elRef}
      aria-hidden="true"
      className="fixed top-0 left-0 z-[55] pointer-events-none hidden md:block"
      style={{ willChange: 'transform' }}
    >
      <div
        className="w-[80px] h-[80px] -ml-[40px] -mt-[40px] rounded-full flex items-center justify-center transition-[transform,opacity,background-color,color,border-style] duration-300"
        style={{
          opacity: isVisible ? 1 : 0,
          transform: `scale(${scale})`,
          backgroundColor: isBlack ? '#000000' : 'rgba(255, 255, 255, 0.65)',
          color: isBlack ? '#ffffff' : '#000000',
          border: isBlack ? '1px solid #000000' : '1px dashed #000000',
          backdropFilter: isBlack ? 'none' : 'blur(6px)',
        }}
      >
        {mode !== 'dot' && (
          <span className="font-cap text-[11px] leading-none">
            {mode === 'view' ? 'VIEW' : 'DRAG'}
          </span>
        )}
      </div>
    </div>
  );
};
