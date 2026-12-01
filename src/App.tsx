import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Lock, Pause, Play, Plus } from 'lucide-react';
import { MOBILE_BRANDS, getBrandById } from './data/brands';
import {
  CartItem,
  ConditionGradeId,
  ConfiguredSelection,
  MobileBrand,
  OrderConfirmation,
  PhoneModel,
  VisitorProfile,
  VisitorTriggerSource,
} from './types/store';
import {
  computeConfiguredPrices,
  formatMoney,
  parsePurchaseLink,
} from './utils/pricing';
import {
  TOTAL_ITEMS,
  computeGridItemLayout,
  computeMorphDelay,
  computeRingItemLayout,
  computeStageMetrics,
  generateCodeMarkPath,
  modIndex,
  shortestDelta,
  stepSpring,
  StageMetrics,
} from './utils/ringMath';
import { AdminPortalModal } from './components/AdminPortalModal';
import { BrandFocusView } from './components/BrandFocusView';
import { BrandMonolith } from './components/BrandMonolith';
import { BrandsDrawer } from './components/BrandsDrawer';
import { BudgetTrackerSection } from './components/BudgetTrackerSection';
import { CursorMode, FollowCursor } from './components/FollowCursor';
import { OrderModal } from './components/OrderModal';
import { PublicSectionId, StatusBar } from './components/StatusBar';
import { StorefrontCatalog } from './components/StorefrontCatalog';
import { VisitorCheckInModal } from './components/VisitorCheckInModal';
import { recordDemoVisitor } from './utils/demoStorage';

const VISITOR_STORAGE_KEY = 'redial_visitor_profile_v1';

function loadStoredVisitorProfile(): VisitorProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VisitorProfile>;
    if (
      typeof parsed.visitorId === 'string' &&
      typeof parsed.name === 'string' &&
      parsed.name.trim().length >= 2 &&
      typeof parsed.phone === 'string' &&
      parsed.phone.replace(/\D/g, '').length >= 7
    ) {
      return {
        visitorId: parsed.visitorId,
        name: parsed.name,
        phone: parsed.phone,
        registeredAt: parsed.registeredAt ?? '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredVisitorProfile(profile: VisitorProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function buildInitialConfigs(brandsList: MobileBrand[]): Record<string, ConfiguredSelection> {
  const init: Record<string, ConfiguredSelection> = {};
  for (const brand of brandsList) {
    for (const model of brand.models) {
      init[model.id] = {
        storageCapacity:
          model.storageOptions[model.defaultStorageIndex]?.capacity ??
          model.storageOptions[0]?.capacity ??
          '256GB',
        gradeId: 'A+',
      };
    }
  }
  return init;
}

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const itemElsRef = useRef<Array<HTMLDivElement | null>>(new Array(TOTAL_ITEMS).fill(null));
  const figureElsRef = useRef<Array<HTMLDivElement | null>>(new Array(TOTAL_ITEMS).fill(null));
  const captionElsRef = useRef<Array<HTMLDivElement | null>>(new Array(TOTAL_ITEMS).fill(null));
  const looksBtnRef = useRef<HTMLButtonElement | null>(null);

  // Authoritative public catalog synced from /api/catalog (NEVER exposes customer orders/PII)
  const [brands, setBrands] = useState<MobileBrand[]>(MOBILE_BRANDS);
  const [catalogUpdatedAt, setCatalogUpdatedAt] = useState<string>(() => new Date().toISOString());
  const brandsRef = useRef<MobileBrand[]>(brands);
  brandsRef.current = brands;

  // Private Admin Portal modal state (hidden from public navigation & main page)
  const [adminPortalOpen, setAdminPortalOpen] = useState<boolean>(false);

  // Continuous physics state stored in refs so rAF runs at 60Hz with zero React re-renders
  const posRef = useRef<number>(-1.15);
  const velRef = useRef<number>(0);
  const goalRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const metricsRef = useRef<StageMetrics>(computeStageMetrics(1440, 900, 1440));
  const lastOpacityRef = useRef<number[]>(new Array(TOTAL_ITEMS).fill(-1));
  const lastBlurRef = useRef<string[]>(new Array(TOTAL_ITEMS).fill(''));
  const isStageVisibleRef = useRef<boolean>(true);
  const isReceiptHoveredRef = useRef<boolean>(false);

  // Pointer drag state
  const dragRef = useRef<{
    active: boolean;
    dragging: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startGoal: number;
    trail: Array<{ x: number; t: number }>;
    lastDragEndAt: number;
  }>({
    active: false,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startGoal: 0,
    trail: [],
    lastDragEndAt: 0,
  });

  // Wheel horizontal accumulator
  const wheelRef = useRef<{ accum: number; lockedUntil: number }>({
    accum: 0,
    lockedUntil: 0,
  });

  // React UI state
  const [activeBrandIndex, setActiveBrandIndex] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'ring' | 'grid'>('ring');
  const [isMorphing, setIsMorphing] = useState<boolean>(false);
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const [isDraggingState, setIsDraggingState] = useState<boolean>(false);
  const [autoplay, setAutoplay] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [focusOpen, setFocusOpen] = useState<boolean>(false);
  const [selectedModelId, setSelectedModelId] = useState<string>(MOBILE_BRANDS[0].models[0].id);
  const [hoveredGridIdx, setHoveredGridIdx] = useState<number | null>(null);
  const [sweepKey, setSweepKey] = useState<number>(0);
  const [dockAnimKey, setDockAnimKey] = useState<number>(0);

  // Follow cursor state
  const [cursorMode, setCursorMode] = useState<CursorMode>('off');
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: -200, y: -200 });

  // Store state: per-model storage & grade configs, cart items, express order item, toast
  const [configsByModel, setConfigsByModel] = useState<Record<string, ConfiguredSelection>>(() =>
    buildInitialConfigs(MOBILE_BRANDS)
  );

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [bagBumpKey, setBagBumpKey] = useState<number>(0);
  const [orderModalOpen, setOrderModalOpen] = useState<boolean>(false);
  const [orderModalMode, setOrderModalMode] = useState<'bag' | 'express'>('bag');
  const [expressItems, setExpressItems] = useState<CartItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Visitor check-in & device lead capture state
  const [visitorProfile, setVisitorProfile] = useState<VisitorProfile | null>(() =>
    loadStoredVisitorProfile()
  );
  const [checkInOpen, setCheckInOpen] = useState<boolean>(false);
  const [checkInSource, setCheckInSource] = useState<VisitorTriggerSource>('first-visit');
  const [checkInPromptAction, setCheckInPromptAction] = useState<string | null>(null);
  const pendingVisitorActionRef = useRef<(() => void) | null>(null);

  const codeMarkPath = useMemo(() => generateCodeMarkPath(7), []);
  const activeBrand = brands[activeBrandIndex] ?? brands[0];
  const totalInventoryCount = useMemo(
    () => brands.reduce((sum, b) => sum + b.models.length, 0),
    [brands]
  );

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  const syncCatalogFromServer = useCallback((nextBrands: MobileBrand[], updatedAt: string) => {
    setBrands(nextBrands);
    setCatalogUpdatedAt(updatedAt);
    setConfigsByModel((prev) => {
      const merged = { ...prev };
      for (const brand of nextBrands) {
        for (const model of brand.models) {
          if (!merged[model.id]) {
            merged[model.id] = {
              storageCapacity:
                model.storageOptions[model.defaultStorageIndex]?.capacity ??
                model.storageOptions[0]?.capacity ??
                '256GB',
              gradeId: 'A+',
            };
          }
        }
      }
      return merged;
    });
  }, []);

  const trackVisitorAction = useCallback(
    (action: string, profileOverride?: VisitorProfile | null) => {
      const profile = profileOverride ?? visitorProfile;
      if (!profile) return;
      recordDemoVisitor({
        visitorId: profile.visitorId,
        name: profile.name,
        phone: profile.phone,
        source: 'interaction',
        action,
      });
      fetch('/api/visitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: profile.visitorId,
          name: profile.name,
          phone: profile.phone,
          source: 'interaction',
          action,
        }),
      }).catch(() => {
        // Ignore background tracking network failures
      });
    },
    [visitorProfile]
  );

  const requireVisitorThen = useCallback(
    (actionLabel: string, callback: () => void) => {
      if (visitorProfile) {
        trackVisitorAction(actionLabel);
        callback();
        return;
      }
      pendingVisitorActionRef.current = callback;
      setCheckInSource('interaction');
      setCheckInPromptAction(actionLabel);
      setCheckInOpen(true);
    },
    [visitorProfile, trackVisitorAction]
  );

  const handleVisitorCheckInComplete = useCallback(
    (profile: VisitorProfile) => {
      saveStoredVisitorProfile(profile);
      setVisitorProfile(profile);
      setCheckInOpen(false);
      setCheckInPromptAction(null);
      showToast(`WELCOME, ${profile.name.toUpperCase()}.`);
      const pending = pendingVisitorActionRef.current;
      pendingVisitorActionRef.current = null;
      if (pending) pending();
    },
    [showToast]
  );

  // Load authoritative catalog on mount + check discreet ?admin=1 entry + first-visit visitor check-in
  useEffect(() => {
    fetch('/api/catalog')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { brands?: MobileBrand[]; catalogUpdatedAt?: string } | null) => {
        if (data?.brands && data.brands.length === TOTAL_ITEMS) {
          syncCatalogFromServer(data.brands, data.catalogUpdatedAt ?? new Date().toISOString());
        }
      })
      .catch(() => {
        // Keep initial seed catalog if offline
      });

    const params = new URLSearchParams(window.location.search);
    const isAdminEntry = params.get('admin') === '1' || window.location.hash === '#admin-portal';
    if (isAdminEntry) {
      setAdminPortalOpen(true);
      return;
    }

    const existing = loadStoredVisitorProfile();
    if (existing) {
      recordDemoVisitor({
        visitorId: existing.visitorId,
        name: existing.name,
        phone: existing.phone,
        source: 'first-visit',
        action: 'Opened REDIAL website on device',
      });
      fetch('/api/visitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: existing.visitorId,
          name: existing.name,
          phone: existing.phone,
          source: 'first-visit',
          action: 'Opened REDIAL website on device',
        }),
      }).catch(() => {});
    } else {
      setCheckInSource('first-visit');
      setCheckInPromptAction(null);
      setCheckInOpen(true);
    }
  }, [syncCatalogFromServer]);

  // Apply DOM transforms for either ring or 3x3 grid
  const renderStageItems = useCallback((mode: 'ring' | 'grid', pos: number) => {
    const metrics = metricsRef.current;
    const stageEl = stageRef.current;
    if (stageEl) {
      stageEl.style.setProperty('--model-h', `${metrics.modelH}px`);
    }

    for (let i = 0; i < TOTAL_ITEMS; i++) {
      const el = itemElsRef.current[i];
      if (!el) continue;

      if (mode === 'grid') {
        const layout = computeGridItemLayout(i, metrics);
        el.style.transform = `translate3d(${layout.x}px, ${layout.y - metrics.height}px, 0) translateX(-50%) scale(${layout.scale})`;
        el.style.zIndex = String(layout.zIndex);
        el.style.visibility = 'visible';
        el.style.pointerEvents = 'auto';

        if (lastOpacityRef.current[i] !== 1) {
          el.style.opacity = '1';
          lastOpacityRef.current[i] = 1;
        }
        if (lastBlurRef.current[i] !== 'none') {
          el.style.filter = 'none';
          lastBlurRef.current[i] = 'none';
        }

        const capEl = captionElsRef.current[i];
        if (capEl) {
          capEl.style.transform = `translate3d(${layout.x}px, ${layout.captionY}px, 0) translateX(-50%)`;
        }
      } else {
        const layout = computeRingItemLayout(i, pos, metrics);
        el.style.transform = `translate3d(${layout.x}px, ${layout.y - metrics.height}px, 0) translateX(-50%) scale(${layout.scale})`;
        el.style.zIndex = String(layout.zIndex);
        el.style.visibility = layout.visible ? 'visible' : 'hidden';
        el.style.pointerEvents = layout.opacity < 0.5 ? 'none' : 'auto';

        if (lastOpacityRef.current[i] !== layout.opacity) {
          el.style.opacity = String(layout.opacity);
          lastOpacityRef.current[i] = layout.opacity;
        }

        const blurStr = layout.blur > 0.05 ? `blur(${layout.blur.toFixed(2)}px)` : 'none';
        if (lastBlurRef.current[i] !== blurStr) {
          el.style.filter = blurStr;
          lastBlurRef.current[i] = blurStr;
        }
      }
    }
  }, []);

  const viewModeRef = useRef<'ring' | 'grid'>(viewMode);
  viewModeRef.current = viewMode;

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameTimeRef.current = null;
    setIsMoving(true);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tick = (now: number) => {
      if (viewModeRef.current === 'grid') {
        rafRef.current = null;
        setIsMoving(false);
        return;
      }

      const dt =
        lastFrameTimeRef.current === null ? 1 / 60 : (now - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = now;

      if (reducedMotion) {
        posRef.current = goalRef.current;
        velRef.current = 0;
        renderStageItems('ring', posRef.current);
        rafRef.current = null;
        setIsMoving(false);
        return;
      }

      const { next, settled } = stepSpring(
        { pos: posRef.current, vel: velRef.current },
        goalRef.current,
        dt
      );
      posRef.current = next.pos;
      velRef.current = next.vel;

      renderStageItems('ring', posRef.current);

      if (!settled || dragRef.current.dragging) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setIsMoving(false);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [renderStageItems]);

  const syncActiveBrand = useCallback((nextGoal: number, triggerSweep: boolean = true) => {
    const nextIdx = modIndex(Math.round(nextGoal), TOTAL_ITEMS);
    setActiveBrandIndex((prev) => {
      if (prev !== nextIdx) {
        if (triggerSweep) {
          setSweepKey((k) => k + 1);
          setDockAnimKey((k) => k + 1);
        }
        const firstModel = brandsRef.current[nextIdx]?.models[0];
        if (firstModel) setSelectedModelId(firstModel.id);
        return nextIdx;
      }
      return prev;
    });
  }, []);

  const stepRingBy = useCallback(
    (delta: number, stopAuto: boolean = true) => {
      if (stopAuto) setAutoplay(false);
      goalRef.current = Math.round(goalRef.current) + delta;
      syncActiveBrand(goalRef.current, true);
      startLoop();
    },
    [startLoop, syncActiveBrand]
  );

  const rotateToBrandIndex = useCallback(
    (targetIdx: number, instant: boolean = false) => {
      const delta = shortestDelta(goalRef.current, targetIdx, TOTAL_ITEMS);
      goalRef.current = Math.round(goalRef.current) + delta;
      if (instant) {
        posRef.current = goalRef.current;
        velRef.current = 0;
        renderStageItems(viewModeRef.current, posRef.current);
      } else {
        startLoop();
      }
      syncActiveBrand(goalRef.current, !instant);
    },
    [renderStageItems, startLoop, syncActiveBrand]
  );

  // Measure stage on resize & initialize intro spin + URL deep-link restoration
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const measure = () => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      metricsRef.current = computeStageMetrics(rect.width, rect.height, window.innerWidth);
      renderStageItems(viewModeRef.current, posRef.current);
    };

    const ro = new ResizeObserver(measure);
    ro.observe(stageEl);
    measure();

    const io = new IntersectionObserver((entries) => {
      isStageVisibleRef.current = entries[0]?.isIntersecting ?? true;
    });
    io.observe(stageEl);

    const parsedLink = parsePurchaseLink(window.location.search);
    if (parsedLink) {
      const brand = getBrandById(brandsRef.current, parsedLink.brandId);
      if (brand) {
        goalRef.current = brand.index;
        posRef.current = brand.index;
        setActiveBrandIndex(brand.index);
        setAutoplay(false);

        const targetModel =
          brand.models.find((m) => m.id === parsedLink.modelId) ?? brand.models[0];
        setSelectedModelId(targetModel.id);

        if (parsedLink.storageCapacity || parsedLink.gradeId) {
          setConfigsByModel((prev) => {
            const existing = prev[targetModel.id] ?? {
              storageCapacity: targetModel.storageOptions[0].capacity,
              gradeId: 'A+' as ConditionGradeId,
            };
            const validStorage = targetModel.storageOptions.some(
              (s) => s.capacity === parsedLink.storageCapacity
            )
              ? parsedLink.storageCapacity!
              : existing.storageCapacity;
            return {
              ...prev,
              [targetModel.id]: {
                storageCapacity: validStorage,
                gradeId: parsedLink.gradeId ?? existing.gradeId,
              },
            };
          });
        }
        renderStageItems('ring', posRef.current);
        setFocusOpen(true);
      }
    } else {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        posRef.current = 0;
        goalRef.current = 0;
        renderStageItems('ring', 0);
      } else {
        posRef.current = -1.15;
        goalRef.current = 0;
        renderStageItems('ring', posRef.current);
        startLoop();
      }
    }

    return () => {
      ro.disconnect();
      io.disconnect();
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [renderStageItems, startLoop]);

  // Autoplay when active & hero visible
  useEffect(() => {
    if (!autoplay) return;
    const id = window.setInterval(() => {
      if (
        document.hidden ||
        !isStageVisibleRef.current ||
        dragRef.current.dragging ||
        isReceiptHoveredRef.current ||
        focusOpen ||
        drawerOpen ||
        orderModalOpen ||
        adminPortalOpen ||
        checkInOpen ||
        viewMode === 'grid'
      ) {
        return;
      }
      stepRingBy(1, false);
    }, 6500);
    return () => window.clearInterval(id);
  }, [autoplay, focusOpen, drawerOpen, orderModalOpen, adminPortalOpen, checkInOpen, viewMode, stepRingBy]);

  const switchViewMode = useCallback(
    (nextMode: 'ring' | 'grid') => {
      if (nextMode === viewMode) return;
      setAutoplay(false);
      setHoveredGridIdx(null);

      for (let i = 0; i < TOTAL_ITEMS; i++) {
        const el = itemElsRef.current[i];
        if (!el) continue;
        const ringLayout = computeRingItemLayout(i, posRef.current, metricsRef.current);
        const delay = computeMorphDelay(ringLayout.wrappedAngle, nextMode === 'grid');
        el.style.transitionDelay = `${delay.toFixed(2)}s`;
      }

      setIsMorphing(true);
      setViewMode(nextMode);
      viewModeRef.current = nextMode;

      window.requestAnimationFrame(() => {
        renderStageItems(nextMode, posRef.current);
      });

      window.setTimeout(() => {
        setIsMorphing(false);
        for (let i = 0; i < TOTAL_ITEMS; i++) {
          const el = itemElsRef.current[i];
          if (el) el.style.transitionDelay = '';
        }
      }, 1700);
    },
    [viewMode, renderStageItems]
  );

  const openBrandShowcase = useCallback(
    (brandIdx: number, modelId?: string) => {
      const brand = brandsRef.current[brandIdx] ?? brandsRef.current[0];
      const targetModel = modelId ? brand.models.find((m) => m.id === modelId) : undefined;
      const actionLabel = targetModel
        ? `inspect ${brand.name} ${targetModel.shortName}`
        : `explore ${brand.name} lineup`;

      requireVisitorThen(actionLabel, () => {
        setAutoplay(false);
        setDrawerOpen(false);
        setSelectedModelId(modelId ?? brand.models[0].id);
        if (brandIdx !== activeBrandIndex) {
          rotateToBrandIndex(brandIdx, viewMode === 'grid');
        }
        setFocusOpen(true);
      });
    },
    [activeBrandIndex, rotateToBrandIndex, viewMode, requireVisitorThen]
  );

  const handleSelectMonolith = useCallback(
    (brandIdx: number) => {
      if (Date.now() - dragRef.current.lastDragEndAt < 60) return;
      setAutoplay(false);

      if (viewMode === 'grid') {
        rotateToBrandIndex(brandIdx, true);
        setSelectedModelId(brandsRef.current[brandIdx].models[0].id);
        setFocusOpen(true);
        return;
      }

      const delta = shortestDelta(goalRef.current, brandIdx, TOTAL_ITEMS);
      if (delta === 0) {
        openBrandShowcase(brandIdx);
      } else {
        stepRingBy(delta, true);
      }
    },
    [viewMode, rotateToBrandIndex, openBrandShowcase, stepRingBy]
  );

  // Pointer drag handlers on hero stage
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode === 'grid' || focusOpen || drawerOpen || orderModalOpen || adminPortalOpen) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    dragRef.current = {
      active: true,
      dragging: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startGoal: goalRef.current,
      trail: [{ x: e.clientX, t: performance.now() }],
      lastDragEndAt: dragRef.current.lastDragEndAt,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    setCursorPos({ x: e.clientX, y: e.clientY });

    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (!d.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        d.active = false;
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        d.dragging = true;
        setIsDraggingState(true);
        setCursorMode('dragging');
        setAutoplay(false);
        try {
          stageRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      } else {
        return;
      }
    }

    const dragPx = metricsRef.current.dragPx;
    goalRef.current = d.startGoal - dx / dragPx;
    syncActiveBrand(goalRef.current, false);
    startLoop();

    d.trail.push({ x: e.clientX, t: performance.now() });
    if (d.trail.length > 6) d.trail.shift();
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    if (d.dragging) {
      const dx = e.clientX - d.startX;
      const first = d.trail[0];
      const last = d.trail[d.trail.length - 1];
      const dtMs = Math.max(1, last.t - first.t);
      const velocity = (last.x - first.x) / dtMs;
      const base = Math.round(d.startGoal);
      const dragPx = metricsRef.current.dragPx;

      let target: number;
      if (metricsRef.current.mobile) {
        if (Math.abs(dx) > 30 || Math.abs(velocity) > 0.3) {
          target = base + (dx < 0 ? 1 : -1);
        } else {
          target = base;
        }
      } else {
        target = Math.round(goalRef.current - (velocity * 160) / dragPx);
        if (target === base && Math.abs(velocity) > 0.3) {
          target = base + (velocity < 0 ? 1 : -1);
        }
        target = Math.max(base - 2, Math.min(base + 2, target));
      }

      goalRef.current = target;
      syncActiveBrand(target, true);
      startLoop();

      d.lastDragEndAt = Date.now();
      setIsDraggingState(false);
      setCursorMode('drag');
      try {
        stageRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    d.active = false;
    d.dragging = false;
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (viewMode === 'grid' || focusOpen || drawerOpen || orderModalOpen || adminPortalOpen) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;

    const now = performance.now();
    if (now < wheelRef.current.lockedUntil) return;

    wheelRef.current.accum += e.deltaX;
    if (Math.abs(wheelRef.current.accum) >= 45) {
      const dir = wheelRef.current.accum > 0 ? 1 : -1;
      wheelRef.current.accum = 0;
      wheelRef.current.lockedUntil = now + 520;
      stepRingBy(dir, true);
    }
  };

  // Global keyboard shortcuts (including discreet Ctrl+Shift+A / Cmd+Shift+A to open Private Admin Portal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAdminPortalOpen((open) => !open);
        return;
      }

      if (e.key === 'Escape') {
        if (adminPortalOpen) {
          setAdminPortalOpen(false);
        } else if (orderModalOpen) {
          setOrderModalOpen(false);
        } else if (focusOpen) {
          setFocusOpen(false);
        } else if (drawerOpen) {
          setDrawerOpen(false);
          looksBtnRef.current?.focus();
        }
        return;
      }

      if (focusOpen || drawerOpen || orderModalOpen || adminPortalOpen) return;
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepRingBy(1, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepRingBy(-1, true);
      } else if (e.key === 'ArrowDown' && viewMode === 'grid') {
        e.preventDefault();
        stepRingBy(3, true);
      } else if (e.key === 'ArrowUp' && viewMode === 'grid') {
        e.preventDefault();
        stepRingBy(-3, true);
      } else if (e.key === 'Enter' && document.activeElement === stageRef.current) {
        e.preventDefault();
        openBrandShowcase(activeBrandIndex);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    adminPortalOpen,
    orderModalOpen,
    focusOpen,
    drawerOpen,
    viewMode,
    activeBrandIndex,
    stepRingBy,
    openBrandShowcase,
  ]);

  // Cart & Order actions
  const buildCartItem = useCallback((model: PhoneModel, cfg: ConfiguredSelection): CartItem => {
    const brand = getBrandById(brandsRef.current, model.brandId) ?? brandsRef.current[0];
    const prices = computeConfiguredPrices(model, cfg.storageCapacity, cfg.gradeId);
    return {
      key: `${model.id}::${cfg.storageCapacity}::${cfg.gradeId}`,
      brandId: brand.id,
      brandName: brand.name,
      model,
      storageCapacity: cfg.storageCapacity,
      gradeId: cfg.gradeId,
      firstHandPrice: prices.firstHandPrice,
      secondHandPrice: prices.secondHandPrice,
      quantity: 1,
    };
  }, []);

  const handleAddToBag = useCallback(
    (model: PhoneModel, cfg: ConfiguredSelection) => {
      requireVisitorThen(`add ${model.shortName} to bag`, () => {
        const nextItem = buildCartItem(model, cfg);
        setCartItems((prev) => {
          const idx = prev.findIndex((i) => i.key === nextItem.key);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + 1 };
            return updated;
          }
          return [...prev, nextItem];
        });
        setBagBumpKey((k) => k + 1);
        showToast(`${model.shortName.toUpperCase()} (${cfg.storageCapacity}) ADDED TO BAG.`);
      });
    },
    [buildCartItem, showToast, requireVisitorThen]
  );

  const handleAddBrandLineupToBag = useCallback(() => {
    const brand = brandsRef.current[activeBrandIndex];
    if (!brand) return;
    setCartItems((prev) => {
      const next = [...prev];
      for (const model of brand.models) {
        const cfg = configsByModel[model.id] ?? {
          storageCapacity:
            model.storageOptions[model.defaultStorageIndex]?.capacity ??
            model.storageOptions[0].capacity,
          gradeId: 'A+' as ConditionGradeId,
        };
        const item = buildCartItem(model, cfg);
        const existingIdx = next.findIndex((i) => i.key === item.key);
        if (existingIdx < 0) {
          next.push(item);
        }
      }
      return next;
    });
    setBagBumpKey((k) => k + 1);
    showToast(`ALL ${brand.models.length} ${brand.name} DEVICES ADDED TO BAG (−5% BUNDLE).`);
  }, [activeBrandIndex, configsByModel, buildCartItem, showToast]);

  const handleOrderSingleNow = useCallback(
    (model: PhoneModel, cfg: ConfiguredSelection) => {
      requireVisitorThen(`order ${model.shortName}`, () => {
        const item = buildCartItem(model, cfg);
        setExpressItems([item]);
        setOrderModalMode('express');
        setOrderModalOpen(true);
      });
    },
    [buildCartItem, requireVisitorThen]
  );

  const handleUpdateCartQuantity = useCallback((key: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  }, []);

  const handleRemoveCartItem = useCallback((key: string) => {
    setCartItems((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const handleOrderComplete = useCallback(
    (confirmation: OrderConfirmation, wasExpress: boolean) => {
      if (!wasExpress) {
        setCartItems([]);
      }
      if (!visitorProfile) {
        const nextProfile: VisitorProfile = {
          visitorId: `vis-${Date.now().toString(36)}`,
          name: confirmation.customer.fullName,
          phone: confirmation.customer.phone,
          registeredAt: confirmation.createdAt,
        };
        saveStoredVisitorProfile(nextProfile);
        setVisitorProfile(nextProfile);
      }
      showToast(`ORDER ${confirmation.orderNumber} CONFIRMED.`);
    },
    [showToast, visitorProfile]
  );

  const handleCopyLink = useCallback(
    (text: string) => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      showToast('PURCHASE LINK COPIED TO CLIPBOARD.');
    },
    [showToast]
  );

  const handleNavigateSection = useCallback((sectionId: PublicSectionId) => {
    setFocusOpen(false);
    setDrawerOpen(false);
    setOrderModalOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const totalBagCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const inBagModelIds = useMemo(() => new Set(cartItems.map((i) => i.model.id)), [cartItems]);

  const dockPreviewModels = activeBrand.models.slice(0, 3);
  const extraModelCount = Math.max(0, activeBrand.models.length - dockPreviewModels.length);

  return (
    <div className="min-h-screen w-full bg-[#F4F1EA] text-[#111111]">
      {/* Clean 3-Zone Public Top Navigation Bar (No Admin Link, No Mobile Status Chrome) */}
      <StatusBar
        bagCount={totalBagCount}
        bagBumpKey={bagBumpKey}
        onOpenBag={() => {
          requireVisitorThen('open your shopping bag', () => {
            setAutoplay(false);
            setOrderModalMode('bag');
            setOrderModalOpen(true);
          });
        }}
        onResetHome={() => {
          setFocusOpen(false);
          setDrawerOpen(false);
          setOrderModalOpen(false);
          if (viewMode === 'grid') switchViewMode('ring');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onNavigateSection={handleNavigateSection}
      />

      <main>
        {/* SECTION 1: INTERACTIVE 3D BRAND MONOLITH CAROUSEL HERO */}
        <section
          id="brands"
          aria-label="Interactive 3D flagship mobile brands showcase"
          className="relative isolate z-0 w-full h-[100svh] min-h-[580px] max-h-[960px] overflow-hidden bg-[#F4F1EA] select-none"
        >
          <h1 className="sr-only">
            REDIAL Certified Second-Hand Mobile Store. Compare first-hand retail and certified
            pre-owned smartphone prices across 9 brands and {totalInventoryCount} mobiles.
          </h1>

          {/* Decorative Seeded 25x25 IMEI Verification Code Mark */}
          <button
            type="button"
            onClick={() => openBrandShowcase(activeBrandIndex)}
            aria-label={`Inspect ${activeBrand.name} verification code`}
            className={`hidden md:block absolute left-6 z-[25] w-[44px] h-[44px] p-0 bg-transparent border-0 transition-all duration-300 hover:scale-[1.06] ${
              focusOpen || drawerOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
            style={{ top: 'calc(var(--bar-h) + 14px)' }}
          >
            <svg viewBox="0 0 25 25" shapeRendering="crispEdges" className="w-full h-full fill-[#111111]">
              <path d={codeMarkPath} />
            </svg>
          </button>

          {/* Left Vertical BRANDS Pill (Scoped inside Hero) */}
          <button
            ref={looksBtnRef}
            type="button"
            onClick={() => {
              requireVisitorThen('browse all 9 brands', () => {
                setAutoplay(false);
                setDrawerOpen((o) => !o);
              });
            }}
            aria-expanded={drawerOpen}
            aria-label="Open mobile brands drawer"
            className={`redial-pill redial-pill-vertical absolute left-3 md:left-6 top-1/2 -translate-y-1/2 z-[25] transition-opacity duration-300 ${
              focusOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            BRANDS
          </button>

          {/* Right Vertical RING / GRID Capsule Switch (Scoped inside Hero) */}
          <div
            role="group"
            aria-label="Switch between 3D ring and 3 by 3 grid view"
            className={`absolute right-3 md:right-6 top-1/2 -translate-y-1/2 z-[25] flex flex-col border border-dashed border-[#111111] rounded-full bg-white overflow-hidden transition-opacity duration-300 ${
              focusOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <button
              type="button"
              aria-pressed={viewMode === 'ring'}
              onClick={() => switchViewMode('ring')}
              className={`w-[34px] md:w-[36px] min-h-[62px] md:min-h-[68px] py-4 font-cap text-[11px] flex items-center justify-center transition-colors ${
                viewMode === 'ring' ? 'bg-[#111111] text-white' : 'bg-white text-[#111111] hover:bg-black/5'
              }`}
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              RING
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'grid'}
              onClick={() => switchViewMode('grid')}
              className={`w-[34px] md:w-[36px] min-h-[62px] md:min-h-[68px] py-4 font-cap text-[11px] flex items-center justify-center border-t border-dashed border-black/30 transition-colors ${
                viewMode === 'grid' ? 'bg-[#111111] text-white' : 'bg-white text-[#111111] hover:bg-black/5'
              }`}
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              GRID
            </button>
          </div>

          {/* Main Interactive 3D Ring / 3x3 Grid Stage */}
          <div
            ref={stageRef}
            tabIndex={0}
            role="region"
            aria-roledescription={viewMode === 'ring' ? 'carousel' : 'grid of mobile brands'}
            aria-label="Mobile brands — drag or use arrow keys to spin the ring, press Enter or click a brand to view its second-hand phones"
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            onWheel={handleStageWheel}
            onMouseEnter={() => {
              if (!focusOpen && !drawerOpen && !orderModalOpen && !adminPortalOpen) {
                setCursorMode('drag');
              }
            }}
            onMouseLeave={() => setCursorMode('off')}
            className={`absolute inset-0 outline-none ${
              isMorphing ? 'is-morphing' : ''
            } ${isMoving ? 'is-moving' : ''} ${
              !focusOpen && !drawerOpen && !orderModalOpen && !adminPortalOpen
                ? 'stage-custom-cursor'
                : ''
            } ${isDraggingState ? 'cursor-grabbing' : 'cursor-grab'}`}
            style={{
              touchAction: 'pan-y',
              opacity: focusOpen ? 0 : 1,
              transition: 'opacity 0.35s var(--ease)',
              pointerEvents: focusOpen ? 'none' : 'auto',
            }}
          >
            {/* 9 Sculptural Brand Logo Monoliths */}
            <div className="absolute inset-0">
              {brands.map((brand) => {
                const isFront = brand.index === activeBrandIndex;
                const isDimmed =
                  viewMode === 'grid' && hoveredGridIdx !== null && hoveredGridIdx !== brand.index;

                return (
                  <BrandMonolith
                    key={brand.id}
                    brand={brand}
                    isFront={isFront}
                    isGrid={viewMode === 'grid'}
                    isDimmed={isDimmed}
                    tabIndex={isFront || viewMode === 'grid' ? 0 : -1}
                    onSelect={() => handleSelectMonolith(brand.index)}
                    onMouseEnter={() => {
                      if (viewMode === 'grid') {
                        setHoveredGridIdx(brand.index);
                        setCursorMode('view');
                      } else if (isFront) {
                        setCursorMode('view');
                      } else {
                        setCursorMode('dot');
                      }
                    }}
                    onMouseLeave={() => {
                      setHoveredGridIdx(null);
                      if (!isDraggingState) setCursorMode('drag');
                    }}
                    itemRef={(el) => {
                      itemElsRef.current[brand.index] = el;
                    }}
                    figureRef={(el) => {
                      figureElsRef.current[brand.index] = el;
                    }}
                  />
                );
              })}
            </div>

            {/* Grid Mode Captions Layer */}
            <div
              className="absolute inset-0 pointer-events-none"
              aria-hidden={viewMode !== 'grid'}
            >
              {brands.map((brand, idx) => (
                <div
                  key={`cap-${brand.id}`}
                  ref={(el) => {
                    captionElsRef.current[idx] = el;
                  }}
                  className={`absolute top-0 left-0 font-cap text-[11px] whitespace-nowrap transition-opacity duration-700 ${
                    idx === activeBrandIndex ? 'text-[#111111]' : 'text-[#625E58]'
                  }`}
                  style={{
                    opacity: viewMode === 'grid' ? 1 : 0,
                    transitionDelay: viewMode === 'grid' ? `${0.85 + idx * 0.04}s` : '0s',
                  }}
                >
                  {brand.code} &nbsp; {brand.name}
                </div>
              ))}
            </div>

            {/* Soft-Light Architectural Light Sweep on Brand Change */}
            {sweepKey > 0 && viewMode === 'ring' && (
              <div
                key={sweepKey}
                aria-hidden="true"
                className="anim-light-sweep absolute inset-y-0 left-0 w-[42%] pointer-events-none mix-blend-soft-light"
                style={{
                  background:
                    'linear-gradient(100deg, transparent 0%, rgba(255,255,255,0.28) 42%, rgba(255,255,255,0.6) 50%, rgba(255,255,255,0.28) 58%, transparent 100%)',
                }}
              />
            )}

            {/* Screen-Reader Live Announcement */}
            <div className="sr-only" aria-live="polite" aria-atomic="true">
              Brand {activeBrand.code}: {activeBrand.name} — {activeBrand.models.length} certified
              second-hand smartphones
            </div>
          </div>

          {/* Bottom Dock */}
          <div
            className={`absolute bottom-0 left-0 right-0 z-[20] px-4 pb-5 md:px-8 md:pb-6 flex items-end justify-between pointer-events-none transition-opacity duration-350 ${
              focusOpen ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {/* Bottom Left: Counter + Autoplay Toggle + Active Brand Name */}
            <div
              className={`pointer-events-auto transition-opacity duration-300 ${
                drawerOpen || viewMode === 'grid' ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="font-cap text-[#111111]">
                  {activeBrand.code} / 0{TOTAL_ITEMS}
                </span>
                <button
                  type="button"
                  onClick={() => setAutoplay((a) => !a)}
                  aria-label={
                    autoplay ? 'Pause automatic brand carousel' : 'Play automatic brand carousel'
                  }
                  aria-pressed={autoplay}
                  className="w-6 h-6 rounded-full border border-dashed border-[#111111] bg-white text-[#111111] flex items-center justify-center hover:bg-[#111111] hover:text-white hover:border-solid transition-colors"
                >
                  {autoplay ? (
                    <Pause className="w-2.5 h-2.5" />
                  ) : (
                    <Play className="w-2.5 h-2.5 ml-[1px]" />
                  )}
                </button>
              </div>
              <div
                key={`name-${activeBrand.id}-${dockAnimKey}`}
                className="anim-name-swap font-display-light text-[20px] sm:text-[26px] lg:text-[32px] leading-none text-[#111111] mt-1.5"
              >
                {activeBrand.name}
              </div>
            </div>

            {/* Bottom Center: Quick-Preview Mobile Pills + Budget Scroll Cue (Desktop/Tablet) */}
            <div
              className={`pointer-events-auto hidden md:flex absolute left-1/2 -translate-x-1/2 bottom-6 flex-col items-center gap-2 transition-opacity duration-300 ${
                viewMode === 'grid' ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <div className="flex items-center gap-2">
                {dockPreviewModels.map((model, idx) => {
                  const cfg = configsByModel[model.id];
                  const prices = computeConfiguredPrices(
                    model,
                    cfg?.storageCapacity ?? model.storageOptions[0].capacity,
                    cfg?.gradeId ?? 'A+'
                  );
                  return (
                    <button
                      key={`${model.id}-${dockAnimKey}`}
                      type="button"
                      onClick={() => openBrandShowcase(activeBrand.index, model.id)}
                      className="anim-piece-rise group flex items-center gap-2.5 p-1 lg:pr-3.5 rounded-full border border-dashed border-[#111111] bg-white text-[#111111] hover:bg-[#111111] hover:text-white hover:border-solid transition-colors"
                      style={{ animationDelay: `${idx * 70}ms` }}
                      aria-label={`Inspect ${model.name}: second-hand ${formatMoney(prices.secondHandPrice)}, first-hand retail ${formatMoney(prices.firstHandPrice)}`}
                    >
                      <span className="w-9 h-9 md:w-10 md:h-10 rounded-full overflow-hidden bg-[#EAE5DC] shrink-0 block">
                        <img
                          src={model.imageUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover scale-[1.15] transition-transform duration-700 group-hover:scale-[1.3]"
                          style={{ filter: model.imageAccent }}
                        />
                      </span>
                      <span className="hidden lg:flex flex-col text-left leading-tight">
                        <span className="font-cap text-[11px] max-w-[116px] truncate">
                          {model.shortName}
                        </span>
                        <span className="flex items-baseline gap-1.5 tabular-nums mt-0.5">
                          <span className="text-[10px] line-through opacity-60">
                            {formatMoney(prices.firstHandPrice)}
                          </span>
                          <span className="text-[12px] italic">
                            {formatMoney(prices.secondHandPrice)}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}

                {extraModelCount > 0 && (
                  <button
                    type="button"
                    onClick={() => openBrandShowcase(activeBrand.index)}
                    className="h-[46px] md:h-[50px] px-3.5 rounded-full border border-dashed border-[#111111] bg-white text-[#111111] font-cap text-[10px] hover:bg-[#111111] hover:text-white hover:border-solid transition-colors whitespace-nowrap"
                    aria-label={`View all ${activeBrand.models.length} ${activeBrand.name} mobiles`}
                  >
                    +{extraModelCount} MORE
                  </button>
                )}
              </div>

              <a
                href="#budget"
                onClick={(e) => {
                  e.preventDefault();
                  handleNavigateSection('budget');
                }}
                className="hidden sm:inline-flex items-center gap-1.5 font-cap text-[10px] text-[#625E58] hover:text-[#111111] no-underline transition-colors"
              >
                <span>MATCH YOUR BUDGET OR SHOP ALL {totalInventoryCount} MOBILES</span>
                <ArrowDown className="w-3 h-3" />
              </a>
            </div>

            {/* Bottom Right: EXPLORE BRAND + 60px Black Circle Plus CTA */}
            <div
              className={`pointer-events-auto flex items-center gap-3 transition-opacity duration-300 ${
                viewMode === 'grid' ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <span className="hidden md:inline font-cap text-[#111111] whitespace-nowrap">
                ALL {activeBrand.models.length} {activeBrand.name}
              </span>
              <button
                type="button"
                onClick={() => openBrandShowcase(activeBrand.index)}
                aria-label={`Explore all ${activeBrand.models.length} ${activeBrand.name} second-hand mobiles`}
                className="group w-[52px] h-[52px] md:w-[60px] md:h-[60px] rounded-full bg-[#111111] text-white border-0 flex items-center justify-center transition-transform duration-400 hover:scale-[1.08]"
                style={{ transitionTimingFunction: 'var(--spring)' }}
              >
                <Plus className="w-6 h-6 transition-transform duration-400 group-hover:rotate-90" />
              </button>
            </div>
          </div>
        </section>

        {/* Mobile Quick E-Commerce Navigation Strip */}
        <div className="md:hidden px-3 py-2.5 bg-[#EAE5DC]/70 border-t border-black/10 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleNavigateSection('catalog')}
            className="h-9 px-3 rounded-[10px] bg-[#111111] text-white font-cap text-[10px] flex items-center justify-center gap-1.5"
          >
            <span>SHOP ALL {totalInventoryCount} MOBILES</span>
            <ArrowDown className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleNavigateSection('budget')}
            className="h-9 px-3 rounded-[10px] bg-white border border-black/20 text-[#111111] font-cap text-[10px] flex items-center justify-center gap-1.5"
          >
            <span>SET BUDGET (₹)</span>
            <ArrowDown className="w-3 h-3" />
          </button>
        </div>

        {/* SECTION 2: SMART BUDGET TRACKER & WITHIN/ABOVE-BUDGET RECOMMENDER */}
        <BudgetTrackerSection
          brands={brands}
          configsByModel={configsByModel}
          inBagModelIds={inBagModelIds}
          onInspectModel={(brandIndex, modelId) => openBrandShowcase(brandIndex, modelId)}
          onAddToBag={handleAddToBag}
          onOrderSingleNow={handleOrderSingleNow}
        />

        {/* SECTION 3 & 4: FULL CERTIFIED CATALOG (3-PHOTO VERIFICATION) & 42-POINT GUARANTEE */}
        <StorefrontCatalog
          brands={brands}
          catalogUpdatedAt={catalogUpdatedAt}
          configsByModel={configsByModel}
          inBagModelIds={inBagModelIds}
          onInspectModel={(brandIndex, modelId) => openBrandShowcase(brandIndex, modelId)}
          onAddToBag={handleAddToBag}
          onOrderSingleNow={handleOrderSingleNow}
        />
      </main>

      {/* Public Editorial Footer (Discreet Padlock Trigger for Admin Only — Invisible to Casual Shoppers) */}
      <footer className="w-full bg-[#EAE5DC] border-t border-black/10">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-start text-[#111111]">
              <span className="font-display-light text-[22px] leading-none">REDIAL</span>
              <span className="text-[10px] ml-[2px] leading-none">®</span>
            </div>
            <p className="font-cap text-[10px] text-[#625E58] m-0 mt-1.5">
              CERTIFIED SECOND-HAND MOBILE ARCHIVE · {totalInventoryCount} VERIFIED DEVICES · 12-MONTH WARRANTY
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-cap text-[11px]">
            {(['brands', 'budget', 'catalog', 'guarantee'] as const).map((sec) => (
              <a
                key={sec}
                href={`#${sec}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavigateSection(sec);
                }}
                className="text-[#625E58] hover:text-[#111111] no-underline transition-colors"
              >
                {sec.toUpperCase()}
              </a>
            ))}

            {/* Discreet icon-only owner lock (also accessible via Ctrl+Shift+A or ?admin=1) */}
            <button
              type="button"
              onClick={() => setAdminPortalOpen(true)}
              aria-label="Private admin sign in"
              title="Store owner sign in"
              className="w-7 h-7 rounded-full bg-transparent border border-transparent text-[#625E58]/40 hover:text-[#111111] hover:border-black/20 flex items-center justify-center transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </footer>

      {/* Custom Fine-Pointer Follow Cursor (Active only on Hero Stage) */}
      <FollowCursor
        mode={cursorMode}
        targetPos={cursorPos}
        hidden={focusOpen || drawerOpen || orderModalOpen || adminPortalOpen || checkInOpen}
      />

      {/* Brand Focus View + 3-Photo Verification + Thermal Receipt */}
      {focusOpen && (
        <BrandFocusView
          brand={activeBrand}
          selectedModelId={selectedModelId}
          configsByModel={configsByModel}
          inBagModelIds={inBagModelIds}
          onSelectModel={setSelectedModelId}
          onChangeConfig={(modelId, cfg) =>
            setConfigsByModel((prev) => ({ ...prev, [modelId]: cfg }))
          }
          onAddToBag={handleAddToBag}
          onOrderSingleNow={handleOrderSingleNow}
          onAddBrandLineupToBag={handleAddBrandLineupToBag}
          onCopyPurchaseLink={handleCopyLink}
          onClose={() => setFocusOpen(false)}
          onMouseEnterReceipt={() => {
            isReceiptHoveredRef.current = true;
          }}
          onMouseLeaveReceipt={() => {
            isReceiptHoveredRef.current = false;
          }}
        />
      )}

      {/* Left Sliding Brands Drawer */}
      <BrandsDrawer
        open={drawerOpen}
        brands={brands}
        activeBrandIndex={activeBrandIndex}
        onSelectBrand={(idx) => {
          setDrawerOpen(false);
          if (viewMode === 'grid') {
            rotateToBrandIndex(idx, true);
            setSelectedModelId(brands[idx].models[0].id);
            setFocusOpen(true);
          } else {
            rotateToBrandIndex(idx, false);
          }
        }}
        onClose={() => {
          setDrawerOpen(false);
          looksBtnRef.current?.focus();
        }}
      />

      {/* Express Order Now & Shopping Bag Checkout Modal */}
      <OrderModal
        open={orderModalOpen}
        items={orderModalMode === 'express' ? expressItems : cartItems}
        mode={orderModalMode}
        visitorProfile={visitorProfile}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onOrderComplete={handleOrderComplete}
        onCopyLink={handleCopyLink}
        onClose={() => setOrderModalOpen(false)}
      />

      {/* Customer Name & Mobile Number Check-In Modal (First Visit & Interaction Capture) */}
      <VisitorCheckInModal
        open={checkInOpen && !adminPortalOpen}
        source={checkInSource}
        promptActionLabel={checkInPromptAction}
        onComplete={handleVisitorCheckInComplete}
        onDismiss={() => {
          pendingVisitorActionRef.current = null;
          setCheckInOpen(false);
        }}
      />

      {/* Private Password-Protected Admin Portal (Hidden from Public Page) */}
      <AdminPortalModal
        open={adminPortalOpen}
        brands={brands}
        catalogUpdatedAt={catalogUpdatedAt}
        onCatalogSync={syncCatalogFromServer}
        onShowToast={showToast}
        onClose={() => setAdminPortalOpen(false)}
      />

      {/* Floating Bottom-Center Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="anim-toast-in fixed bottom-6 left-1/2 z-[95] bg-[#111111] text-white rounded-full px-5 py-3 font-cap text-[11px] shadow-xl whitespace-nowrap max-w-[92vw] truncate"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
