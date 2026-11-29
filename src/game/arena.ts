import { ChapterThemeId, GAME_HEIGHT, GAME_WIDTH, Hazard, Platform } from './types';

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

export const LANTERN_POSITIONS = [
  { x: 92, y: 148 },
  { x: 240, y: 98 },
  { x: 388, y: 148 },
];

export interface ThemeAtmosphere {
  shaftRgb: string;
  lanternHaloRgb: string;
  lanternCore: string;
  lanternGlow: string;
}

const THEME_ATMOSPHERES: Record<ChapterThemeId, ThemeAtmosphere> = {
  abyss: {
    shaftRgb: '186, 230, 253',
    lanternHaloRgb: '123, 223, 242',
    lanternGlow: '#7bdff2',
    lanternCore: '#e0fbfc',
  },
  fungal: {
    shaftRgb: '253, 186, 116',
    lanternHaloRgb: '255, 159, 28',
    lanternGlow: '#ff9f1c',
    lanternCore: '#fef3c7',
  },
  sanctuary: {
    shaftRgb: '244, 114, 182',
    lanternHaloRgb: '251, 191, 36',
    lanternGlow: '#fbbf24',
    lanternCore: '#fef9c3',
  },
  surface: {
    shaftRgb: '254, 240, 138',
    lanternHaloRgb: '253, 224, 71',
    lanternGlow: '#fde047',
    lanternCore: '#ffffff',
  },
};

export function getThemeAtmosphere(theme: ChapterThemeId = 'abyss'): ThemeAtmosphere {
  return THEME_ATMOSPHERES[theme] ?? THEME_ATMOSPHERES.abyss;
}

const cachedBackdropByTheme = new Map<ChapterThemeId, HTMLCanvasElement>();
let cachedBg: HTMLCanvasElement | null = null;

function drawPixelBrick(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  highlight: string,
  shadow: string
) {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = highlight;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillStyle = shadow;
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x + w - 1, y, 1, h);
}

interface ThemeStonePalette {
  solidBg: string;
  brickOdd: string;
  brickEven: string;
  brickHighlight: string;
  brickShadow: string;
  floorCap: string;
  floorCapHi: string;
  onewayBg: string;
  onewayBase: string;
  onewayHi: string;
  onewayShadow: string;
  onewayDrop: string;
  pitBg: string;
  bedOdd: string;
  bedHi: string;
  bedShadow: string;
  bedRim: string;
}

const THEME_STONES: Record<ChapterThemeId, ThemeStonePalette> = {
  abyss: {
    solidBg: '#141b2d',
    brickOdd: '#1b253d',
    brickEven: '#172035',
    brickHighlight: '#2e3e63',
    brickShadow: '#0b101c',
    floorCap: '#40547d',
    floorCapHi: '#5a74a8',
    onewayBg: '#1a233b',
    onewayBase: '#222f4d',
    onewayHi: '#495f8f',
    onewayShadow: '#0d1322',
    onewayDrop: '#101728',
    pitBg: '#0c1220',
    bedOdd: '#161e31',
    bedHi: '#283656',
    bedShadow: '#090d17',
    bedRim: '#33456b',
  },
  fungal: {
    solidBg: '#112229',
    brickOdd: '#18313a',
    brickEven: '#142931',
    brickHighlight: '#2c5461',
    brickShadow: '#091418',
    floorCap: '#396f75',
    floorCapHi: '#62a39f',
    onewayBg: '#172f37',
    onewayBase: '#1f3f48',
    onewayHi: '#4f8c89',
    onewayShadow: '#0b191e',
    onewayDrop: '#0c1a20',
    pitBg: '#091519',
    bedOdd: '#13262c',
    bedHi: '#244751',
    bedShadow: '#070f12',
    bedRim: '#346670',
  },
  sanctuary: {
    solidBg: '#1a152e',
    brickOdd: '#251e40',
    brickEven: '#201a37',
    brickHighlight: '#463875',
    brickShadow: '#0e0b1a',
    floorCap: '#61417d',
    floorCapHi: '#935ea3',
    onewayBg: '#231b3c',
    onewayBase: '#2f244f',
    onewayHi: '#784e8f',
    onewayShadow: '#120d21',
    onewayDrop: '#140f24',
    pitBg: '#110d20',
    bedOdd: '#1c1732',
    bedHi: '#392e61',
    bedShadow: '#0b0814',
    bedRim: '#554182',
  },
  surface: {
    solidBg: '#272f42',
    brickOdd: '#343f57',
    brickEven: '#2d374d',
    brickHighlight: '#64748b',
    brickShadow: '#151b29',
    floorCap: '#7d8ca3',
    floorCapHi: '#cbd5e1',
    onewayBg: '#323c52',
    onewayBase: '#424f6b',
    onewayHi: '#94a3b8',
    onewayShadow: '#1b2230',
    onewayDrop: '#19202e',
    pitBg: '#161c29',
    bedOdd: '#242b3b',
    bedHi: '#475569',
    bedShadow: '#111621',
    bedRim: '#64748b',
  },
};

export function getCavernBackdrop(theme: ChapterThemeId = 'abyss'): HTMLCanvasElement {
  const existing = cachedBackdropByTheme.get(theme);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH;
  canvas.height = GAME_HEIGHT;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'abyss') {
    const bands = [
      { y: 0, h: 50, color: '#04060c' },
      { y: 50, h: 60, color: '#070b15' },
      { y: 110, h: 60, color: '#0a101f' },
      { y: 170, h: 70, color: '#0d1527' },
      { y: 240, h: 30, color: '#060910' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.color;
      ctx.fillRect(0, b.y, GAME_WIDTH, b.h);
    }

    ctx.fillStyle = '#111a2e';
    const archCenters = [88, 240, 392];
    for (const cx of archCenters) {
      ctx.fillRect(cx - 46, 36, 12, 204);
      ctx.fillRect(cx + 34, 36, 12, 204);
      for (let i = 0; i < 38; i++) {
        const archH = Math.floor(Math.sqrt(Math.max(0, 38 * 38 - i * i)) * 0.75);
        ctx.fillRect(cx - i, 44 - Math.floor(archH * 0.5), 1, archH);
        ctx.fillRect(cx + i, 44 - Math.floor(archH * 0.5), 1, archH);
      }
      ctx.fillStyle = '#080d18';
      ctx.fillRect(cx - 32, 56, 64, 182);
      ctx.fillStyle = '#152038';
      ctx.fillRect(cx - 1, 56, 2, 182);
      ctx.fillRect(cx - 18, 72, 1, 166);
      ctx.fillRect(cx + 17, 72, 1, 166);
      ctx.fillStyle = '#111a2e';
    }

    const chains = [58, 154, 326, 422];
    for (const cx of chains) {
      const len = cx === 154 || cx === 326 ? 95 : 64;
      for (let y = 16; y < 16 + len; y += 4) {
        ctx.fillStyle = '#1e2942';
        ctx.fillRect(cx, y, 2, 3);
        ctx.fillStyle = '#2d3d5e';
        ctx.fillRect(cx, y, 1, 2);
      }
    }

    for (let x = 22; x < GAME_WIDTH - 24; x += 18) {
      const h = 6 + ((x * 7) % 13);
      const w = 4 + ((x * 3) % 5);
      ctx.fillStyle = '#172138';
      for (let row = 0; row < h; row++) {
        const curW = Math.max(1, Math.floor(w * (1 - row / h)));
        ctx.fillRect(x + Math.floor((w - curW) / 2), 16 + row, curW, 1);
      }
    }
  } else if (theme === 'fungal') {
    // Bioluminescent Infected Caverns (deep teal/slate with glowing amber spore bulbs & dripping roots)
    const bands = [
      { y: 0, h: 55, color: '#050e12' },
      { y: 55, h: 60, color: '#08171d' },
      { y: 115, h: 65, color: '#0c2028' },
      { y: 180, h: 60, color: '#102831' },
      { y: 240, h: 30, color: '#061115' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.color;
      ctx.fillRect(0, b.y, GAME_WIDTH, b.h);
    }

    // Organic cavern rock ribs
    const ribs = [64, 168, 296, 412];
    for (const rx of ribs) {
      ctx.fillStyle = '#132e38';
      ctx.fillRect(rx - 14, 16, 28, 224);
      ctx.fillStyle = '#193d49';
      ctx.fillRect(rx - 8, 16, 8, 224);
    }

    // Hanging glowing fungal tendrils & spore pods from ceiling
    for (let x = 28; x < GAME_WIDTH - 28; x += 26) {
      const len = 16 + ((x * 11) % 34);
      ctx.fillStyle = '#1e4b52';
      ctx.fillRect(x, 16, 2, len);
      if (x % 52 === 28) {
        ctx.fillStyle = '#9a3412';
        ctx.fillRect(x - 2, 16 + len, 6, 5);
        ctx.fillStyle = '#ff9f1c';
        ctx.fillRect(x - 1, 16 + len + 1, 4, 3);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(x, 16 + len + 2, 2, 1);
      }
    }

    // Distant glowing mushroom caps & infection cysts along lower cavern wall
    const mushrooms = [
      { x: 42, y: 204, r: 16, infected: true },
      { x: 132, y: 214, r: 11, infected: false },
      { x: 240, y: 198, r: 20, infected: true },
      { x: 344, y: 210, r: 13, infected: false },
      { x: 430, y: 202, r: 15, infected: true },
    ];
    for (const m of mushrooms) {
      ctx.fillStyle = '#14333d';
      ctx.fillRect(m.x - 3, m.y, 6, 40);
      ctx.fillStyle = m.infected ? '#c2410c' : '#285e61';
      ctx.fillRect(m.x - m.r, m.y - 6, m.r * 2, 8);
      ctx.fillRect(m.x - m.r + 3, m.y - 10, m.r * 2 - 6, 4);
      ctx.fillStyle = m.infected ? '#fb923c' : '#4fd1c5';
      ctx.fillRect(m.x - m.r + 5, m.y - 8, 4, 2);
      ctx.fillRect(m.x + 2, m.y - 5, 3, 2);
    }
  } else if (theme === 'sanctuary') {
    // Masters' Training Sanctuary (deep indigo-plum halls, crimson banners, nail crests)
    const bands = [
      { y: 0, h: 55, color: '#090612' },
      { y: 55, h: 65, color: '#100b21' },
      { y: 120, h: 60, color: '#16102c' },
      { y: 180, h: 60, color: '#1b1436' },
      { y: 240, h: 30, color: '#0c0818' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.color;
      ctx.fillRect(0, b.y, GAME_WIDTH, b.h);
    }

    // Tall Sanctuary Dojo Pillars & Burgundy War Tapestries
    const halls = [88, 240, 392];
    for (const cx of halls) {
      ctx.fillStyle = '#241b42';
      ctx.fillRect(cx - 48, 16, 14, 224);
      ctx.fillRect(cx + 34, 16, 14, 224);
      ctx.fillStyle = '#33275c';
      ctx.fillRect(cx - 46, 16, 3, 224);
      ctx.fillRect(cx + 36, 16, 3, 224);

      // Hanging burgundy banner in center of each hall bay
      ctx.fillStyle = '#5c1830';
      ctx.fillRect(cx - 12, 24, 24, 92);
      ctx.fillStyle = '#882447';
      ctx.fillRect(cx - 10, 26, 20, 82);
      // Gold nail emblem stitched onto tapestry
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(cx - 1, 42, 2, 34);
      ctx.fillRect(cx - 5, 68, 10, 2);
      // Tattered banner bottom notches
      ctx.fillStyle = '#100b21';
      ctx.fillRect(cx - 12, 110, 4, 6);
      ctx.fillRect(cx - 2, 108, 4, 8);
      ctx.fillRect(cx + 8, 110, 4, 6);
    }
  } else {
    // Surface Ruins (open twilight-to-dawn gradient sky, stars, broken spires, warm light)
    const bands = [
      { y: 0, h: 42, color: '#0f1629' },
      { y: 42, h: 46, color: '#18223d' },
      { y: 88, h: 48, color: '#243152' },
      { y: 136, h: 52, color: '#333b5c' },
      { y: 188, h: 52, color: '#454363' },
      { y: 240, h: 30, color: '#1b2030' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.color;
      ctx.fillRect(0, b.y, GAME_WIDTH, b.h);
    }

    // Crisp pixel stars & pale crescent moon near upper surface sky
    const stars = [
      [42, 28], [76, 44], [118, 24], [164, 52], [206, 32],
      [278, 26], [312, 48], [358, 30], [410, 42], [444, 26],
      [94, 72], [186, 68], [302, 74], [388, 66],
    ];
    for (let i = 0; i < stars.length; i++) {
      const [sx, sy] = stars[i];
      ctx.fillStyle = i % 3 === 0 ? '#fef3c7' : '#cbd5e1';
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }

    // Pale surface dawn moon / sun-crest peeking behind distant spires
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(360, 64, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(360, 64, 10, 0, Math.PI * 2);
    ctx.fill();

    // Distant ruined surface towers & broken gothic arches
    const spires = [
      { x: 44, w: 34, h: 120 },
      { x: 124, w: 26, h: 92 },
      { x: 212, w: 46, h: 148 },
      { x: 304, w: 28, h: 102 },
      { x: 396, w: 38, h: 132 },
    ];
    for (const sp of spires) {
      ctx.fillStyle = '#252c42';
      ctx.fillRect(sp.x, 240 - sp.h, sp.w, sp.h);
      ctx.fillStyle = '#333d59';
      ctx.fillRect(sp.x, 240 - sp.h, 3, sp.h);
      // Ruined jagged top
      ctx.fillStyle = '#18223d';
      ctx.fillRect(sp.x + 6, 240 - sp.h, 6, 8);
      ctx.fillRect(sp.x + sp.w - 10, 240 - sp.h, 5, 12);
    }
  }

  // Background Sanctuary Bench (shared subtle anchor landmark in floor center)
  const bx = 224;
  const by = 222;
  ctx.fillStyle = theme === 'surface' ? '#2c364d' : '#182032';
  ctx.fillRect(bx + 2, by + 6, 3, 10);
  ctx.fillRect(bx + 27, by + 6, 3, 10);
  ctx.fillStyle = theme === 'sanctuary' ? '#523c6e' : theme === 'fungal' ? '#2b5861' : '#2f3d59';
  ctx.fillRect(bx, by + 6, 32, 3);
  ctx.fillStyle = theme === 'surface' ? '#94a3b8' : '#4a5d82';
  ctx.fillRect(bx + 1, by + 6, 30, 1);
  ctx.fillStyle = '#253149';
  ctx.fillRect(bx + 3, by, 26, 2);
  ctx.fillRect(bx + 5, by + 2, 2, 4);
  ctx.fillRect(bx + 15, by - 2, 2, 8);
  ctx.fillRect(bx + 25, by + 2, 2, 4);
  ctx.fillStyle = theme === 'surface' ? '#cbd5e1' : '#536891';
  ctx.fillRect(bx + 14, by - 3, 4, 2);

  cachedBackdropByTheme.set(theme, canvas);
  return canvas;
}

export function buildStageBackground(
  platforms: Platform[],
  hazards: Hazard[],
  theme: ChapterThemeId = 'abyss'
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH;
  canvas.height = GAME_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const st = THEME_STONES[theme] ?? THEME_STONES.abyss;
  const atm = getThemeAtmosphere(theme);

  ctx.drawImage(getCavernBackdrop(theme), 0, 0);

  // Solid Walls, Ceiling, Floors & One-way Platforms
  for (const p of platforms) {
    if (p.kind === 'solid') {
      ctx.fillStyle = st.solidBg;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      for (let ty = p.y; ty < p.y + p.h; ty += 16) {
        for (let tx = p.x; tx < p.x + p.w; tx += 16) {
          const bw = Math.min(16, p.x + p.w - tx);
          const bh = Math.min(16, p.y + p.h - ty);
          const odd = (Math.floor(tx / 16) + Math.floor(ty / 16)) % 2 === 0;
          drawPixelBrick(
            ctx,
            tx,
            ty,
            bw,
            bh,
            odd ? st.brickOdd : st.brickEven,
            st.brickHighlight,
            st.brickShadow
          );
        }
      }

      if (p.y >= 230 && p.y < 250) {
        ctx.fillStyle = st.floorCap;
        ctx.fillRect(p.x, p.y, p.w, 2);
        ctx.fillStyle = st.floorCapHi;
        ctx.fillRect(p.x, p.y, p.w, 1);
      }
    } else {
      ctx.fillStyle = st.onewayBg;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      for (let tx = p.x; tx < p.x + p.w; tx += 16) {
        const bw = Math.min(16, p.x + p.w - tx);
        drawPixelBrick(ctx, tx, p.y, bw, p.h, st.onewayBase, st.onewayHi, st.onewayShadow);
      }
      ctx.fillStyle = st.onewayDrop;
      ctx.fillRect(p.x + 4, p.y + p.h, p.w - 8, 2);
    }
  }

  // Spike pits (supports arbitrary pit widths!)
  for (const h of hazards) {
    const bedY = 252;

    ctx.fillStyle = st.pitBg;
    ctx.fillRect(h.x, 238, h.w, bedY - 238);

    for (let tx = h.x; tx < h.x + h.w; tx += 16) {
      const bw = Math.min(16, h.x + h.w - tx);
      drawPixelBrick(ctx, tx, bedY, bw, GAME_HEIGHT - bedY, st.bedOdd, st.bedHi, st.bedShadow);
    }
    ctx.fillStyle = st.bedRim;
    ctx.fillRect(h.x, bedY, h.w, 1);

    ctx.fillStyle = '#121826';
    ctx.fillRect(h.x, bedY - 4, h.w, 5);
    ctx.fillStyle = '#1d273d';
    ctx.fillRect(h.x, bedY - 3, h.w, 2);

    const heights = [15, 19, 14, 20, 16];
    const numSpikes = Math.floor(h.w / 8);
    for (let i = 0; i < numSpikes; i++) {
      const sx = h.x + i * 8;
      const spikeH = heights[i % heights.length];
      const tipY = bedY - spikeH;

      for (let row = 0; row < spikeH; row++) {
        const t = row / spikeH;
        const halfW = Math.max(0, Math.floor(t * 3.8));
        const curY = tipY + row;
        const cx = sx + 4;

        ctx.fillStyle = '#222d44';
        ctx.fillRect(cx - halfW, curY, halfW * 2 + 1, 1);

        if (halfW >= 1) {
          ctx.fillStyle = row < 5 ? '#dbe7f5' : '#6e84ab';
          ctx.fillRect(cx - halfW, curY, 1, 1);
        }
        if (halfW >= 2) {
          ctx.fillStyle = '#0f1524';
          ctx.fillRect(cx + halfW, curY, 1, 1);
        }
      }

      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(sx + 4, tipY, 1, 2);
    }
  }

  // Lantern Posts tinted to Chapter Theme
  for (const l of LANTERN_POSITIONS) {
    if (l.y < 120) {
      ctx.fillStyle = '#24304a';
      ctx.fillRect(l.x, 16, 2, l.y - 16);
    } else {
      ctx.fillStyle = '#24304a';
      ctx.fillRect(l.x, l.y, 2, 28);
    }
    ctx.fillStyle = '#131929';
    ctx.fillRect(l.x - 3, l.y - 4, 8, 9);
    ctx.fillStyle = st.brickHighlight;
    ctx.fillRect(l.x - 2, l.y - 5, 6, 1);
    ctx.fillRect(l.x - 2, l.y + 5, 6, 1);
    ctx.fillStyle = atm.lanternGlow;
    ctx.fillRect(l.x - 1, l.y - 2, 4, 5);
    ctx.fillStyle = atm.lanternCore;
    ctx.fillRect(l.x, l.y - 1, 2, 3);
  }

  return canvas;
}

export function getArenaBackground(): HTMLCanvasElement {
  if (cachedBg) return cachedBg;
  cachedBg = buildStageBackground(ARENA_PLATFORMS, ARENA_HAZARDS, 'abyss');
  return cachedBg;
}
