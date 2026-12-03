import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Flame,
  Gamepad2,
  Pause,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  AchievementDefinition,
  AchievementId,
  AchievementStore,
  GameAchievementEvent,
  applyAchievementEvent,
  getAchievementProgress,
  loadAchievementStore,
  resetAchievementStore,
  saveAchievementStore,
} from './game/achievements';
import { sound } from './game/audio';
import {
  BESTIARY_ENTRIES,
  BestiaryEvent,
  BestiaryStore,
  applyBestiaryEvent,
  isBestiaryLoreUnlocked,
  loadBestiaryStore,
  resetBestiaryStore,
  saveBestiaryStore,
} from './game/bestiary';
import {
  CHARMS_CATALOG,
  CharmDefinition,
  UnlockedCharmsStore,
  loadUnlockedCharms,
  resetUnlockedCharms,
  unlockStoryChapterCharmInStore,
} from './game/charms';
import { HollowArenaEngine } from './game/engine';
import {
  ConnectedGamepadInfo,
  GamepadPoller,
  detectGamepadProfile,
  formatGamepadLabel,
  getFirstConnectedGamepad,
} from './game/gamepad';
import { haptics, loadHapticsSetting } from './game/haptics';
import {
  SurvivalRecordStore,
  clearStoryCheckpoint,
  loadStoryCheckpoint,
  loadSurvivalRecord,
  saveStoryCheckpoint,
  saveSurvivalRecord,
} from './game/records';
import { ENEMY_GALLERY_POSES, GalleryNavAction, GalleryView } from './components/GalleryView';
import {
  HeroKnightCrest,
  HudSoulCrestOrnament,
  MenuAmbientMotes,
  PixelKnightHead,
  PrimaryMenuPlaque,
  SecondaryMenuPlaque,
  TitleFlourish,
} from './components/MenuOrnaments';
import { getSprites } from './game/sprites';
import {
  StoryCheckpoint,
  CharmId,
  EnemyKind,
  GAME_HEIGHT,
  GAME_WIDTH,
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputState,
  RENDER_SCALE,
  RunConfig,
  TouchControlsMode,
} from './game/types';

type MenuView =
  | 'main'
  | 'mode'
  | 'charms'
  | 'achievements'
  | 'bestiary'
  | 'gallery'
  | 'controls'
  | 'options';

const INITIAL_HUD: HudSnapshot = {
  mode: 'classic',
  hp: 5,
  maxHp: 5,
  soul: 33,
  maxSoul: 99,
  wave: 1,
  totalWaves: 3,
  wavesSurvived: 0,
  waveTitle: 'Encruzilhadas Esquecidas',
  speedMultiplier: 1,
  score: 0,
  kills: 0,
  elapsedSeconds: 0,
  comboCount: 0,
  comboMultiplier: 1,
  comboTimeRemaining: 0,
  comboBrokenSeq: 0,
  comboBrokenMultiplier: 1,
  boss: null,
  bannerText: null,
  bannerId: 0,
  contextualTip: null,
  storyInfo: null,
  campfireInfo: null,
};

const MODES: Array<{ id: GameMode; name: string; summary: string; desc: string }> = [
  {
    id: 'story',
    name: 'Modo História',
    summary: '4 Capítulos · 4 Fases + Chefe cada · Fogueiras · Do Abismo à Superfície',
    desc: 'Suba do Abismo até a Superfície através de 4 capítulos com cenários distintos, enigmas, chefes inéditos e fogueiras para trocar amuletos desbloqueados.',
  },
  {
    id: 'classic',
    name: 'Clássico',
    summary: '3 Ondas · Agressividade Progressiva',
    desc: 'Enfrente as três ondas até o Guardião; quanto mais o tempo passa, mais agressivos ficam os inimigos.',
  },
  {
    id: 'abyss',
    name: 'Fúria do Abismo',
    summary: 'Difícil · Inimigos Reforçados',
    desc: 'Inimigos com mais vida e um chefe mais agressivo para testar seus reflexos.',
  },
  {
    id: 'boss_rush',
    name: 'Duelo Direto',
    summary: '1 Onda · 66 de Alma Inicial',
    desc: 'Entre diretamente no combate contra o Guardião da Encruzilhada.',
  },
  {
    id: 'endless',
    name: 'Desafio de Sobrevivência Infinito',
    summary: 'Ondas Infinitas · Velocidade Crescente',
    desc: 'Enfrente ondas sucessivas que aumentam de velocidade a cada etapa até cair na arena.',
  },
];

const BEGINNER_TIPS_KEY = 'cavaleiro_abismo_dicas_iniciante_v1';
const GAMEPAD_SETTING_KEY = 'cavaleiro_abismo_gamepad_v1';
const TOUCH_CONTROLS_KEY = 'cavaleiro_abismo_touch_v1';
const MUSIC_SETTING_KEY = 'cavaleiro_abismo_musica_v1';

function loadBeginnerTipsSetting(hasClearedBoss: boolean): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return !hasClearedBoss;
  }
  try {
    const saved = window.localStorage.getItem(BEGINNER_TIPS_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return !hasClearedBoss;
}

function saveBeginnerTipsSetting(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(BEGINNER_TIPS_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage access errors
  }
}

function loadGamepadSetting(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    const saved = window.localStorage.getItem(GAMEPAD_SETTING_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage access errors
  }
  return true;
}

function saveGamepadSetting(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(GAMEPAD_SETTING_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage access errors
  }
}

function loadTouchControlsSetting(): TouchControlsMode {
  if (typeof window === 'undefined' || !window.localStorage) return 'auto';
  try {
    const saved = window.localStorage.getItem(TOUCH_CONTROLS_KEY);
    if (saved === 'auto' || saved === 'on' || saved === 'off') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
}

function saveTouchControlsSetting(mode: TouchControlsMode): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TOUCH_CONTROLS_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
}

function loadMusicSetting(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    const saved = window.localStorage.getItem(MUSIC_SETTING_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage access errors
  }
  return true;
}

function saveMusicSetting(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MUSIC_SETTING_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage access errors
  }
}

function detectTouchViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)')?.matches ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      window.innerWidth < 768
  );
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function PixelMaskIcon({
  filled,
  damageState = null,
}: {
  filled: boolean;
  damageState?: 'lost' | 'pulse' | null;
}) {
  const isLost = damageState === 'lost';
  const isPulse = damageState === 'pulse';
  const maskColor = isLost ? '#fca5a5' : filled ? '#f8fafc' : '#1e2738';
  const shadeColor = isLost ? '#f87171' : filled ? '#b6c5dc' : '#121826';
  const outlineColor = isLost ? '#7f1d1d' : filled ? '#050810' : '#090d16';
  const eyeColor = isLost ? '#450a0a' : '#04070e';

  return (
    <PixelKnightHead
      width={25}
      height={22}
      maskColor={maskColor}
      shadeColor={shadeColor}
      outlineColor={outlineColor}
      eyeColor={eyeColor}
      className={`transition-transform duration-150 ${
        isLost
          ? 'mask-damage-flash scale-105 opacity-95 drop-shadow-[0_0_8px_rgba(248,113,113,0.85)]'
          : isPulse
            ? 'mask-damage-pulse scale-100 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]'
            : filled
              ? 'scale-100 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]'
              : 'scale-95 opacity-60 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]'
      }`}
    />
  );
}


function PixelCharmIcon({
  charm,
  active,
  delayMs = 0,
}: {
  charm: CharmId;
  active: boolean;
  delayMs?: number;
}) {
  const fill = active ? '#f8fafc' : '#94a3b8';
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 12 12"
      style={{ animationDelay: `${delayMs}ms` }}
      className={`shrink-0 ${active ? 'charm-breathe-active' : 'charm-breathe'}`}
      aria-hidden="true"
    >
      <rect x="3" y="1" width="6" height="10" fill="#0b1220" />
      <rect x="1" y="3" width="10" height="6" fill="#0b1220" />
      {charm === 'longnail' && (
        <>
          <rect x="5" y="2" width="2" height="7" fill={fill} />
          <rect x="3" y="8" width="6" height="1" fill="#94a3b8" />
          <rect x="5" y="9" width="2" height="2" fill="#64748b" />
        </>
      )}
      {charm === 'soul_catcher' && (
        <>
          <rect x="4" y="3" width="4" height="6" fill="#bae6fd" />
          <rect x="3" y="4" width="6" height="4" fill="#7dd3fc" />
          <rect x="5" y="5" width="2" height="2" fill="#ffffff" />
        </>
      )}
      {charm === 'dashmaster' && (
        <>
          <rect x="2" y="5" width="7" height="2" fill="#93c5fd" />
          <rect x="7" y="3" width="2" height="6" fill={fill} />
          <rect x="9" y="5" width="2" height="2" fill="#ffffff" />
        </>
      )}
      {charm === 'fragile_heart' && (
        <>
          <rect x="2" y="3" width="3" height="3" fill="#fca5a5" />
          <rect x="7" y="3" width="3" height="3" fill="#fca5a5" />
          <rect x="3" y="5" width="6" height="3" fill="#f87171" />
          <rect x="5" y="8" width="2" height="2" fill="#ef4444" />
        </>
      )}
    </svg>
  );
}

function PixelAchievementIcon({
  id,
  unlocked,
  delayMs = 0,
}: {
  id: AchievementId;
  unlocked: boolean;
  delayMs?: number;
}) {
  const primary = unlocked ? '#f8fafc' : '#64748b';
  const accent = unlocked
    ? id === 'radiant_duel' || id === 'abyss_conqueror'
      ? '#fbbf24'
      : '#7dd3fc'
    : '#475569';

  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      style={{ animationDelay: `${delayMs}ms` }}
      className={`shrink-0 ${unlocked ? 'charm-breathe-active' : 'charm-breathe'}`}
      aria-hidden="true"
    >
      <rect x="2" y="1" width="8" height="10" fill="#0b1220" />
      <rect x="1" y="2" width="10" height="8" fill="#0b1220" />
      {id === 'first_slay' && (
        <>
          <rect x="5" y="2" width="2" height="6" fill={primary} />
          <rect x="3" y="7" width="6" height="1" fill={accent} />
          <rect x="5" y="8" width="2" height="2" fill={accent} />
        </>
      )}
      {id === 'pogo_acolyte' && (
        <>
          <rect x="5" y="2" width="2" height="4" fill={primary} />
          <rect x="4" y="5" width="4" height="1" fill={accent} />
          <rect x="3" y="8" width="2" height="2" fill={accent} />
          <rect x="7" y="8" width="2" height="2" fill={accent} />
        </>
      )}
      {id === 'soul_weaver' && (
        <>
          <rect x="3" y="4" width="6" height="4" fill={accent} />
          <rect x="4" y="3" width="4" height="6" fill={accent} />
          <rect x="5" y="5" width="2" height="2" fill={primary} />
        </>
      )}
      {id === 'guardian_slayer' && (
        <>
          <rect x="2" y="3" width="2" height="3" fill={accent} />
          <rect x="8" y="3" width="2" height="3" fill={accent} />
          <rect x="3" y="5" width="6" height="4" fill={primary} />
          <rect x="4" y="6" width="1" height="2" fill="#05070d" />
          <rect x="7" y="6" width="1" height="2" fill="#05070d" />
        </>
      )}
      {id === 'radiant_duel' && (
        <>
          <rect x="5" y="1" width="2" height="10" fill={accent} />
          <rect x="1" y="5" width="10" height="2" fill={accent} />
          <rect x="4" y="4" width="4" height="4" fill={primary} />
        </>
      )}
      {id === 'abyss_conqueror' && (
        <>
          <rect x="2" y="3" width="2" height="4" fill={accent} />
          <rect x="5" y="2" width="2" height="5" fill={primary} />
          <rect x="8" y="3" width="2" height="4" fill={accent} />
          <rect x="2" y="7" width="8" height="2" fill={accent} />
        </>
      )}
    </svg>
  );
}

function PixelTipIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
      <rect x="3" y="0" width="4" height="1" fill="#485d87" />
      <rect x="2" y="1" width="6" height="6" fill="#131929" />
      <rect x="3" y="2" width="4" height="4" fill="#7bdff2" />
      <rect x="4" y="3" width="2" height="2" fill="#ffffff" />
      <rect x="3" y="7" width="4" height="1" fill="#485d87" />
      <rect x="4" y="8" width="2" height="2" fill="#334155" />
    </svg>
  );
}

function PixelCreaturePreview({
  kind,
  spriteKey,
  unlocked,
}: {
  kind: EnemyKind;
  spriteKey: string;
  unlocked: boolean;
}) {
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const pose = ENEMY_GALLERY_POSES[kind]?.[0];
    const frames = pose?.frames?.length ? pose.frames : [spriteKey];
    const fps = pose?.fps ?? 3;
    let rafId = 0;
    const startMs = performance.now();

    const drawFrame = (nowMs: number) => {
      const canvas = previewRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sprites = getSprites();
      const frameIdx =
        unlocked && frames.length > 1
          ? Math.floor(((nowMs - startMs) / 1000) * fps) % frames.length
          : 0;
      const key = frames[frameIdx] ?? spriteKey;
      const sp = sprites[key] ?? sprites[spriteKey];
      if (!sp) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      const scale = Math.max(
        1,
        Math.min(2, Math.floor(canvas.width / sp.w), Math.floor(canvas.height / sp.h))
      );
      const drawW = sp.w * scale;
      const drawH = sp.h * scale;
      const dx = Math.floor((canvas.width - drawW) / 2);
      const dy = Math.floor((canvas.height - drawH) / 2);
      ctx.drawImage(sp.normal, dx, dy, drawW, drawH);

      if (unlocked && frames.length > 1) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(startMs);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [kind, spriteKey, unlocked]);

  return (
    <div className="bestiary-creature-frame w-15 h-14 rounded-md bg-[#050811] border border-slate-800/90 flex items-center justify-center shrink-0">
      <div
        aria-hidden="true"
        className={`bestiary-creature-glow pointer-events-none absolute inset-0 ${
          unlocked
            ? 'bg-[radial-gradient(circle_at_center,rgba(125,211,252,0.24)_0%,rgba(56,189,248,0.06)_55%,transparent_80%)]'
            : 'bg-[radial-gradient(circle_at_center,rgba(148,163,184,0.16)_0%,transparent_75%)]'
        }`}
      />
      <canvas
        ref={previewRef}
        width={56}
        height={52}
        className={`pixel-canvas bestiary-creature-sprite relative z-10 block ${
          unlocked
            ? 'bestiary-creature-sprite-unlocked opacity-100'
            : 'bestiary-creature-sprite-locked brightness-0 opacity-30'
        }`}
        aria-hidden="true"
      />
    </div>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HollowArenaEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [soulSurgeKey, setSoulSurgeKey] = useState(0);
  const [healPulseKey, setHealPulseKey] = useState(0);
  const [damagePulse, setDamagePulse] = useState<{ key: number; fromHp: number } | null>(null);
  const damagePulseKeyRef = useRef(0);
  const damageTimerRef = useRef<number | null>(null);
  const [comboBrokenAlert, setComboBrokenAlert] = useState<{
    seq: number;
    multiplier: number;
  } | null>(null);
  const lastComboBrokenSeqRef = useRef(0);
  const comboBrokenTimerRef = useRef<number | null>(null);
  const prevSoulRef = useRef(INITIAL_HUD.soul);
  const prevHpRef = useRef(INITIAL_HUD.hp);
  const [menuView, setMenuView] = useState<MenuView>('main');
  const [menuCursor, setMenuCursor] = useState(0);
  const [titleVisible, setTitleVisible] = useState(false);
  const [menuEntered, setMenuEntered] = useState(false);

  const [unlockedCharms, setUnlockedCharms] = useState<UnlockedCharmsStore>(() =>
    loadUnlockedCharms()
  );
  const unlockedCharmsRef = useRef<UnlockedCharmsStore>(unlockedCharms);

  const [runConfig, setRunConfig] = useState<RunConfig>({
    mode: 'classic',
    charm: 'longnail',
  });

  const [achievements, setAchievements] = useState<AchievementStore>(() => loadAchievementStore());
  const achievementStoreRef = useRef<AchievementStore>(achievements);

  const [bestiary, setBestiary] = useState<BestiaryStore>(() => loadBestiaryStore());
  const bestiaryStoreRef = useRef<BestiaryStore>(bestiary);
  const [confirmResetBestiary, setConfirmResetBestiary] = useState(false);

  const [survivalRecord, setSurvivalRecord] = useState<SurvivalRecordStore>(() =>
    loadSurvivalRecord()
  );
  const survivalRecordRef = useRef<SurvivalRecordStore>(survivalRecord);
  const [isNewSurvivalRecord, setIsNewSurvivalRecord] = useState(false);

  const [storyCheckpoint, setStoryCheckpoint] = useState<StoryCheckpoint | null>(() =>
    loadStoryCheckpoint()
  );
  const storyCheckpointRef = useRef<StoryCheckpoint | null>(storyCheckpoint);

  const [pauseCursor, setPauseCursor] = useState(0);
  const [endScreenCursor, setEndScreenCursor] = useState(0);
  const [subMenuCursor, setSubMenuCursor] = useState(0);
  const titleOverlayRef = useRef<HTMLDivElement | null>(null);
  const galleryNavRef = useRef<((action: GalleryNavAction) => void) | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => ({
    muted: false,
    musicEnabled: loadMusicSetting(),
    screenShake: true,
    scanlines: false,
    beginnerTips: loadBeginnerTipsSetting(
      Boolean(loadAchievementStore().unlocked.guardian_slayer)
    ),
    gamepadEnabled: loadGamepadSetting(),
    hapticsEnabled: loadHapticsSetting(),
    touchControlsMode: loadTouchControlsSetting(),
  }));
  const initialBeginnerTipsRef = useRef(settings.beginnerTips);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchViewport());
  const [connectedGamepad, setConnectedGamepad] = useState<ConnectedGamepadInfo | null>(() => {
    const pad = getFirstConnectedGamepad();
    if (!pad) return null;
    const profile = detectGamepadProfile(pad.id || '');
    return {
      index: pad.index,
      id: pad.id || 'Gamepad',
      profile,
      label: formatGamepadLabel(pad.id || '', profile),
    };
  });
  const gamepadPollerRef = useRef(new GamepadPoller());

  const [confirmResetCharms, setConfirmResetCharms] = useState(false);

  const [toasts, setToasts] = useState<
    Array<
      | { key: string; kind: 'achievement'; def: AchievementDefinition }
      | { key: string; kind: 'charm'; charm: CharmDefinition; chapterNumber: number }
    >
  >([]);
  const [confirmResetAchievements, setConfirmResetAchievements] = useState(false);
  const toastTimersRef = useRef<number[]>([]);

  const handleAchievementEvent = useCallback((event: GameAchievementEvent) => {
    const { nextStore, newlyUnlocked } = applyAchievementEvent(
      achievementStoreRef.current,
      event
    );
    achievementStoreRef.current = nextStore;
    saveAchievementStore(nextStore);
    setAchievements(nextStore);

    if (newlyUnlocked.some((a) => a.id === 'guardian_slayer')) {
      saveBeginnerTipsSetting(false);
      engineRef.current?.setBeginnerTips(false);
      setSettings((prev) => ({ ...prev, beginnerTips: false }));
    }

    if (newlyUnlocked.length > 0) {
      sound.playAchievement();
      const created = newlyUnlocked.map((def, idx) => ({
        key: `${def.id}-${Date.now()}-${idx}`,
        kind: 'achievement' as const,
        def,
      }));
      setToasts((prev) => [...prev.slice(-2), ...created]);
      created.forEach((item) => {
        const timerId = window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.key !== item.key));
        }, 4200);
        toastTimersRef.current.push(timerId);
      });
    }
  }, []);

  const handleStoryComplete = useCallback((chapterNumber: number) => {
    const { nextStore, unlockedCharm } = unlockStoryChapterCharmInStore(
      unlockedCharmsRef.current,
      chapterNumber
    );
    unlockedCharmsRef.current = nextStore;
    setUnlockedCharms(nextStore);

    if (unlockedCharm) {
      sound.playAchievement();
      const key = `charm-${unlockedCharm.id}-${Date.now()}`;
      setToasts((prev) => [
        ...prev.slice(-2),
        { key, kind: 'charm', charm: unlockedCharm, chapterNumber },
      ]);
      const timerId = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.key !== key));
      }, 5000);
      toastTimersRef.current.push(timerId);
    }
  }, []);

  const handleBestiaryEvent = useCallback((event: BestiaryEvent) => {
    const { nextStore } = applyBestiaryEvent(bestiaryStoreRef.current, event);
    bestiaryStoreRef.current = nextStore;
    saveBestiaryStore(nextStore);
    setBestiary(nextStore);
  }, []);

  const handleWaveSurvived = useCallback(
    (wavesSurvived: number, score: number, mode: GameMode) => {
      if (mode !== 'endless') return;
      const current = survivalRecordRef.current;
      const beatWaves = wavesSurvived > current.bestWavesSurvived;
      const beatScore = score > current.bestScore;
      if (beatWaves || beatScore) {
        const next: SurvivalRecordStore = {
          bestWavesSurvived: Math.max(current.bestWavesSurvived, wavesSurvived),
          bestScore: Math.max(current.bestScore, score),
        };
        survivalRecordRef.current = next;
        saveSurvivalRecord(next);
        setSurvivalRecord(next);
        if (beatWaves) {
          setIsNewSurvivalRecord(true);
        }
      }
    },
    []
  );

  const handleCheckpointChange = useCallback((checkpoint: StoryCheckpoint | null) => {
    storyCheckpointRef.current = checkpoint;
    setStoryCheckpoint(checkpoint);
    if (checkpoint) {
      saveStoryCheckpoint(checkpoint);
    } else {
      clearStoryCheckpoint();
    }
  }, []);

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((id) => window.clearTimeout(id));
      toastTimersRef.current = [];
      if (damageTimerRef.current !== null) {
        window.clearTimeout(damageTimerRef.current);
        damageTimerRef.current = null;
      }
      if (comboBrokenTimerRef.current !== null) {
        window.clearTimeout(comboBrokenTimerRef.current);
        comboBrokenTimerRef.current = null;
      }
    };
  }, []);

  const heldKeysRef = useRef<Set<string>>(new Set());
  const edgePressRef = useRef({
    jump: false,
    attack: false,
    dash: false,
    cast: false,
  });
  const touchHeldRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    focus: false,
  });

  const startGame = useCallback(
    (overrideConfig?: RunConfig) => {
      sound.unlockMusic();
      sound.playMenuConfirm();
      edgePressRef.current = { jump: false, attack: false, dash: false, cast: false };
      if (damageTimerRef.current !== null) {
        window.clearTimeout(damageTimerRef.current);
        damageTimerRef.current = null;
      }
      if (comboBrokenTimerRef.current !== null) {
        window.clearTimeout(comboBrokenTimerRef.current);
        comboBrokenTimerRef.current = null;
      }
      setDamagePulse(null);
      setComboBrokenAlert(null);
      lastComboBrokenSeqRef.current = 0;
      setHealPulseKey(0);
      setIsNewSurvivalRecord(false);
      setMenuView('main');
      const requested = overrideConfig ?? runConfig;
      const safeConfig: RunConfig = {
        ...requested,
        charm: unlockedCharmsRef.current[requested.charm] ? requested.charm : 'longnail',
      };
      engineRef.current?.startNewGame(safeConfig);
    },
    [runConfig]
  );

  const continueFromCheckpoint = useCallback(() => {
    const cp = storyCheckpointRef.current;
    if (!cp) {
      startGame({ ...runConfig, mode: 'story' });
      return;
    }
    sound.unlockMusic();
    sound.playMenuConfirm();
    edgePressRef.current = { jump: false, attack: false, dash: false, cast: false };
    if (damageTimerRef.current !== null) {
      window.clearTimeout(damageTimerRef.current);
      damageTimerRef.current = null;
    }
    if (comboBrokenTimerRef.current !== null) {
      window.clearTimeout(comboBrokenTimerRef.current);
      comboBrokenTimerRef.current = null;
    }
    setDamagePulse(null);
    setComboBrokenAlert(null);
    lastComboBrokenSeqRef.current = 0;
    setHealPulseKey(0);
    setIsNewSurvivalRecord(false);
    setMenuView('main');
    const safeCharm: CharmId = unlockedCharmsRef.current[cp.charm] ? cp.charm : 'longnail';
    setRunConfig({ mode: 'story', charm: safeCharm });
    engineRef.current?.startFromCheckpoint({ ...cp, charm: safeCharm });
  }, [runConfig, startGame]);

  const returnToMenu = useCallback(() => {
    sound.playMenuConfirm();
    if (comboBrokenTimerRef.current !== null) {
      window.clearTimeout(comboBrokenTimerRef.current);
      comboBrokenTimerRef.current = null;
    }
    setComboBrokenAlert(null);
    lastComboBrokenSeqRef.current = 0;
    setMenuView('main');
    setMenuCursor(0);
    engineRef.current?.returnToTitle();
  }, []);

  useEffect(() => {
    if (phase !== 'TITLE_MENU') {
      setTitleVisible(false);
      return;
    }
    setTitleVisible(false);
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setTitleVisible(true);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'TITLE_MENU' || menuView !== 'main') {
      setMenuEntered(false);
      return;
    }
    setMenuEntered(false);
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setMenuEntered(true);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [phase, menuView]);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.getPhase();
    if (current === 'PLAYING') {
      sound.playMenuMove();
      setPauseCursor(0);
      engine.setPhase('PAUSED');
    } else if (current === 'PAUSED') {
      sound.playMenuConfirm();
      engine.setPhase('PLAYING');
    }
  }, []);

  const toggleMute = useCallback(() => {
    setSettings((prev) => {
      const nextMuted = !prev.muted;
      sound.setMuted(nextMuted);
      if (!nextMuted) sound.playMenuMove();
      return { ...prev, muted: nextMuted };
    });
  }, []);

  const toggleMusic = useCallback(() => {
    sound.playMenuMove();
    setSettings((prev) => {
      const next = !prev.musicEnabled;
      saveMusicSetting(next);
      sound.setMusicEnabled(next);
      return { ...prev, musicEnabled: next };
    });
  }, []);

  const toggleScreenShake = useCallback(() => {
    sound.playMenuMove();
    setSettings((prev) => {
      const next = !prev.screenShake;
      engineRef.current?.setScreenShake(next);
      return { ...prev, screenShake: next };
    });
  }, []);

  const toggleScanlines = useCallback(() => {
    sound.playMenuMove();
    setSettings((prev) => ({ ...prev, scanlines: !prev.scanlines }));
  }, []);

  const toggleBeginnerTips = useCallback(() => {
    sound.playMenuMove();
    setSettings((prev) => {
      const next = !prev.beginnerTips;
      saveBeginnerTipsSetting(next);
      engineRef.current?.setBeginnerTips(next);
      return { ...prev, beginnerTips: next };
    });
  }, []);

  const toggleGamepad = useCallback(() => {
    sound.playMenuMove();
    setSettings((prev) => {
      const next = !prev.gamepadEnabled;
      saveGamepadSetting(next);
      if (!next) gamepadPollerRef.current.reset();
      return { ...prev, gamepadEnabled: next };
    });
  }, []);

  const toggleHaptics = useCallback(() => {
    sound.playMenuMove();
    setSettings((prev) => {
      const next = !prev.hapticsEnabled;
      haptics.setEnabled(next);
      if (next) haptics.playTestPulse();
      return { ...prev, hapticsEnabled: next };
    });
  }, []);

  const cycleTouchControlsMode = useCallback(() => {
    sound.playMenuMove();
    setSettings((prev) => {
      const order: TouchControlsMode[] = ['auto', 'on', 'off'];
      const next = order[(order.indexOf(prev.touchControlsMode) + 1) % order.length];
      saveTouchControlsSetting(next);
      return { ...prev, touchControlsMode: next };
    });
  }, []);

  const activeModeObj = MODES.find((m) => m.id === runConfig.mode) ?? MODES[0];
  const safeActiveCharmId: CharmId = unlockedCharms[runConfig.charm] ? runConfig.charm : 'longnail';
  const activeCharmObj =
    CHARMS_CATALOG.find((c) => c.id === safeActiveCharmId) ?? CHARMS_CATALOG[0];
  const unlockedCharmsCount = CHARMS_CATALOG.filter((c) => unlockedCharms[c.id]).length;

  const unlockedCount = ACHIEVEMENTS.filter((a) => Boolean(achievements.unlocked[a.id])).length;
  const discoveredCount = BESTIARY_ENTRIES.filter((entry) => {
    const rec = bestiary[entry.kind];
    return rec.encountered || rec.defeated > 0;
  }).length;
  const totalBestiaryDefeats = BESTIARY_ENTRIES.reduce(
    (sum, entry) => sum + (bestiary[entry.kind]?.defeated ?? 0),
    0
  );
  const loreUnlockedCount = BESTIARY_ENTRIES.filter((entry) =>
    isBestiaryLoreUnlocked(entry, bestiary[entry.kind])
  ).length;
  const galleryUnlockedCount = BESTIARY_ENTRIES.filter(
    (entry) => (bestiary[entry.kind]?.defeated ?? 0) > 0
  ).length;

  const mainMenuItems = [
    {
      id: 'start',
      label:
        runConfig.mode === 'story' && storyCheckpoint
          ? 'Continuar História'
          : 'Iniciar Jogo',
      meta:
        runConfig.mode === 'story' && storyCheckpoint
          ? `Checkpoint · Cap. ${storyCheckpoint.chapterIndex + 1}`
          : null,
      action: () =>
        runConfig.mode === 'story' && storyCheckpoint
          ? continueFromCheckpoint()
          : startGame(),
    },
    {
      id: 'mode',
      label: 'Modo de Jogo',
      meta: activeModeObj.name,
      action: () => {
        sound.playMenuConfirm();
        setMenuView('mode');
      },
    },
    {
      id: 'charms',
      label: 'Amuletos',
      meta: `${unlockedCharmsCount}/${CHARMS_CATALOG.length}`,
      action: () => {
        sound.playMenuConfirm();
        setConfirmResetCharms(false);
        setMenuView('charms');
      },
    },
    {
      id: 'achievements',
      label: 'Conquistas',
      meta: `${unlockedCount}/${ACHIEVEMENTS.length}`,
      action: () => {
        sound.playMenuConfirm();
        setConfirmResetAchievements(false);
        setMenuView('achievements');
      },
    },
    {
      id: 'bestiary',
      label: 'Bestiário',
      meta: `${discoveredCount}/${BESTIARY_ENTRIES.length}`,
      action: () => {
        sound.playMenuConfirm();
        setConfirmResetBestiary(false);
        setMenuView('bestiary');
      },
    },
    {
      id: 'gallery',
      label: 'Galeria',
      meta: `${galleryUnlockedCount}/${BESTIARY_ENTRIES.length}`,
      action: () => {
        sound.playMenuConfirm();
        setMenuView('gallery');
      },
    },
    {
      id: 'controls',
      label: 'Controles',
      meta: null,
      action: () => {
        sound.playMenuConfirm();
        setMenuView('controls');
      },
    },
    {
      id: 'options',
      label: 'Opções',
      meta: null,
      action: () => {
        sound.playMenuConfirm();
        setMenuView('options');
      },
    },
  ];

  const pauseMainItems = [
    {
      id: 'resume',
      label: 'Retomar',
      variant: 'primary' as const,
      action: () => togglePause(),
    },
    ...(hud.mode === 'story' && storyCheckpoint
      ? [
          {
            id: 'checkpoint',
            label: `Retomar do Checkpoint (Cap. ${storyCheckpoint.chapterIndex + 1})`,
            variant: 'amber' as const,
            action: () => continueFromCheckpoint(),
          },
        ]
      : []),
    {
      id: 'restart',
      label: hud.mode === 'story' ? 'Nova História (Cap. 1)' : 'Reiniciar Arena',
      variant: 'secondary' as const,
      action: () => startGame(),
    },
    {
      id: 'menu',
      label: 'Menu Principal',
      variant: 'ghost' as const,
      action: () => returnToMenu(),
    },
  ];

  const endScreenItems = [
    ...(phase === 'GAME_OVER' && hud.mode === 'story' && storyCheckpoint
      ? [
          {
            id: 'checkpoint',
            label: `Continuar do Checkpoint (Cap. ${storyCheckpoint.chapterIndex + 1})`,
            variant: 'amber' as const,
            action: () => continueFromCheckpoint(),
          },
          {
            id: 'restart',
            label: 'Nova História (Cap. 1)',
            variant: 'secondary' as const,
            action: () => startGame(),
          },
        ]
      : [
          {
            id: 'restart',
            label: 'Jogar Novamente',
            variant: 'primary' as const,
            action: () => startGame(),
          },
        ]),
    {
      id: 'menu',
      label: 'Menu Principal',
      variant: 'secondary' as const,
      action: () => returnToMenu(),
    },
  ];

  const pauseQuickToggles = [
    {
      id: 'sound',
      label: `Som: ${settings.muted ? 'Mudo' : 'Ligado'}`,
      action: () => toggleMute(),
    },
    {
      id: 'music',
      label: `Música: ${settings.musicEnabled ? 'Lig.' : 'Desl.'}`,
      action: () => toggleMusic(),
    },
    {
      id: 'shake',
      label: `Tremor: ${settings.screenShake ? 'Sim' : 'Não'}`,
      action: () => toggleScreenShake(),
    },
    {
      id: 'haptics',
      label: `Vibração: ${settings.hapticsEnabled ? 'Sim' : 'Não'}`,
      action: () => toggleHaptics(),
    },
    {
      id: 'touch',
      label: `Tela: ${
        settings.touchControlsMode === 'auto'
          ? 'Auto'
          : settings.touchControlsMode === 'on'
            ? 'Sim'
            : 'Não'
      }`,
      action: () => cycleTouchControlsMode(),
    },
  ];

  const touchModeLabel =
    settings.touchControlsMode === 'auto'
      ? 'Automático (Celular)'
      : settings.touchControlsMode === 'on'
        ? 'Sempre Ativado'
        : 'Desativado';

  const optionsItems = [
    {
      id: 'gamepad',
      title: 'Controle Bluetooth / USB',
      subtitle: connectedGamepad
        ? `Detectado: ${connectedGamepad.label}`
        : 'PS4 DualShock 4, Xbox ou padrão',
      value: settings.gamepadEnabled ? 'Ativado' : 'Desativado',
      active: settings.gamepadEnabled,
      action: toggleGamepad,
    },
    {
      id: 'touch',
      title: 'Botões na Tela (Celular)',
      subtitle: 'Direcional e botões de ação sobre a arena',
      value: touchModeLabel,
      active: settings.touchControlsMode !== 'off',
      action: cycleTouchControlsMode,
    },
    {
      id: 'music',
      title: 'Música de Fundo',
      subtitle: 'Trilha sonora orquestral contínua na arena',
      value: settings.musicEnabled ? 'Ativada' : 'Desativada',
      active: settings.musicEnabled,
      action: toggleMusic,
    },
    {
      id: 'mute',
      title: 'Áudio Geral (Som e Música)',
      subtitle: null as string | null,
      value: settings.muted ? 'Silenciado' : 'Ativado',
      active: !settings.muted,
      action: toggleMute,
    },
    {
      id: 'shake',
      title: 'Tremor de Tela',
      subtitle: null as string | null,
      value: settings.screenShake ? 'Ativado' : 'Desativado',
      active: settings.screenShake,
      action: toggleScreenShake,
    },
    {
      id: 'haptics',
      title: 'Vibração (Feedback Tátil)',
      subtitle: 'Pulso tátil ao sofrer dano, atacar ou usar dash',
      value: settings.hapticsEnabled ? 'Ativada' : 'Desativada',
      active: settings.hapticsEnabled,
      action: toggleHaptics,
    },
    {
      id: 'scanlines',
      title: 'Linhas Retrô (CRT)',
      subtitle: null as string | null,
      value: settings.scanlines ? 'Ativado' : 'Desativado',
      active: settings.scanlines,
      action: toggleScanlines,
    },
    {
      id: 'tips',
      title: 'Dicas para Iniciantes',
      subtitle: null as string | null,
      value: settings.beginnerTips ? 'Ativado' : 'Desativado',
      active: settings.beginnerTips,
      action: toggleBeginnerTips,
    },
  ];

  const handleSubMenuAction = useCallback(
    (action: 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back') => {
      if (action === 'back') {
        sound.playMenuMove();
        setConfirmResetCharms(false);
        setConfirmResetAchievements(false);
        setConfirmResetBestiary(false);
        setMenuView('main');
        return;
      }

      if (menuView === 'options') {
        const count = optionsItems.length;
        const cur = Math.min(Math.max(0, subMenuCursor), count - 1);
        if (action === 'up') {
          sound.playMenuMove();
          setSubMenuCursor((cur - 1 + count) % count);
        } else if (action === 'down') {
          sound.playMenuMove();
          setSubMenuCursor((cur + 1) % count);
        } else if (action === 'left' || action === 'right' || action === 'confirm') {
          optionsItems[cur]?.action();
        }
        return;
      }

      if (menuView === 'mode') {
        const hasCheckpointFooter = runConfig.mode === 'story' && Boolean(storyCheckpoint);
        const footerCount = hasCheckpointFooter ? 2 : 1;
        const total = MODES.length + footerCount;
        const cur = Math.min(Math.max(0, subMenuCursor), total - 1);
        if (action === 'up') {
          sound.playMenuMove();
          if (cur === 0) setSubMenuCursor(MODES.length);
          else if (cur === 1 || cur === 2) setSubMenuCursor(0);
          else if (cur === 3 || cur === 4) setSubMenuCursor(cur - 2);
          else setSubMenuCursor(3);
        } else if (action === 'down') {
          sound.playMenuMove();
          if (cur === 0) setSubMenuCursor(1);
          else if (cur === 1 || cur === 2) setSubMenuCursor(cur + 2);
          else if (cur === 3 || cur === 4) setSubMenuCursor(MODES.length);
          else setSubMenuCursor(0);
        } else if (action === 'left' || action === 'right') {
          if (cur === 1 || cur === 2) {
            sound.playMenuMove();
            setSubMenuCursor(cur === 1 ? 2 : 1);
          } else if (cur === 3 || cur === 4) {
            sound.playMenuMove();
            setSubMenuCursor(cur === 3 ? 4 : 3);
          } else if (cur >= MODES.length && hasCheckpointFooter) {
            sound.playMenuMove();
            setSubMenuCursor(cur === MODES.length ? MODES.length + 1 : MODES.length);
          }
        } else if (action === 'confirm') {
          if (cur < MODES.length) {
            sound.playMenuConfirm();
            setRunConfig((prev) => ({ ...prev, mode: MODES[cur].id }));
          } else if (hasCheckpointFooter && cur === MODES.length + 1) {
            continueFromCheckpoint();
          } else {
            startGame();
          }
        }
        return;
      }

      if (menuView === 'charms') {
        const count = CHARMS_CATALOG.length + 2; // 4 charms + reset + start
        const cur = Math.min(Math.max(0, subMenuCursor), count - 1);
        if (action === 'up') {
          sound.playMenuMove();
          setSubMenuCursor((cur - 2 + count) % count);
        } else if (action === 'down') {
          sound.playMenuMove();
          setSubMenuCursor((cur + 2) % count);
        } else if (action === 'left' || action === 'right') {
          sound.playMenuMove();
          setSubMenuCursor(cur % 2 === 0 ? cur + 1 : cur - 1);
        } else if (action === 'confirm') {
          if (cur < CHARMS_CATALOG.length) {
            const charm = CHARMS_CATALOG[cur];
            if (!unlockedCharms[charm.id]) {
              sound.playWallHit();
              return;
            }
            sound.playMenuConfirm();
            setRunConfig((prev) => ({ ...prev, charm: charm.id }));
          } else if (cur === CHARMS_CATALOG.length) {
            if (!confirmResetCharms) {
              sound.playMenuMove();
              setConfirmResetCharms(true);
            } else {
              sound.playMenuConfirm();
              const fresh = resetUnlockedCharms();
              unlockedCharmsRef.current = fresh;
              setUnlockedCharms(fresh);
              setRunConfig((prev) => ({ ...prev, charm: 'longnail' }));
              setConfirmResetCharms(false);
            }
          } else {
            startGame();
          }
        }
        return;
      }

      if (menuView === 'achievements' || menuView === 'bestiary') {
        if (action === 'up' || action === 'down') {
          titleOverlayRef.current?.scrollBy({
            top: action === 'up' ? -140 : 140,
            behavior: 'smooth',
          });
        } else if (action === 'left' || action === 'right') {
          sound.playMenuMove();
          setSubMenuCursor((prev) => (prev === 0 ? 1 : 0));
        } else if (action === 'confirm') {
          if (subMenuCursor === 0) {
            if (menuView === 'achievements') {
              if (!confirmResetAchievements) {
                sound.playMenuMove();
                setConfirmResetAchievements(true);
              } else {
                sound.playMenuConfirm();
                const fresh = resetAchievementStore();
                achievementStoreRef.current = fresh;
                setAchievements(fresh);
                setConfirmResetAchievements(false);
              }
            } else {
              if (!confirmResetBestiary) {
                sound.playMenuMove();
                setConfirmResetBestiary(true);
              } else {
                sound.playMenuConfirm();
                const fresh = resetBestiaryStore();
                bestiaryStoreRef.current = fresh;
                setBestiary(fresh);
                setConfirmResetBestiary(false);
              }
            }
          } else {
            startGame();
          }
        }
        return;
      }

      if (menuView === 'controls') {
        if (action === 'up' || action === 'down') {
          titleOverlayRef.current?.scrollBy({
            top: action === 'up' ? -120 : 120,
            behavior: 'smooth',
          });
        } else if (action === 'left' || action === 'right' || action === 'confirm') {
          cycleTouchControlsMode();
        }
        return;
      }

      if (menuView === 'gallery') {
        galleryNavRef.current?.(action);
      }
    },
    [
      menuView,
      subMenuCursor,
      optionsItems,
      runConfig.mode,
      storyCheckpoint,
      continueFromCheckpoint,
      startGame,
      unlockedCharms,
      confirmResetCharms,
      confirmResetAchievements,
      confirmResetBestiary,
      cycleTouchControlsMode,
    ]
  );

  const pauseAllActions = [...pauseMainItems, ...pauseQuickToggles];

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const menuViewRef = useRef(menuView);
  menuViewRef.current = menuView;
  const menuCursorRef = useRef(menuCursor);
  menuCursorRef.current = menuCursor;
  const handleSubMenuActionRef = useRef(handleSubMenuAction);
  handleSubMenuActionRef.current = handleSubMenuAction;
  const pauseCursorRef = useRef(pauseCursor);
  pauseCursorRef.current = pauseCursor;
  const pauseMainCountRef = useRef(pauseMainItems.length);
  pauseMainCountRef.current = pauseMainItems.length;
  const pauseQuickCountRef = useRef(pauseQuickToggles.length);
  pauseQuickCountRef.current = pauseQuickToggles.length;
  const pauseAllActionsRef = useRef(pauseAllActions);
  pauseAllActionsRef.current = pauseAllActions;
  const endScreenCursorRef = useRef(endScreenCursor);
  endScreenCursorRef.current = endScreenCursor;
  const endScreenItemsRef = useRef(endScreenItems);
  endScreenItemsRef.current = endScreenItems;
  const mainMenuItemsRef = useRef(mainMenuItems);
  mainMenuItemsRef.current = mainMenuItems;
  const startGameRef = useRef(startGame);
  startGameRef.current = startGame;
  const continueFromCheckpointRef = useRef(continueFromCheckpoint);
  continueFromCheckpointRef.current = continueFromCheckpoint;
  const hudModeRef = useRef<GameMode>(hud.mode);
  hudModeRef.current = hud.mode;
  const returnToMenuRef = useRef(returnToMenu);
  returnToMenuRef.current = returnToMenu;
  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;
  const safeActiveCharmIdRef = useRef<CharmId>(safeActiveCharmId);
  safeActiveCharmIdRef.current = safeActiveCharmId;
  const connectedGamepadIdRef = useRef<string | null>(connectedGamepad?.id ?? null);

  useEffect(() => {
    sound.setMusicEnabled(settings.musicEnabled);
  }, [settings.musicEnabled]);

  useEffect(() => {
    haptics.setEnabled(settings.hapticsEnabled);
  }, [settings.hapticsEnabled]);

  useEffect(() => {
    setSubMenuCursor(menuView === 'achievements' || menuView === 'bestiary' ? 1 : 0);
    if (titleOverlayRef.current) {
      titleOverlayRef.current.scrollTop = 0;
    }
  }, [menuView]);

  useEffect(() => {
    if (phase !== 'TITLE_MENU' || menuView === 'main') return;
    const activeEl = titleOverlayRef.current?.querySelector<HTMLElement>('[data-submenu-active="true"]');
    activeEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [phase, menuView, subMenuCursor]);

  useEffect(() => {
    sound.setMusicDucked(phase !== 'PLAYING');
    if (phase === 'VICTORY' || phase === 'GAME_OVER') {
      setEndScreenCursor(0);
    }
  }, [phase]);

  useEffect(() => {
    const syncTouch = () => setIsTouchDevice(detectTouchViewport());
    const unlockAudio = () => {
      sound.unlockMusic();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setIsTouchDevice(true);
      sound.unlockMusic();
    };
    const onGamepadChange = () => {
      const pad = getFirstConnectedGamepad();
      if (!pad) {
        connectedGamepadIdRef.current = null;
        setConnectedGamepad(null);
      } else {
        const profile = detectGamepadProfile(pad.id || '');
        const info: ConnectedGamepadInfo = {
          index: pad.index,
          id: pad.id || 'Gamepad',
          profile,
          label: formatGamepadLabel(pad.id || '', profile),
        };
        connectedGamepadIdRef.current = `${info.index}:${info.id}`;
        setConnectedGamepad(info);
      }
    };
    window.addEventListener('resize', syncTouch);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('gamepadconnected', onGamepadChange);
    window.addEventListener('gamepaddisconnected', onGamepadChange);
    return () => {
      window.removeEventListener('resize', syncTouch);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('gamepadconnected', onGamepadChange);
      window.removeEventListener('gamepaddisconnected', onGamepadChange);
    };
  }, []);

  useEffect(() => {
    const engine = new HollowArenaEngine(
      (nextPhase) => setPhase(nextPhase),
      (snapshot) => {
        if (snapshot.soul > prevSoulRef.current) {
          setSoulSurgeKey((k) => k + 1);
        }
        if (snapshot.hp > prevHpRef.current && prevHpRef.current > 0) {
          setHealPulseKey((k) => k + 1);
        } else if (
          snapshot.hp < prevHpRef.current &&
          snapshot.elapsedSeconds > 0 &&
          engine.getPhase() !== 'TITLE_MENU'
        ) {
          const prevHp = prevHpRef.current;
          damagePulseKeyRef.current += 1;
          const nextKey = damagePulseKeyRef.current;
          setDamagePulse({ key: nextKey, fromHp: prevHp });
          if (damageTimerRef.current !== null) {
            window.clearTimeout(damageTimerRef.current);
          }
          damageTimerRef.current = window.setTimeout(() => {
            setDamagePulse((cur) => (cur?.key === nextKey ? null : cur));
            damageTimerRef.current = null;
          }, 520);
        }
        if (snapshot.comboBrokenSeq === 0) {
          lastComboBrokenSeqRef.current = 0;
        } else if (snapshot.comboBrokenSeq > lastComboBrokenSeqRef.current) {
          lastComboBrokenSeqRef.current = snapshot.comboBrokenSeq;
          const seq = snapshot.comboBrokenSeq;
          setComboBrokenAlert({
            seq,
            multiplier: snapshot.comboBrokenMultiplier,
          });
          if (comboBrokenTimerRef.current !== null) {
            window.clearTimeout(comboBrokenTimerRef.current);
          }
          comboBrokenTimerRef.current = window.setTimeout(() => {
            setComboBrokenAlert((cur) => (cur?.seq === seq ? null : cur));
            comboBrokenTimerRef.current = null;
          }, 1150);
        }
        prevSoulRef.current = snapshot.soul;
        prevHpRef.current = snapshot.hp;
        setHud(snapshot);
      },
      handleAchievementEvent,
      handleBestiaryEvent,
      handleWaveSurvived,
      handleStoryComplete,
      handleCheckpointChange
    );
    engine.setBeginnerTips(initialBeginnerTipsRef.current);
    engineRef.current = engine;

    let animId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const gpResult = settingsRef.current.gamepadEnabled
        ? gamepadPollerRef.current.poll(dt)
        : null;

      const nextPadKey = gpResult?.connected
        ? `${gpResult.connected.index}:${gpResult.connected.id}`
        : null;
      if (nextPadKey !== connectedGamepadIdRef.current) {
        connectedGamepadIdRef.current = nextPadKey;
        setConnectedGamepad(gpResult?.connected ?? null);
      }

      const currentPhase = engine.getPhase();
      if (gpResult?.connected) {
        const { menuActions, pausePressed, gameplayInput } = gpResult;
        if (
          menuActions.confirm ||
          menuActions.back ||
          pausePressed ||
          gameplayInput.jumpPressed ||
          gameplayInput.attackPressed
        ) {
          sound.unlockMusic();
        }
        if (currentPhase === 'TITLE_MENU') {
          const curView = menuViewRef.current;
          const items = mainMenuItemsRef.current;
          const curIdx = menuCursorRef.current;
          if (curView === 'main') {
            if (menuActions.up) {
              sound.playMenuMove();
              setMenuCursor((prev) => (prev - 1 + items.length) % items.length);
            } else if (menuActions.down) {
              sound.playMenuMove();
              setMenuCursor((prev) => (prev + 1) % items.length);
            } else if ((menuActions.left || menuActions.right) && curIdx > 0) {
              setMenuCursor((prev) => {
                const next = prev % 2 === 1 ? prev + 1 : prev - 1;
                if (next > 0 && next < items.length) {
                  sound.playMenuMove();
                  return next;
                }
                return prev;
              });
            } else if (menuActions.confirm) {
              items[curIdx]?.action();
            }
          } else {
            if (menuActions.back || pausePressed) {
              handleSubMenuActionRef.current('back');
            } else if (menuActions.up) {
              handleSubMenuActionRef.current('up');
            } else if (menuActions.down) {
              handleSubMenuActionRef.current('down');
            } else if (menuActions.left) {
              handleSubMenuActionRef.current('left');
            } else if (menuActions.right) {
              handleSubMenuActionRef.current('right');
            } else if (menuActions.confirm) {
              handleSubMenuActionRef.current('confirm');
            }
          }
        } else if (currentPhase === 'PLAYING' && pausePressed) {
          togglePauseRef.current();
        } else if (currentPhase === 'PAUSED') {
          const mainCount = pauseMainCountRef.current;
          const quickCount = pauseQuickCountRef.current;
          const totalCount = mainCount + quickCount;
          const curIdx = Math.min(Math.max(0, pauseCursorRef.current), Math.max(0, totalCount - 1));

          if (pausePressed || menuActions.back) {
            togglePauseRef.current();
          } else if (menuActions.up) {
            sound.playMenuMove();
            setPauseCursor(() => {
              if (curIdx >= mainCount) return mainCount - 1;
              if (curIdx === 0) return mainCount;
              return curIdx - 1;
            });
          } else if (menuActions.down) {
            sound.playMenuMove();
            setPauseCursor(() => {
              if (curIdx < mainCount - 1) return curIdx + 1;
              if (curIdx === mainCount - 1) return mainCount;
              return 0;
            });
          } else if (menuActions.left) {
            if (curIdx >= mainCount && quickCount > 0) {
              sound.playMenuMove();
              const offset = (curIdx - mainCount - 1 + quickCount) % quickCount;
              setPauseCursor(mainCount + offset);
            }
          } else if (menuActions.right) {
            if (curIdx >= mainCount && quickCount > 0) {
              sound.playMenuMove();
              const offset = (curIdx - mainCount + 1) % quickCount;
              setPauseCursor(mainCount + offset);
            }
          } else if (menuActions.confirm) {
            pauseAllActionsRef.current[curIdx]?.action();
          }
        } else if (currentPhase === 'CAMPFIRE') {
          if (menuActions.confirm || menuActions.back || pausePressed) {
            sound.playMenuConfirm();
            engine.closeCampfireMenu();
          }
        } else if (currentPhase === 'VICTORY' || currentPhase === 'GAME_OVER') {
          const items = endScreenItemsRef.current;
          const curIdx = Math.min(
            Math.max(0, endScreenCursorRef.current),
            Math.max(0, items.length - 1)
          );
          if (menuActions.up || menuActions.left) {
            if (items.length > 0) {
              sound.playMenuMove();
              setEndScreenCursor((curIdx - 1 + items.length) % items.length);
            }
          } else if (menuActions.down || menuActions.right) {
            if (items.length > 0) {
              sound.playMenuMove();
              setEndScreenCursor((curIdx + 1) % items.length);
            }
          } else if (menuActions.confirm) {
            items[curIdx]?.action();
          } else if (menuActions.back) {
            returnToMenuRef.current();
          }
        }
      }

      const keys = heldKeysRef.current;
      const touch = touchHeldRef.current;
      const gp = gpResult?.gameplayInput;

      const input: InputState = {
        left: keys.has('ArrowLeft') || keys.has('KeyA') || touch.left || Boolean(gp?.left),
        right: keys.has('ArrowRight') || keys.has('KeyD') || touch.right || Boolean(gp?.right),
        up: keys.has('ArrowUp') || keys.has('KeyW') || touch.up || Boolean(gp?.up),
        down: keys.has('ArrowDown') || keys.has('KeyS') || touch.down || Boolean(gp?.down),
        jumpHeld:
          keys.has('Space') ||
          keys.has('KeyZ') ||
          keys.has('KeyJ') ||
          touch.jump ||
          Boolean(gp?.jumpHeld),
        jumpPressed: edgePressRef.current.jump || Boolean(gp?.jumpPressed),
        attackPressed: edgePressRef.current.attack || Boolean(gp?.attackPressed),
        dashPressed: edgePressRef.current.dash || Boolean(gp?.dashPressed),
        focusHeld: keys.has('KeyF') || keys.has('KeyL') || touch.focus || Boolean(gp?.focusHeld),
        castPressed: edgePressRef.current.cast || Boolean(gp?.castPressed),
      };

      edgePressRef.current.jump = false;
      edgePressRef.current.attack = false;
      edgePressRef.current.dash = false;
      edgePressRef.current.cast = false;

      engine.update(dt, input);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          engine.render(ctx);
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []);

  useEffect(() => {
    const blockedCodes = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (blockedCodes.has(e.code)) {
        e.preventDefault();
      }

      const currentPhase = engineRef.current?.getPhase();

      if (currentPhase === 'TITLE_MENU') {
        if (e.repeat) return;
        if (menuView === 'main') {
          if (e.code === 'ArrowUp' || e.code === 'KeyW') {
            sound.playMenuMove();
            setMenuCursor((prev) => (prev - 1 + mainMenuItems.length) % mainMenuItems.length);
            return;
          }
          if (e.code === 'ArrowDown' || e.code === 'KeyS') {
            sound.playMenuMove();
            setMenuCursor((prev) => (prev + 1) % mainMenuItems.length);
            return;
          }
          if (
            e.code === 'ArrowLeft' ||
            e.code === 'ArrowRight' ||
            e.code === 'KeyA' ||
            e.code === 'KeyD'
          ) {
            if (menuCursor > 0) {
              setMenuCursor((prev) => {
                const next = prev % 2 === 1 ? prev + 1 : prev - 1;
                if (next > 0 && next < mainMenuItems.length) {
                  sound.playMenuMove();
                  return next;
                }
                return prev;
              });
            }
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') {
            mainMenuItems[menuCursor]?.action();
            return;
          }
        } else {
          if (e.code === 'ArrowUp' || e.code === 'KeyW') {
            handleSubMenuAction('up');
            return;
          }
          if (e.code === 'ArrowDown' || e.code === 'KeyS') {
            handleSubMenuAction('down');
            return;
          }
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
            handleSubMenuAction('left');
            return;
          }
          if (e.code === 'ArrowRight' || e.code === 'KeyD') {
            handleSubMenuAction('right');
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') {
            handleSubMenuAction('confirm');
            return;
          }
          if (e.code === 'Escape' || e.code === 'Backspace') {
            handleSubMenuAction('back');
            return;
          }
        }
        return;
      }

      if (currentPhase === 'VICTORY' || currentPhase === 'GAME_OVER') {
        if (e.repeat) return;
        const items = endScreenItemsRef.current;
        const curIdx = Math.min(
          Math.max(0, endScreenCursorRef.current),
          Math.max(0, items.length - 1)
        );
        if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowLeft' || e.code === 'KeyA') {
          if (items.length > 0) {
            sound.playMenuMove();
            setEndScreenCursor((curIdx - 1 + items.length) % items.length);
          }
          return;
        }
        if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ArrowRight' || e.code === 'KeyD') {
          if (items.length > 0) {
            sound.playMenuMove();
            setEndScreenCursor((curIdx + 1) % items.length);
          }
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') {
          items[curIdx]?.action();
          return;
        }
        if (e.code === 'Escape' || e.code === 'Backspace') {
          returnToMenuRef.current();
          return;
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (currentPhase === 'PLAYING' || currentPhase === 'PAUSED') {
          togglePause();
          return;
        }
        if (currentPhase === 'CAMPFIRE') {
          sound.playMenuMove();
          engineRef.current?.closeCampfireMenu();
          return;
        }
      }

      if (e.repeat) return;

      heldKeysRef.current.add(e.code);

      if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ') {
        edgePressRef.current.jump = true;
      }
      if (e.code === 'KeyX' || e.code === 'KeyK' || e.code === 'Enter') {
        edgePressRef.current.attack = true;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') {
        edgePressRef.current.dash = true;
      }
      if (e.code === 'KeyQ' || e.code === 'KeyV' || e.code === 'KeyU') {
        edgePressRef.current.cast = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current.delete(e.code);
    };

    const onBlur = () => {
      heldKeysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [menuCursor, menuView, mainMenuItems, handleSubMenuAction, togglePause]);

  const soulPercent = Math.min(100, Math.round((hud.soul / hud.maxSoul) * 100));
  const soulReady = hud.soul >= 33;
  const soulFull = hud.soul >= hud.maxSoul;
  const isTitle = phase === 'TITLE_MENU';
  const showTouchControls =
    settings.touchControlsMode === 'on' ||
    (settings.touchControlsMode === 'auto' && isTouchDevice);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#05070d] text-slate-100 flex flex-col relative">
      {/* Main Canvas Stage (Full-screen backdrop during TITLE_MENU, near-fullscreen 16:9 Arena during play) */}
      <main
        className={
          isTitle
            ? 'fixed inset-0 z-0'
            : 'flex-1 min-h-0 flex items-center justify-center p-1 sm:p-2 relative'
        }
      >
        <div
          className={
            isTitle
              ? 'w-full h-full relative'
              : 'relative w-full h-full flex items-center justify-center'
          }
        >
          <div
            className={
              isTitle
                ? 'w-full h-full relative bg-[#05070d]'
                : 'relative aspect-video max-h-full max-w-full w-auto h-auto rounded-lg overflow-hidden border border-slate-800/80 shadow-[0_24px_80px_rgba(0,0,0,0.85)] bg-[#05070d]'
            }
            style={
              isTitle
                ? undefined
                : { width: 'min(100%, max(260px, calc((100vh - 16px) * 16 / 9)))' }
            }
          >
            <canvas
              ref={canvasRef}
              width={GAME_WIDTH * RENDER_SCALE}
              height={GAME_HEIGHT * RENDER_SCALE}
              onMouseDown={(e) => {
                if (phase === 'PLAYING' && e.button === 0) {
                  edgePressRef.current.attack = true;
                }
              }}
              className={`pixel-canvas w-full h-full block ${
                isTitle ? 'object-cover' : 'cursor-crosshair'
              }`}
            />

            {/* Optional CRT Pixel Scanlines */}
            {settings.scanlines && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 1px, transparent 1px, transparent 3px)',
                }}
              />
            )}

            {/* In-Arena Top-Left Hollow Knight–Inspired Soul Vessel & Mask Bar HUD */}
            {!isTitle && (
              <div className="pointer-events-none absolute top-3.5 left-4 z-20 flex items-start gap-2.5">
                <div className="relative flex items-start">
                  {/* Sculpted Silver-Bone Horned Crest & Filigree Arm sweeping behind the first masks */}
                  <HudSoulCrestOrnament soulReady={soulReady} damaged={Boolean(damagePulse)} />

                  {/* Circular Soul Vessel Orb */}
                  <div className="relative z-10 shrink-0 mt-0.5">
                    {soulFull && !damagePulse && (
                      <span
                        aria-hidden="true"
                        className="soul-full-halo pointer-events-none -inset-1.5 rounded-full bg-sky-200/35 blur-[5px] absolute"
                      />
                    )}
                    {soulSurgeKey > 0 && (
                      <span
                        key={soulSurgeKey}
                        aria-hidden="true"
                        className="soul-surge-ring pointer-events-none absolute inset-0 rounded-full border-2 border-sky-200/90"
                      />
                    )}
                    <div
                      title={`Alma: ${hud.soul}/${hud.maxSoul}`}
                      className={`relative w-[54px] h-[54px] rounded-full border-[2.5px] bg-[#060a13] overflow-hidden flex items-center justify-center transition-all duration-200 shadow-[0_6px_18px_rgba(0,0,0,0.9)] ${
                        damagePulse
                          ? 'border-red-400/90 shadow-[0_0_16px_rgba(248,113,113,0.48)]'
                          : soulFull
                            ? 'soul-full-pulse border-white shadow-[0_0_22px_rgba(224,242,254,0.75)]'
                            : soulReady
                              ? 'border-slate-100 shadow-[0_0_18px_rgba(224,242,254,0.5)]'
                              : 'border-slate-400/85'
                      }`}
                    >
                      <div
                        className={`absolute bottom-0 left-0 right-0 transition-[height] duration-300 ease-out ${
                          soulFull
                            ? 'bg-gradient-to-t from-sky-200 via-sky-50 to-white shadow-[0_0_16px_#f0f9ff]'
                            : soulReady
                              ? 'bg-gradient-to-t from-sky-200/90 via-sky-100/95 to-white shadow-[0_0_12px_#e0f2fe]'
                              : 'bg-gradient-to-t from-sky-400/65 to-sky-200/60'
                        }`}
                        style={{ height: `${soulPercent}%` }}
                      >
                        {hud.soul > 0 && hud.soul < hud.maxSoul && (
                          <div
                            aria-hidden="true"
                            className="soul-liquid-crest absolute -top-1 left-0 w-[200%] h-1.5 rounded-full bg-white/80 blur-[0.5px]"
                          />
                        )}
                      </div>
                      {/* Subtle glass specular arc */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-br from-white/20 via-transparent to-black/35"
                      />
                      {soulSurgeKey > 0 && (
                        <span
                          key={`flash-${soulSurgeKey}`}
                          aria-hidden="true"
                          className="soul-surge-ring pointer-events-none absolute inset-0 rounded-full bg-white/35"
                        />
                      )}
                    </div>
                  </div>

                  {/* Floating Carved Masks Row overlapping the Filigree Arm */}
                  <div
                    aria-label={`Vida ${hud.hp} de ${hud.maxHp}, Alma ${soulPercent}%`}
                    className="relative z-10 flex items-center gap-1.5 pt-2 pl-2.5"
                  >
                    {Array.from({ length: hud.maxHp }).map((_, idx) => {
                      const isNewlyHealed = healPulseKey > 0 && idx === hud.hp - 1 && !damagePulse;
                      const isJustLost =
                        damagePulse !== null && idx >= hud.hp && idx < damagePulse.fromHp;
                      const isDamagedPulse =
                        damagePulse !== null && idx < hud.hp;
                      const damageState = isJustLost ? 'lost' : isDamagedPulse ? 'pulse' : null;
                      const maskKey = isJustLost || isDamagedPulse
                        ? `dmg-${idx}-${damagePulse.key}`
                        : isNewlyHealed
                          ? `heal-${idx}-${healPulseKey}`
                          : idx;

                      return (
                        <div
                          key={maskKey}
                          className={isNewlyHealed ? 'mask-heal-pop' : undefined}
                        >
                          <PixelMaskIcon filled={idx < hud.hp} damageState={damageState} />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {phase === 'PLAYING' && (
                  <button
                    type="button"
                    onClick={togglePause}
                    aria-label="Pausar jogo"
                    title="Pausar (Esc / P)"
                    className="pointer-events-auto mt-1.5 w-7 h-7 rounded-md bg-[#0a101d]/68 backdrop-blur-sm border border-[#4d6080]/65 text-slate-200 hover:bg-slate-800/90 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Animated Wave Transition Banner matching frosted gothic pin-line plaque */}
            {phase === 'PLAYING' && hud.bannerText && (() => {
              const isBossBanner =
                hud.bannerText.includes('Guardião') ||
                hud.bannerText.includes('Alerta') ||
                hud.bannerText.includes('Receptáculo') ||
                hud.bannerText.includes('Irmãos');
              return (
                <div
                  key={hud.bannerId}
                  className={`wave-banner-enter pointer-events-none absolute top-28 sm:top-32 lg:top-3.5 left-1/2 -translate-x-1/2 z-10 w-fit max-w-[min(86%,420px)] lg:max-w-[min(430px,calc(100%-600px))] text-center px-6 py-2 bg-[#0b1220]/78 backdrop-blur-md rounded-md shadow-[0_12px_32px_rgba(0,0,0,0.72)] border ${
                    isBossBanner ? 'border-orange-400/65' : 'border-[#4a5d7c]/75'
                  }`}
                >
                  <div className="flex items-center justify-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`hidden sm:flex items-center gap-1 shrink-0 ${
                        isBossBanner ? 'text-orange-300/80' : 'text-slate-300/65'
                      }`}
                    >
                      <span className="h-px w-8 bg-gradient-to-r from-transparent to-current" />
                      <span className="w-1 h-1 rotate-45 bg-current" />
                    </span>
                    <p
                      className={`font-display text-xs sm:text-sm font-semibold tracking-[0.12em] uppercase leading-snug ${
                        isBossBanner ? 'text-amber-200' : 'text-slate-100'
                      }`}
                    >
                      {hud.bannerText}
                    </p>
                    <span
                      aria-hidden="true"
                      className={`hidden sm:flex items-center gap-1 shrink-0 ${
                        isBossBanner ? 'text-orange-300/80' : 'text-slate-300/65'
                      }`}
                    >
                      <span className="w-1 h-1 rotate-45 bg-current" />
                      <span className="h-px w-8 bg-gradient-to-l from-transparent to-current" />
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Centered Combo Quebrado Punishment Alert */}
            {!isTitle && comboBrokenAlert && (
              <div
                key={`combo-broken-${comboBrokenAlert.seq}`}
                role="status"
                aria-live="assertive"
                className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
              >
                <div className="combo-broken-shake flex flex-col items-center text-center select-none px-4">
                  <span className="font-display text-xl sm:text-3xl font-extrabold tracking-widest uppercase text-red-500 drop-shadow-[0_3px_0_rgba(5,7,13,0.98)]">
                    Combo Quebrado!
                  </span>
                  <span className="mt-1 px-2.5 py-0.5 rounded bg-[#14060a]/85 border border-red-500/65 font-mono-num text-[11px] sm:text-xs font-bold text-red-200 shadow-[0_0_14px_rgba(239,68,68,0.45)]">
                    Multiplicador ×{comboBrokenAlert.multiplier} perdido
                  </span>
                </div>
              </div>
            )}

            {/* Top-Right Non-Blocking Stack: Story Details, Combo Counter, Toasts & Tips */}
            {!isTitle &&
              ((phase === 'PLAYING' && hud.mode === 'story' && hud.storyInfo) ||
                (phase === 'PLAYING' && hud.comboCount > 0) ||
                toasts.length > 0 ||
                (phase === 'PLAYING' && hud.contextualTip && hud.wave <= 2)) && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute top-3 right-3 z-20 flex flex-col items-end gap-2 max-w-[260px]"
                >
                  {phase === 'PLAYING' && hud.mode === 'story' && hud.storyInfo && (
                    <div className="w-full bg-gradient-to-b from-[#131d2e]/85 to-[#0a101d]/85 backdrop-blur-md px-3.5 py-2 rounded-lg border border-[#4e6485]/70 shadow-[0_8px_24px_rgba(0,0,0,0.65)] text-left">
                      <div className="text-[10px] font-display font-semibold tracking-wide text-amber-200/95 truncate">
                        Cap. {hud.storyInfo.chapterNumber}/{hud.storyInfo.totalChapters} · {hud.storyInfo.chapterTitle}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono-num">
                        <span className="font-display font-bold text-sky-200">
                          Fase {hud.storyInfo.stageNumber}/{hud.storyInfo.totalStages}
                        </span>
                        {hud.storyInfo.puzzleTotal > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                            <span
                              className={
                                hud.storyInfo.puzzleComplete
                                  ? 'text-emerald-300 font-semibold'
                                  : 'text-amber-300 font-semibold'
                              }
                            >
                              Enigma {hud.storyInfo.puzzleSolved}/{hud.storyInfo.puzzleTotal}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span
                          className={
                            hud.storyInfo.enemiesRemaining === 0
                              ? 'text-emerald-300 font-semibold'
                              : 'text-slate-200'
                          }
                        >
                          Inimigos: {hud.storyInfo.enemiesRemaining}
                        </span>
                        {hud.storyInfo.checkpointActive && (
                          <>
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                            <span className="text-amber-300 font-semibold">Checkpoint</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-slate-300">
                        {hud.storyInfo.portalOpen ? (
                          <span className="text-sky-200 font-semibold">
                            {hud.storyInfo.isBossStage
                              ? hud.storyInfo.objectiveHint
                              : 'Portal aberto! Entre no portal brilhante para avançar.'}
                          </span>
                        ) : (
                          hud.storyInfo.objectiveHint
                        )}
                      </p>
                    </div>
                  )}

                  {phase === 'PLAYING' && hud.comboCount > 0 && (
                    <div
                      aria-live="polite"
                      className={`min-w-[172px] bg-gradient-to-b from-[#111c2d]/85 to-[#09111d]/85 backdrop-blur-md px-3.5 py-2 rounded-lg border transition-colors duration-150 shadow-[0_8px_22px_rgba(0,0,0,0.6)] ${
                        hud.comboMultiplier >= 3
                          ? 'border-orange-400/85 shadow-[0_0_16px_rgba(251,146,60,0.28)]'
                          : hud.comboMultiplier >= 2.5
                            ? 'border-amber-400/75'
                            : hud.comboMultiplier >= 1.5
                              ? 'border-sky-400/75 shadow-[0_0_12px_rgba(56,189,248,0.2)]'
                              : 'border-sky-400/55'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-display text-xs font-bold tracking-wide text-slate-100">
                          Combo {hud.comboCount}x
                        </span>
                        <span
                          className={`font-mono-num text-xs font-bold ${
                            hud.comboMultiplier >= 3
                              ? 'text-orange-300'
                              : hud.comboMultiplier >= 2.5
                                ? 'text-amber-300'
                                : hud.comboMultiplier >= 1.5
                                  ? 'text-sky-300'
                                  : 'text-sky-200'
                          }`}
                        >
                          {hud.comboMultiplier > 1 ? `×${hud.comboMultiplier} Pontos` : '×1 Pontos'}
                        </span>
                      </div>
                      <div className="mt-1.5 w-full h-1.5 bg-[#070b14]/90 border border-slate-700/60 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-75 ${
                            hud.comboMultiplier >= 3
                              ? 'bg-orange-400'
                              : hud.comboMultiplier >= 2.5
                                ? 'bg-amber-300'
                                : hud.comboMultiplier >= 1.5
                                  ? 'bg-sky-300 shadow-[0_0_6px_#7dd3fc]'
                                  : 'bg-sky-300/80'
                          }`}
                          style={{ width: `${Math.round(hud.comboTimeRemaining * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {toasts.map((toast) => (
                    <div
                      key={toast.key}
                      className={`w-full flex items-center gap-3 bg-[#080d18]/95 border rounded-md px-3.5 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.85)] ${
                        toast.kind === 'charm' ? 'border-amber-300/70' : 'border-sky-400/55'
                      }`}
                    >
                      {toast.kind === 'charm' ? (
                        <PixelCharmIcon charm={toast.charm.id} active />
                      ) : (
                        <PixelAchievementIcon id={toast.def.id} unlocked />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-[11px] font-medium leading-tight ${
                            toast.kind === 'charm' ? 'text-amber-300' : 'text-sky-300'
                          }`}
                        >
                          {toast.kind === 'charm'
                            ? `Amuleto Desbloqueado · Capítulo ${toast.chapterNumber}`
                            : 'Conquista Desbloqueada'}
                        </p>
                        <p className="font-display text-xs font-bold text-white truncate">
                          {toast.kind === 'charm' ? toast.charm.name : toast.def.title}
                        </p>
                        <p className="text-[11px] text-slate-300 leading-snug">
                          {toast.kind === 'charm' ? toast.charm.bonus : toast.def.description}
                        </p>
                      </div>
                    </div>
                  ))}

                  {phase === 'PLAYING' && hud.contextualTip && hud.wave <= 2 && (
                    <div className="w-full flex items-start gap-2.5 bg-[#080d18]/90 border border-slate-700/80 rounded-md px-3 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.75)]">
                      <PixelTipIcon />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-sky-300 leading-tight">
                          Dica para Iniciantes
                        </p>
                        <p className="text-xs font-semibold text-white leading-snug mt-0.5">
                          {hud.contextualTip.title}
                        </p>
                        <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                          {hud.contextualTip.detail}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Boss Health Bar (Wave 3) */}
            {phase === 'PLAYING' && hud.boss && (
              <div
                className={`pointer-events-none absolute left-1/2 -translate-x-1/2 w-[min(86%,460px)] bg-[#05070d]/85 border border-slate-800 px-3.5 py-2 rounded-md ${
                  showTouchControls ? 'bottom-24 sm:bottom-3' : 'bottom-3'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-display font-semibold tracking-wide text-amber-200">
                    {hud.boss.name}
                  </span>
                  <span className="font-mono-num text-slate-300">
                    {hud.boss.staggered ? 'Atordoado · ' : ''}
                    {hud.boss.hp}/{hud.boss.maxHp}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-900 rounded-sm overflow-hidden border border-slate-700/70">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.boss.staggered ? 'bg-amber-300' : 'bg-orange-500'
                    }`}
                    style={{ width: `${(hud.boss.hp / hud.boss.maxHp) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {/* PAUSED OVERLAY */}
            {(phase === 'PLAYING' || phase === 'PAUSED') && (
              <div
                aria-hidden={phase !== 'PAUSED'}
                className={`pause-backdrop absolute inset-0 z-30 flex items-center justify-center p-4 ${
                  phase === 'PAUSED'
                    ? 'pause-backdrop-open opacity-100 pointer-events-auto'
                    : 'opacity-0 pointer-events-none'
                }`}
              >
                <div
                  className={`pause-panel w-full max-w-sm max-h-full overflow-y-auto bg-[#080d18]/92 border border-[#4c6288]/85 rounded-lg p-6 text-center shadow-[0_24px_64px_rgba(0,0,0,0.85),0_0_32px_rgba(56,189,248,0.1)] ${
                    phase === 'PAUSED'
                      ? 'opacity-100 scale-100 translate-y-0'
                      : 'opacity-0 scale-[0.88] translate-y-2.5'
                  }`}
                >
                  <h2 className="font-display text-2xl font-bold text-white mb-1">Jogo Pausado</h2>
                  <p className="text-xs text-slate-400 mb-5">
                    {hud.mode === 'story' && hud.storyInfo
                      ? `Cap. ${hud.storyInfo.chapterNumber}/${hud.storyInfo.totalChapters} · Fase ${hud.storyInfo.stageNumber}/${hud.storyInfo.totalStages} · ${hud.storyInfo.title}`
                      : hud.totalWaves === null
                        ? `Onda ${hud.wave} (${Math.round(hud.speedMultiplier * 100)}% Vel.) · ${hud.wavesSurvived} sobrevividas`
                        : hud.mode === 'classic'
                          ? `Onda ${hud.wave} de ${hud.totalWaves} · Agressividade ${Math.round(hud.speedMultiplier * 100)}%`
                          : `Onda ${hud.wave} de ${hud.totalWaves} · ${hud.waveTitle}`}
                  </p>

                  <div className="flex flex-col gap-2 mb-4">
                    {pauseMainItems.map((item, idx) => {
                      const selected = pauseCursor === idx;
                      const baseStyle =
                        item.variant === 'primary'
                          ? 'bg-slate-100 text-slate-950 font-semibold hover:bg-sky-200'
                          : item.variant === 'amber'
                            ? 'bg-amber-300/95 text-slate-950 font-semibold hover:bg-amber-200'
                            : item.variant === 'secondary'
                              ? 'bg-slate-800 text-slate-200 font-medium border border-slate-700 hover:bg-slate-700'
                              : 'bg-[#050811] text-slate-300 font-medium border border-slate-800 hover:border-slate-600 hover:text-white';
                      const selectedRing = selected
                        ? item.variant === 'primary' || item.variant === 'amber'
                          ? 'ring-2 ring-sky-400 shadow-[0_0_16px_rgba(125,211,252,0.35)]'
                          : 'ring-2 ring-sky-300 border-sky-300/80 text-white shadow-[0_0_14px_rgba(125,211,252,0.22)]'
                        : '';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          tabIndex={phase === 'PAUSED' ? 0 : -1}
                          onMouseEnter={() => {
                            if (pauseCursor !== idx) {
                              setPauseCursor(idx);
                            }
                          }}
                          onClick={item.action}
                          className={`w-full py-2 px-3 rounded-md text-sm transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-2 ${baseStyle} ${selectedRing}`}
                        >
                          {selected && (
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rotate-45 shrink-0 ${
                                item.variant === 'primary' || item.variant === 'amber'
                                  ? 'bg-slate-950'
                                  : 'bg-sky-300'
                              }`}
                            />
                          )}
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400 pt-2.5 border-t border-slate-800">
                    {pauseQuickToggles.map((item, qIdx) => {
                      const idx = pauseMainItems.length + qIdx;
                      const selected = pauseCursor === idx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          tabIndex={phase === 'PAUSED' ? 0 : -1}
                          onMouseEnter={() => {
                            if (pauseCursor !== idx) {
                              setPauseCursor(idx);
                            }
                          }}
                          onClick={item.action}
                          className={`px-2 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                            selected
                              ? 'bg-slate-800 text-sky-200 ring-1 ring-sky-300/80'
                              : 'hover:text-white'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {connectedGamepad && settings.gamepadEnabled && (
                    <p className="mt-3 text-[10px] text-slate-400">
                      D-Pad / Analógico: Navegar · ✕: Confirmar · ○ / Options: Retomar
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Interactive Near-Campfire Floating Prompt */}
            {phase === 'PLAYING' && hud.mode === 'story' && hud.storyInfo?.nearCampfire && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 z-20 ${
                  showTouchControls ? 'bottom-28 sm:bottom-4' : 'bottom-4'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    sound.playMenuConfirm();
                    engineRef.current?.openCampfireMenu();
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#080d18]/92 border border-amber-400/75 text-amber-200 text-xs font-semibold shadow-[0_0_20px_rgba(251,191,36,0.28)] hover:bg-amber-950/75 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  <span>Fogueira · Trocar Amuletos [↑]</span>
                </button>
              </div>
            )}

            {/* CAMPFIRE CHARM-SWAP OVERLAY (Opened optionally at the in-world campfire) */}
            {phase === 'CAMPFIRE' && hud.campfireInfo && (
              <div className="absolute inset-0 bg-[#05070d]/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4">
                <div className="w-full max-w-2xl max-h-full overflow-y-auto bg-[#080d18]/92 border border-amber-400/45 rounded-lg p-4 sm:p-5 shadow-[0_24px_64px_rgba(0,0,0,0.9)]">
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-widest uppercase text-amber-300 mb-1">
                        <Flame className="w-3.5 h-3.5 text-orange-400" />
                        <span>Fogueira · Capítulo {hud.campfireInfo.clearedChapter}</span>
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                        Trocar Amuletos
                      </h2>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Escolha um amuleto desbloqueado antes de subir até o portal. A fogueira não restaura vida.
                      </p>
                    </div>
                    <div className="px-3 py-1.5 rounded-md bg-[#050811]/90 border border-slate-800 text-right shrink-0">
                      <div className="text-[10px] text-slate-400">Portal superior</div>
                      <div className="font-display text-xs font-semibold text-sky-200">
                        Cap. {hud.campfireInfo.nextChapter} · {hud.campfireInfo.nextChapterTitle}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                    {CHARMS_CATALOG.map((c, idx) => {
                      const unlocked = Boolean(unlockedCharms[c.id]);
                      const active = unlocked && safeActiveCharmId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            if (!unlocked) return;
                            sound.playMenuConfirm();
                            setRunConfig((prev) => ({ ...prev, charm: c.id }));
                            engineRef.current?.setEquippedCharmInCampfire(c.id);
                          }}
                          className={`text-left p-3 rounded-lg border transition-colors flex items-start gap-3 ${
                            !unlocked
                              ? 'bg-[#060911]/85 border-slate-800/80 text-slate-400 opacity-65 cursor-not-allowed'
                              : active
                                ? 'bg-slate-800/85 border-amber-300/80 text-white shadow-[0_0_20px_rgba(251,191,36,0.16)] cursor-pointer'
                                : 'bg-[#050811]/85 border-slate-800 text-slate-300 hover:border-slate-600 cursor-pointer'
                          }`}
                        >
                          <div className={unlocked ? '' : 'grayscale opacity-35'}>
                            <PixelCharmIcon charm={c.id} active={active} delayMs={idx * 450} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 mb-0.5">
                              <span className="font-display text-sm font-bold truncate">
                                {c.name}
                              </span>
                              <span
                                className={`text-[11px] whitespace-nowrap ${
                                  !unlocked
                                    ? 'text-slate-500'
                                    : active
                                      ? 'text-amber-300 font-semibold'
                                      : 'text-sky-200'
                                }`}
                              >
                                {!unlocked ? 'Bloqueado' : active ? 'Equipado' : c.bonus}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-snug">
                              {unlocked ? c.desc : c.unlockHint}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800/90">
                    <button
                      type="button"
                      onClick={returnToMenu}
                      className="px-4 py-2 rounded-md bg-slate-900 text-slate-300 font-medium text-xs sm:text-sm border border-slate-800 hover:border-slate-600 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Menu Principal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playMenuConfirm();
                        engineRef.current?.closeCampfireMenu();
                      }}
                      className="px-5 py-2.5 rounded-md bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm hover:bg-amber-200 transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_20px_rgba(251,191,36,0.28)]"
                    >
                      Fechar Fogueira
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* VICTORY / GAME OVER OVERLAY */}
            {(phase === 'VICTORY' || phase === 'GAME_OVER') && (
              <div className="absolute inset-0 bg-[#05070d]/85 backdrop-blur-[2px] flex items-center justify-center p-4">
                <div className="w-full max-w-md max-h-full overflow-y-auto bg-[#080d18]/95 border border-slate-700/80 rounded-lg p-6 text-center shadow-2xl">
                  <p
                    className={`text-xs font-semibold tracking-widest mb-2 ${
                      phase === 'VICTORY' ? 'text-sky-300' : 'text-orange-400'
                    }`}
                  >
                    {phase === 'VICTORY'
                      ? hud.mode === 'story'
                        ? 'DA PROFUNDEZA À SUPERFÍCIE'
                        : 'ENCROZAS PURIFICADAS'
                      : 'CASCA ESTILHAÇADA'}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mb-2">
                    {phase === 'VICTORY'
                      ? hud.mode === 'story'
                        ? 'Jornada Concluída!'
                        : 'Vitória no Abismo'
                      : 'Fim de Jogo'}
                  </h2>
                  <p className="text-xs text-slate-400 mb-4">
                    {activeModeObj.name} · {activeCharmObj.name}
                    {hud.mode === 'endless' && isNewSurvivalRecord && hud.wavesSurvived > 0 && (
                      <span className="ml-2 text-sky-300 font-semibold">· Novo Recorde!</span>
                    )}
                  </p>

                  <div
                    className={`grid gap-2 text-center bg-[#050811] border border-slate-800 rounded-md p-3 mb-5 ${
                      hud.mode === 'endless' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    {hud.mode === 'endless' && (
                      <div>
                        <div className="text-[11px] text-sky-300">Ondas Sobrevividas</div>
                        <div className="font-mono-num text-base font-bold text-white">
                          {hud.wavesSurvived}
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="text-[11px] text-slate-400">Pontuação</div>
                      <div className="font-mono-num text-base font-bold text-white">{hud.score}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Abates</div>
                      <div className="font-mono-num text-base font-bold text-white">{hud.kills}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Tempo</div>
                      <div className="font-mono-num text-base font-bold text-white">
                        {formatTime(hud.elapsedSeconds)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {endScreenItems.map((item, idx) => {
                      const selected = endScreenCursor === idx;
                      const baseStyle =
                        item.variant === 'amber'
                          ? 'px-5 bg-amber-300 text-slate-950 font-bold hover:bg-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
                          : item.variant === 'primary'
                            ? 'px-5 bg-slate-100 text-slate-950 font-semibold hover:bg-sky-200'
                            : 'px-4 bg-slate-800 text-slate-200 font-medium border border-slate-700 hover:bg-slate-700';
                      const selectedRing = selected
                        ? item.variant === 'amber' || item.variant === 'primary'
                          ? 'ring-2 ring-sky-400 shadow-[0_0_18px_rgba(125,211,252,0.35)]'
                          : 'ring-2 ring-sky-300 border-sky-300/80 text-white shadow-[0_0_14px_rgba(125,211,252,0.22)]'
                        : '';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => {
                            if (endScreenCursor !== idx) {
                              setEndScreenCursor(idx);
                            }
                          }}
                          onClick={item.action}
                          className={`py-2.5 rounded-md text-sm transition-all cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-2 ${baseStyle} ${selectedRing}`}
                        >
                          {selected && (
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rotate-45 shrink-0 ${
                                item.variant === 'amber' || item.variant === 'primary'
                                  ? 'bg-slate-950'
                                  : 'bg-sky-300'
                              }`}
                            />
                          )}
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {connectedGamepad && settings.gamepadEnabled && (
                    <p className="mt-3 text-[10px] text-slate-400">
                      D-Pad / Analógico: Selecionar · ✕: Confirmar · ○: Menu
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Ergonomic Floating On-Screen Touch Controls for Mobile / Tablet */}
        {!isTitle && phase === 'PLAYING' && showTouchControls && (
          <div
            aria-label="Controles na tela"
            onContextMenu={(e) => e.preventDefault()}
            className="pointer-events-none absolute inset-x-3 bottom-3 sm:inset-x-5 sm:bottom-4 z-20 flex items-end justify-between select-none touch-none"
          >
            {/* Left D-Pad Cross (Up / Left / Down / Right) */}
            <div className="pointer-events-auto grid grid-cols-3 gap-1.5 p-2 rounded-lg bg-[#05070d]/60 border border-slate-700/60 backdrop-blur-[2px] touch-none">
              <div />
              <button
                type="button"
                aria-label="Mirar para cima"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  touchHeldRef.current.up = true;
                }}
                onPointerUp={() => (touchHeldRef.current.up = false)}
                onPointerCancel={() => (touchHeldRef.current.up = false)}
                className="w-11 h-11 rounded-md bg-slate-900/90 border border-slate-600/80 text-sm font-bold text-slate-100 active:bg-sky-400/30 active:border-sky-300 flex items-center justify-center touch-none"
              >
                ▲
              </button>
              <div />
              <button
                type="button"
                aria-label="Mover para esquerda"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  touchHeldRef.current.left = true;
                }}
                onPointerUp={() => (touchHeldRef.current.left = false)}
                onPointerCancel={() => (touchHeldRef.current.left = false)}
                className="w-11 h-11 rounded-md bg-slate-900/90 border border-slate-600/80 text-sm font-bold text-slate-100 active:bg-sky-400/30 active:border-sky-300 flex items-center justify-center touch-none"
              >
                ◀
              </button>
              <button
                type="button"
                aria-label="Mirar para baixo / Pogo"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  touchHeldRef.current.down = true;
                }}
                onPointerUp={() => (touchHeldRef.current.down = false)}
                onPointerCancel={() => (touchHeldRef.current.down = false)}
                className="w-11 h-11 rounded-md bg-slate-900/90 border border-slate-600/80 text-sm font-bold text-slate-100 active:bg-sky-400/30 active:border-sky-300 flex items-center justify-center touch-none"
              >
                ▼
              </button>
              <button
                type="button"
                aria-label="Mover para direita"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  touchHeldRef.current.right = true;
                }}
                onPointerUp={() => (touchHeldRef.current.right = false)}
                onPointerCancel={() => (touchHeldRef.current.right = false)}
                className="w-11 h-11 rounded-md bg-slate-900/90 border border-slate-600/80 text-sm font-bold text-slate-100 active:bg-sky-400/30 active:border-sky-300 flex items-center justify-center touch-none"
              >
                ▶
              </button>
            </div>

            {/* Right Combat & Movement Action Cluster */}
            <div className="pointer-events-auto flex flex-col items-end gap-2 p-2 rounded-lg bg-[#05070d]/60 border border-slate-700/60 backdrop-blur-[2px] touch-none">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Curar usando Alma"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    touchHeldRef.current.focus = true;
                  }}
                  onPointerUp={() => (touchHeldRef.current.focus = false)}
                  onPointerCancel={() => (touchHeldRef.current.focus = false)}
                  className={`h-11 px-3 rounded-md border text-xs font-semibold flex items-center justify-center touch-none ${
                    soulReady
                      ? 'bg-sky-950/85 border-sky-400/75 text-sky-100 active:bg-sky-500/40'
                      : 'bg-slate-900/85 border-slate-700 text-slate-400 active:bg-slate-700'
                  }`}
                >
                  Curar
                </button>
                <button
                  type="button"
                  aria-label="Lançar Alma Vingativa"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    edgePressRef.current.cast = true;
                  }}
                  className={`h-11 px-3 rounded-md border text-xs font-semibold flex items-center justify-center touch-none ${
                    soulReady
                      ? 'bg-sky-900/80 border-sky-300/80 text-white active:bg-sky-400/50'
                      : 'bg-slate-900/85 border-slate-700 text-slate-400 active:bg-slate-700'
                  }`}
                >
                  Alma
                </button>
                <button
                  type="button"
                  aria-label="Dash Sombrio"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    edgePressRef.current.dash = true;
                  }}
                  className="h-11 px-3.5 rounded-md bg-slate-800/90 border border-slate-500/80 text-xs font-semibold text-slate-100 active:bg-sky-400/35 active:border-sky-300 flex items-center justify-center touch-none"
                >
                  Dash
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Pular e Pulo Duplo"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    touchHeldRef.current.jump = true;
                    edgePressRef.current.jump = true;
                  }}
                  onPointerUp={() => (touchHeldRef.current.jump = false)}
                  onPointerCancel={() => (touchHeldRef.current.jump = false)}
                  className="h-13 px-5 rounded-md bg-slate-800/95 border border-slate-500 text-xs font-bold tracking-wide text-white active:bg-sky-400/40 active:border-sky-200 flex items-center justify-center touch-none"
                >
                  Pular
                </button>
                <button
                  type="button"
                  aria-label="Golpe do Ferrão"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    edgePressRef.current.attack = true;
                  }}
                  className="h-13 px-5 rounded-md bg-slate-100/95 border border-white text-xs font-bold tracking-wide text-slate-950 active:bg-sky-200 flex items-center justify-center touch-none shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
                >
                  Ferrão
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* FULL-SCREEN TITLE MENU OVERLAY (Over Live Animated Sanctuary Canvas) */}
      {isTitle && (
        <>
          {menuView === 'main' && <MenuAmbientMotes />}

          <div
            ref={titleOverlayRef}
            className={`fixed inset-0 z-30 flex flex-col justify-between overflow-y-auto px-5 py-3.5 sm:px-8 sm:py-4 transition-opacity duration-500 ease-out motion-reduce:transition-none ${
              menuView !== 'main' ? 'backdrop-blur-[2px]' : ''
            } ${titleVisible ? 'opacity-100' : 'opacity-0'}`}
            style={{
              background:
                menuView === 'main'
                  ? 'radial-gradient(circle at 50% 45%, rgba(5, 8, 16, 0.06) 0%, rgba(4, 7, 15, 0.24) 72%, rgba(2, 4, 9, 0.58) 100%)'
                  : 'radial-gradient(circle at 50% 42%, rgba(5, 8, 16, 0.80) 0%, rgba(3, 5, 11, 0.90) 68%, rgba(2, 4, 8, 0.96) 100%)',
            }}
          >
            {/* Top-right sound button */}
            <div
              className={`flex items-center justify-between gap-4 shrink-0 transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                titleVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
              }`}
            >
              <div className="text-[11px] sm:text-xs text-slate-300/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] flex flex-wrap items-center gap-x-2 gap-y-1">
                {settings.gamepadEnabled && connectedGamepad && (
                  <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>{connectedGamepad.label}</span>
                  </span>
                )}
              </div>

              <SecondaryMenuPlaque
                variant="compact"
                onClick={toggleMute}
                ariaLabel={settings.muted ? 'Ativar som' : 'Silenciar som'}
                className="h-[32px] px-4 text-xs font-medium shrink-0"
              >
                <span className="inline-flex items-center gap-1.5">
                  {settings.muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-slate-300" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-sky-200" />
                  )}
                  <span>{settings.muted ? 'Mudo' : 'Som'}</span>
                </span>
              </SecondaryMenuPlaque>
            </div>

            {/* Center Monumental Title & Navigation */}
            <div className="my-auto py-2 flex flex-col items-center justify-center w-full">
              {menuView === 'main' && (
                <div className="w-full max-w-[464px] text-center">
                  <div
                    className={`transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                      menuEntered
                        ? 'opacity-100 translate-y-0 scale-100'
                        : 'opacity-0 translate-y-3 scale-95'
                    }`}
                    style={{ transitionDelay: '40ms' }}
                  >
                    <HeroKnightCrest />
                  </div>

                  <h1
                    className={`mt-2 mb-5 font-display font-bold text-[#f8fafc] uppercase drop-shadow-[0_6px_26px_rgba(0,0,0,0.95)] transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                      menuEntered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                    }`}
                    style={{ transitionDelay: '100ms' }}
                  >
                    <span className="block text-[1.9rem] sm:text-[2.35rem] md:text-[2.65rem] leading-[1.04] tracking-[0.07em]">
                      Cavaleiro do
                    </span>
                    <span className="mt-0.5 flex items-center justify-center gap-2 sm:gap-3">
                      <TitleFlourish side="left" />
                      <span className="text-[1.95rem] sm:text-[2.4rem] md:text-[2.7rem] leading-[1.02] tracking-[0.11em]">
                        Abismo
                      </span>
                      <TitleFlourish side="right" />
                    </span>
                  </h1>

                  <nav aria-label="Menu principal" className="flex flex-col items-center gap-2.5">
                    {mainMenuItems[0] && (() => {
                      const startItem = mainMenuItems[0];
                      const selected = menuCursor === 0;
                      return (
                        <div
                          key={startItem.id}
                          className={`w-full max-w-[432px] transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                            menuEntered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                          }`}
                          style={{ transitionDelay: '180ms' }}
                        >
                          <PrimaryMenuPlaque
                            label={startItem.label}
                            selected={selected}
                            onMouseEnter={() => {
                              if (menuCursor !== 0) {
                                setMenuCursor(0);
                                sound.playMenuMove();
                              }
                            }}
                            onClick={startItem.action}
                          />
                        </div>
                      );
                    })()}

                    <div className="w-full max-w-[446px] grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {mainMenuItems.slice(1).map((item, offsetIdx, arr) => {
                        const idx = offsetIdx + 1;
                        const selected = idx === menuCursor;
                        const isTrailingOdd =
                          offsetIdx === arr.length - 1 && arr.length % 2 === 1;
                        return (
                          <div
                            key={item.id}
                            className={`transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                              isTrailingOdd ? 'sm:col-span-2' : ''
                            } ${
                              menuEntered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                            }`}
                            style={{ transitionDelay: `${230 + offsetIdx * 40}ms` }}
                          >
                            <SecondaryMenuPlaque
                              variant={isTrailingOdd ? 'full' : 'half'}
                              centered={!item.meta}
                              selected={selected}
                              onMouseEnter={() => {
                                if (menuCursor !== idx) {
                                  setMenuCursor(idx);
                                  sound.playMenuMove();
                                }
                              }}
                              onClick={item.action}
                              className="w-full h-[38px] px-4"
                            >
                              <span className="small-caps-display text-[13px] sm:text-[14px] font-semibold tracking-[0.07em] truncate">
                                {item.label}
                              </span>
                              {item.meta && (
                                <span
                                  className={`text-[11px] font-medium shrink-0 ${
                                    selected ? 'text-sky-200' : 'text-[#89b9de]'
                                  }`}
                                >
                                  {item.meta}
                                </span>
                              )}
                            </SecondaryMenuPlaque>
                          </div>
                        );
                      })}
                    </div>
                  </nav>
                </div>
              )}

            {menuView === 'mode' && (
              <div className="w-full max-w-4xl">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                      Modo de Jogo
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                      Escolha o desafio antes de entrar na câmara.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setMenuView('main');
                    }}
                    className="gothic-plaque inline-flex items-center gap-1.5 px-4 py-2 rounded-xs text-xs font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {MODES.map((m, idx) => {
                    const active = runConfig.mode === m.id;
                    const focused = subMenuCursor === idx;
                    const isStory = m.id === 'story';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        data-submenu-active={focused ? 'true' : undefined}
                        onMouseEnter={() => setSubMenuCursor(idx)}
                        onClick={() => {
                          sound.playMenuConfirm();
                          setSubMenuCursor(idx);
                          setRunConfig((prev) => ({ ...prev, mode: m.id }));
                        }}
                        className={`text-left p-4 rounded-lg border transition-all cursor-pointer flex flex-col justify-between ${
                          isStory ? 'sm:col-span-2' : ''
                        } ${
                          focused
                            ? 'ring-2 ring-sky-300 border-sky-300/90 shadow-[0_0_24px_rgba(125,211,252,0.2)]'
                            : ''
                        } ${
                          active
                            ? 'bg-slate-800/80 border-sky-300/80 text-white shadow-[0_0_24px_rgba(125,211,252,0.12)]'
                            : 'bg-[#080d18]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-display text-base sm:text-lg font-bold flex items-center gap-2">
                              {focused && (
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rotate-45 bg-sky-300 shrink-0"
                                />
                              )}
                              <span>{m.name}</span>
                            </span>
                            <span className="text-xs text-sky-200 shrink-0">
                              {active ? 'Ativo' : 'Escolher'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mb-2">{m.summary}</p>
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{m.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  {runConfig.mode === 'story' && storyCheckpoint ? (
                    <>
                      <button
                        type="button"
                        data-submenu-active={subMenuCursor === MODES.length ? 'true' : undefined}
                        onMouseEnter={() => setSubMenuCursor(MODES.length)}
                        onClick={() => startGame()}
                        className={`px-4 py-2 rounded-md bg-slate-800 text-slate-200 font-medium text-sm border border-slate-700 hover:bg-slate-700 transition-all cursor-pointer whitespace-nowrap ${
                          subMenuCursor === MODES.length ? 'ring-2 ring-sky-300' : ''
                        }`}
                      >
                        Nova História (Cap. 1)
                      </button>
                      <button
                        type="button"
                        data-submenu-active={
                          subMenuCursor === MODES.length + 1 ? 'true' : undefined
                        }
                        onMouseEnter={() => setSubMenuCursor(MODES.length + 1)}
                        onClick={continueFromCheckpoint}
                        className={`px-6 py-2 rounded-md bg-amber-300 text-slate-950 font-bold text-sm hover:bg-amber-200 transition-all cursor-pointer whitespace-nowrap shadow-[0_0_20px_rgba(251,191,36,0.22)] ${
                          subMenuCursor === MODES.length + 1 ? 'ring-2 ring-sky-400' : ''
                        }`}
                      >
                        Continuar Checkpoint (Cap. {storyCheckpoint.chapterIndex + 1})
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-submenu-active={subMenuCursor === MODES.length ? 'true' : undefined}
                      onMouseEnter={() => setSubMenuCursor(MODES.length)}
                      onClick={() => startGame()}
                      className={`px-6 py-2 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-all cursor-pointer whitespace-nowrap ${
                        subMenuCursor === MODES.length ? 'ring-2 ring-sky-400' : ''
                      }`}
                    >
                      Iniciar Jogo
                    </button>
                  )}
                </div>
              </div>
            )}

            {menuView === 'charms' && (
              <div className="w-full max-w-3xl">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                      Amuletos
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                      Equipe um amuleto desbloqueado ({unlockedCharmsCount}/{CHARMS_CATALOG.length}). Conclua o Modo História para liberar os demais.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setConfirmResetCharms(false);
                      setMenuView('main');
                    }}
                    className="gothic-plaque inline-flex items-center gap-1.5 px-4 py-2 rounded-xs text-xs font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {CHARMS_CATALOG.map((c, idx) => {
                    const unlocked = Boolean(unlockedCharms[c.id]);
                    const active = unlocked && safeActiveCharmId === c.id;
                    const focused = subMenuCursor === idx;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-disabled={!unlocked}
                        data-submenu-active={focused ? 'true' : undefined}
                        onMouseEnter={() => setSubMenuCursor(idx)}
                        onClick={() => {
                          setSubMenuCursor(idx);
                          if (!unlocked) {
                            sound.playWallHit();
                            return;
                          }
                          sound.playMenuConfirm();
                          setRunConfig((prev) => ({ ...prev, charm: c.id }));
                        }}
                        className={`text-left p-4 rounded-lg border transition-all flex items-start gap-3.5 ${
                          focused ? 'ring-2 ring-sky-300 border-sky-300/90' : ''
                        } ${
                          !unlocked
                            ? 'bg-[#060911]/85 border-slate-800/80 text-slate-400 opacity-75 cursor-not-allowed'
                            : active
                              ? 'bg-slate-800/80 border-sky-300/80 text-white shadow-[0_0_24px_rgba(125,211,252,0.12)] cursor-pointer'
                              : 'bg-[#080d18]/85 border-slate-800 text-slate-300 hover:border-slate-600 cursor-pointer'
                        }`}
                      >
                        <div className={unlocked ? '' : 'grayscale opacity-35'}>
                          <PixelCharmIcon charm={c.id} active={active} delayMs={idx * 450} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-display text-base font-bold flex items-center gap-1.5">
                              {focused && (
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rotate-45 bg-sky-300 shrink-0"
                                />
                              )}
                              <span>{c.name}</span>
                            </span>
                            <span
                              className={`text-xs whitespace-nowrap ${
                                unlocked ? 'text-sky-200' : 'text-amber-300/90 font-medium'
                              }`}
                            >
                              {!unlocked ? 'Bloqueado' : active ? 'Equipado' : c.bonus}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                            {unlocked ? c.desc : c.unlockHint}
                          </p>
                          {!unlocked && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Efeito: {c.bonus}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      data-submenu-active={
                        subMenuCursor === CHARMS_CATALOG.length ? 'true' : undefined
                      }
                      onMouseEnter={() => setSubMenuCursor(CHARMS_CATALOG.length)}
                      onClick={() => {
                        if (!confirmResetCharms) {
                          sound.playMenuMove();
                          setConfirmResetCharms(true);
                          return;
                        }
                        sound.playMenuConfirm();
                        const fresh = resetUnlockedCharms();
                        unlockedCharmsRef.current = fresh;
                        setUnlockedCharms(fresh);
                        setRunConfig((prev) => ({ ...prev, charm: 'longnail' }));
                        setConfirmResetCharms(false);
                      }}
                      className={`px-3.5 py-2 rounded-md text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                        subMenuCursor === CHARMS_CATALOG.length ? 'ring-2 ring-sky-300' : ''
                      } ${
                        confirmResetCharms
                          ? 'bg-red-950/80 border-red-500/70 text-red-200 hover:bg-red-900/80'
                          : 'bg-[#080d18]/90 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      {confirmResetCharms ? 'Confirmar Reinício?' : 'Reiniciar Amuletos'}
                    </button>
                    <span className="text-xs text-slate-400">
                      Equipado: <strong className="text-slate-200">{activeCharmObj.name}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    data-submenu-active={
                      subMenuCursor === CHARMS_CATALOG.length + 1 ? 'true' : undefined
                    }
                    onMouseEnter={() => setSubMenuCursor(CHARMS_CATALOG.length + 1)}
                    onClick={() => startGame()}
                    className={`px-6 py-2.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-all cursor-pointer whitespace-nowrap ${
                      subMenuCursor === CHARMS_CATALOG.length + 1 ? 'ring-2 ring-sky-400' : ''
                    }`}
                  >
                    Iniciar Jogo
                  </button>
                </div>
              </div>
            )}

            {menuView === 'achievements' && (
              <div className="w-full max-w-4xl">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                      Conquistas
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1">
                      Progresso de feitos na arena e desafios sem sofrer dano.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setConfirmResetAchievements(false);
                      setMenuView('main');
                    }}
                    className="gothic-plaque inline-flex items-center gap-1.5 px-4 py-2 rounded-xs text-xs font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                {/* Overall Progress Bar */}
                <div className="bg-[#080d18]/90 border border-slate-800 rounded-lg px-5 py-3.5 mb-4">
                  <div className="flex items-center justify-between gap-4 text-xs sm:text-sm mb-2">
                    <span className="text-slate-300 font-medium">Progresso Geral</span>
                    <span className="font-mono-num text-sky-200 font-semibold">
                      {unlockedCount}/{ACHIEVEMENTS.length} desbloqueadas
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-900 rounded-sm overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-sky-300 transition-all duration-200"
                      style={{ width: `${(unlockedCount / ACHIEVEMENTS.length) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
                  {ACHIEVEMENTS.map((def, idx) => {
                    const prog = getAchievementProgress(def, achievements);
                    const pct = Math.round((prog.current / prog.target) * 100);
                    return (
                      <div
                        key={def.id}
                        className={`p-4 rounded-lg border flex items-start gap-3.5 transition-all ${
                          prog.unlocked
                            ? 'bg-slate-800/80 border-sky-300/80 text-white shadow-[0_0_24px_rgba(125,211,252,0.12)]'
                            : 'bg-[#080d18]/85 border-slate-800 text-slate-300'
                        }`}
                      >
                        <div className={prog.unlocked ? '' : 'grayscale opacity-35'}>
                          <PixelAchievementIcon
                            id={def.id}
                            unlocked={prog.unlocked}
                            delayMs={idx * 450}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-display text-sm sm:text-base font-bold truncate">
                              {def.title}
                            </span>
                            <span
                              className={`text-xs whitespace-nowrap ${
                                prog.unlocked ? 'text-sky-200 font-medium' : 'text-slate-500'
                              }`}
                            >
                              {prog.unlocked ? 'Desbloqueada' : 'Bloqueada'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed mb-2.5">
                            {def.description}
                          </p>
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-1 bg-slate-900 rounded-sm overflow-hidden">
                              <div
                                className={`h-full transition-all duration-200 ${
                                  prog.unlocked ? 'bg-sky-300' : 'bg-slate-600'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono-num text-[11px] text-slate-400">
                              {prog.current}/{prog.target}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onMouseEnter={() => setSubMenuCursor(0)}
                    onClick={() => {
                      if (!confirmResetAchievements) {
                        sound.playMenuMove();
                        setConfirmResetAchievements(true);
                        return;
                      }
                      sound.playMenuConfirm();
                      const fresh = resetAchievementStore();
                      achievementStoreRef.current = fresh;
                      setAchievements(fresh);
                      setConfirmResetAchievements(false);
                    }}
                    className={`px-4 py-2 rounded-md text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                      subMenuCursor === 0 ? 'ring-2 ring-sky-300' : ''
                    } ${
                      confirmResetAchievements
                        ? 'bg-red-950/80 border-red-500/70 text-red-200 hover:bg-red-900/80'
                        : 'bg-[#080d18]/90 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {confirmResetAchievements ? 'Confirmar Reinício?' : 'Reiniciar Progresso'}
                  </button>

                  <button
                    type="button"
                    onMouseEnter={() => setSubMenuCursor(1)}
                    onClick={() => startGame()}
                    className={`px-6 py-2.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-all cursor-pointer whitespace-nowrap ${
                      subMenuCursor === 1 ? 'ring-2 ring-sky-400' : ''
                    }`}
                  >
                    Iniciar Jogo
                  </button>
                </div>
              </div>
            )}

            {menuView === 'bestiary' && (
              <div className="w-full max-w-4xl">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                      Bestiário
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1">
                      Criaturas registradas ao enfrentá-las e derrotá-las na arena.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setConfirmResetBestiary(false);
                      setMenuView('main');
                    }}
                    className="gothic-plaque inline-flex items-center gap-1.5 px-4 py-2 rounded-xs text-xs font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                {/* Overall Bestiary Summary */}
                <div className="bg-[#080d18]/90 border border-slate-800 rounded-lg px-5 py-3.5 mb-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm mb-2">
                    <span className="text-slate-300 font-medium">
                      Criaturas Descobertas ·{' '}
                      <span className="font-mono-num text-slate-200">
                        Total de Derrotas: {totalBestiaryDefeats}
                      </span>
                    </span>
                    <div className="flex items-center gap-3 font-mono-num text-xs sm:text-sm">
                      <span className="text-amber-200/95">
                        Notas de Campo {loreUnlockedCount}/{BESTIARY_ENTRIES.length}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="text-sky-200 font-semibold">
                        {discoveredCount}/{BESTIARY_ENTRIES.length} registradas
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-900 rounded-sm overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-sky-300 transition-all duration-200"
                      style={{ width: `${(discoveredCount / BESTIARY_ENTRIES.length) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
                  {BESTIARY_ENTRIES.map((entry) => {
                    const rec = bestiary[entry.kind] ?? { encountered: false, defeated: 0 };
                    const unlocked = rec.encountered || rec.defeated > 0;
                    const loreUnlocked = isBestiaryLoreUnlocked(entry, rec);
                    const remainingDefeats = Math.max(0, entry.loreRequiredDefeats - rec.defeated);
                    const lorePct = Math.min(
                      100,
                      Math.round((rec.defeated / entry.loreRequiredDefeats) * 100)
                    );
                    return (
                      <div
                        key={entry.kind}
                        className={`bestiary-card group p-4 rounded-lg border flex items-start gap-3.5 ${
                          unlocked
                            ? rec.defeated > 0
                              ? 'bg-slate-800/55 border-sky-300/50 hover:border-sky-200/80 hover:bg-slate-800/75 text-white'
                              : 'bg-[#080d18]/90 border-slate-700 hover:border-sky-300/60 hover:bg-[#0c1426]/95 text-slate-200'
                            : 'bg-[#080d18]/75 border-slate-800/90 hover:border-slate-600/80 text-slate-400'
                        }`}
                      >
                        <PixelCreaturePreview
                          kind={entry.kind}
                          spriteKey={entry.spriteKey}
                          unlocked={unlocked}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-display text-sm sm:text-base font-bold truncate">
                              {unlocked ? entry.name : 'Criatura Desconhecida'}
                            </span>
                            <span
                              className={`font-mono-num text-xs whitespace-nowrap ${
                                rec.defeated > 0 ? 'text-sky-200 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              Derrotas: {rec.defeated}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mb-1.5">
                            {unlocked ? entry.habitat : 'Entrada Bloqueada'}
                          </p>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {unlocked
                              ? entry.description
                              : 'Enfrente esta criatura na arena para desbloquear seu registro.'}
                          </p>

                          <div className="mt-2.5 pt-2.5 border-t border-slate-700/60">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wider ${
                                  loreUnlocked ? 'text-amber-200' : 'text-slate-400'
                                }`}
                              >
                                Notas de Campo
                              </span>
                              <span
                                className={`font-mono-num text-[10px] ${
                                  loreUnlocked ? 'text-emerald-300' : 'text-slate-400'
                                }`}
                              >
                                {loreUnlocked
                                  ? 'Completa'
                                  : `${Math.min(rec.defeated, entry.loreRequiredDefeats)}/${entry.loreRequiredDefeats} derrotas`}
                              </span>
                            </div>

                            {loreUnlocked ? (
                              <p className="text-xs text-slate-200/95 italic leading-relaxed">
                                “{entry.lore}”
                              </p>
                            ) : (
                              <>
                                <div className="w-full h-1 bg-slate-900 rounded-xs overflow-hidden mb-1">
                                  <div
                                    className="h-full bg-amber-300/75 transition-all duration-200"
                                    style={{ width: `${lorePct}%` }}
                                  />
                                </div>
                                <p className="text-[11px] text-slate-400 leading-snug">
                                  {unlocked
                                    ? `Derrote mais ${remainingDefeats} ${
                                        remainingDefeats === 1 ? 'exemplar' : 'exemplares'
                                      } para revelar a origem e hábitos desta criatura.`
                                    : `Enfrente e derrote ${entry.loreRequiredDefeats} ${
                                        entry.loreRequiredDefeats === 1 ? 'exemplar' : 'exemplares'
                                      } para decifrar as notas de campo.`}
                                </p>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onMouseEnter={() => setSubMenuCursor(0)}
                    onClick={() => {
                      if (!confirmResetBestiary) {
                        sound.playMenuMove();
                        setConfirmResetBestiary(true);
                        return;
                      }
                      sound.playMenuConfirm();
                      const fresh = resetBestiaryStore();
                      bestiaryStoreRef.current = fresh;
                      setBestiary(fresh);
                      setConfirmResetBestiary(false);
                    }}
                    className={`px-4 py-2 rounded-md text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                      subMenuCursor === 0 ? 'ring-2 ring-sky-300' : ''
                    } ${
                      confirmResetBestiary
                        ? 'bg-red-950/80 border-red-500/70 text-red-200 hover:bg-red-900/80'
                        : 'bg-[#080d18]/90 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {confirmResetBestiary ? 'Confirmar Reinício?' : 'Reiniciar Bestiário'}
                  </button>

                  <button
                    type="button"
                    onMouseEnter={() => setSubMenuCursor(1)}
                    onClick={() => startGame()}
                    className={`px-6 py-2.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-all cursor-pointer whitespace-nowrap ${
                      subMenuCursor === 1 ? 'ring-2 ring-sky-400' : ''
                    }`}
                  >
                    Iniciar Jogo
                  </button>
                </div>
              </div>
            )}

            {menuView === 'gallery' && (
              <GalleryView
                bestiary={bestiary}
                navRef={galleryNavRef}
                onBack={() => {
                  sound.playMenuMove();
                  setMenuView('main');
                }}
                onStartGame={() => startGame()}
              />
            )}

            {menuView === 'controls' && (
              <div className="w-full max-w-3xl">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                      Controles e Técnicas
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1">
                      Suporte a Teclado, Controle Bluetooth (PS4 / Xbox / Genérico) e Tela de Celular.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setMenuView('main');
                    }}
                    className="gothic-plaque inline-flex items-center gap-1.5 px-4 py-2 rounded-xs text-xs font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                {/* Live Controller Connection Banner */}
                <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#080d18]/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Gamepad2
                      className={`w-4 h-4 ${
                        settings.gamepadEnabled && connectedGamepad
                          ? 'text-sky-300'
                          : 'text-slate-500'
                      }`}
                    />
                    {settings.gamepadEnabled && connectedGamepad ? (
                      <span className="text-sky-200 font-medium">
                        {connectedGamepad.label} conectado e pronto para jogar
                      </span>
                    ) : settings.gamepadEnabled ? (
                      <span className="text-slate-300">
                        Pareie seu controle Bluetooth (PS4 DualShock 4, Xbox ou USB) e pressione qualquer botão.
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        Entrada por controle Bluetooth/USB desativada nas Opções.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={cycleTouchControlsMode}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-sky-300" />
                    <span>Botões na Tela: {touchModeLabel}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  {/* Keyboard & Mouse */}
                  <div className="bg-[#080d18]/90 border border-slate-800 rounded-lg p-4">
                    <h3 className="font-display text-sm font-bold text-slate-100 mb-3 tracking-wide">
                      Teclado &amp; Mouse
                    </h3>
                    <div className="flex flex-col gap-2 text-xs">
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Mover e Mirar</span>
                        <span className="font-mono-num text-white">Setas / WASD</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Pular / Pulo Duplo</span>
                        <span className="font-mono-num text-white">Z / J / Espaço</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Golpe do Ferrão</span>
                        <span className="font-mono-num text-white">X / K / Clique</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Dash Sombrio</span>
                        <span className="font-mono-num text-white">Shift / C</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Foco (Curar 1 Máscara)</span>
                        <span className="font-mono-num text-white">Segurar F / L</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1">
                        <span className="text-slate-300">Alma Vingativa</span>
                        <span className="font-mono-num text-white">Q / V</span>
                      </div>
                    </div>
                  </div>

                  {/* Bluetooth PS4 / Generic Gamepad */}
                  <div className="bg-[#080d18]/90 border border-sky-400/35 rounded-lg p-4">
                    <h3 className="font-display text-sm font-bold text-sky-200 mb-3 tracking-wide">
                      Controle Bluetooth (PS4 / Xbox)
                    </h3>
                    <div className="flex flex-col gap-2 text-xs">
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Mover e Mirar</span>
                        <span className="font-mono-num text-white">Analógico Esq. / D-Pad</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Pular / Confirmar</span>
                        <span className="font-mono-num text-white">✕ (PS4) / A</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Golpe do Ferrão</span>
                        <span className="font-mono-num text-white">□ / R1 (PS4) / X</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Dash Sombrio</span>
                        <span className="font-mono-num text-white">R2 / L1 (PS4) / RT</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Foco (Curar) / Voltar</span>
                        <span className="font-mono-num text-white">Segurar ○ (PS4) / B</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-1">
                        <span className="text-slate-300">Alma Vingativa · Pausar</span>
                        <span className="font-mono-num text-white">△ / L2 · Options</span>
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed bg-[#080d18]/75 border border-slate-800/80 rounded-lg p-4">
                  <strong className="text-white">Técnica de Pogo &amp; Celular:</strong> pressione{' '}
                  <strong className="text-sky-200">Baixo + Ferrão</strong> no ar para golpear
                  inimigos ou espinhos por cima e resetar seu Dash aéreo. No celular, os botões na
                  tela aparecem automaticamente durante a partida ou podem ser fixados acima.
                </p>
              </div>
            )}

            {menuView === 'options' && (
              <div className="w-full max-w-lg">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                      Opções
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1">
                      Ajustes de áudio, apresentação visual e controles.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setMenuView('main');
                    }}
                    className="gothic-plaque inline-flex items-center gap-1.5 px-4 py-2 rounded-xs text-xs font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2.5">
                  {optionsItems.map((item, idx) => {
                    const selected = subMenuCursor === idx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-submenu-active={selected ? 'true' : undefined}
                        onMouseEnter={() => {
                          if (subMenuCursor !== idx) {
                            setSubMenuCursor(idx);
                          }
                        }}
                        onClick={() => {
                          setSubMenuCursor(idx);
                          item.action();
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-lg border text-sm cursor-pointer transition-all ${
                          selected
                            ? 'bg-slate-800/80 border-sky-300/85 ring-1 ring-sky-300/60 shadow-[0_0_20px_rgba(125,211,252,0.14)]'
                            : 'bg-[#080d18]/90 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="text-left flex items-center gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rotate-45 shrink-0 transition-opacity ${
                              selected ? 'bg-sky-300 opacity-100' : 'opacity-0'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-slate-100 font-medium">{item.title}</div>
                            {item.subtitle && (
                              <div className="text-[11px] text-slate-400">{item.subtitle}</div>
                            )}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 ${
                            item.active ? 'text-sky-200 font-medium' : 'text-slate-400'
                          }`}
                        >
                          {item.value}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

            {/* Bottom Navigation Hint */}
            <div
              className={`shrink-0 text-center text-xs text-slate-300/85 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                titleVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
              }`}
              style={{ transitionDelay: '220ms' }}
            >
              {menuView === 'main'
                ? connectedGamepad
                  ? 'Setas / Analógico para navegar · Enter / ✕ para confirmar'
                  : 'Setas/WASD para navegar · Enter para confirmar'
                : connectedGamepad
                  ? 'Setas / Analógico para navegar · ✕ para selecionar · ○ / Esc para voltar'
                  : 'Setas / WASD para navegar · Enter para selecionar · Esc para voltar'}
            </div>
          </div>
        </>
      )}

    </div>
  );
}
