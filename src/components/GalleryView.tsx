import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, FlipHorizontal2, Lock, Pause, Play, ZoomIn } from 'lucide-react';
import { sound } from '../game/audio';
import { BESTIARY_ENTRIES, BestiaryStore } from '../game/bestiary';
import { getSprites } from '../game/sprites';
import { EnemyKind } from '../game/types';

export interface SpritePose {
  id: string;
  label: string;
  frames: string[];
  fps: number;
}

export const ENEMY_GALLERY_POSES: Record<EnemyKind, SpritePose[]> = {
  crawlid: [
    { id: 'patrol', label: 'Patrulha', frames: ['crawlid_1', 'crawlid_2'], fps: 6 },
    { id: 'frame1', label: 'Quadro 1', frames: ['crawlid_1'], fps: 1 },
    { id: 'frame2', label: 'Quadro 2', frames: ['crawlid_2'], fps: 1 },
  ],
  vengefly: [
    { id: 'fly', label: 'Voo', frames: ['vengefly_1', 'vengefly_2'], fps: 10 },
    { id: 'wings_up', label: 'Asas Altas', frames: ['vengefly_1'], fps: 1 },
    { id: 'wings_down', label: 'Asas Baixas', frames: ['vengefly_2'], fps: 1 },
  ],
  aspid: [
    { id: 'hover', label: 'Pairar', frames: ['aspid_1', 'aspid_2'], fps: 9 },
    { id: 'frame1', label: 'Quadro 1', frames: ['aspid_1'], fps: 1 },
    { id: 'frame2', label: 'Quadro 2', frames: ['aspid_2'], fps: 1 },
  ],
  husk: [
    { id: 'idle', label: 'Guarda', frames: ['husk_1', 'husk_2'], fps: 2.8 },
    { id: 'walk', label: 'Marcha', frames: ['husk_walk_1', 'husk_walk_2'], fps: 7 },
    { id: 'windup', label: 'Preparação', frames: ['husk_windup'], fps: 1 },
    { id: 'leap', label: 'Salto', frames: ['husk_leap'], fps: 1 },
  ],
  boss: [
    { id: 'idle', label: 'Postura', frames: ['boss_idle', 'boss_idle_2'], fps: 2.8 },
    { id: 'windup', label: 'Preparação', frames: ['boss_windup', 'boss_windup_2'], fps: 8 },
    { id: 'jump', label: 'Salto', frames: ['boss_jump', 'boss_fall_slam'], fps: 2.5 },
    { id: 'dash', label: 'Investida', frames: ['boss_dash_windup', 'boss_dash_1', 'boss_dash_2'], fps: 6 },
    { id: 'rain', label: 'Chuva', frames: ['boss_rain_call', 'boss_windup_2'], fps: 5 },
    { id: 'slam', label: 'Impacto', frames: ['boss_slam', 'boss_slam_2'], fps: 5 },
    { id: 'stagger', label: 'Atordoado', frames: ['boss_stagger', 'boss_stagger_2'], fps: 4 },
  ],
  broken_vessel: [
    { id: 'idle', label: 'Postura', frames: ['bv_idle_1', 'bv_idle_2'], fps: 3.4 },
    { id: 'windup', label: 'Preparação', frames: ['bv_windup'], fps: 1 },
    { id: 'dash', label: 'Investida', frames: ['bv_dash'], fps: 1 },
    { id: 'jump', label: 'Salto', frames: ['bv_jump'], fps: 1 },
    { id: 'cast', label: 'Erupção', frames: ['bv_cast', 'bv_idle_1'], fps: 4 },
    { id: 'stagger', label: 'Atordoado', frames: ['bv_stagger'], fps: 1 },
  ],
  nailmaster: [
    { id: 'idle', label: 'Oro & Mato', frames: ['nm_idle_1', 'nm_idle_2'], fps: 2.8 },
    { id: 'windup', label: 'Preparação', frames: ['nm_windup', 'nm_idle_1'], fps: 2 },
    { id: 'dash', label: 'Corte Veloz', frames: ['nm_dash'], fps: 1 },
    { id: 'slash', label: 'Ciclone', frames: ['nm_slash', 'nm_windup'], fps: 4 },
    { id: 'stagger', label: 'Atordoado', frames: ['nm_stagger'], fps: 1 },
  ],
  hollow_vessel: [
    { id: 'idle', label: 'Postura', frames: ['hv_idle_1', 'hv_idle_2'], fps: 2.6 },
    { id: 'windup', label: 'Preparação', frames: ['hv_windup'], fps: 1 },
    { id: 'lunge', label: 'Estocada', frames: ['hv_lunge'], fps: 1 },
    { id: 'jump', label: 'Salto', frames: ['hv_jump'], fps: 1 },
    { id: 'cast', label: 'Infecção', frames: ['hv_cast', 'hv_idle_1'], fps: 4 },
    { id: 'stagger', label: 'Atordoado', frames: ['hv_stagger'], fps: 1 },
  ],
};

interface SpriteBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

const opaqueBoundsCache = new WeakMap<HTMLCanvasElement, SpriteBounds>();

function getOpaqueBounds(source: HTMLCanvasElement): SpriteBounds {
  const cached = opaqueBoundsCache.get(source);
  if (cached) return cached;
  const ctx = source.getContext('2d');
  if (!ctx) return { x: 0, y: 0, w: source.width, h: source.height };
  const { data, width, height } = ctx.getImageData(0, 0, source.width, source.height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      if (data[(py * width + px) * 4 + 3] > 0) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
    }
  }
  const result =
    maxX >= minX && maxY >= minY
      ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
      : { x: 0, y: 0, w: source.width, h: source.height };
  opaqueBoundsCache.set(source, result);
  return result;
}

function getTwinSpriteKey(oroKey: string): string {
  return oroKey.startsWith('nm_') ? `nm2_${oroKey.slice(3)}` : oroKey;
}

function GalleryThumbCanvas({
  spriteKey,
  kind,
  unlocked,
}: {
  spriteKey: string;
  kind: EnemyKind;
  unlocked: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sprites = getSprites();
    const sp = sprites[spriteKey];
    if (!sp) return;
    ctx.imageSmoothingEnabled = false;

    if (kind === 'nailmaster') {
      const sp2 = sprites[getTwinSpriteKey(spriteKey)] ?? sp;
      const b1 = getOpaqueBounds(sp.normal);
      const b2 = getOpaqueBounds(sp2.flipped);
      // Position Oro (facing right) and Mato (facing left) so Greatnails cross in center with zero clipping
      const gapOffset = 20;
      const totalSpanW = gapOffset + sp2.w;
      const dxBase = Math.floor((canvas.width - totalSpanW) / 2);
      const dyBase = Math.floor((canvas.height - Math.max(b1.h, b2.h)) / 2) - b1.y;
      ctx.drawImage(sp.normal, dxBase, dyBase);
      ctx.drawImage(sp2.flipped, dxBase + gapOffset, dyBase);
      return;
    }

    const bounds = getOpaqueBounds(sp.normal);
    const scale = Math.max(
      1,
      Math.min(
        2,
        Math.floor((canvas.width - 4) / bounds.w),
        Math.floor((canvas.height - 4) / bounds.h)
      )
    );
    const drawW = bounds.w * scale;
    const drawH = bounds.h * scale;
    const dx = Math.floor((canvas.width - drawW) / 2);
    const dy = Math.floor((canvas.height - drawH) / 2);
    ctx.drawImage(
      sp.normal,
      bounds.x,
      bounds.y,
      bounds.w,
      bounds.h,
      dx,
      dy,
      drawW,
      drawH
    );
  }, [spriteKey, kind]);

  return (
    <canvas
      ref={ref}
      width={58}
      height={54}
      className={`pixel-canvas block shrink-0 ${
        unlocked ? 'opacity-100' : 'brightness-0 opacity-25'
      }`}
      aria-hidden="true"
    />
  );
}

export type GalleryNavAction = 'up' | 'down' | 'left' | 'right' | 'confirm';

interface GalleryViewProps {
  bestiary: BestiaryStore;
  onBack: () => void;
  onStartGame: () => void;
  navRef?: React.MutableRefObject<((action: GalleryNavAction) => void) | null>;
}

export function GalleryView({ bestiary, onBack, onStartGame, navRef }: GalleryViewProps) {
  const firstUnlockedKind = useMemo(() => {
    const found = BESTIARY_ENTRIES.find((e) => (bestiary[e.kind]?.defeated ?? 0) > 0);
    return found?.kind ?? BESTIARY_ENTRIES[0].kind;
  }, [bestiary]);

  const [selectedKind, setSelectedKind] = useState<EnemyKind>(firstUnlockedKind);
  const [poseIdx, setPoseIdx] = useState(0);
  const [animated, setAnimated] = useState(true);
  const [flipX, setFlipX] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<1 | 2 | 3>(2);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedEntry =
    BESTIARY_ENTRIES.find((e) => e.kind === selectedKind) ?? BESTIARY_ENTRIES[0];
  const selectedRec = bestiary[selectedEntry.kind] ?? { encountered: false, defeated: 0 };
  const isSelectedUnlocked = selectedRec.defeated > 0;
  const poses = ENEMY_GALLERY_POSES[selectedEntry.kind];
  const activePose = poses[poseIdx] ?? poses[0];

  const unlockedTotal = BESTIARY_ENTRIES.filter(
    (entry) => (bestiary[entry.kind]?.defeated ?? 0) > 0
  ).length;

  useEffect(() => {
    setPoseIdx(0);
  }, [selectedKind]);

  useEffect(() => {
    if (!navRef) return;
    navRef.current = (action: GalleryNavAction) => {
      if (action === 'up' || action === 'down') {
        const curIdx = BESTIARY_ENTRIES.findIndex((e) => e.kind === selectedKind);
        const delta = action === 'up' ? -1 : 1;
        const nextIdx = (Math.max(0, curIdx) + delta + BESTIARY_ENTRIES.length) % BESTIARY_ENTRIES.length;
        sound.playMenuMove();
        setSelectedKind(BESTIARY_ENTRIES[nextIdx].kind);
      } else if (action === 'left' || action === 'right') {
        if (!isSelectedUnlocked || poses.length <= 1) return;
        const delta = action === 'left' ? -1 : 1;
        sound.playMenuMove();
        setPoseIdx((prev) => (prev + delta + poses.length) % poses.length);
      } else if (action === 'confirm') {
        if (isSelectedUnlocked) {
          sound.playMenuMove();
          setAnimated((prev) => !prev);
        } else if (unlockedTotal === 0) {
          onStartGame();
        }
      }
    };
    return () => {
      navRef.current = null;
    };
  }, [navRef, selectedKind, isSelectedUnlocked, poses.length, unlockedTotal, onStartGame]);

  const isTwinBoss = selectedEntry.kind === 'nailmaster';
  const firstFrameSprite = getSprites()[activePose.frames[0]];
  const firstFrameBounds = useMemo(() => {
    if (!firstFrameSprite) return null;
    return getOpaqueBounds(firstFrameSprite.normal);
  }, [firstFrameSprite]);

  const twinStageSpanPx = 68;
  const maxFitScale = firstFrameSprite && firstFrameBounds
    ? Math.max(
        1,
        Math.min(
          Math.floor(280 / (isTwinBoss ? twinStageSpanPx : firstFrameBounds.w)),
          Math.floor(204 / firstFrameBounds.h)
        )
      )
    : 4;

  const targetScale = useMemo(() => {
    if (!firstFrameSprite) return 4;
    if (isTwinBoss) {
      const desired = zoomLevel === 1 ? 2 : zoomLevel === 2 ? 3 : 4;
      return Math.min(desired, maxFitScale);
    }
    if (firstFrameSprite.w >= 40) {
      return zoomLevel === 1 ? 2 : zoomLevel === 2 ? 3 : Math.min(4, maxFitScale);
    }
    const desired = zoomLevel === 1 ? 3 : zoomLevel === 2 ? 5 : 7;
    return Math.min(desired, maxFitScale);
  }, [firstFrameSprite, isTwinBoss, zoomLevel, maxFitScale]);

  useEffect(() => {
    let rafId = 0;
    const startMs = performance.now();

    const drawFrame = (nowMs: number) => {
      const canvas = stageCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sprites = getSprites();
      const frameIndex =
        animated && activePose.frames.length > 1
          ? Math.floor(((nowMs - startMs) / 1000) * activePose.fps) % activePose.frames.length
          : 0;
      const spriteKey = activePose.frames[frameIndex] ?? selectedEntry.spriteKey;
      const sp = sprites[spriteKey];
      if (!sp) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      if (isTwinBoss) {
        const twinFrameIdx =
          animated && activePose.frames.length > 1
            ? (frameIndex + 1) % activePose.frames.length
            : 0;
        const twinBaseKey = activePose.frames[twinFrameIdx] ?? spriteKey;
        const sp2 = sprites[getTwinSpriteKey(twinBaseKey)] ?? sp;

        const img1 = flipX ? sp.flipped : sp.normal;
        const img2 = flipX ? sp2.normal : sp2.flipped;
        const b1 = getOpaqueBounds(img1);
        const b2 = getOpaqueBounds(img2);
        const gapPx = 8;
        const totalW = (b1.w + gapPx + b2.w) * targetScale;
        const maxH = Math.max(b1.h, b2.h) * targetScale;
        const startX = Math.floor((canvas.width - totalW) / 2);
        const baseBottomY = Math.floor((canvas.height + maxH) / 2);

        const x1 = startX;
        const y1 = baseBottomY - b1.h * targetScale;
        const x2 = startX + (b1.w + gapPx) * targetScale;
        const y2 = baseBottomY - b2.h * targetScale;

        // Ground pedestal shadow spanning Oro & Mato
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(
          startX - 6,
          baseBottomY - Math.max(2, Math.floor(targetScale * 0.6)),
          totalW + 12,
          Math.max(3, Math.floor(targetScale * 1.1))
        );

        ctx.drawImage(
          img1,
          b1.x,
          b1.y,
          b1.w,
          b1.h,
          x1,
          y1,
          b1.w * targetScale,
          b1.h * targetScale
        );
        ctx.drawImage(
          img2,
          b2.x,
          b2.y,
          b2.w,
          b2.h,
          x2,
          y2,
          b2.w * targetScale,
          b2.h * targetScale
        );
      } else {
        const img = flipX ? sp.flipped : sp.normal;
        const bounds = getOpaqueBounds(img);
        const drawW = bounds.w * targetScale;
        const drawH = bounds.h * targetScale;
        const dx = Math.floor((canvas.width - drawW) / 2);
        const dy = Math.floor((canvas.height - drawH) / 2);

        // Subtle ground pedestal shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(
          dx - 6,
          dy + drawH - Math.max(2, Math.floor(targetScale * 0.6)),
          drawW + 12,
          Math.max(3, Math.floor(targetScale * 1.1))
        );

        ctx.drawImage(
          img,
          bounds.x,
          bounds.y,
          bounds.w,
          bounds.h,
          dx,
          dy,
          drawW,
          drawH
        );
      }

      if (animated && activePose.frames.length > 1) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(startMs);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [activePose, animated, flipX, isTwinBoss, targetScale, selectedEntry.spriteKey]);

  return (
    <div className="w-full max-w-4xl">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
            Galeria de Sprites
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Inspecione em escala ampliada a pixel art dos inimigos já derrotados na arena.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="gothic-plaque inline-flex items-center gap-1.5 px-4 py-2 rounded-xs text-xs font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>
      </div>

      {/* Summary bar */}
      <div className="bg-[#080d18]/90 border border-slate-800 rounded-lg px-5 py-3 mb-4">
        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm mb-2">
          <span className="text-slate-300 font-medium">Acervo da Arena</span>
          <span className="font-mono-num text-sky-200 font-semibold">
            {unlockedTotal}/{BESTIARY_ENTRIES.length} desbloqueados
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-900 rounded-sm overflow-hidden border border-slate-800">
          <div
            className="h-full bg-sky-300 transition-all duration-200"
            style={{ width: `${(unlockedTotal / BESTIARY_ENTRIES.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4 items-stretch">
        {/* Creature Selector List */}
        <div className="flex flex-col gap-2">
          {BESTIARY_ENTRIES.map((entry) => {
            const rec = bestiary[entry.kind] ?? { encountered: false, defeated: 0 };
            const unlocked = rec.defeated > 0;
            const active = entry.kind === selectedEntry.kind;
            return (
              <button
                key={entry.kind}
                type="button"
                onClick={() => {
                  sound.playMenuMove();
                  setSelectedKind(entry.kind);
                }}
                className={`bestiary-card group w-full text-left p-2.5 rounded-lg border flex items-center gap-3 cursor-pointer ${
                  active
                    ? 'bg-slate-800/75 border-sky-300/75 text-white shadow-[0_0_16px_rgba(125,211,252,0.14)]'
                    : unlocked
                      ? 'bg-[#080d18]/90 border-slate-800 text-slate-200 hover:border-sky-300/55 hover:bg-[#0d1527]'
                      : 'bg-[#080d18]/65 border-slate-800/80 text-slate-400 hover:border-slate-600'
                }`}
              >
                <div className="bestiary-creature-frame w-16 h-14 rounded-md bg-[#050811] border border-slate-800 flex items-center justify-center shrink-0">
                  <div
                    aria-hidden="true"
                    className={`bestiary-creature-glow pointer-events-none absolute inset-0 ${
                      unlocked
                        ? 'bg-[radial-gradient(circle_at_center,rgba(125,211,252,0.24)_0%,rgba(56,189,248,0.06)_55%,transparent_80%)]'
                        : 'bg-[radial-gradient(circle_at_center,rgba(148,163,184,0.16)_0%,transparent_75%)]'
                    }`}
                  />
                  <div
                    className={`bestiary-creature-sprite relative z-10 ${
                      unlocked
                        ? 'bestiary-creature-sprite-unlocked'
                        : 'bestiary-creature-sprite-locked'
                    }`}
                  >
                    <GalleryThumbCanvas
                      spriteKey={entry.spriteKey}
                      kind={entry.kind}
                      unlocked={unlocked}
                    />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-display text-sm font-bold truncate">
                      {unlocked ? entry.name : 'Bloqueado'}
                    </span>
                    {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                    {unlocked ? `${rec.defeated} ${rec.defeated === 1 ? 'abate' : 'abates'}` : 'Derrote para liberar'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Enlarged Pixel-Art Stage */}
        <div className="bg-[#080d18]/92 border border-slate-800 rounded-lg p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                  {isSelectedUnlocked ? selectedEntry.name : 'Espécime Não Derrotado'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isSelectedUnlocked
                    ? `${selectedEntry.habitat} · ${selectedRec.defeated} derrotados`
                    : 'Derrote este inimigo na arena para examinar seus quadros em pixel art.'}
                </p>
              </div>

              {isSelectedUnlocked && firstFrameSprite && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setAnimated((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-[#050811] border border-slate-700 text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer"
                  >
                    {animated ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{animated ? 'Pausar' : 'Animar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setFlipX((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                      flipX
                        ? 'bg-sky-950/60 border-sky-400/70 text-sky-200'
                        : 'bg-[#050811] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                    <span>Espelhar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setZoomLevel((prev) => (prev === 1 ? 2 : prev === 2 ? 3 : 1));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-mono-num bg-[#050811] border border-slate-700 text-sky-200 hover:border-sky-400/60 cursor-pointer"
                  >
                    <ZoomIn className="w-3 h-3" />
                    <span>{targetScale}×</span>
                  </button>
                </div>
              )}
            </div>

            {/* Pixel Pedestal Viewport */}
            <div className="relative h-56 sm:h-60 rounded-lg bg-[radial-gradient(circle_at_center,rgba(30,41,59,0.38)_0%,rgba(5,8,17,0.98)_75%)] border border-slate-800/90 flex items-center justify-center overflow-hidden">
              {/* Subtle pixel grid overlay for craft aesthetic */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                }}
              />

              <canvas
                ref={stageCanvasRef}
                width={300}
                height={220}
                className={`pixel-canvas relative z-10 block transition-all duration-150 ${
                  isSelectedUnlocked ? 'opacity-100' : 'brightness-0 opacity-20'
                }`}
                aria-label={
                  isSelectedUnlocked
                    ? `Sprite ampliado de ${selectedEntry.name}`
                    : 'Sprite bloqueado'
                }
              />

              {!isSelectedUnlocked && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-6">
                  <Lock className="w-6 h-6 text-slate-400 mb-2" />
                  <p className="text-xs sm:text-sm text-slate-200 font-medium">
                    Inimigo ainda não derrotado
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                    {unlockedTotal === 0
                      ? 'Vença criaturas na arena para liberar seus sprites em tamanho ampliado aqui.'
                      : 'Derrote este exemplar pelo menos uma vez na arena para liberar sua inspeção.'}
                  </p>
                  {unlockedTotal === 0 && (
                    <button
                      type="button"
                      onClick={onStartGame}
                      className="mt-3 px-4 py-1.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-xs hover:bg-sky-200 transition-colors cursor-pointer"
                    >
                      Iniciar Jogo
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Pose & Frame Selector + Original Pixel Metrics */}
          <div className="mt-3 pt-3 border-t border-slate-800/90 flex flex-col gap-2.5">
            {isSelectedUnlocked ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  {poses.map((pose, idx) => (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => {
                        sound.playMenuMove();
                        setPoseIdx(idx);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                        idx === poseIdx
                          ? 'bg-sky-400/15 border-sky-300/75 text-sky-100'
                          : 'bg-[#050811] border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      {pose.label}
                    </button>
                  ))}
                </div>
                {firstFrameSprite && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-slate-400">
                    <span>
                      Matriz original:{' '}
                      {isTwinBoss
                        ? `2×(${firstFrameSprite.w}×${firstFrameSprite.h} px)`
                        : `${firstFrameSprite.w}×${firstFrameSprite.h} px`}{' '}
                      · Escala inteira {targetScale}×
                    </span>
                    <span>
                      Quadros da pose: {activePose.frames.length}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="text-[11px] font-mono-num text-slate-500">
                Selecione qualquer criatura derrotada à esquerda para alternar poses e zoom.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
