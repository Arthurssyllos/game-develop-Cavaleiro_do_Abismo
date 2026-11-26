import { GAME_HEIGHT, GAME_WIDTH, Hazard, Platform } from './types';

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

export function getArenaBackground(): HTMLCanvasElement {
  if (cachedBg) return cachedBg;

  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH;
  canvas.height = GAME_HEIGHT;
  const ctx = canvas.getContext('2d')!;

  // 1. Deep cavern vertical gradient bands (pixel-art stepped shading)
  const bands = [
    { y: 0, h: 50, color: '#05070e' },
    { y: 50, h: 60, color: '#080c17' },
    { y: 110, h: 60, color: '#0b1120' },
    { y: 170, h: 70, color: '#0e1628' },
    { y: 240, h: 30, color: '#070a12' },
  ];
  for (const b of bands) {
    ctx.fillStyle = b.color;
    ctx.fillRect(0, b.y, GAME_WIDTH, b.h);
  }

  // 2. Distant Gothic Cathedral Arches
  ctx.fillStyle = '#111a2e';
  const archCenters = [88, 240, 392];
  for (const cx of archCenters) {
    // Pillar silhouettes
    ctx.fillRect(cx - 46, 36, 12, 204);
    ctx.fillRect(cx + 34, 36, 12, 204);
    // Pointed arch ribs
    for (let i = 0; i < 38; i++) {
      const archH = Math.floor(Math.sqrt(Math.max(0, 38 * 38 - i * i)) * 0.75);
      ctx.fillRect(cx - i, 44 - Math.floor(archH * 0.5), 1, archH);
      ctx.fillRect(cx + i, 44 - Math.floor(archH * 0.5), 1, archH);
    }
    // Inner arch recess
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(cx - 32, 56, 64, 182);
    ctx.fillStyle = '#111a2e';
    // Carved vertical stone tracery
    ctx.fillStyle = '#152038';
    ctx.fillRect(cx - 1, 56, 2, 182);
    ctx.fillRect(cx - 18, 72, 1, 166);
    ctx.fillRect(cx + 17, 72, 1, 166);
    ctx.fillStyle = '#111a2e';
  }

  // 3. Hanging Iron Chains in background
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

  // 4. Ceiling Stalactites
  for (let x = 22; x < GAME_WIDTH - 24; x += 18) {
    const h = 6 + ((x * 7) % 13);
    const w = 4 + ((x * 3) % 5);
    ctx.fillStyle = '#172138';
    for (let row = 0; row < h; row++) {
      const curW = Math.max(1, Math.floor(w * (1 - row / h)));
      ctx.fillRect(x + Math.floor((w - curW) / 2), 16 + row, curW, 1);
    }
  }

  // 5. Background Sanctuary Bench (center-left of center stone floor)
  const bx = 224;
  const by = 222;
  // Bench iron legs & armrests
  ctx.fillStyle = '#182032';
  ctx.fillRect(bx + 2, by + 6, 3, 10);
  ctx.fillRect(bx + 27, by + 6, 3, 10);
  // Bench seat
  ctx.fillStyle = '#2f3d59';
  ctx.fillRect(bx, by + 6, 32, 3);
  ctx.fillStyle = '#4a5d82';
  ctx.fillRect(bx + 1, by + 6, 30, 1);
  // Ornate backrest
  ctx.fillStyle = '#253149';
  ctx.fillRect(bx + 3, by, 26, 2);
  ctx.fillRect(bx + 5, by + 2, 2, 4);
  ctx.fillRect(bx + 15, by - 2, 2, 8);
  ctx.fillRect(bx + 25, by + 2, 2, 4);
  ctx.fillStyle = '#536891';
  ctx.fillRect(bx + 14, by - 3, 4, 2);

  // 6. Solid Walls, Ceiling & Floor Tiles
  for (const p of ARENA_PLATFORMS) {
    if (p.kind === 'solid') {
      // Base dark rock
      ctx.fillStyle = '#141b2d';
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Tiled stone blocks
      for (let ty = p.y; ty < p.y + p.h; ty += 16) {
        for (let tx = p.x; tx < p.x + p.w; tx += 16) {
          const bw = Math.min(16, p.x + p.w - tx);
          const bh = Math.min(16, p.y + p.h - ty);
          const odd = ((tx + ty) / 16) % 2 === 0;
          drawPixelBrick(
            ctx,
            tx,
            ty,
            bw,
            bh,
            odd ? '#1b253d' : '#172035',
            '#2e3e63',
            '#0b101c'
          );
        }
      }

      // Top mossy/chiseled trim on floor blocks
      if (p.y >= 230) {
        ctx.fillStyle = '#40547d';
        ctx.fillRect(p.x, p.y, p.w, 2);
        ctx.fillStyle = '#5a74a8';
        ctx.fillRect(p.x, p.y, p.w, 1);
      }
    } else {
      // One-way ancient stone platforms
      ctx.fillStyle = '#1a233b';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      for (let tx = p.x; tx < p.x + p.w; tx += 16) {
        const bw = Math.min(16, p.x + p.w - tx);
        drawPixelBrick(ctx, tx, p.y, bw, p.h, '#222f4d', '#495f8f', '#0d1322');
      }
      // Subtle under-arch bevels
      ctx.fillStyle = '#101728';
      ctx.fillRect(p.x + 4, p.y + p.h, p.w - 8, 2);
    }
  }

  // 7. Spike pits (anchored in a recessed stone bed with jagged Hallownest thorns)
  for (const h of ARENA_HAZARDS) {
    const bedY = 252;

    // Recessed dark stone back-wall of the pit
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(h.x, 238, h.w, bedY - 238);

    // Solid sunken stone floor bed at the bottom of the pit (252..270)
    for (let tx = h.x; tx < h.x + h.w; tx += 16) {
      const bw = Math.min(16, h.x + h.w - tx);
      drawPixelBrick(ctx, tx, bedY, bw, GAME_HEIGHT - bedY, '#161e31', '#283656', '#090d17');
    }
    ctx.fillStyle = '#33456b';
    ctx.fillRect(h.x, bedY, h.w, 1);

    // Tangled dark root/iron base anchored across the stone bed
    ctx.fillStyle = '#121826';
    ctx.fillRect(h.x, bedY - 4, h.w, 5);
    ctx.fillStyle = '#1d273d';
    ctx.fillRect(h.x, bedY - 3, h.w, 2);

    // Overlapping jagged pixel spikes rooted firmly into the stone bed
    const heights = [15, 19, 14, 20, 16];
    for (let i = 0; i < 5; i++) {
      const sx = h.x + i * 8;
      const spikeH = heights[i % heights.length];
      const tipY = bedY - spikeH;

      // Wide anchored base merging into bedY
      for (let row = 0; row < spikeH; row++) {
        const t = row / spikeH; // 0 at tip, 1 at base
        const halfW = Math.max(0, Math.floor(t * 3.8));
        const curY = tipY + row;
        const cx = sx + 4;

        // Dark steel body
        ctx.fillStyle = '#222d44';
        ctx.fillRect(cx - halfW, curY, halfW * 2 + 1, 1);

        // Left bevel highlight
        if (halfW >= 1) {
          ctx.fillStyle = row < 5 ? '#dbe7f5' : '#6e84ab';
          ctx.fillRect(cx - halfW, curY, 1, 1);
        }

        // Right shadow edge
        if (halfW >= 2) {
          ctx.fillStyle = '#0f1524';
          ctx.fillRect(cx + halfW, curY, 1, 1);
        }
      }

      // Crisp metallic tip pixel
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(sx + 4, tipY, 1, 2);
    }
  }

  // 8. Lantern Posts
  for (const l of LANTERN_POSITIONS) {
    // Iron post or hanging chain
    if (l.y < 120) {
      ctx.fillStyle = '#24304a';
      ctx.fillRect(l.x, 16, 2, l.y - 16);
    } else {
      ctx.fillStyle = '#24304a';
      ctx.fillRect(l.x, l.y, 2, 28);
    }
    // Lantern housing
    ctx.fillStyle = '#131929';
    ctx.fillRect(l.x - 3, l.y - 4, 8, 9);
    ctx.fillStyle = '#485d87';
    ctx.fillRect(l.x - 2, l.y - 5, 6, 1);
    ctx.fillRect(l.x - 2, l.y + 5, 6, 1);
    // Glowing Lumafly core
    ctx.fillStyle = '#7bdff2';
    ctx.fillRect(l.x - 1, l.y - 2, 4, 5);
    ctx.fillStyle = '#e0fbfc';
    ctx.fillRect(l.x, l.y - 1, 2, 3);
  }

  cachedBg = canvas;
  return canvas;
}
