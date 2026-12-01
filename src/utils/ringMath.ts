export const TOTAL_ITEMS = 9;
export const ANGULAR_STEP = (Math.PI * 2) / TOTAL_ITEMS;

export interface StageMetrics {
  width: number;
  height: number;
  mobile: boolean;
  bottomPad: number;
  topPad: number;
  modelH: number;
  bodyW: number;
  frontScale: number;
  dragPx: number;
}

export interface RingItemLayout {
  x: number;
  y: number;
  scale: number;
  blur: number;
  opacity: number;
  visible: boolean;
  zIndex: number;
  wrappedAngle: number;
  dist: number;
  near: number;
}

export interface GridItemLayout {
  x: number;
  y: number;
  scale: number;
  blur: number;
  opacity: number;
  visible: boolean;
  zIndex: number;
  captionY: number;
  row: number;
  col: number;
}

export interface SpringState {
  pos: number;
  vel: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function modIndex(index: number, count: number = TOTAL_ITEMS): number {
  return ((index % count) + count) % count;
}

/**
 * Wraps an angle in radians into (-PI, PI].
 */
export function wrapAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a <= -Math.PI) a += Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  return a;
}

/**
 * Returns the shortest signed integer step delta from current goal index to target index (0..count-1).
 */
export function shortestDelta(currentGoal: number, targetIndex: number, count: number = TOTAL_ITEMS): number {
  const currentMod = modIndex(Math.round(currentGoal), count);
  let diff = modIndex(targetIndex, count) - currentMod;
  if (diff > count / 2) diff -= count;
  if (diff < -count / 2) diff += count;
  return diff;
}

/**
 * Measures stage dimensions & derived layout constants matching the NOWHERE® ring specification.
 */
export function computeStageMetrics(width: number, height: number, viewportWidth?: number): StageMetrics {
  const vw = viewportWidth ?? width;
  const mobile = vw < 810;
  const bottomPad = mobile ? 108 : 124;
  const topPad = mobile ? 76 : 120;
  const frontScale = mobile ? 1.08 : 1.165;
  const modelH = Math.max(mobile ? 200 : 200, Math.round((height - bottomPad - 16 - topPad) / frontScale));
  const bodyW = modelH * (4 / 7);
  const dragPx = Math.max(mobile ? 90 : 120, width * 0.3);

  return {
    width,
    height,
    mobile,
    bottomPad,
    topPad,
    modelH,
    bodyW,
    frontScale,
    dragPx,
  };
}

/**
 * Computes 3D perspective ring layout for item `index` at continuous ring position `pos`.
 */
export function computeRingItemLayout(
  index: number,
  pos: number,
  metrics: StageMetrics
): RingItemLayout {
  const { width: W, height: H, mobile, bottomPad, topPad, bodyW, frontScale } = metrics;
  const radiusFactor = mobile ? 0.84 : 0.44;
  const perspectiveFactor = mobile ? 1.1 : 0.8;
  const horizon = 0.06;
  const frontStep = 0.03;
  const lift = mobile ? 10 : 40;

  const a = wrapAngle((index - pos) * ANGULAR_STEP);
  const R = W * radiusFactor;
  const P = W * perspectiveFactor;
  const k = P / (P + R * (1 - Math.cos(a)));

  const dist = Math.abs(a) / ANGULAR_STEP;
  const near = clamp(1 - dist, 0, 1);
  const scale = k * (1 + (frontScale - 1) * near);

  const x = W / 2 + R * Math.sin(a) * k;
  const yNear = H - bottomPad - lift;
  const yFar = topPad + (H - topPad) * horizon - lift;
  const y = yFar + (yNear - yFar) * k + (mobile ? 0 : H * frontStep * near);

  const blur = dist <= 1 ? 1.8 * dist : Math.min(1.8 + (dist - 1) * 2, 6.5);
  const halfScaledW = (bodyW * scale) / 2;
  const outsideLeft = x + halfScaledW < -4;
  const outsideRight = x - halfScaledW > W + 4;
  const visible = !(outsideLeft || outsideRight);
  const opacity = visible ? 1 : 0;
  const zIndex = Math.round(scale * 1000);

  return {
    x,
    y,
    scale,
    blur,
    opacity,
    visible,
    zIndex,
    wrappedAngle: a,
    dist,
    near,
  };
}

/**
 * Computes 3x3 grid layout for item `index` (0..8).
 */
export function computeGridItemLayout(index: number, metrics: StageMetrics): GridItemLayout {
  const { width: W, height: H, mobile, modelH } = metrics;
  const rows = 3;
  const cols = 3;
  const top = mobile ? 68 : 66;
  const bottomReserve = mobile ? 96 : 64;
  const rowH = (H - bottomReserve - top) / rows;

  // Keep the 3x3 exhibition centered with refined breathing room from the side pills
  const sideMargin = mobile ? 52 : 120;
  const gridW = mobile ? Math.max(260, W - sideMargin * 2) : Math.min(W - sideMargin * 2, 920);
  const startX = (W - gridW) / 2;
  const colW = gridW / cols;

  const row = Math.floor(index / cols);
  const col = index % cols;

  const targetHeight = Math.min(rowH - 34, colW * (7 / 4) * 0.88);
  const scale = Math.max(0.18, targetHeight / modelH);
  const x = startX + colW * (col + 0.5);
  const y = top + rowH * (row + 1) - 26;

  return {
    x,
    y,
    scale,
    blur: 0,
    opacity: 1,
    visible: true,
    zIndex: 10 + row,
    captionY: y + 10,
    row,
    col,
  };
}

/**
 * Advances a critically damped spring (stiffness 95, damping 2*sqrt(95)) in 3 sub-steps.
 */
export function stepSpring(
  state: SpringState,
  goal: number,
  dtSeconds: number
): { next: SpringState; settled: boolean } {
  const stiffness = 95;
  const damping = 2 * Math.sqrt(stiffness);
  const clampedDt = Math.min(Math.max(dtSeconds, 0), 0.034);
  const subSteps = 3;
  const subDt = clampedDt / subSteps;

  let pos = state.pos;
  let vel = state.vel;

  for (let s = 0; s < subSteps; s++) {
    const force = (goal - pos) * stiffness - vel * damping;
    vel += force * subDt;
    pos += vel * subDt;
  }

  const settled = Math.abs(pos - goal) <= 0.0005 && Math.abs(vel) <= 0.0005;
  if (settled) {
    return { next: { pos: goal, vel: 0 }, settled: true };
  }

  return { next: { pos, vel }, settled: false };
}

/**
 * Computes ripple transition delay (in seconds) radiating outward from the front item.
 */
export function computeMorphDelay(wrappedAngle: number, toGrid: boolean): number {
  const ringTier = Math.round((Math.abs(wrappedAngle) / Math.PI) * 4);
  return ringTier * (toGrid ? 0.32 : 0.24);
}

/**
 * Generates the exact 25x25 seeded decorative verification QR SVG path (seed = 7, threshold > 0.52).
 */
export function generateCodeMarkPath(seedStart: number = 7): string {
  const size = 25;
  const parts: string[] = [];

  const isFinderCell = (r: number, c: number): boolean => {
    const inTL = r < 7 && c < 7;
    const inTR = r < 7 && c >= size - 7;
    const inBL = r >= size - 7 && c < 7;
    return inTL || inTR || inBL;
  };

  const isFinderFilled = (lr: number, lc: number): boolean => {
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  let seed = seedStart;
  const nextRand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let filled = false;
      if (isFinderCell(r, c)) {
        const lr = r >= size - 7 ? r - (size - 7) : r;
        const lc = c >= size - 7 ? c - (size - 7) : c;
        filled = isFinderFilled(lr, lc);
      } else {
        // Separator whitespace around finder patterns
        const inSeparator =
          (r === 7 && (c <= 7 || c >= size - 8)) ||
          (c === 7 && (r <= 7 || r >= size - 8)) ||
          (r === size - 8 && c <= 7) ||
          (c === size - 8 && r <= 7);
        if (!inSeparator) {
          filled = nextRand() > 0.52;
        }
      }

      if (filled) {
        parts.push(`M${c} ${r}h1v1h-1z`);
      }
    }
  }

  return parts.join('');
}
