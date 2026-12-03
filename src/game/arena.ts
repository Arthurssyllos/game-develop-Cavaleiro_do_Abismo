import {
  ChapterThemeId,
  GAME_HEIGHT,
  GAME_WIDTH,
  Hazard,
  Platform,
  Rect,
  SCENE_PIXEL_SCALE,
} from './types';

export const ARENA_PLATFORMS: Platform[] = [
  // Floor left
  { x: 16, y: 238, w: 120, h: 32, kind: 'solid' },
  // Floor center
  { x: 176, y: 238, w: 128, h: 32, kind: 'solid' },
  // Floor right
  { x: 344, y: 238, w: 120, h: 32, kind: 'solid' },
  // Sunken solid stone beds beneath spike pits (prevents anything falling out of world)
  { x: 136, y: 252, w: 40, h: 18, kind: 'solid' },
  { x: 304, y: 252, w: 40, h: 18, kind: 'solid' },
  // Left wall
  { x: 0, y: 0, w: 16, h: GAME_HEIGHT, kind: 'solid' },
  // Right wall
  { x: GAME_WIDTH - 16, y: 0, w: 16, h: GAME_HEIGHT, kind: 'solid' },
  // Ceiling
  { x: 0, y: 0, w: GAME_WIDTH, h: 16, kind: 'solid' },
  // Elevated Platforms (one-way)
  { x: 48, y: 176, w: 88, h: 10, kind: 'oneway' },
  { x: 344, y: 176, w: 88, h: 10, kind: 'oneway' },
  { x: 184, y: 128, w: 112, h: 10, kind: 'oneway' },
];

export const ARENA_HAZARDS: Hazard[] = [
  // Two spike pits in the floor gaps (can jump over or pogo off them!)
  { x: 136, y: 238, w: 40, h: 32, kind: 'spikes' },
  { x: 304, y: 238, w: 40, h: 32, kind: 'spikes' },
];

export interface StageLanternPlacement {
  x: number;
  y: number;
  footY: number;
}

export const LANTERN_POSITIONS = [
  { x: 92, y: 148 },
  { x: 240, y: 98 },
  { x: 388, y: 148 },
];

export function getStageLanternPositions(
  platforms: Platform[],
  hazards: Hazard[],
  blockedRects: Rect[] = []
): StageLanternPlacement[] {
  if (platforms === ARENA_PLATFORMS) {
    return [
      { x: 92, y: 148, footY: 176 },
      { x: 240, y: 98, footY: 128 },
      { x: 388, y: 148, footY: 176 },
    ];
  }

  const torchHeight = 28;
  const candidates: Array<StageLanternPlacement & { score: number; zone: 0 | 1 | 2 }> = [];

  for (const plat of platforms) {
    const isOneway = plat.kind === 'oneway' && plat.w >= 46 && plat.y >= 64 && plat.y <= 216;
    const isFloor = plat.kind === 'solid' && plat.y >= 220 && plat.y <= 246 && plat.w >= 52;
    const isUpperSolid = plat.kind === 'solid' && plat.y >= 68 && plat.y < 220 && plat.w >= 52;
    if (!isOneway && !isFloor && !isUpperSolid) continue;

    const minX = Math.max(28, Math.ceil(plat.x + 12));
    const maxX = Math.min(GAME_WIDTH - 28, Math.floor(plat.x + plat.w - 12));
    if (maxX < minX) continue;

    for (let tx = minX; tx <= maxX; tx += 4) {
      // Avoid hazard pits or spike beds near this surface
      let nearHazard = false;
      for (const h of hazards) {
        if (Math.abs(h.y - plat.y) <= 18 && tx >= h.x - 14 && tx <= h.x + h.w + 14) {
          nearHazard = true;
          break;
        }
      }
      if (nearHazard) continue;

      // Ensure clear vertical headroom above platform
      let blockedAbove = false;
      for (const other of platforms) {
        if (other === plat) continue;
        if (tx + 9 > other.x && tx - 9 < other.x + other.w) {
          const overlapTop = plat.y - 38;
          const overlapBot = plat.y - 2;
          if (other.y < overlapBot && other.y + other.h > overlapTop) {
            blockedAbove = true;
            break;
          }
        }
      }
      if (blockedAbove) continue;

      // Avoid overlapping puzzles, portals, gates, or player spawn
      let minRectDist = 120;
      let overlapsFeature = false;
      for (const r of blockedRects) {
        if (r.y + r.h >= plat.y - 40 && r.y <= plat.y + 12) {
          const rCenter = r.x + r.w / 2;
          const dist = Math.abs(tx - rCenter);
          const minAllowed = r.w / 2 + 18;
          if (dist < minAllowed) {
            overlapsFeature = true;
            break;
          }
          minRectDist = Math.min(minRectDist, dist - r.w / 2);
        }
      }
      if (overlapsFeature) continue;

      const edgeMargin = Math.min(tx - plat.x, plat.x + plat.w - tx);
      const zone: 0 | 1 | 2 = tx < 172 ? 0 : tx <= 308 ? 1 : 2;
      const zoneCenter = zone === 0 ? 92 : zone === 1 ? 240 : 388;
      const centerBias = Math.max(0, 24 - Math.abs(tx - zoneCenter) * 0.3);
      const elevationBonus = isOneway ? 36 : isUpperSolid ? 22 : 0;
      const score =
        elevationBonus +
        Math.min(20, edgeMargin) * 0.8 +
        Math.min(28, minRectDist) * 0.6 +
        centerBias;

      candidates.push({
        x: Math.round(tx),
        y: Math.round(plat.y - torchHeight),
        footY: Math.round(plat.y),
        score,
        zone,
      });
    }
  }

  const chosen: StageLanternPlacement[] = [];
  for (const zone of [0, 1, 2] as const) {
    const zoneMatches = candidates
      .filter((c) => c.zone === zone)
      .sort((a, b) => b.score - a.score);
    for (const c of zoneMatches) {
      if (chosen.every((picked) => Math.abs(picked.x - c.x) >= 64)) {
        chosen.push({ x: c.x, y: c.y, footY: c.footY });
        break;
      }
    }
  }

  return chosen.sort((a, b) => a.x - b.x);
}

export interface ThemeAtmosphere {
  shaftRgb: string;
  shaftSecondaryRgb: string;
  lanternHaloRgb: string;
  lanternCore: string;
  lanternGlow: string;
  mistRgb: string;
}

const THEME_ATMOSPHERES: Record<ChapterThemeId, ThemeAtmosphere> = {
  abyss: {
    shaftRgb: '198, 232, 255',
    shaftSecondaryRgb: '122, 168, 224',
    lanternHaloRgb: '56, 189, 248',
    lanternGlow: '#38bdf8',
    lanternCore: '#f0faff',
    mistRgb: '142, 174, 214',
  },
  fungal: {
    shaftRgb: '253, 198, 132',
    shaftSecondaryRgb: '94, 200, 175',
    lanternHaloRgb: '255, 168, 52',
    lanternGlow: '#ff9f1c',
    lanternCore: '#fff7d6',
    mistRgb: '82, 148, 140',
  },
  sanctuary: {
    shaftRgb: '244, 152, 204',
    shaftSecondaryRgb: '150, 118, 224',
    lanternHaloRgb: '251, 191, 36',
    lanternGlow: '#fbbf24',
    lanternCore: '#fef9c3',
    mistRgb: '132, 102, 168',
  },
  surface: {
    shaftRgb: '254, 240, 160',
    shaftSecondaryRgb: '186, 210, 252',
    lanternHaloRgb: '253, 224, 71',
    lanternGlow: '#fde047',
    lanternCore: '#ffffff',
    mistRgb: '152, 166, 204',
  },
};

export function getThemeAtmosphere(theme: ChapterThemeId = 'abyss'): ThemeAtmosphere {
  return THEME_ATMOSPHERES[theme] ?? THEME_ATMOSPHERES.abyss;
}

export const PARALLAX_BLEED_X = 24;
export const PARALLAX_BLEED_Y = 12;

export interface ParallaxBackdropLayers {
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
}

export interface TitleMenuLayers {
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  foreground: HTMLCanvasElement;
}

const cachedParallaxBackdropByTheme = new Map<ChapterThemeId, ParallaxBackdropLayers>();
const cachedBackdropByTheme = new Map<ChapterThemeId, HTMLCanvasElement>();
let cachedBg: HTMLCanvasElement | null = null;
let cachedFg: HTMLCanvasElement | null = null;
let cachedTitleBg: HTMLCanvasElement | null = null;
let cachedTitleLayers: TitleMenuLayers | null = null;

interface ThemeStonePalette {
  ink: string;
  solidBg: string;
  slabBase: string;
  slabAlt: string;
  slabHi: string;
  slabShadow: string;
  onewayBase: string;
  onewayHi: string;
  onewayShadow: string;
  pitBg: string;
  mossDark: string;
  mossMid: string;
  mossLight: string;
  vineColor: string;
}

const THEME_STONES: Record<ChapterThemeId, ThemeStonePalette> = {
  abyss: {
    ink: '#060910',
    solidBg: '#101624',
    slabBase: '#1e273c',
    slabAlt: '#171f31',
    slabHi: '#4a5d82',
    slabShadow: '#0e131f',
    onewayBase: '#242f47',
    onewayHi: '#5a6f99',
    onewayShadow: '#101522',
    pitBg: '#070a12',
    mossDark: '#1b3127',
    mossMid: '#2c4e3e',
    mossLight: '#47725c',
    vineColor: '#233d32',
  },
  fungal: {
    ink: '#060e11',
    solidBg: '#112228',
    slabBase: '#1b353e',
    slabAlt: '#162b33',
    slabHi: '#477b82',
    slabShadow: '#0d1b20',
    onewayBase: '#21404a',
    onewayHi: '#5a9496',
    onewayShadow: '#0e1d22',
    pitBg: '#071216',
    mossDark: '#263f2a',
    mossMid: '#3f6942',
    mossLight: '#6ca166',
    vineColor: '#2d5239',
  },
  sanctuary: {
    ink: '#090612',
    solidBg: '#19142c',
    slabBase: '#2a2247',
    slabAlt: '#221b3b',
    slabHi: '#64528f',
    slabShadow: '#140f24',
    onewayBase: '#332854',
    onewayHi: '#7b63ab',
    onewayShadow: '#171129',
    pitBg: '#0c0817',
    mossDark: '#2c1f35',
    mossMid: '#47304d',
    mossLight: '#6d4b6e',
    vineColor: '#3b2542',
  },
  surface: {
    ink: '#0d121d',
    solidBg: '#232c3f',
    slabBase: '#333f57',
    slabAlt: '#2b354a',
    slabHi: '#7c8fae',
    slabShadow: '#19202e',
    onewayBase: '#3d4b66',
    onewayHi: '#9cb0cc',
    onewayShadow: '#1d2534',
    pitBg: '#111724',
    mossDark: '#233b2e',
    mossMid: '#39614a',
    mossLight: '#629472',
    vineColor: '#2f523e',
  },
};

function seededRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// ---------------------------------------------------------------------------
// High-Resolution Pixel Art Rasterizer (SCENE_PIXEL_SCALE = 2 -> 960x540 grid)
// Guarantees razor-sharp integer pixel edges, ordered Bayer dithering, and zero blur.
// ---------------------------------------------------------------------------

const S = SCENE_PIXEL_SCALE;

const IS_LITTLE_ENDIAN = (() => {
  const buf = new ArrayBuffer(4);
  new Uint32Array(buf)[0] = 0x0a0b0c0d;
  return new Uint8Array(buf)[0] === 0x0d;
})();

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

const colorCache = new Map<string, [number, number, number]>();

function parseHexRgb(hex: string): [number, number, number] {
  const cached = colorCache.get(hex);
  if (cached) return cached;
  let clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  const num = parseInt(clean, 16);
  const rgb: [number, number, number] = [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  colorCache.set(hex, rgb);
  return rgb;
}

function packRgba(r: number, g: number, b: number, a = 255): number {
  return IS_LITTLE_ENDIAN
    ? ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)
    : ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255);
}

function packHex(hex: string, alpha = 255): number {
  const [r, g, b] = parseHexRgb(hex);
  return packRgba(r, g, b, alpha);
}

function lerpHex(c1: string, c2: string, t: number): string {
  const [r1, g1, b1] = parseHexRgb(c1);
  const [r2, g2, b2] = parseHexRgb(c2);
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(r1 + (r2 - r1) * k);
  const g = Math.round(g1 + (g2 - g1) * k);
  const b = Math.round(b1 + (b2 - b1) * k);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

class PixelArtSurface {
  public readonly canvas: HTMLCanvasElement;
  public readonly width: number;
  public readonly height: number;
  public readonly originX: number;
  public readonly originY: number;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly buf: Uint32Array;
  private clipRect: { x0: number; y0: number; x1: number; y1: number } | null = null;

  constructor(pixelW: number, pixelH: number, originPxX = 0, originPxY = 0) {
    this.width = pixelW;
    this.height = pixelH;
    this.originX = originPxX;
    this.originY = originPxY;
    this.canvas = document.createElement('canvas');
    this.canvas.width = pixelW;
    this.canvas.height = pixelH;
    this.ctx = this.canvas.getContext('2d')!;
    this.img = this.ctx.createImageData(pixelW, pixelH);
    this.buf = new Uint32Array(this.img.data.buffer);
  }

  public setClip(x: number, y: number, w: number, h: number) {
    this.clipRect = {
      x0: Math.max(0, Math.round(x) + this.originX),
      y0: Math.max(0, Math.round(y) + this.originY),
      x1: Math.min(this.width, Math.round(x + w) + this.originX),
      y1: Math.min(this.height, Math.round(y + h) + this.originY),
    };
  }

  public clearClip() {
    this.clipRect = null;
  }

  public pxRaw(ix: number, iy: number, packed: number, alpha = 255) {
    if (this.clipRect) {
      if (
        ix < this.clipRect.x0 ||
        ix >= this.clipRect.x1 ||
        iy < this.clipRect.y0 ||
        iy >= this.clipRect.y1
      ) {
        return;
      }
    } else if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return;
    }

    const idx = iy * this.width + ix;
    if (alpha >= 255) {
      this.buf[idx] = packed;
      return;
    }
    if (alpha <= 0) return;

    const dst = this.buf[idx];
    const da = IS_LITTLE_ENDIAN ? (dst >>> 24) & 255 : dst & 255;
    if (da === 0) {
      this.buf[idx] = packed;
      return;
    }

    const sa = alpha / 255;
    const inv = 1 - sa;
    let sr: number, sg: number, sb: number;
    let dr: number, dg: number, db: number;
    if (IS_LITTLE_ENDIAN) {
      sr = packed & 255;
      sg = (packed >>> 8) & 255;
      sb = (packed >>> 16) & 255;
      dr = dst & 255;
      dg = (dst >>> 8) & 255;
      db = (dst >>> 16) & 255;
    } else {
      sr = (packed >>> 24) & 255;
      sg = (packed >>> 16) & 255;
      sb = (packed >>> 8) & 255;
      dr = (dst >>> 24) & 255;
      dg = (dst >>> 16) & 255;
      db = (dst >>> 8) & 255;
    }
    const outA = Math.min(255, Math.round(alpha + da * inv));
    const or = Math.round(sr * sa + dr * inv);
    const og = Math.round(sg * sa + dg * inv);
    const ob = Math.round(sb * sa + db * inv);
    this.buf[idx] = packRgba(or, og, ob, outA);
  }

  public px(x: number, y: number, hex: string, alpha = 255) {
    this.pxRaw(Math.round(x) + this.originX, Math.round(y) + this.originY, packHex(hex, alpha), alpha);
  }

  public rect(x: number, y: number, w: number, h: number, hex: string, alpha = 255) {
    const x0 = Math.round(x) + this.originX;
    const y0 = Math.round(y) + this.originY;
    const x1 = Math.round(x + w) + this.originX;
    const y1 = Math.round(y + h) + this.originY;
    const packed = packHex(hex, alpha);
    for (let iy = y0; iy < y1; iy++) {
      for (let ix = x0; ix < x1; ix++) {
        this.pxRaw(ix, iy, packed, alpha);
      }
    }
  }

  public ditherRect(
    x: number,
    y: number,
    w: number,
    h: number,
    hexA: string,
    hexB: string,
    ratioB: number,
    alpha = 255
  ) {
    const x0 = Math.round(x) + this.originX;
    const y0 = Math.round(y) + this.originY;
    const x1 = Math.round(x + w) + this.originX;
    const y1 = Math.round(y + h) + this.originY;
    const pA = packHex(hexA, alpha);
    const pB = packHex(hexB, alpha);
    const threshold = Math.round(Math.max(0, Math.min(1, ratioB)) * 16);
    for (let iy = y0; iy < y1; iy++) {
      for (let ix = x0; ix < x1; ix++) {
        const bVal = BAYER_4X4[((iy & 3) << 2) | (ix & 3)];
        this.pxRaw(ix, iy, bVal < threshold ? pB : pA, alpha);
      }
    }
  }

  public ditherGradV(
    x: number,
    y: number,
    w: number,
    h: number,
    stops: Array<{ t: number; hex: string; alpha?: number }>
  ) {
    const x0 = Math.round(x) + this.originX;
    const y0 = Math.round(y) + this.originY;
    const x1 = Math.round(x + w) + this.originX;
    const y1 = Math.round(y + h) + this.originY;
    const totalH = Math.max(1, y1 - y0 - 1);

    for (let iy = y0; iy < y1; iy++) {
      const t = (iy - y0) / totalH;
      let s0 = stops[0];
      let s1 = stops[stops.length - 1];
      for (let k = 0; k < stops.length - 1; k++) {
        if (t >= stops[k].t && t <= stops[k + 1].t) {
          s0 = stops[k];
          s1 = stops[k + 1];
          break;
        }
      }
      const span = Math.max(0.0001, s1.t - s0.t);
      const localT = Math.max(0, Math.min(1, (t - s0.t) / span));
      const a0 = s0.alpha ?? 255;
      const a1 = s1.alpha ?? 255;
      const p0 = packHex(s0.hex, a0);
      const p1 = packHex(s1.hex, a1);
      const thresh = Math.round(localT * 16);
      for (let ix = x0; ix < x1; ix++) {
        const bVal = BAYER_4X4[((iy & 3) << 2) | (ix & 3)];
        const useSecond = bVal < thresh;
        this.pxRaw(ix, iy, useSecond ? p1 : p0, useSecond ? a1 : a0);
      }
    }
  }

  public line(x0: number, y0: number, x1: number, y1: number, hex: string, thickness = 1, alpha = 255) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    const packed = packHex(hex, alpha);
    const r = Math.max(0, Math.floor((thickness - 1) / 2));

    while (true) {
      if (thickness <= 1) {
        this.pxRaw(ix0 + this.originX, iy0 + this.originY, packed, alpha);
      } else {
        for (let oy = -r; oy <= r + (thickness % 2 === 0 ? 1 : 0); oy++) {
          for (let ox = -r; ox <= r + (thickness % 2 === 0 ? 1 : 0); ox++) {
            if (ox * ox + oy * oy <= (thickness * 0.55) * (thickness * 0.55) + 0.35) {
              this.pxRaw(ix0 + ox + this.originX, iy0 + oy + this.originY, packed, alpha);
            }
          }
        }
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err * 2;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  public quadCurve(
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    hex: string,
    thickness = 1,
    alpha = 255
  ) {
    const dist = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
    const steps = Math.max(12, Math.ceil(dist * 1.4));
    let pxPrev = Math.round(x0);
    let pyPrev = Math.round(y0);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const nx = Math.round(inv * inv * x0 + 2 * inv * t * cx + t * t * x1);
      const ny = Math.round(inv * inv * y0 + 2 * inv * t * cy + t * t * y1);
      if (nx !== pxPrev || ny !== pyPrev || i === steps) {
        this.line(pxPrev, pyPrev, nx, ny, hex, thickness, alpha);
        pxPrev = nx;
        pyPrev = ny;
      }
    }
  }

  public fillPoly(pts: Array<[number, number]>, hex: string, alpha = 255) {
    if (pts.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    const snapped = pts.map(([px, py]) => {
      const ry = Math.round(py);
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
      return [Math.round(px), ry] as [number, number];
    });
    const packed = packHex(hex, alpha);
    const n = snapped.length;

    for (let y = minY; y <= maxY; y++) {
      const nodes: number[] = [];
      let j = n - 1;
      for (let i = 0; i < n; i++) {
        const [xi, yi] = snapped[i];
        const [xj, yj] = snapped[j];
        if ((yi < y && yj >= y) || (yj < y && yi >= y)) {
          nodes.push(Math.round(xi + ((y - yi) / (yj - yi)) * (xj - xi)));
        }
        j = i;
      }
      nodes.sort((a, b) => a - b);
      for (let i = 0; i < nodes.length - 1; i += 2) {
        const xStart = nodes[i] + this.originX;
        const xEnd = nodes[i + 1] + this.originX;
        for (let ix = xStart; ix <= xEnd; ix++) {
          this.pxRaw(ix, y + this.originY, packed, alpha);
        }
      }
    }
  }

  public strokePoly(pts: Array<[number, number]>, hex: string, closed = true, thickness = 1, alpha = 255) {
    if (pts.length < 2) return;
    const count = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      this.line(x0, y0, x1, y1, hex, thickness, alpha);
    }
  }

  public fillEllipse(cx: number, cy: number, rx: number, ry: number, hex: string, alpha = 255, angle = 0) {
    const irx = Math.max(1, Math.round(rx));
    const iry = Math.max(1, Math.round(ry));
    const bound = Math.ceil(Math.max(irx, iry) * 1.45);
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    const cos = angle !== 0 ? Math.cos(-angle) : 1;
    const sin = angle !== 0 ? Math.sin(-angle) : 0;
    const packed = packHex(hex, alpha);
    const invRx2 = 1 / (irx * irx);
    const invRy2 = 1 / (iry * iry);

    for (let dy = -bound; dy <= bound; dy++) {
      for (let dx = -bound; dx <= bound; dx++) {
        const lx = angle !== 0 ? dx * cos - dy * sin : dx;
        const ly = angle !== 0 ? dx * sin + dy * cos : dy;
        if (lx * lx * invRx2 + ly * ly * invRy2 <= 1.0) {
          this.pxRaw(icx + dx + this.originX, icy + dy + this.originY, packed, alpha);
        }
      }
    }
  }

  public commit(): HTMLCanvasElement {
    this.ctx.putImageData(this.img, 0, 0);
    return this.canvas;
  }
}

function createParallaxLayerSurface(): PixelArtSurface {
  return new PixelArtSurface(
    (GAME_WIDTH + PARALLAX_BLEED_X * 2) * S,
    (GAME_HEIGHT + PARALLAX_BLEED_Y * 2) * S,
    PARALLAX_BLEED_X * S,
    PARALLAX_BLEED_Y * S
  );
}

// ---------------------------------------------------------------------------
// Pixel-Art Architectural Primitives (all coordinates in logical 480x270 space,
// converted cleanly to 960x540 high-resolution pixel coordinates via * S)
// ---------------------------------------------------------------------------

function drawPixelStoneSlab(
  surf: PixelArtSurface,
  lx: number,
  ly: number,
  lw: number,
  lh: number,
  fill: string,
  hi: string,
  shadow: string,
  ink: string,
  seed: number,
  topCap = false
) {
  const x = Math.round(lx * S);
  const y = Math.round(ly * S);
  const w = Math.max(4, Math.round(lw * S));
  const h = Math.max(4, Math.round(lh * S));

  const cTL = Math.min(3, Math.floor(w * 0.12), Math.floor(h * 0.22));
  const cTR = Math.min(3, Math.floor(w * 0.12), Math.floor(h * 0.22));
  const cBR = Math.min(2, Math.floor(w * 0.1), Math.floor(h * 0.18));
  const cBL = Math.min(2, Math.floor(w * 0.1), Math.floor(h * 0.18));

  const x0 = x;
  const y0 = y;
  const x1 = x + w - 1;
  const y1 = y + h - 1;

  const poly: Array<[number, number]> = [
    [x0 + cTL, y0],
    [x1 - cTR, y0],
    [x1, y0 + cTR],
    [x1, y1 - cBR],
    [x1 - cBR, y1],
    [x0 + cBL, y1],
    [x0, y1 - cBL],
    [x0, y0 + cTL],
  ];

  // Fill stone body
  surf.fillPoly(poly, fill);

  // Clip interior to render crisp beveled shading, dithered rock face & pixel cracks
  surf.setClip(x0 + 1, y0 + 1, Math.max(1, w - 2), Math.max(1, h - 2));

  // Subtle lower-half vertical shading via ordered pixel dithering
  if (h >= 8) {
    surf.ditherRect(x0 + 1, y0 + Math.floor(h * 0.56), w - 2, Math.ceil(h * 0.44), fill, shadow, 0.45);
  }

  // Top-lit crisp stepped bevel rim
  const topHiThickness = topCap ? 3 : 2;
  surf.rect(x0 + 1, y0 + 1, w - 2, topHiThickness, hi);
  if (topCap && w >= 12) {
    const brightRim = lerpHex(hi, '#ffffff', 0.22);
    surf.rect(x0 + 3, y0 + 1, w - 6, 1, brightRim);
  }

  // Left highlight edge + dark bottom/right chisel shadow
  surf.rect(x0 + 1, y0 + 1, 2, h - 2, hi, 145);
  surf.rect(x0 + 1, y1 - 2, w - 2, 2, shadow);
  surf.rect(x1 - 2, y0 + 2, 2, h - 3, shadow);

  // Subtle granite pixel speckles (1x1 and 2x1 crisp pixel texture)
  const speckCount = Math.min(14, Math.floor((w * h) / 72));
  for (let i = 0; i < speckCount; i++) {
    const sx = x0 + 3 + Math.floor(seededRand(seed + 30 + i * 3) * Math.max(1, w - 7));
    const sy = y0 + 4 + Math.floor(seededRand(seed + 31 + i * 3) * Math.max(1, h - 8));
    const isHi = i % 3 === 0;
    surf.px(sx, sy, isHi ? hi : shadow, isHi ? 120 : 185);
    if (seededRand(seed + 45 + i) > 0.62) {
      surf.px(sx + 1, sy, isHi ? hi : shadow, isHi ? 90 : 140);
    }
  }

  // Optional top chip notch on flagstone caps
  if (topCap && w >= 24 && seededRand(seed + 19) > 0.45) {
    const notchX = x0 + 6 + Math.floor(seededRand(seed + 20) * (w - 14));
    surf.rect(notchX, y0 + 1, 3, 2, ink);
    surf.px(notchX - 1, y0 + 2, hi);
  }

  // Crisp 1px pixel weather fissure cracks
  if (w >= 22 && h >= 12 && seededRand(seed) > 0.36) {
    const cx = x0 + 6 + Math.floor(seededRand(seed + 1) * Math.max(2, w - 12));
    const fromTop = seededRand(seed + 2) > 0.45;
    if (fromTop) {
      const midX = cx + (seededRand(seed + 3) > 0.5 ? 2 : -2);
      const midY = y0 + Math.floor(h * 0.42);
      const endX = midX + (seededRand(seed + 4) > 0.5 ? 2 : -2);
      const endY = y0 + Math.floor(h * 0.72);
      surf.line(cx, y0 + 1, midX, midY, ink, 1, 210);
      surf.line(midX, midY, endX, endY, ink, 1, 180);
      surf.px(cx + 1, y0 + 3, hi, 110);
    } else {
      const endX = cx + (seededRand(seed + 3) > 0.5 ? 2 : -2);
      surf.line(cx, y1 - 1, endX, y0 + Math.floor(h * 0.5), ink, 1, 200);
    }
  }

  surf.clearClip();

  // Crisp 1px dark pixel ink border around the beveled stone block
  surf.strokePoly(poly, ink, true, 1);
}

function drawPixelMossCluster(
  surf: PixelArtSurface,
  lx: number,
  ly: number,
  lw: number,
  lh: number,
  st: ThemeStonePalette,
  seed: number,
  flipped = false
) {
  const cx = lx * S;
  const cy = ly * S;
  const w = lw * S;
  const h = lh * S;
  const dir = flipped ? -1 : 1;
  const leafCount = Math.max(7, Math.floor(lw / 2.8));

  const puffs: Array<{ x: number; y: number; rx: number; ry: number; i: number }> = [];
  for (let i = 0; i < leafCount; i++) {
    const t = i / Math.max(1, leafCount - 1);
    const px = cx - w * 0.46 + t * w * 0.92 + (seededRand(seed + i * 3) - 0.5) * 4;
    const arch = Math.sin(t * Math.PI);
    const py = cy - dir * (arch * h * (0.35 + seededRand(seed + i * 5) * 0.6) + 1);
    const r = 3.2 + arch * 3.4 + seededRand(seed + i * 7) * 2.2;
    puffs.push({ x: px, y: py, rx: r, ry: r * 0.75, i });
  }

  // 1px dark silhouette bed
  for (const p of puffs) {
    surf.fillEllipse(p.x, p.y, p.rx + 1.5, p.ry + 1.4, st.ink);
  }
  // Deep shadow moss
  for (const p of puffs) {
    surf.fillEllipse(p.x, p.y + dir * 0.8, p.rx, p.ry, st.mossDark);
  }
  // Mid foliage clusters
  for (const p of puffs) {
    surf.fillEllipse(p.x - 0.5, p.y - dir * 0.6, p.rx * 0.74, p.ry * 0.68, st.mossMid);
  }
  // Crisp sunlit leaf pixel highlights
  for (const p of puffs) {
    if (seededRand(seed + p.i * 11) > 0.28) {
      surf.fillEllipse(p.x - p.rx * 0.18, p.y - dir * p.ry * 0.26, Math.max(1.5, p.rx * 0.42), Math.max(1.2, p.ry * 0.34), st.mossLight);
    }
  }
}

function drawPixelHangingVine(
  surf: PixelArtSurface,
  lx: number,
  ly: number,
  llen: number,
  lsway: number,
  st: ThemeStonePalette,
  seed: number
) {
  const x = lx * S;
  const y = ly * S;
  const len = llen * S;
  const sway = lsway * S;

  // Dark 3px-wide vine border then inner vine stem
  surf.quadCurve(x, y, x + sway, y + len * 0.52, x + sway * 0.7, y + len, st.ink, 3);
  surf.quadCurve(x, y, x + sway, y + len * 0.52, x + sway * 0.7, y + len, st.vineColor, 1);

  const leafCount = Math.max(4, Math.floor(llen / 6.5));
  for (let i = 1; i <= leafCount; i++) {
    const t = i / (leafCount + 0.35);
    const inv = 1 - t;
    const vx = inv * inv * x + 2 * inv * t * (x + sway) + t * t * (x + sway * 0.7);
    const vy = y + len * t;
    const side = i % 2 === 0 ? 1 : -1;
    const sc = 1 - t * 0.32;
    const rx = Math.max(2, 4.2 * sc);
    const ry = Math.max(1.4, 2.3 * sc);

    surf.fillEllipse(vx + side * rx * 0.9, vy, rx + 1.1, ry + 1.0, st.ink, 255, side * 0.55);
    surf.fillEllipse(
      vx + side * rx * 0.82,
      vy,
      rx,
      ry,
      seededRand(seed + i) > 0.42 ? st.mossMid : st.mossDark,
      255,
      side * 0.55
    );
    if (seededRand(seed + i * 3) > 0.46) {
      surf.px(Math.round(vx + side * rx * 0.65), Math.round(vy - 1), st.mossLight);
    }
  }
}

function drawPixelPillar(
  surf: PixelArtSurface,
  lx: number,
  ly: number,
  lw: number,
  lh: number,
  base: string,
  hi: string,
  shadow: string,
  ink: string
) {
  const x = Math.round(lx * S);
  const y = Math.round(ly * S);
  const w = Math.max(8, Math.round(lw * S));
  const h = Math.max(8, Math.round(lh * S));
  const rimBright = lerpHex(hi, '#ffffff', 0.16);
  const midDark = lerpHex(base, shadow, 0.52);

  let cy = y;
  let drumIdx = 0;
  while (cy < y + h) {
    const drumH = Math.min(y + h - cy, (22 + (drumIdx % 3) * 6) * S);

    // 5-band cylindrical pixel shading across the stone drum
    for (let ix = 0; ix < w; ix++) {
      const u = ix / Math.max(1, w - 1);
      let col = base;
      if (u < 0.08) col = rimBright;
      else if (u < 0.22) col = hi;
      else if (u < 0.55) col = base;
      else if (u < 0.82) col = midDark;
      else col = shadow;
      surf.rect(x + ix, cy, 1, drumH, col);
    }

    // Dithered transition between base & shadow band
    const ditherX = x + Math.floor(w * 0.48);
    const ditherW = Math.max(2, Math.floor(w * 0.14));
    surf.ditherRect(ditherX, cy + 1, ditherW, Math.max(1, drumH - 2), base, midDark, 0.5);

    // Crisp 1px vertical fluting grooves
    if (w >= 16) {
      const f1 = x + Math.round(w * 0.32);
      const f2 = x + Math.round(w * 0.66);
      surf.rect(f1, cy + 3, 1, Math.max(1, drumH - 6), ink, 175);
      surf.rect(f1 + 1, cy + 3, 1, Math.max(1, drumH - 6), hi, 110);
      surf.rect(f2, cy + 3, 1, Math.max(1, drumH - 6), ink, 190);
      surf.rect(f2 + 1, cy + 3, 1, Math.max(1, drumH - 6), hi, 70);
    }

    // Top rim highlight + bottom mortar seam
    surf.rect(x + 1, cy + 1, w - 2, 1, hi, 140);
    surf.rect(x, cy + drumH - 1, w, 1, ink);

    cy += drumH;
    drumIdx++;
  }

  // Crisp 1px outer contour
  surf.rect(x, y, w, 1, ink);
  surf.rect(x, y + h - 1, w, 1, ink);
  surf.rect(x, y, 1, h, ink);
  surf.rect(x + w - 1, y, 1, h, ink);
}

function drawPixelStalactite(
  surf: PixelArtSurface,
  lx: number,
  lTopY: number,
  lw: number,
  lh: number,
  lTipShift: number,
  bodyColor: string,
  hiColor: string,
  shadowColor: string,
  ink: string
) {
  const x = lx * S;
  const topY = lTopY * S;
  const w = lw * S;
  const h = lh * S;
  const tipX = x + lTipShift * S;
  const tipY = topY + h;
  const midL = x - w * 0.25 + lTipShift * S * 0.25;
  const midR = x + w * 0.22 + lTipShift * S * 0.25;
  const midY = topY + h * 0.45;

  const fullPoly: Array<[number, number]> = [
    [x - w * 0.5, topY],
    [x + w * 0.5, topY],
    [midR, midY],
    [tipX, tipY],
    [midL, midY],
  ];
  const leftFacet: Array<[number, number]> = [
    [x - w * 0.44, topY],
    [x - w * 0.06, topY],
    [midL + 1.5, midY],
    [tipX, tipY],
    [midL, midY],
  ];
  const rightFacet: Array<[number, number]> = [
    [x + w * 0.14, topY],
    [x + w * 0.46, topY],
    [midR, midY],
    [tipX, tipY],
  ];

  surf.fillPoly(fullPoly, bodyColor);
  surf.fillPoly(leftFacet, hiColor);
  surf.fillPoly(rightFacet, shadowColor);
  surf.strokePoly(fullPoly, ink, false, 1);
  // Close contour excluding top seam
  surf.line(x - w * 0.5, topY, midL, midY, ink, 1);
  surf.line(midL, midY, tipX, tipY, ink, 1);
  surf.line(tipX, tipY, midR, midY, ink, 1);
  surf.line(midR, midY, x + w * 0.5, topY, ink, 1);
}

function drawPixelChain(surf: PixelArtSurface, lx: number, ly0: number, ly1: number, ink: string) {
  const cx = Math.round(lx * S);
  const yStart = Math.round(ly0 * S);
  const yEnd = Math.round(ly1 * S);
  let linkIdx = 0;

  for (let y = yStart; y < yEnd; y += 8) {
    if (linkIdx % 2 === 0) {
      // Wide front iron chain link (6x9 art-pixels with 2x5 hole)
      surf.rect(cx - 3, y, 6, 9, ink);
      surf.rect(cx - 2, y + 1, 4, 7, '#32405c');
      surf.rect(cx - 2, y + 1, 1, 5, '#60759c');
      surf.rect(cx - 1, y + 2, 2, 5, ink);
    } else {
      // Narrow edge-on connecting link (4x7 art-pixels)
      surf.rect(cx - 2, y - 1, 4, 7, ink);
      surf.rect(cx - 1, y, 2, 5, '#47597d');
      surf.px(cx - 1, y + 1, '#7a92bd');
    }
    linkIdx++;
  }
}

function drawPixelBench(
  surf: PixelArtSurface,
  bx: number,
  by: number,
  st: ThemeStonePalette,
  alpha = 255
) {
  const x = Math.round(bx * S);
  const y = Math.round(by * S);
  // Carved iron legs
  surf.rect(x + 4, y + 12, 6, 20, st.ink, alpha);
  surf.rect(x + 5, y + 13, 4, 18, st.slabShadow, alpha);
  surf.rect(x + 5, y + 13, 1, 17, st.slabHi, alpha);

  surf.rect(x + 54, y + 12, 6, 20, st.ink, alpha);
  surf.rect(x + 55, y + 13, 4, 18, st.slabShadow, alpha);
  surf.rect(x + 55, y + 13, 1, 17, st.slabHi, alpha);

  // Backrest slats & ornamental finial posts
  for (const postX of [x + 10, x + 30, x + 50]) {
    const h = postX === x + 30 ? 20 : 12;
    const py = postX === x + 30 ? y - 4 : y + 2;
    surf.rect(postX, py, 4, h, st.ink, alpha);
    surf.rect(postX + 1, py + 1, 2, h - 2, st.slabAlt, alpha);
    surf.px(postX + 1, py + 1, st.slabHi, alpha);
  }
  surf.rect(x + 6, y, 52, 5, st.ink, alpha);
  surf.rect(x + 7, y + 1, 50, 3, st.slabBase, alpha);
  surf.rect(x + 7, y + 1, 50, 1, st.slabHi, alpha);

  // Bench stone seat with crisp bevel & armrests
  surf.rect(x, y + 11, 64, 7, st.ink, alpha);
  surf.rect(x + 1, y + 12, 62, 5, st.slabBase, alpha);
  surf.rect(x + 1, y + 12, 62, 2, st.slabHi, alpha);
  surf.rect(x + 1, y + 16, 62, 1, st.slabShadow, alpha);
  // Slats mortar lines
  surf.px(x + 21, y + 12, st.ink, alpha);
  surf.px(x + 21, y + 13, st.ink, alpha);
  surf.px(x + 43, y + 12, st.ink, alpha);
  surf.px(x + 43, y + 13, st.ink, alpha);
}

function drawPixelSpikes(surf: PixelArtSurface, h: Hazard, st: ThemeStonePalette) {
  const bedY = 252;
  surf.rect(h.x * S, 238 * S, h.w * S, (bedY - 238) * S, st.pitBg);

  for (let tx = h.x; tx < h.x + h.w; tx += 20) {
    const bw = Math.min(20, h.x + h.w - tx);
    drawPixelStoneSlab(surf, tx, bedY, bw, GAME_HEIGHT - bedY, st.slabAlt, st.slabHi, st.ink, st.ink, tx);
  }

  const heights = [15, 20, 14, 21, 17];
  const numSpikes = Math.max(1, Math.floor(h.w / 8));
  const bedPxY = bedY * S;

  for (let i = 0; i < numSpikes; i++) {
    const cx = (h.x + i * 8 + 4) * S;
    const spikeH = heights[i % heights.length] * S;
    const tipY = bedPxY - spikeH;
    const halfBase = 7.4;

    const fullSpike: Array<[number, number]> = [
      [cx - halfBase, bedPxY],
      [cx, tipY],
      [cx + halfBase, bedPxY],
    ];
    const leftFacet: Array<[number, number]> = [
      [cx - halfBase + 1, bedPxY],
      [cx, tipY + 1],
      [cx + 0.5, bedPxY],
    ];
    const tipSpark: Array<[number, number]> = [
      [cx - 2, tipY + 9],
      [cx, tipY + 1],
      [cx + 1, tipY + 9],
    ];

    surf.fillPoly(fullSpike, '#1b2438');
    surf.fillPoly(leftFacet, '#798eb3');
    surf.fillPoly(tipSpark, '#eef4ff');
    surf.line(cx - halfBase, bedPxY, cx, tipY, st.ink, 1);
    surf.line(cx, tipY, cx + halfBase, bedPxY, st.ink, 1);
  }
}

function drawPixelBrazierOrLantern(
  surf: PixelArtSurface,
  lx: number,
  ly: number,
  theme: ChapterThemeId,
  atm: ThemeAtmosphere,
  st: ThemeStonePalette,
  isTitleMenu: boolean,
  footOverrideY?: number
) {
  const isUpper = ly < 120;
  const baseFootY = footOverrideY ?? (isUpper ? 128 : 176);
  const x = Math.round(lx * S);
  const y = Math.round(ly * S);
  const footY = Math.round(baseFootY * S);

  if (theme === 'abyss' && !isTitleMenu) {
    const cupY = (ly + 4) * S;
    const stemH = Math.max(26, footY - cupY);

    // Flared tripod iron legs (crisp pixel outline + iron body)
    surf.line(x + 1, footY - 12, x - 9, footY, st.ink, 3);
    surf.line(x + 1, footY - 12, x + 11, footY, st.ink, 3);
    surf.line(x + 1, footY - 12, x - 9, footY, '#495d82', 1);
    surf.line(x + 1, footY - 12, x + 11, footY, '#33425e', 1);

    // Iron stem + specular rim + decorative collar ring
    surf.rect(x - 2, cupY, 6, stemH, st.ink);
    surf.rect(x - 1, cupY, 4, stemH, '#364663');
    surf.rect(x - 1, cupY, 2, stemH, '#6c82ab');

    const ringY = cupY + Math.round(stemH * 0.42);
    surf.rect(x - 5, ringY, 12, 5, st.ink);
    surf.rect(x - 4, ringY + 1, 10, 3, '#53678f');
    surf.rect(x - 4, ringY + 1, 10, 1, '#859cc7');

    // Cupped iron brazier dish
    const bowlPts: Array<[number, number]> = [
      [x - 8, cupY - 2],
      [x + 10, cupY - 2],
      [x + 6, cupY + 6],
      [x - 4, cupY + 6],
    ];
    surf.fillPoly(bowlPts, st.ink);
    surf.rect(x - 6, cupY - 1, 14, 3, '#475a7d');
    surf.rect(x - 5, cupY - 1, 12, 1, '#7c93bd');

    // Crisp pixel cyan spirit flame base
    surf.fillPoly(
      [
        [x - 6, cupY - 1],
        [x - 7, y - 8],
        [x + 1, y - 16],
        [x + 9, y - 8],
        [x + 8, cupY - 1],
      ],
      '#0284c7'
    );
    surf.fillPoly(
      [
        [x - 4, cupY - 1],
        [x - 4, y - 6],
        [x + 1, y - 13],
        [x + 6, y - 6],
        [x + 6, cupY - 1],
      ],
      '#38bdf8'
    );
    surf.fillEllipse(x + 1, y, 3.2, 5, '#e0f2fe');
  } else {
    const postH = Math.max(36, footY - (y + 8));

    // Carved stone base plinth
    drawPixelStoneSlab(surf, lx - 4.5, baseFootY - 3, 10, 3, '#2c3852', '#6479a3', '#121826', st.ink, lx);

    // Iron post shaft
    surf.rect(x - 3, y + 6, 8, postH - 4, st.ink);
    surf.rect(x - 2, y + 6, 6, postH - 4, '#33415c');
    surf.rect(x - 2, y + 6, 2, postH - 4, '#6d82ab');

    // Lantern housing & cap
    surf.rect(x - 8, y - 13, 18, 22, st.ink);
    surf.rect(x - 7, y - 12, 16, 4, '#2c374f');
    surf.rect(x - 6, y + 5, 14, 3, '#2c374f');
    surf.rect(x - 5, y - 14, 12, 2, '#5a6e96');

    // Glowing lantern glass core
    surf.rect(x - 4, y - 7, 10, 12, atm.lanternGlow);
    surf.rect(x - 2, y - 5, 6, 8, atm.lanternCore);

    // Vertical iron divider bars
    surf.rect(x - 5, y - 8, 1, 14, st.ink);
    surf.rect(x + 6, y - 8, 1, 14, st.ink);
  }
}

// ---------------------------------------------------------------------------
// Parallax Backdrop Builder (Far + Mid Layers in 960x540+Bleed Pixel Art)
// ---------------------------------------------------------------------------

export function getParallaxBackdrop(theme: ChapterThemeId = 'abyss'): ParallaxBackdropLayers {
  const existing = cachedParallaxBackdropByTheme.get(theme);
  if (existing) return existing;

  const farSurf = createParallaxLayerSurface();
  const midSurf = createParallaxLayerSurface();
  const st = THEME_STONES[theme] ?? THEME_STONES.abyss;

  if (theme === 'abyss') {
    // FAR LAYER: Deep cold gothic slate-indigo backdrop with Bayer-dithered sky + crisp ashlar masonry
    farSurf.ditherGradV(-PARALLAX_BLEED_X * S, -PARALLAX_BLEED_Y * S, (GAME_WIDTH + PARALLAX_BLEED_X * 2) * S, (GAME_HEIGHT + PARALLAX_BLEED_Y * 2) * S, [
      { t: 0, hex: '#070a14' },
      { t: 0.35, hex: '#101729' },
      { t: 0.72, hex: '#182138' },
      { t: 1, hex: '#0e1322' },
    ]);

    for (let row = -1; row < 12; row++) {
      const y = 16 + row * 20;
      const offset = (Math.abs(row) % 2) * 18;
      let mx = -36 + offset;
      let col = 0;
      while (mx < GAME_WIDTH + 36) {
        const bw = 28 + Math.round(seededRand(Math.abs(row) * 31 + col) * 14);
        drawPixelStoneSlab(
          farSurf,
          mx,
          y,
          bw,
          20,
          col % 2 === 0 ? '#12192b' : '#0f1525',
          '#232f4a',
          '#090d18',
          '#060910',
          Math.abs(row) * 90 + col
        );
        mx += bw;
        col++;
      }
    }

    // Subtle shadowed recess veil over distant masonry
    farSurf.ditherGradV(-PARALLAX_BLEED_X * S, 0, (GAME_WIDTH + PARALLAX_BLEED_X * 2) * S, 252 * S, [
      { t: 0, hex: '#060910', alpha: 155 },
      { t: 0.5, hex: '#0d1322', alpha: 80 },
      { t: 1, hex: '#0a0e1a', alpha: 125 },
    ]);

    // Three Gothic Cathedral Bays with Tall Double-Lancet Windows (cx = 92, 240, 388)
    const bayCenters = [92, 240, 388];
    for (let b = 0; b < bayCenters.length; b++) {
      const cx = bayCenters[b] * S;
      const bayW = (b === 1 ? 82 : 76) * S;
      const winTop = (b === 1 ? 52 : 42) * S;
      const winBot = (b === 1 ? 156 : 196) * S;
      const archSpring = winTop + 64;

      // Dark pointed gothic bay recess
      const recessPts: Array<[number, number]> = [[cx - bayW * 0.5, 238 * S]];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const px = cx - bayW * 0.5 + t * bayW;
        const archY = archSpring - Math.sin(t * Math.PI) * (archSpring - (winTop - 22));
        recessPts.push([px, archY]);
      }
      recessPts.push([cx + bayW * 0.5, 238 * S]);
      farSurf.fillPoly(recessPts, '#090d18');

      // Carved stone outer arch hood molding
      const frameW = 54 * S;
      const frameSpringY = winTop + 64;
      farSurf.line(cx - frameW * 0.5, winBot, cx - frameW * 0.5, frameSpringY, st.ink, 13);
      farSurf.line(cx + frameW * 0.5, winBot, cx + frameW * 0.5, frameSpringY, st.ink, 13);
      farSurf.quadCurve(cx - frameW * 0.5, frameSpringY, cx, winTop - 20, cx + frameW * 0.5, frameSpringY, st.ink, 13);

      farSurf.line(cx - frameW * 0.5, winBot, cx - frameW * 0.5, frameSpringY, '#253149', 8);
      farSurf.line(cx + frameW * 0.5, winBot, cx + frameW * 0.5, frameSpringY, '#253149', 8);
      farSurf.quadCurve(cx - frameW * 0.5, frameSpringY, cx, winTop - 20, cx + frameW * 0.5, frameSpringY, '#253149', 8);

      farSurf.quadCurve(cx - frameW * 0.5 + 3, frameSpringY, cx, winTop - 16, cx + frameW * 0.5 - 3, frameSpringY, '#4c5f85', 2);

      // Twin tall pointed double-lancet stained-glass panes
      for (const side of [-1, 1]) {
        const lx = cx + side * 25;
        const paneW = 38;
        const paneSpringY = frameSpringY + 8;
        const panePeakY = winTop + 28;
        const panePts: Array<[number, number]> = [[lx - paneW * 0.5, winBot]];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const px = lx - paneW * 0.5 + t * paneW;
          const py = paneSpringY - Math.sin(t * Math.PI) * (paneSpringY - panePeakY);
          panePts.push([px, py]);
        }
        panePts.push([lx + paneW * 0.5, winBot]);

        // Dithered stained-glass backlight inside lancet
        const midPaneY = Math.round((panePeakY + winBot) * 0.52);
        farSurf.fillPoly(panePts, '#22314f');
        farSurf.setClip(lx - paneW * 0.5, panePeakY, paneW, winBot - panePeakY);
        farSurf.ditherGradV(lx - paneW * 0.5, panePeakY, paneW, winBot - panePeakY, [
          { t: 0, hex: '#8fb9e6', alpha: 120 },
          { t: 0.45, hex: '#4c71a6', alpha: 80 },
          { t: 1, hex: '#141e33', alpha: 45 },
        ]);
        // Subtle leaded glass pixel lattice bars
        for (let ty = paneSpringY; ty < winBot - 14; ty += 26) {
          farSurf.rect(lx - paneW * 0.5, ty, paneW, 1, '#121929', 155);
        }
        farSurf.rect(lx, midPaneY - 48, 1, winBot - (midPaneY - 48), '#121929', 130);
        farSurf.clearClip();

        farSurf.strokePoly(panePts, '#3c4c6d', true, 2);
        farSurf.strokePoly(panePts, st.ink, true, 1);
      }
    }

    // MID LAYER: Vaulted Stone Arch Ribs, Monumental Fluted Columns, Hanging Iron Chains, Stalactites & Vines
    const vaultSpans = [
      { x0: 16, x1: 156, peakY: 10 },
      { x0: 156, x1: 324, peakY: 6 },
      { x0: 324, x1: 464, peakY: 10 },
    ];
    for (const v of vaultSpans) {
      const x0 = v.x0 * S;
      const x1 = v.x1 * S;
      const mx = (x0 + x1) * 0.5;
      const peakY = v.peakY * S;
      const springY = 74 * S;

      midSurf.quadCurve(x0, springY, mx, peakY, x1, springY, st.ink, 21);
      midSurf.quadCurve(x0, springY, mx, peakY, x1, springY, '#1f283d', 15);
      midSurf.quadCurve(x0 + 4, springY + 2, mx, peakY + 6, x1 - 4, springY + 2, '#47597d', 2);
    }

    for (const px of [148, 314]) {
      drawPixelPillar(midSurf, px, 64, 18, 178, '#202a40', '#4f628a', '#0f1422', st.ink);
      drawPixelStoneSlab(midSurf, px - 4, 54, 26, 6, '#27334c', '#5b6f99', '#111624', st.ink, px + 1, true);
      drawPixelStoneSlab(midSurf, px - 2, 60, 22, 5, '#1e273c', '#48597d', '#0e1320', st.ink, px + 2);
      drawPixelStoneSlab(midSurf, px - 3, 230, 24, 10, '#1e273c', '#48597d', '#0e1320', st.ink, px + 3, true);
    }

    const chainSpecs = [
      { x: 136, y0: 20, y1: 112 },
      { x: 171, y0: 22, y1: 122 },
      { x: 309, y0: 22, y1: 122 },
      { x: 344, y0: 20, y1: 112 },
    ];
    for (const ch of chainSpecs) {
      drawPixelChain(midSurf, ch.x, ch.y0, ch.y1, st.ink);
    }

    for (let x = 20; x < GAME_WIDTH - 18; x += 12) {
      const r1 = seededRand(x * 1.73);
      const isCluster = (x > 70 && x < 106) || (x > 224 && x < 264) || (x > 372 && x < 410);
      const h = 7 + r1 * 15 + (isCluster ? 8 : 0) + (seededRand(x * 3.1) > 0.7 ? 7 : 0);
      const w = 4.6 + seededRand(x * 2.3) * 5.2;
      const tipShift = (seededRand(x * 3.7) - 0.5) * 2.2;
      drawPixelStalactite(midSurf, x, 15.5, w, h, tipShift, '#171f31', '#3b4b6d', '#0b0f1a', st.ink);
    }

    const vines = [
      { x: 22, len: 92, sway: 5 },
      { x: 32, len: 64, sway: -4 },
      { x: 46, len: 42, sway: 3 },
      { x: 438, len: 38, sway: -4 },
      { x: 454, len: 68, sway: 5 },
    ];
    for (let i = 0; i < vines.length; i++) {
      const v = vines[i];
      drawPixelHangingVine(midSurf, v.x, 16, v.len, v.sway, st, i * 19 + 4);
    }
    drawPixelMossCluster(midSurf, 28, 16, 26, 9, st, 91, true);
    drawPixelMossCluster(midSurf, 448, 16, 32, 10, st, 92, true);
  } else if (theme === 'fungal') {
    farSurf.ditherGradV(-PARALLAX_BLEED_X * S, -PARALLAX_BLEED_Y * S, (GAME_WIDTH + PARALLAX_BLEED_X * 2) * S, (GAME_HEIGHT + PARALLAX_BLEED_Y * 2) * S, [
      { t: 0, hex: '#040e12' },
      { t: 0.4, hex: '#091b22' },
      { t: 0.8, hex: '#102933' },
      { t: 1, hex: '#07141a' },
    ]);

    const mushrooms = [
      { x: 46, y: 204, r: 18, infected: true },
      { x: 132, y: 214, r: 12, infected: false },
      { x: 240, y: 196, r: 22, infected: true },
      { x: 344, y: 210, r: 14, infected: false },
      { x: 432, y: 202, r: 16, infected: true },
    ];
    for (const m of mushrooms) {
      const mx = m.x * S;
      const my = m.y * S;
      const mr = m.r * S;
      // Stem
      farSurf.rect(mx - 8, my, 16, 84, st.ink);
      farSurf.rect(mx - 6, my, 12, 82, '#132e38');
      farSurf.rect(mx - 6, my, 3, 82, '#285a66');
      // Dome cap (clipped upper half)
      farSurf.setClip(mx - mr - 2, my - mr * 0.6 - 2, mr * 2 + 4, mr * 0.6 + 2);
      farSurf.fillEllipse(mx, my, mr + 2, mr * 0.5 + 2, st.ink);
      farSurf.fillEllipse(mx, my, mr, mr * 0.5, m.infected ? '#c2410c' : '#285e61');
      farSurf.fillEllipse(mx - 3, my - 2, mr * 0.82, mr * 0.4, m.infected ? '#ea580c' : '#317573');
      farSurf.clearClip();
      farSurf.rect(mx - mr, my, mr * 2, 2, st.ink);

      // Glowing pixel spots
      farSurf.fillEllipse(mx - mr * 0.35, my - mr * 0.25, 4, 3.5, m.infected ? '#fdba74' : '#5eead4');
      farSurf.fillEllipse(mx + mr * 0.25, my - mr * 0.2, 3, 2.5, m.infected ? '#fdba74' : '#5eead4');
    }

    for (const rx of [68, 168, 300, 412]) {
      drawPixelPillar(midSurf, rx - 14, 14, 28, 228, '#132d37', '#2b5863', '#09181f', st.ink);
    }

    for (let x = 28; x < GAME_WIDTH - 28; x += 26) {
      const len = 18 + ((x * 11) % 34);
      drawPixelHangingVine(midSurf, x, 16, len, (x % 2 === 0 ? 1 : -1) * 4, st, x);
      if (x % 52 === 28) {
        const bx = (x + 2) * S;
        const by = (18 + len) * S;
        midSurf.fillEllipse(bx, by, 14, 14, '#fb923c', 42);
        midSurf.fillEllipse(bx, by, 7, 7, st.ink);
        midSurf.fillEllipse(bx, by, 5, 5, '#fb923c');
        midSurf.fillEllipse(bx - 1, by - 1, 2.5, 2.5, '#fef3c7');
      }
    }
  } else if (theme === 'sanctuary') {
    farSurf.ditherGradV(-PARALLAX_BLEED_X * S, -PARALLAX_BLEED_Y * S, (GAME_WIDTH + PARALLAX_BLEED_X * 2) * S, (GAME_HEIGHT + PARALLAX_BLEED_Y * 2) * S, [
      { t: 0, hex: '#090613' },
      { t: 0.45, hex: '#150f29' },
      { t: 0.85, hex: '#20183c' },
      { t: 1, hex: '#0e0a1c' },
    ]);

    const halls = [88, 240, 392];
    for (const cxLogical of halls) {
      const cx = cxLogical * S;
      const bannerPts: Array<[number, number]> = [
        [cx - 28, 44],
        [cx + 28, 44],
        [cx + 28, 228],
        [cx + 14, 212],
        [cx, 232],
        [cx - 14, 212],
        [cx - 28, 228],
      ];
      farSurf.fillPoly(bannerPts, '#4a1226');
      farSurf.strokePoly(bannerPts, st.ink, true, 2);
      farSurf.rect(cx - 20, 52, 40, 152, '#7b203f');
      farSurf.rect(cx - 20, 52, 4, 152, '#992b50');

      // Gold nail emblem
      farSurf.fillPoly(
        [
          [cx, 76],
          [cx + 5, 144],
          [cx - 5, 144],
        ],
        '#fbbf24'
      );
      farSurf.rect(cx - 12, 144, 24, 4, '#fbbf24');
      farSurf.rect(cx - 2, 148, 5, 12, '#fbbf24');

      drawPixelPillar(midSurf, cxLogical - 48, 14, 13, 228, '#241b42', '#4c3b7a', '#130e26', st.ink);
      drawPixelPillar(midSurf, cxLogical + 35, 14, 13, 228, '#241b42', '#4c3b7a', '#130e26', st.ink);
    }
  } else {
    // Surface Ruins — Dithered twilight sky, crisp pixel moon, stars & ruined spires
    farSurf.ditherGradV(-PARALLAX_BLEED_X * S, -PARALLAX_BLEED_Y * S, (GAME_WIDTH + PARALLAX_BLEED_X * 2) * S, (GAME_HEIGHT + PARALLAX_BLEED_Y * 2) * S, [
      { t: 0, hex: '#0c1326' },
      { t: 0.38, hex: '#1a2747' },
      { t: 0.75, hex: '#2e385c' },
      { t: 1, hex: '#1a2033' },
    ]);

    const moonX = 360 * S;
    const moonY = 62 * S;
    farSurf.fillEllipse(moonX, moonY, 64, 64, '#fef9c3', 28);
    farSurf.fillEllipse(moonX, moonY, 40, 40, '#fef9c3', 55);
    farSurf.fillEllipse(moonX, moonY, 26, 26, '#fef9c3');
    farSurf.fillEllipse(moonX - 7, moonY - 5, 6, 5, '#e2e8b0');
    farSurf.fillEllipse(moonX + 9, moonY + 6, 4, 4, '#e2e8b0');

    const stars = [
      [42, 28], [76, 44], [118, 24], [164, 52], [206, 32],
      [278, 26], [312, 48], [410, 42], [444, 26],
      [94, 72], [186, 68], [302, 74], [388, 66],
    ];
    for (let i = 0; i < stars.length; i++) {
      const [sx, sy] = stars[i];
      const col = i % 3 === 0 ? '#fef3c7' : '#e2e8f0';
      const px = sx * S;
      const py = sy * S;
      if (i % 4 === 0) {
        farSurf.rect(px - 1, py, 3, 1, col);
        farSurf.rect(px, py - 1, 1, 3, col);
      } else {
        farSurf.rect(px, py, 2, 2, col);
      }
    }

    const spires = [
      { x: 44, w: 34, h: 120 },
      { x: 124, w: 26, h: 92 },
      { x: 212, w: 46, h: 148 },
      { x: 304, w: 28, h: 102 },
      { x: 396, w: 38, h: 132 },
    ];
    for (const sp of spires) {
      drawPixelPillar(midSurf, sp.x, 242 - sp.h, sp.w, sp.h, '#232c45', '#425075', '#151b2b', st.ink);
    }

    drawPixelHangingVine(midSurf, 32, 16, 46, 4, st, 201);
    drawPixelHangingVine(midSurf, 444, 16, 52, -4, st, 202);
  }

  if (theme !== 'abyss') {
    drawPixelBench(midSurf, 224, 222, st, 165);
  }

  const layers: ParallaxBackdropLayers = {
    far: farSurf.commit(),
    mid: midSurf.commit(),
  };
  cachedParallaxBackdropByTheme.set(theme, layers);
  return layers;
}

export function getCavernBackdrop(theme: ChapterThemeId = 'abyss'): HTMLCanvasElement {
  const existing = cachedBackdropByTheme.get(theme);
  if (existing) return existing;

  const layers = getParallaxBackdrop(theme);
  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH * S;
  canvas.height = GAME_HEIGHT * S;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.scale(S, S);
  ctx.drawImage(
    layers.far,
    -PARALLAX_BLEED_X,
    -PARALLAX_BLEED_Y,
    GAME_WIDTH + PARALLAX_BLEED_X * 2,
    GAME_HEIGHT + PARALLAX_BLEED_Y * 2
  );
  ctx.drawImage(
    layers.mid,
    -PARALLAX_BLEED_X,
    -PARALLAX_BLEED_Y,
    GAME_WIDTH + PARALLAX_BLEED_X * 2,
    GAME_HEIGHT + PARALLAX_BLEED_Y * 2
  );

  cachedBackdropByTheme.set(theme, canvas);
  return canvas;
}

// ---------------------------------------------------------------------------
// Stage Foreground Builder (960x540 Crisp Pixel Art)
// ---------------------------------------------------------------------------

export function buildStageForeground(
  platforms: Platform[],
  hazards: Hazard[],
  theme: ChapterThemeId = 'abyss',
  options?: { isTitleMenu?: boolean; blockedRects?: Rect[] }
): HTMLCanvasElement {
  const surf = new PixelArtSurface(GAME_WIDTH * S, GAME_HEIGHT * S);
  const st = THEME_STONES[theme] ?? THEME_STONES.abyss;
  const atm = getThemeAtmosphere(theme);

  for (let pIdx = 0; pIdx < platforms.length; pIdx++) {
    const p = platforms[pIdx];
    if (p.kind === 'solid') {
      surf.rect(p.x * S, p.y * S, p.w * S, p.h * S, st.solidBg);

      const isFloor = p.y >= 230 && p.y < 250;
      const isCeiling = p.y === 0 && p.w > 100;
      const isWall = p.w <= 20 && p.h > 100;

      if (isFloor) {
        const topCourseH = 12;
        let curX = p.x;
        let idx = 0;
        while (curX < p.x + p.w) {
          const span = Math.min(
            p.x + p.w - curX,
            18 + Math.round(seededRand(pIdx * 31 + idx) * 14)
          );
          drawPixelStoneSlab(
            surf,
            curX,
            p.y,
            span,
            topCourseH,
            idx % 2 === 0 ? st.slabBase : st.slabAlt,
            st.slabHi,
            st.slabShadow,
            st.ink,
            pIdx * 100 + idx,
            true
          );
          curX += span;
          idx += 1;
        }
        let lowX = p.x;
        let lIdx = 0;
        while (lowX < p.x + p.w) {
          const span = Math.min(
            p.x + p.w - lowX,
            22 + Math.round(seededRand(pIdx * 57 + lIdx) * 14)
          );
          drawPixelStoneSlab(
            surf,
            lowX,
            p.y + topCourseH,
            span,
            p.h - topCourseH,
            lIdx % 2 === 0 ? st.slabAlt : st.slabBase,
            st.slabHi,
            st.slabShadow,
            st.ink,
            pIdx * 200 + lIdx,
            false
          );
          lowX += span;
          lIdx += 1;
        }
      } else if (isCeiling) {
        let curX = p.x;
        let idx = 0;
        while (curX < p.x + p.w) {
          const span = Math.min(p.x + p.w - curX, 24 + (idx % 3) * 8);
          drawPixelStoneSlab(
            surf,
            curX,
            p.y,
            span,
            p.h,
            idx % 2 === 0 ? st.slabAlt : st.slabBase,
            st.slabHi,
            st.slabShadow,
            st.ink,
            idx * 17
          );
          curX += span;
          idx += 1;
        }
      } else if (isWall) {
        let curY = p.y;
        let idx = 0;
        while (curY < p.y + p.h) {
          const bh = Math.min(p.y + p.h - curY, 18 + (idx % 2) * 6);
          drawPixelStoneSlab(
            surf,
            p.x,
            curY,
            p.w,
            bh,
            idx % 2 === 0 ? st.slabBase : st.slabAlt,
            st.slabHi,
            st.slabShadow,
            st.ink,
            pIdx * 70 + idx
          );
          curY += bh;
          idx += 1;
        }
      } else {
        for (let ty = p.y; ty < p.y + p.h; ty += 16) {
          for (let tx = p.x; tx < p.x + p.w; tx += 20) {
            const bw = Math.min(20, p.x + p.w - tx);
            const bh = Math.min(16, p.y + p.h - ty);
            drawPixelStoneSlab(
              surf,
              tx,
              ty,
              bw,
              bh,
              st.slabAlt,
              st.slabHi,
              st.slabShadow,
              st.ink,
              tx + ty
            );
          }
        }
      }
    } else {
      // One-way elevated platform with crisp pixel drop shadow & beveled flagstones
      surf.rect((p.x + 3) * S, (p.y + p.h) * S, (p.w - 6) * S, 6, '#04060c', 140);

      let curX = p.x;
      let idx = 0;
      while (curX < p.x + p.w) {
        const span = Math.min(
          p.x + p.w - curX,
          16 + Math.round(seededRand(pIdx * 19 + idx) * 12)
        );
        drawPixelStoneSlab(
          surf,
          curX,
          p.y,
          span,
          p.h,
          st.onewayBase,
          st.onewayHi,
          st.onewayShadow,
          st.ink,
          pIdx * 50 + idx,
          true
        );
        curX += span;
        idx += 1;
      }

      // Architectural stone shrine masonry pedestals & dithered dark alcoves beneath abyss platforms
      const hasHazardBelow = hazards.some(
        (hz) => hz.x < p.x + p.w - 8 && hz.x + hz.w > p.x + 8
      );
      if (theme === 'abyss' && !options?.isTitleMenu && !hasHazardBelow && p.w >= 64 && p.y < 220) {
        const corbelY = p.y + p.h;
        const pierInset = 8;
        const pierW = Math.min(20, Math.max(12, Math.floor(p.w * 0.2)));
        const leftPierX = p.x + pierInset;
        const rightPierX = p.x + p.w - pierInset - pierW;
        const cavityX = leftPierX + pierW;
        const cavityW = Math.max(8, rightPierX - cavityX);
        const floorY = 238;

        surf.ditherGradV(cavityX * S, corbelY * S, cavityW * S, (floorY - corbelY) * S, [
          { t: 0, hex: '#04060c' },
          { t: 0.72, hex: '#080c17' },
          { t: 1, hex: '#111829' },
        ]);

        drawPixelStoneSlab(
          surf,
          p.x + 4,
          corbelY,
          p.w - 8,
          5,
          st.slabAlt,
          st.slabHi,
          st.slabShadow,
          st.ink,
          pIdx * 71 + 1
        );

        for (const pierX of [leftPierX, rightPierX]) {
          let py = corbelY + 5;
          let rIdx = 0;
          while (py < floorY) {
            const bh = Math.min(floorY - py, 10 + (rIdx % 2) * 3);
            drawPixelStoneSlab(
              surf,
              pierX,
              py,
              pierW,
              bh,
              rIdx % 2 === 0 ? st.slabBase : st.slabAlt,
              st.slabHi,
              st.slabShadow,
              st.ink,
              pIdx * 93 + pierX + rIdx
            );
            py += bh;
            rIdx++;
          }
        }
      }

      if (p.w >= 80 && p.y > 140) {
        const mossOnLeft = p.x < 120;
        if (theme === 'abyss' && mossOnLeft) {
          drawPixelMossCluster(surf, p.x + 15, p.y + 0.5, 28, 7, st, pIdx * 13 + 7);
          drawPixelHangingVine(surf, p.x + 8, p.y + 6, 36, 4, st, pIdx * 17 + 2);
          drawPixelHangingVine(surf, p.x + 19, p.y + 6, 44, -5, st, pIdx * 17 + 3);
        } else {
          drawPixelMossCluster(
            surf,
            mossOnLeft ? p.x + 18 : p.x + p.w - 22,
            p.y + 0.5,
            26,
            6.5,
            st,
            pIdx * 13 + 7
          );
        }
      }
    }
  }

  if (theme === 'abyss' && !options?.isTitleMenu) {
    drawPixelBench(surf, 224, 222, st);

    // Leaning diagonal ruined pillar slab against lower-right wall (crisp pixel polygon!)
    const ang = 0.62;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const rcx = 446 * S;
    const rcy = 224 * S;
    const hw = 10 * S;
    const hh = 26 * S;
    const rotPt = (lx: number, ly: number): [number, number] => [
      rcx + lx * cos - ly * sin,
      rcy + lx * sin + ly * cos,
    ];
    const bodyPts = [rotPt(-hw, -hh), rotPt(hw, -hh), rotPt(hw, hh), rotPt(-hw, hh)];
    const hiStrip = [rotPt(-hw + 2, -hh + 2), rotPt(-hw + 5, -hh + 2), rotPt(-hw + 5, hh - 2), rotPt(-hw + 2, hh - 2)];
    const shStrip = [rotPt(hw - 5, -hh + 2), rotPt(hw - 2, -hh + 2), rotPt(hw - 2, hh - 2), rotPt(hw - 5, hh - 2)];
    surf.fillPoly(bodyPts, st.slabAlt);
    surf.fillPoly(hiStrip, st.slabHi);
    surf.fillPoly(shStrip, st.slabShadow);
    // Horizontal drum crack lines across leaning slab
    for (const segY of [-16, 4, 24]) {
      const pA = rotPt(-hw + 1, segY);
      const pB = rotPt(hw - 1, segY);
      surf.line(pA[0], pA[1], pB[0], pB[1], st.ink, 1);
    }
    surf.strokePoly(bodyPts, st.ink, true, 1);

    // Creeping moss & fallen stone rubble along the floor
    drawPixelMossCluster(surf, 76, 238.5, 58, 9, st, 401);
    drawPixelMossCluster(surf, 208, 239, 44, 7.5, st, 403);
    drawPixelMossCluster(surf, 386, 238.5, 50, 9, st, 404);
    drawPixelStoneSlab(surf, 78, 239, 18, 8, st.slabBase, st.slabHi, st.slabShadow, st.ink, 451, true);
    drawPixelStoneSlab(surf, 378, 238, 22, 9, st.slabAlt, st.slabHi, st.slabShadow, st.ink, 452, true);
  } else {
    drawPixelMossCluster(surf, 42, 238.5, 42, 13, st, 401);
    drawPixelMossCluster(surf, 112, 238.5, 22, 8, st, 402);
    drawPixelMossCluster(surf, 260, 240, 32, 10, st, 403);
    drawPixelMossCluster(surf, 376, 238.5, 26, 9, st, 404);
    drawPixelMossCluster(surf, 438, 238.5, 46, 15, st, 405);
  }

  for (const h of hazards) {
    drawPixelSpikes(surf, h, st);
  }

  // Dark silhouetted jagged foreground rocks/foliage in extreme bottom corners
  if (theme === 'abyss' && !options?.isTitleMenu) {
    surf.fillPoly(
      [
        [0, GAME_HEIGHT * S],
        [0, 232 * S],
        [12 * S, 244 * S],
        [22 * S, 236 * S],
        [34 * S, 250 * S],
        [44 * S, 245 * S],
        [62 * S, GAME_HEIGHT * S],
      ],
      '#04060b'
    );
    surf.fillPoly(
      [
        [GAME_WIDTH * S, GAME_HEIGHT * S],
        [GAME_WIDTH * S, 228 * S],
        [(GAME_WIDTH - 14) * S, 244 * S],
        [(GAME_WIDTH - 24) * S, 236 * S],
        [(GAME_WIDTH - 36) * S, 252 * S],
        [(GAME_WIDTH - 50) * S, 246 * S],
        [(GAME_WIDTH - 68) * S, GAME_HEIGHT * S],
      ],
      '#04060b'
    );
  }

  const stageLanterns = options?.isTitleMenu
    ? LANTERN_POSITIONS.map((l) => ({
        x: l.x,
        y: l.y,
        footY: l.y < 120 ? 128 : 176,
      }))
    : getStageLanternPositions(platforms, hazards, options?.blockedRects);

  for (const l of stageLanterns) {
    if (options?.isTitleMenu && l.y < 120) continue;
    drawPixelBrazierOrLantern(
      surf,
      l.x,
      l.y,
      theme,
      atm,
      st,
      Boolean(options?.isTitleMenu),
      l.footY
    );
  }

  if (options?.isTitleMenu) {
    drawPixelBench(surf, 224, 227, st);
    const bx = 240 * S;
    const by = 238 * S;
    surf.rect(bx - 5, by - 29, 10, 8, st.ink);
    surf.rect(bx - 3, by - 27, 6, 5, '#5cc8f5');
    surf.rect(bx - 2, by - 26, 3, 3, '#e0f2fe');
  }

  return surf.commit();
}

export function buildStageBackground(
  platforms: Platform[],
  hazards: Hazard[],
  theme: ChapterThemeId = 'abyss',
  options?: { isTitleMenu?: boolean }
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH * S;
  canvas.height = GAME_HEIGHT * S;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.scale(S, S);
  ctx.drawImage(getCavernBackdrop(theme), 0, 0, GAME_WIDTH, GAME_HEIGHT);
  ctx.drawImage(buildStageForeground(platforms, hazards, theme, options), 0, 0, GAME_WIDTH, GAME_HEIGHT);
  return canvas;
}

// ---------------------------------------------------------------------------
// Title Sanctuary Menu Layers (Far + Mid + Foreground in 960x540 Pixel Art)
// ---------------------------------------------------------------------------

export function getTitleMenuLayers(): TitleMenuLayers {
  if (cachedTitleLayers) return cachedTitleLayers;

  const farSurf = createParallaxLayerSurface();
  const midSurf = createParallaxLayerSurface();
  const fgSurf = new PixelArtSurface(GAME_WIDTH * S, GAME_HEIGHT * S);
  const st = THEME_STONES.abyss;
  const atm = getThemeAtmosphere('abyss');

  // FAR LAYER: Deep twilight purple-indigo sanctuary sky, cavern mist, distant pillars & center stele
  farSurf.ditherGradV(-PARALLAX_BLEED_X * S, -PARALLAX_BLEED_Y * S, (GAME_WIDTH + PARALLAX_BLEED_X * 2) * S, (GAME_HEIGHT + PARALLAX_BLEED_Y * 2) * S, [
    { t: 0, hex: '#070914' },
    { t: 0.28, hex: '#13162a' },
    { t: 0.65, hex: '#20233d' },
    { t: 1, hex: '#121628' },
  ]);
  farSurf.fillEllipse(240 * S, 130 * S, 210 * S, 110 * S, '#6e6a9e', 38);

  for (const px of [154, 314]) {
    drawPixelPillar(farSurf, px, 26, 12, 214, '#14192a', '#26304b', '#0a0e19', st.ink);
  }

  // Center rounded stone stele monument
  const steleX = 192 * S;
  const steleW = 96 * S;
  const steleTop = 36 * S;
  const stelePts: Array<[number, number]> = [[steleX, 240 * S]];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const sx = steleX + t * steleW;
    const sy = steleTop + 68 - Math.sin(t * Math.PI) * 58;
    stelePts.push([sx, sy]);
  }
  stelePts.push([steleX + steleW, 240 * S]);
  farSurf.fillPoly(stelePts, '#1d2438');
  farSurf.setClip(steleX, steleTop, steleW, 240 * S - steleTop);
  farSurf.ditherGradV(steleX, steleTop, steleW, 240 * S - steleTop, [
    { t: 0, hex: '#2a334a' },
    { t: 0.45, hex: '#1d2438' },
    { t: 1, hex: '#111624' },
  ]);
  for (const sy of [68, 98, 132, 168, 204]) {
    farSurf.rect(steleX + 8, sy * S, steleW - 16, 2, '#070a12', 180);
  }
  farSurf.clearClip();
  farSurf.strokePoly(stelePts, st.ink, true, 2);

  drawPixelMossCluster(farSurf, 272, 46, 30, 10, st, 811);
  drawPixelHangingVine(farSurf, 282, 46, 46, 5, st, 812);
  drawPixelHangingVine(farSurf, 273, 52, 34, -4, st, 813);

  // MID LAYER: Left & Right Monumental Stepped Stone Portals, Ledges & Lanterns
  const bays = [
    { x: 46, w: 92 },
    { x: 342, w: 92 },
  ];
  for (let bIdx = 0; bIdx < bays.length; bIdx++) {
    const b = bays[bIdx];
    midSurf.ditherGradV((b.x + 12) * S, 40 * S, (b.w - 24) * S, 200 * S, [
      { t: 0, hex: '#04060e' },
      { t: 0.55, hex: '#090e1c' },
      { t: 1, hex: '#141a2e' },
    ]);

    drawPixelPillar(midSurf, b.x, 38, 13, 202, '#1c2437', '#3f4f72', '#0e1320', st.ink);
    drawPixelPillar(midSurf, b.x + b.w - 13, 38, 13, 202, '#1c2437', '#3f4f72', '#0e1320', st.ink);

    drawPixelStoneSlab(midSurf, b.x - 4, 26, b.w + 8, 9, '#232c42', '#52658d', '#111624', st.ink, 500 + bIdx * 10, true);
    drawPixelStoneSlab(midSurf, b.x + 2, 35, b.w - 4, 7, '#1b2336', '#445578', '#0d121e', st.ink, 505 + bIdx * 10);

    drawPixelHangingVine(midSurf, b.x + (bIdx === 0 ? 11 : b.w - 11), 44, 30, bIdx === 0 ? 3 : -3, st, 520 + bIdx);
    drawPixelMossCluster(midSurf, b.x + (bIdx === 0 ? 10 : b.w - 10), 176, 18, 7, st, 525 + bIdx);

    const platX = bIdx === 0 ? 38 : 340;
    const platW = 102;
    midSurf.rect((platX + 4) * S, 186 * S, (platW - 8) * S, 6, '#04060c', 150);
    let curX = platX;
    let sIdx = 0;
    while (curX < platX + platW) {
      const span = Math.min(platX + platW - curX, 18 + (sIdx % 3) * 4);
      drawPixelStoneSlab(
        midSurf,
        curX,
        176,
        span,
        10,
        st.onewayBase,
        st.onewayHi,
        st.onewayShadow,
        st.ink,
        610 + bIdx * 20 + sIdx,
        true
      );
      curX += span;
      sIdx++;
    }
    drawPixelMossCluster(midSurf, bIdx === 0 ? platX + 22 : platX + platW - 24, 176.5, 22, 5.5, st, 640 + bIdx);
    drawPixelHangingVine(midSurf, bIdx === 0 ? platX + 12 : platX + platW - 12, 186, 26, bIdx === 0 ? -3 : 3, st, 645 + bIdx);
  }

  for (const l of LANTERN_POSITIONS) {
    if (l.y < 120) continue;
    drawPixelBrazierOrLantern(midSurf, l.x, l.y, 'abyss', atm, st, true);
  }

  // FOREGROUND LAYER: Framing Columns, Ceiling Stalactites, Vines, Floor, Spikes, Altar & Silhouette Rocks
  drawPixelPillar(fgSurf, 0, 0, 20, GAME_HEIGHT, '#171f31', '#384769', '#0a0e18', st.ink);
  drawPixelPillar(fgSurf, GAME_WIDTH - 20, 0, 20, GAME_HEIGHT, '#171f31', '#384769', '#0a0e18', st.ink);

  let ceilX = 0;
  let cIdx = 0;
  while (ceilX < GAME_WIDTH) {
    const span = Math.min(GAME_WIDTH - ceilX, 26 + (cIdx % 3) * 8);
    drawPixelStoneSlab(fgSurf, ceilX, 0, span, 14, st.slabAlt, st.slabHi, st.slabShadow, st.ink, 700 + cIdx);
    ceilX += span;
    cIdx++;
  }
  for (let x = 22; x < GAME_WIDTH - 20; x += 14) {
    const r1 = seededRand(x * 1.9);
    const h = 9 + r1 * 21 + (x > 130 && x < 175 ? 16 : 0) + (x > 305 && x < 350 ? 18 : 0);
    const w = 5.2 + seededRand(x * 2.7) * 6.0;
    const tipShift = (seededRand(x * 3.3) - 0.5) * 2.8;
    drawPixelStalactite(fgSurf, x, 13.5, w, h, tipShift, '#141b2d', '#39486b', '#090d17', st.ink);
  }

  fgSurf.quadCurve(476 * S, 4 * S, 426 * S, 26 * S, 366 * S, 20 * S, st.ink, 7);
  fgSurf.quadCurve(476 * S, 4 * S, 426 * S, 26 * S, 366 * S, 20 * S, '#253d33', 3);
  drawPixelHangingVine(fgSurf, 456, 18, 72, -6, st, 901);
  drawPixelHangingVine(fgSurf, 434, 22, 46, 5, st, 902);
  drawPixelHangingVine(fgSurf, 404, 21, 28, -4, st, 903);
  drawPixelMossCluster(fgSurf, 452, 16, 44, 13, st, 904, true);

  const floorSegs = [
    { x: 16, w: 120 },
    { x: 176, w: 128 },
    { x: 344, w: 120 },
  ];
  for (let s = 0; s < floorSegs.length; s++) {
    const seg = floorSegs[s];
    let fx = seg.x;
    let fIdx = 0;
    while (fx < seg.x + seg.w) {
      const span = Math.min(seg.x + seg.w - fx, 20 + Math.round(seededRand(s * 31 + fIdx) * 12));
      drawPixelStoneSlab(fgSurf, fx, 238, span, 14, fIdx % 2 === 0 ? st.slabBase : st.slabAlt, st.slabHi, st.slabShadow, st.ink, s * 100 + fIdx, true);
      drawPixelStoneSlab(fgSurf, fx, 252, span, 18, fIdx % 2 === 0 ? st.slabAlt : st.slabBase, st.slabHi, st.slabShadow, st.ink, s * 200 + fIdx);
      fx += span;
      fIdx++;
    }
  }
  for (const h of ARENA_HAZARDS) {
    drawPixelSpikes(fgSurf, h, st);
  }

  drawPixelBench(fgSurf, 224, 227, st);
  const bx = 240 * S;
  const by = 238 * S;
  fgSurf.rect(bx - 5, by - 29, 10, 8, st.ink);
  fgSurf.rect(bx - 3, by - 27, 6, 5, '#5cc8f5');
  fgSurf.rect(bx - 2, by - 26, 3, 3, '#e0f2fe');

  fgSurf.fillPoly(
    [
      [0, GAME_HEIGHT * S],
      [0, 232 * S],
      [14 * S, 244 * S],
      [24 * S, 234 * S],
      [36 * S, 250 * S],
      [48 * S, 240 * S],
      [64 * S, 256 * S],
      [82 * S, GAME_HEIGHT * S],
    ],
    '#04060c'
  );
  fgSurf.fillPoly(
    [
      [GAME_WIDTH * S, GAME_HEIGHT * S],
      [GAME_WIDTH * S, 228 * S],
      [(GAME_WIDTH - 16) * S, 242 * S],
      [(GAME_WIDTH - 28) * S, 232 * S],
      [(GAME_WIDTH - 42) * S, 248 * S],
      [(GAME_WIDTH - 58) * S, 242 * S],
      [(GAME_WIDTH - 76) * S, 258 * S],
      [(GAME_WIDTH - 92) * S, GAME_HEIGHT * S],
    ],
    '#04060c'
  );

  cachedTitleLayers = {
    far: farSurf.commit(),
    mid: midSurf.commit(),
    foreground: fgSurf.commit(),
  };
  return cachedTitleLayers;
}

export function getArenaForeground(): HTMLCanvasElement {
  if (cachedFg) return cachedFg;
  cachedFg = buildStageForeground(ARENA_PLATFORMS, ARENA_HAZARDS, 'abyss');
  return cachedFg;
}

export function getArenaBackground(): HTMLCanvasElement {
  if (cachedBg) return cachedBg;
  cachedBg = buildStageBackground(ARENA_PLATFORMS, ARENA_HAZARDS, 'abyss');
  return cachedBg;
}

export function getTitleMenuBackground(): HTMLCanvasElement {
  if (cachedTitleBg) return cachedTitleBg;
  const layers = getTitleMenuLayers();
  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH * S;
  canvas.height = GAME_HEIGHT * S;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.scale(S, S);
  ctx.drawImage(
    layers.far,
    -PARALLAX_BLEED_X,
    -PARALLAX_BLEED_Y,
    GAME_WIDTH + PARALLAX_BLEED_X * 2,
    GAME_HEIGHT + PARALLAX_BLEED_Y * 2
  );
  ctx.drawImage(
    layers.mid,
    -PARALLAX_BLEED_X,
    -PARALLAX_BLEED_Y,
    GAME_WIDTH + PARALLAX_BLEED_X * 2,
    GAME_HEIGHT + PARALLAX_BLEED_Y * 2
  );
  ctx.drawImage(layers.foreground, 0, 0, GAME_WIDTH, GAME_HEIGHT);
  cachedTitleBg = canvas;
  return cachedTitleBg;
}
