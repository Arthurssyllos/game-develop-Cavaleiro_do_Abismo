import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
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
import { HollowArenaEngine } from './game/engine';
import {
  ConnectedGamepadInfo,
  GamepadPoller,
  detectGamepadProfile,
  formatGamepadLabel,
  getFirstConnectedGamepad,
} from './game/gamepad';
import {
  SurvivalRecordStore,
  loadSurvivalRecord,
  saveSurvivalRecord,
} from './game/records';
import { getSprites } from './game/sprites';
import {
  CharmId,
  GAME_HEIGHT,
  GAME_WIDTH,
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputState,
  RunConfig,
  TouchControlsMode,
} from './game/types';

type MenuView = 'main' | 'mode' | 'charms' | 'achievements' | 'bestiary' | 'controls' | 'options';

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
  boss: null,
  bannerText: null,
  bannerId: 0,
  contextualTip: null,
};

const MODES: Array<{ id: GameMode; name: string; summary: string; desc: string }> = [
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

const CHARMS: Array<{ id: CharmId; name: string; bonus: string; desc: string }> = [
  {
    id: 'longnail',
    name: 'Ferrão Longo',
    bonus: '+Alcance do Golpe',
    desc: 'Aumenta o alcance do arco do ferrão em todas as direções.',
  },
  {
    id: 'soul_catcher',
    name: 'Apanhador de Almas',
    bonus: '+50% de Alma',
    desc: 'Coleta mais Alma a cada golpe acertado em inimigos.',
  },
  {
    id: 'dashmaster',
    name: 'Mestre do Dash',
    bonus: '-45% Recarga de Dash',
    desc: 'Reduz quase pela metade o intervalo entre avanços sombrios.',
  },
  {
    id: 'fragile_heart',
    name: 'Coração Frágil',
    bonus: '+2 Máscaras de Vida',
    desc: 'Começa a partida com 7 Máscaras de Vida em vez de 5.',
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

function PixelMaskIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="20"
      height="24"
      viewBox="0 0 10 12"
      className={`transition-transform duration-150 ${filled ? 'scale-100' : 'scale-90 opacity-40'}`}
      aria-hidden="true"
    >
      <rect x="2" y="0" width="2" height="3" fill={filled ? '#f4f7fb' : '#334155'} />
      <rect x="6" y="0" width="2" height="3" fill={filled ? '#f4f7fb' : '#334155'} />
      <rect x="1" y="3" width="8" height="7" fill={filled ? '#f4f7fb' : '#1e293b'} />
      <rect x="2" y="10" width="6" height="1" fill={filled ? '#cad6e6' : '#1e293b'} />
      <rect x="2" y="5" width="2" height="2" fill="#05070d" />
      <rect x="6" y="5" width="2" height="2" fill="#05070d" />
    </svg>
  );
}

function PixelCrestEmblem() {
  return (
    <svg width="42" height="47" viewBox="0 0 16 18" className="mx-auto drop-shadow-[0_0_16px_rgba(186,230,253,0.22)]" aria-hidden="true">
      <rect x="3" y="0" width="2" height="4" fill="#e2e8f0" />
      <rect x="11" y="0" width="2" height="4" fill="#e2e8f0" />
      <rect x="4" y="4" width="8" height="2" fill="#f8fafc" />
      <rect x="2" y="6" width="12" height="7" fill="#f8fafc" />
      <rect x="4" y="13" width="8" height="2" fill="#cbd5e1" />
      <rect x="4" y="8" width="2" height="3" fill="#05070d" />
      <rect x="10" y="8" width="2" height="3" fill="#05070d" />
      <rect x="7" y="16" width="2" height="2" fill="#7dd3fc" />
    </svg>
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
}: {
  id: AchievementId;
  unlocked: boolean;
}) {
  const primary = unlocked ? '#f8fafc' : '#64748b';
  const accent = unlocked
    ? id === 'radiant_duel' || id === 'abyss_conqueror'
      ? '#fbbf24'
      : '#7dd3fc'
    : '#475569';

  return (
    <svg width="28" height="28" viewBox="0 0 12 12" className="shrink-0" aria-hidden="true">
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
  spriteKey,
  unlocked,
}: {
  spriteKey: string;
  unlocked: boolean;
}) {
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sp = getSprites()[spriteKey];
    if (!sp) return;

    ctx.imageSmoothingEnabled = false;
    const scale = sp.w >= 36 ? 1 : 2;
    const drawW = sp.w * scale;
    const drawH = sp.h * scale;
    const dx = Math.floor((canvas.width - drawW) / 2);
    const dy = Math.floor((canvas.height - drawH) / 2);
    ctx.drawImage(sp.normal, dx, dy, drawW, drawH);
  }, [spriteKey]);

  return (
    <div className="w-14 h-14 rounded-md bg-[#050811] border border-slate-800/90 flex items-center justify-center shrink-0">
      <canvas
        ref={previewRef}
        width={52}
        height={48}
        className={`pixel-canvas block ${unlocked ? 'opacity-100' : 'brightness-0 opacity-30'}`}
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
  const prevSoulRef = useRef(INITIAL_HUD.soul);
  const prevHpRef = useRef(INITIAL_HUD.hp);
  const [menuView, setMenuView] = useState<MenuView>('main');
  const [menuCursor, setMenuCursor] = useState(0);
  const [titleVisible, setTitleVisible] = useState(false);
  const [menuEntered, setMenuEntered] = useState(false);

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

  const [settings, setSettings] = useState<GameSettings>(() => ({
    muted: false,
    musicEnabled: loadMusicSetting(),
    screenShake: true,
    scanlines: false,
    beginnerTips: loadBeginnerTipsSetting(
      Boolean(loadAchievementStore().unlocked.guardian_slayer)
    ),
    gamepadEnabled: loadGamepadSetting(),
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

  const [toasts, setToasts] = useState<Array<{ key: string; def: AchievementDefinition }>>([]);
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

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((id) => window.clearTimeout(id));
      toastTimersRef.current = [];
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
      setIsNewSurvivalRecord(false);
      setMenuView('main');
      engineRef.current?.startNewGame(overrideConfig ?? runConfig);
    },
    [runConfig]
  );

  const returnToMenu = useCallback(() => {
    sound.playMenuConfirm();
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
  const activeCharmObj = CHARMS.find((c) => c.id === runConfig.charm) ?? CHARMS[0];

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

  const mainMenuItems = [
    {
      id: 'start',
      label: 'Iniciar Jogo',
      meta: null,
      action: () => startGame(),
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
      meta: activeCharmObj.name,
      action: () => {
        sound.playMenuConfirm();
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

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const menuViewRef = useRef(menuView);
  menuViewRef.current = menuView;
  const menuCursorRef = useRef(menuCursor);
  menuCursorRef.current = menuCursor;
  const mainMenuItemsRef = useRef(mainMenuItems);
  mainMenuItemsRef.current = mainMenuItems;
  const startGameRef = useRef(startGame);
  startGameRef.current = startGame;
  const returnToMenuRef = useRef(returnToMenu);
  returnToMenuRef.current = returnToMenu;
  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;
  const connectedGamepadIdRef = useRef<string | null>(connectedGamepad?.id ?? null);

  useEffect(() => {
    sound.setMusicEnabled(settings.musicEnabled);
  }, [settings.musicEnabled]);

  useEffect(() => {
    sound.setMusicDucked(phase !== 'PLAYING');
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
        }
        prevSoulRef.current = snapshot.soul;
        prevHpRef.current = snapshot.hp;
        setHud(snapshot);
      },
      handleAchievementEvent,
      handleBestiaryEvent,
      handleWaveSurvived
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
              sound.playMenuMove();
              setMenuCursor((prev) => (prev % 2 === 1 ? prev + 1 : prev - 1));
            } else if (menuActions.confirm) {
              items[curIdx]?.action();
            }
          } else if (menuActions.back || pausePressed) {
            sound.playMenuMove();
            setMenuView('main');
          }
        } else if (currentPhase === 'PLAYING' && pausePressed) {
          togglePauseRef.current();
        } else if (currentPhase === 'PAUSED') {
          if (pausePressed || menuActions.back || menuActions.confirm) {
            togglePauseRef.current();
          }
        } else if (currentPhase === 'VICTORY' || currentPhase === 'GAME_OVER') {
          if (menuActions.confirm) {
            startGameRef.current();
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
              sound.playMenuMove();
              setMenuCursor((prev) => (prev % 2 === 1 ? prev + 1 : prev - 1));
            }
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') {
            mainMenuItems[menuCursor]?.action();
            return;
          }
        } else if (e.code === 'Escape' || e.code === 'Backspace') {
          sound.playMenuMove();
          setMenuView('main');
          return;
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (currentPhase === 'PLAYING' || currentPhase === 'PAUSED') {
          togglePause();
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
  }, [menuCursor, menuView, mainMenuItems, togglePause]);

  const soulPercent = Math.min(100, Math.round((hud.soul / hud.maxSoul) * 100));
  const soulReady = hud.soul >= 33;
  const isTitle = phase === 'TITLE_MENU';
  const showTouchControls =
    settings.touchControlsMode === 'on' ||
    (settings.touchControlsMode === 'auto' && isTouchDevice);
  const touchModeLabel =
    settings.touchControlsMode === 'auto'
      ? 'Automático (Celular)'
      : settings.touchControlsMode === 'on'
        ? 'Sempre Ativado'
        : 'Desativado';

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#05070d] text-slate-100 flex flex-col relative">
      {/* Top Bar (shown during gameplay/pause/endgame; full-screen menu takes over on TITLE_MENU) */}
      {!isTitle && (
        <header className="shrink-0 h-13 px-4 md:px-6 border-b border-slate-800/80 bg-[#080c16] flex items-center justify-between gap-4 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-display text-base md:text-lg font-bold tracking-wide text-slate-100 whitespace-nowrap shrink-0">
              Cavaleiro do Abismo
            </h1>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 text-xs text-slate-400 font-mono-num whitespace-nowrap">
            <span className="text-slate-200">
              {hud.totalWaves === null
                ? `Onda ${hud.wave} · ${Math.round(hud.speedMultiplier * 100)}% Vel.`
                : `Onda ${hud.wave}/${hud.totalWaves}`}
            </span>
            {hud.mode === 'classic' && hud.speedMultiplier > 1.01 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    hud.speedMultiplier >= 1.35 ? 'text-amber-300 font-semibold' : 'text-sky-200'
                  }
                >
                  Agressividade {Math.round(hud.speedMultiplier * 100)}%
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-slate-400 font-sans">{hud.waveTitle}</span>
            <span aria-hidden="true">·</span>
            <span>
              Pontos {hud.score}
              {hud.comboMultiplier > 1 && (
                <span className="ml-1.5 text-amber-300 font-semibold">
                  ×{hud.comboMultiplier}
                </span>
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatTime(hud.elapsedSeconds)}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {settings.gamepadEnabled && connectedGamepad && (
              <span
                title={`${connectedGamepad.label} conectado`}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-sky-200 bg-sky-950/50 border border-sky-400/40 whitespace-nowrap"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>{connectedGamepad.label}</span>
              </span>
            )}

            <button
              type="button"
              onClick={cycleTouchControlsMode}
              title="Alternar botões na tela para celular"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                showTouchControls
                  ? 'text-sky-200 bg-sky-950/60 border-sky-400/50 hover:bg-sky-900/60'
                  : 'text-slate-300 bg-slate-900 border-slate-800 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tela: {settings.touchControlsMode === 'auto' ? 'Auto' : settings.touchControlsMode === 'on' ? 'Sim' : 'Não'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {settings.muted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>{settings.muted ? 'Mudo' : 'Som'}</span>
            </button>

            {(phase === 'PLAYING' || phase === 'PAUSED') && (
              <>
                <button
                  type="button"
                  onClick={togglePause}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  {phase === 'PAUSED' ? (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Retomar</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pausar</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => startGame()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar</span>
                </button>
              </>
            )}
          </div>
        </header>
      )}

      {/* Main Canvas Stage (Full-screen backdrop during TITLE_MENU, 16:9 Arena during play) */}
      <main
        className={
          isTitle
            ? 'fixed inset-0 z-0'
            : 'flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 relative'
        }
      >
        <div
          className={
            isTitle
              ? 'w-full h-full relative'
              : 'relative w-full h-full max-w-[1280px] flex items-center justify-center'
          }
        >
          <div
            className={
              isTitle
                ? 'w-full h-full relative bg-[#05070d]'
                : 'relative aspect-video max-h-full max-w-full w-auto h-auto rounded-lg overflow-hidden border border-slate-800 shadow-[0_24px_80px_rgba(0,0,0,0.85)] bg-[#05070d]'
            }
            style={
              isTitle
                ? undefined
                : { width: 'min(100%, max(260px, calc((100vh - 118px) * 16 / 9)))' }
            }
          >
            <canvas
              ref={canvasRef}
              width={GAME_WIDTH}
              height={GAME_HEIGHT}
              onMouseDown={(e) => {
                if (phase === 'PLAYING' && e.button === 0) {
                  edgePressRef.current.attack = true;
                }
              }}
              className={`w-full h-full block pixel-canvas ${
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

            {/* In-Arena Top-Left Hollow Knight HUD + Combo Counter */}
            {!isTitle && (
              <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-2">
                <div className="flex items-center gap-3 bg-[#05070d]/75 backdrop-blur-[2px] px-3 py-2 rounded-md border border-slate-800/70">
                  <div className="relative shrink-0">
                    {soulSurgeKey > 0 && (
                      <span
                        key={soulSurgeKey}
                        aria-hidden="true"
                        className="soul-surge-ring pointer-events-none absolute inset-0 rounded-full border-2 border-sky-200/90"
                      />
                    )}
                    <div
                      className={`relative w-9 h-9 rounded-full border-2 bg-[#090d18] overflow-hidden transition-colors duration-200 ${
                        soulReady
                          ? 'border-sky-100 shadow-[0_0_12px_rgba(186,230,253,0.45)]'
                          : 'border-slate-300/80'
                      }`}
                    >
                      <div
                        className={`absolute bottom-0 left-0 right-0 transition-[height] duration-300 ease-out ${
                          soulReady ? 'bg-sky-100 shadow-[0_0_10px_#bae6fd]' : 'bg-sky-300/65'
                        }`}
                        style={{ height: `${soulPercent}%` }}
                      >
                        {hud.soul > 0 && hud.soul < hud.maxSoul && (
                          <div
                            aria-hidden="true"
                            className="soul-liquid-crest absolute -top-1 left-0 w-[200%] h-1.5 rounded-full bg-white/75 blur-[0.5px]"
                          />
                        )}
                      </div>
                      {soulSurgeKey > 0 && (
                        <span
                          key={`flash-${soulSurgeKey}`}
                          aria-hidden="true"
                          className="soul-surge-ring pointer-events-none absolute inset-0 rounded-full bg-white/35"
                        />
                      )}
                      <span className="relative z-10 w-full h-full flex items-center justify-center text-[10px] font-mono-num font-bold text-slate-900 mix-blend-difference">
                        {hud.soul}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: hud.maxHp }).map((_, idx) => {
                        const isNewlyHealed = healPulseKey > 0 && idx === hud.hp - 1;
                        return (
                          <div
                            key={isNewlyHealed ? `heal-${idx}-${healPulseKey}` : idx}
                            className={isNewlyHealed ? 'mask-heal-pop' : undefined}
                          >
                            <PixelMaskIcon filled={idx < hud.hp} />
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono-num text-slate-300">
                      <span>
                        Vida {hud.hp}/{hud.maxHp}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={soulReady ? 'text-sky-200' : 'text-slate-400'}>
                        {soulReady ? 'Alma Pronta' : 'Alma Baixa'}
                      </span>
                    </div>
                  </div>
                </div>

                {phase === 'PLAYING' && hud.comboCount > 0 && (
                  <div
                    aria-live="polite"
                    className={`min-w-[148px] bg-[#05070d]/82 backdrop-blur-[2px] px-3 py-1.5 rounded-md border transition-colors duration-150 ${
                      hud.comboMultiplier >= 3
                        ? 'border-orange-400/80 shadow-[0_0_16px_rgba(251,146,60,0.28)]'
                        : hud.comboMultiplier >= 2.5
                          ? 'border-amber-400/70'
                          : hud.comboMultiplier >= 1.5
                            ? 'border-sky-400/60'
                            : 'border-slate-700/75'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-display text-xs font-bold tracking-wide text-white">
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
                                : 'text-slate-300'
                        }`}
                      >
                        {hud.comboMultiplier > 1 ? `×${hud.comboMultiplier} Pontos` : '×1 Pontos'}
                      </span>
                    </div>
                    <div className="mt-1 w-full h-1 bg-slate-900/90 rounded-xs overflow-hidden">
                      <div
                        className={`h-full transition-[width] duration-75 ${
                          hud.comboMultiplier >= 3
                            ? 'bg-orange-400'
                            : hud.comboMultiplier >= 2.5
                              ? 'bg-amber-300'
                              : hud.comboMultiplier >= 1.5
                                ? 'bg-sky-300'
                                : 'bg-slate-400'
                        }`}
                        style={{ width: `${Math.round(hud.comboTimeRemaining * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Animated Wave Transition Banner */}
            {phase === 'PLAYING' && hud.bannerText && (
              <div
                key={hud.bannerId}
                className={`wave-banner-enter pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 text-center px-5 py-2 bg-[#05070d]/90 backdrop-blur-[2px] rounded-md shadow-[0_10px_28px_rgba(0,0,0,0.85)] border ${
                  hud.bannerText.includes('Guardião') || hud.bannerText.includes('Alerta')
                    ? 'border-orange-400/65'
                    : 'border-sky-300/40'
                }`}
              >
                <div className="flex items-center justify-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`h-px w-6 ${
                      hud.bannerText.includes('Guardião') || hud.bannerText.includes('Alerta')
                        ? 'bg-gradient-to-r from-transparent to-orange-400/80'
                        : 'bg-gradient-to-r from-transparent to-sky-300/70'
                    }`}
                  />
                  <p
                    className={`font-display text-sm sm:text-base font-semibold tracking-wider whitespace-nowrap ${
                      hud.bannerText.includes('Guardião') || hud.bannerText.includes('Alerta')
                        ? 'text-amber-200'
                        : 'text-slate-100'
                    }`}
                  >
                    {hud.bannerText}
                  </p>
                  <span
                    aria-hidden="true"
                    className={`h-px w-6 ${
                      hud.bannerText.includes('Guardião') || hud.bannerText.includes('Alerta')
                        ? 'bg-gradient-to-l from-transparent to-orange-400/80'
                        : 'bg-gradient-to-l from-transparent to-sky-300/70'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Top-Right Non-Blocking Stack: Achievement Notifications & Beginner Tips */}
            {!isTitle &&
              (toasts.length > 0 || (phase === 'PLAYING' && hud.contextualTip && hud.wave <= 2)) && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute top-3 right-3 z-20 flex flex-col items-end gap-2 max-w-[270px]"
                >
                  {toasts.map((toast) => (
                    <div
                      key={toast.key}
                      className="w-full flex items-center gap-3 bg-[#080d18]/95 border border-sky-400/55 rounded-md px-3.5 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.85)]"
                    >
                      <PixelAchievementIcon id={toast.def.id} unlocked />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-sky-300 leading-tight">
                          Conquista Desbloqueada
                        </p>
                        <p className="font-display text-xs font-bold text-white truncate">
                          {toast.def.title}
                        </p>
                        <p className="text-[11px] text-slate-300 leading-snug">
                          {toast.def.description}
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
            {phase === 'PAUSED' && (
              <div className="absolute inset-0 bg-[#05070d]/82 backdrop-blur-[2px] flex items-center justify-center p-4">
                <div className="w-full max-w-sm max-h-full overflow-y-auto bg-[#080d18]/95 border border-slate-700/80 rounded-lg p-6 text-center shadow-2xl">
                  <h2 className="font-display text-2xl font-bold text-white mb-1">Jogo Pausado</h2>
                  <p className="text-xs text-slate-400 mb-5">
                    {hud.totalWaves === null
                      ? `Onda ${hud.wave} (${Math.round(hud.speedMultiplier * 100)}% Vel.) · ${hud.wavesSurvived} sobrevividas`
                      : hud.mode === 'classic'
                        ? `Onda ${hud.wave} de ${hud.totalWaves} · Agressividade ${Math.round(hud.speedMultiplier * 100)}%`
                        : `Onda ${hud.wave} de ${hud.totalWaves} · ${hud.waveTitle}`}
                  </p>

                  <div className="flex flex-col gap-2 mb-4">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="w-full py-2 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Retomar
                    </button>
                    <button
                      type="button"
                      onClick={() => startGame()}
                      className="w-full py-2 rounded-md bg-slate-800 text-slate-200 font-medium text-sm border border-slate-700 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Reiniciar Arena
                    </button>
                    <button
                      type="button"
                      onClick={returnToMenu}
                      className="w-full py-2 rounded-md bg-[#050811] text-slate-300 font-medium text-sm border border-slate-800 hover:border-slate-600 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Menu Principal
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Som: {settings.muted ? 'Mudo' : 'Ligado'}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={toggleMusic}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Música: {settings.musicEnabled ? 'Lig.' : 'Desl.'}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={toggleScreenShake}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Tremor: {settings.screenShake ? 'Sim' : 'Não'}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={cycleTouchControlsMode}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Tela: {settings.touchControlsMode === 'auto' ? 'Auto' : settings.touchControlsMode === 'on' ? 'Sim' : 'Não'}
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
                    {phase === 'VICTORY' ? 'ENCROZAS PURIFICADAS' : 'CASCA ESTILHAÇADA'}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mb-2">
                    {phase === 'VICTORY' ? 'Vitória no Abismo' : 'Fim de Jogo'}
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

                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => startGame()}
                      className="px-5 py-2.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      Jogar Novamente
                    </button>
                    <button
                      type="button"
                      onClick={returnToMenu}
                      className="px-5 py-2.5 rounded-md bg-slate-800 text-slate-200 font-medium text-sm border border-slate-700 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Menu Principal
                    </button>
                  </div>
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

      {/* FULL-SCREEN TITLE MENU OVERLAY */}
      {isTitle && (
        <div
          className={`fixed inset-0 z-30 flex flex-col justify-between overflow-y-auto px-5 py-3.5 sm:px-8 sm:py-5 transition-opacity duration-500 ease-out motion-reduce:transition-none ${
            titleVisible ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(8, 13, 24, 0.62) 0%, rgba(5, 7, 13, 0.88) 70%, rgba(3, 5, 10, 0.96) 100%)',
          }}
        >
          {/* Top-right sound button & active setup line */}
          <div
            className={`flex items-center justify-between gap-4 shrink-0 transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
              titleVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
            }`}
          >
            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-slate-200 font-medium">{activeModeObj.name}</span>
              <span aria-hidden="true">·</span>
              <span>{activeCharmObj.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-sky-200/90">
                Conquistas {unlockedCount}/{ACHIEVEMENTS.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-slate-300">
                Bestiário {discoveredCount}/{BESTIARY_ENTRIES.length}
              </span>
              {settings.gamepadEnabled && connectedGamepad && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>{connectedGamepad.label}</span>
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-200 bg-[#080d18]/80 border border-slate-700/70 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {settings.muted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>{settings.muted ? 'Mudo' : 'Som'}</span>
            </button>
          </div>

          {/* Center Monumental Title & Navigation */}
          <div className="my-auto py-2 flex flex-col items-center justify-center w-full">
            {menuView === 'main' && (
              <div className="w-full max-w-lg text-center">
                <div
                  className={`transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                    menuEntered
                      ? 'opacity-100 translate-y-0 scale-100'
                      : 'opacity-0 translate-y-3 scale-95'
                  }`}
                  style={{ transitionDelay: '40ms' }}
                >
                  <PixelCrestEmblem />
                </div>

                <h1
                  className={`mt-2 font-display text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-wider drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                    menuEntered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                  }`}
                  style={{ transitionDelay: '100ms' }}
                >
                  Cavaleiro do Abismo
                </h1>

                <div
                  className={`mt-2.5 mb-4 h-px w-36 mx-auto bg-gradient-to-r from-transparent via-slate-500/60 to-transparent transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                    menuEntered ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                  }`}
                  style={{ transitionDelay: '150ms' }}
                />

                <nav aria-label="Menu principal" className="flex flex-col items-center gap-2.5">
                  {mainMenuItems[0] && (() => {
                    const startItem = mainMenuItems[0];
                    const selected = menuCursor === 0;
                    return (
                      <div
                        key={startItem.id}
                        className={`w-full max-w-sm transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                          menuEntered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                        }`}
                        style={{ transitionDelay: '190ms' }}
                      >
                        <button
                          type="button"
                          onMouseEnter={() => {
                            if (menuCursor !== 0) {
                              setMenuCursor(0);
                              sound.playMenuMove();
                            }
                          }}
                          onClick={startItem.action}
                          className={`w-full flex items-center justify-center gap-3 px-6 py-2.5 rounded-md transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 ${
                            selected
                              ? 'text-white scale-[1.02] bg-slate-800/65 border border-sky-300/70 shadow-[0_0_24px_rgba(125,211,252,0.16)]'
                              : 'text-slate-100 bg-[#080d18]/80 border border-slate-700/80 hover:text-white hover:border-slate-500'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rotate-45 transition-opacity ${
                              selected ? 'bg-sky-200 opacity-100' : 'opacity-0'
                            }`}
                          />
                          <span className="font-display text-lg sm:text-xl font-bold tracking-wide">
                            {startItem.label}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rotate-45 transition-opacity ${
                              selected ? 'bg-sky-200 opacity-100' : 'opacity-0'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })()}

                  <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {mainMenuItems.slice(1).map((item, offsetIdx) => {
                      const idx = offsetIdx + 1;
                      const selected = idx === menuCursor;
                      return (
                        <div
                          key={item.id}
                          className={`transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                            menuEntered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                          }`}
                          style={{ transitionDelay: `${240 + offsetIdx * 45}ms` }}
                        >
                          <button
                            type="button"
                            onMouseEnter={() => {
                              if (menuCursor !== idx) {
                                setMenuCursor(idx);
                                sound.playMenuMove();
                              }
                            }}
                            onClick={item.action}
                            className={`w-full flex items-center justify-between gap-2 px-4 py-2 rounded-md transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 ${
                              selected
                                ? 'text-white bg-slate-800/55 border border-slate-500/80 shadow-[0_0_20px_rgba(125,211,252,0.12)]'
                                : 'text-slate-300/90 bg-[#080d18]/70 border border-slate-800/80 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 rotate-45 shrink-0 transition-opacity ${
                                  selected ? 'bg-sky-200 opacity-100' : 'opacity-0'
                                }`}
                              />
                              <span className="font-display text-sm sm:text-base font-semibold tracking-wide truncate">
                                {item.label}
                              </span>
                            </span>
                            {item.meta && (
                              <span className="text-[11px] font-mono-num text-sky-200/85 shrink-0">
                                {item.meta}
                              </span>
                            )}
                          </button>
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium text-slate-200 bg-[#080d18]/90 border border-slate-700 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {MODES.map((m) => {
                    const active = runConfig.mode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          sound.playMenuConfirm();
                          setRunConfig((prev) => ({ ...prev, mode: m.id }));
                        }}
                        className={`text-left p-4 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between ${
                          active
                            ? 'bg-slate-800/80 border-sky-300/80 text-white shadow-[0_0_24px_rgba(125,211,252,0.12)]'
                            : 'bg-[#080d18]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-display text-base sm:text-lg font-bold">{m.name}</span>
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

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => startGame()}
                    className="px-6 py-2 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Iniciar Jogo
                  </button>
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
                      Equipe um amuleto para alterar seus atributos na arena.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMenuMove();
                      setMenuView('main');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium text-slate-200 bg-[#080d18]/90 border border-slate-700 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {CHARMS.map((c, idx) => {
                    const active = runConfig.charm === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          sound.playMenuConfirm();
                          setRunConfig((prev) => ({ ...prev, charm: c.id }));
                        }}
                        className={`text-left p-4 rounded-lg border transition-colors cursor-pointer flex items-start gap-3.5 ${
                          active
                            ? 'bg-slate-800/80 border-sky-300/80 text-white shadow-[0_0_24px_rgba(125,211,252,0.12)]'
                            : 'bg-[#080d18]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <PixelCharmIcon charm={c.id} active={active} delayMs={idx * 450} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-display text-base font-bold">{c.name}</span>
                            <span className="text-xs text-sky-200 whitespace-nowrap">
                              {active ? 'Equipado' : c.bonus}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                            {c.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-400">
                    Amuleto atual: <strong className="text-slate-200">{activeCharmObj.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => startGame()}
                    className="px-6 py-2.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-colors cursor-pointer whitespace-nowrap"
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium text-slate-200 bg-[#080d18]/90 border border-slate-700 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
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
                  {ACHIEVEMENTS.map((def) => {
                    const prog = getAchievementProgress(def, achievements);
                    const pct = Math.round((prog.current / prog.target) * 100);
                    return (
                      <div
                        key={def.id}
                        className={`p-4 rounded-lg border flex items-start gap-3.5 transition-colors ${
                          prog.unlocked
                            ? 'bg-slate-800/60 border-sky-300/60 text-white'
                            : 'bg-[#080d18]/85 border-slate-800 text-slate-300'
                        }`}
                      >
                        <PixelAchievementIcon id={def.id} unlocked={prog.unlocked} />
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
                    className={`px-4 py-2 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      confirmResetAchievements
                        ? 'bg-red-950/80 border-red-500/70 text-red-200 hover:bg-red-900/80'
                        : 'bg-[#080d18]/90 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {confirmResetAchievements ? 'Confirmar Reinício?' : 'Reiniciar Progresso'}
                  </button>

                  <button
                    type="button"
                    onClick={() => startGame()}
                    className="px-6 py-2.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-colors cursor-pointer whitespace-nowrap"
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium text-slate-200 bg-[#080d18]/90 border border-slate-700 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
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
                        className={`p-4 rounded-lg border flex items-start gap-3.5 transition-colors ${
                          unlocked
                            ? rec.defeated > 0
                              ? 'bg-slate-800/55 border-sky-300/50 text-white'
                              : 'bg-[#080d18]/90 border-slate-700 text-slate-200'
                            : 'bg-[#080d18]/75 border-slate-800/90 text-slate-400'
                        }`}
                      >
                        <PixelCreaturePreview spriteKey={entry.spriteKey} unlocked={unlocked} />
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
                    className={`px-4 py-2 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      confirmResetBestiary
                        ? 'bg-red-950/80 border-red-500/70 text-red-200 hover:bg-red-900/80'
                        : 'bg-[#080d18]/90 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {confirmResetBestiary ? 'Confirmar Reinício?' : 'Reiniciar Bestiário'}
                  </button>

                  <button
                    type="button"
                    onClick={() => startGame()}
                    className="px-6 py-2.5 rounded-md bg-slate-100 text-slate-950 font-semibold text-sm hover:bg-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Iniciar Jogo
                  </button>
                </div>
              </div>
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium text-slate-200 bg-[#080d18]/90 border border-slate-700 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium text-slate-200 bg-[#080d18]/90 border border-slate-700 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={toggleGamepad}
                    className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-lg bg-[#080d18]/90 border border-slate-800 hover:border-slate-600 text-sm cursor-pointer transition-colors"
                  >
                    <div className="text-left">
                      <div className="text-slate-100 font-medium">Controle Bluetooth / USB</div>
                      <div className="text-[11px] text-slate-400">
                        {connectedGamepad
                          ? `Detectado: ${connectedGamepad.label}`
                          : 'PS4 DualShock 4, Xbox ou padrão'}
                      </div>
                    </div>
                    <span className={settings.gamepadEnabled ? 'text-sky-200' : 'text-slate-400'}>
                      {settings.gamepadEnabled ? 'Ativado' : 'Desativado'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={cycleTouchControlsMode}
                    className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-lg bg-[#080d18]/90 border border-slate-800 hover:border-slate-600 text-sm cursor-pointer transition-colors"
                  >
                    <div className="text-left">
                      <div className="text-slate-100 font-medium">Botões na Tela (Celular)</div>
                      <div className="text-[11px] text-slate-400">
                        Direcional e botões de ação sobre a arena
                      </div>
                    </div>
                    <span
                      className={
                        settings.touchControlsMode === 'off' ? 'text-slate-400' : 'text-sky-200'
                      }
                    >
                      {touchModeLabel}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleMusic}
                    className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-lg bg-[#080d18]/90 border border-slate-800 hover:border-slate-600 text-sm cursor-pointer transition-colors"
                  >
                    <div className="text-left">
                      <div className="text-slate-100 font-medium">Música de Fundo</div>
                      <div className="text-[11px] text-slate-400">
                        Trilha sonora orquestral contínua na arena
                      </div>
                    </div>
                    <span className={settings.musicEnabled ? 'text-sky-200' : 'text-slate-400'}>
                      {settings.musicEnabled ? 'Ativada' : 'Desativada'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    className="w-full flex items-center justify-between px-5 py-3.5 rounded-lg bg-[#080d18]/90 border border-slate-800 hover:border-slate-600 text-sm cursor-pointer transition-colors"
                  >
                    <span className="text-slate-100 font-medium">Áudio Geral (Som e Música)</span>
                    <span className={settings.muted ? 'text-slate-400' : 'text-sky-200'}>
                      {settings.muted ? 'Silenciado' : 'Ativado'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleScreenShake}
                    className="w-full flex items-center justify-between px-5 py-3.5 rounded-lg bg-[#080d18]/90 border border-slate-800 hover:border-slate-600 text-sm cursor-pointer transition-colors"
                  >
                    <span className="text-slate-100 font-medium">Tremor de Tela</span>
                    <span className={settings.screenShake ? 'text-sky-200' : 'text-slate-400'}>
                      {settings.screenShake ? 'Ativado' : 'Desativado'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleScanlines}
                    className="w-full flex items-center justify-between px-5 py-3.5 rounded-lg bg-[#080d18]/90 border border-slate-800 hover:border-slate-600 text-sm cursor-pointer transition-colors"
                  >
                    <span className="text-slate-100 font-medium">Linhas Retrô (CRT)</span>
                    <span className={settings.scanlines ? 'text-sky-200' : 'text-slate-400'}>
                      {settings.scanlines ? 'Ativado' : 'Desativado'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleBeginnerTips}
                    className="w-full flex items-center justify-between px-5 py-3.5 rounded-lg bg-[#080d18]/90 border border-slate-800 hover:border-slate-600 text-sm cursor-pointer transition-colors"
                  >
                    <span className="text-slate-100 font-medium">Dicas para Iniciantes</span>
                    <span className={settings.beginnerTips ? 'text-sky-200' : 'text-slate-400'}>
                      {settings.beginnerTips ? 'Ativado' : 'Desativado'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Navigation Hint */}
          <div
            className={`shrink-0 text-center text-xs text-slate-400 transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
              titleVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
            }`}
            style={{ transitionDelay: '220ms' }}
          >
            {menuView === 'main'
              ? connectedGamepad
                ? 'Setas / Analógico para navegar · Enter / ✕ para confirmar'
                : 'Setas / WASD para navegar · Enter para confirmar'
              : connectedGamepad
                ? 'Esc / ○ para voltar ao menu principal'
                : 'Esc para voltar ao menu principal'}
          </div>
        </div>
      )}

      {/* Bottom Controls Legend (Desktop Gameplay when touch overlay is off) */}
      {!isTitle && !showTouchControls && (
        <footer className="shrink-0 h-11 px-4 border-t border-slate-800/80 bg-[#080c16] flex items-center justify-center z-10">
          <div className="hidden md:flex items-center gap-3 text-xs text-slate-400 whitespace-nowrap">
            {connectedGamepad && settings.gamepadEnabled ? (
              <>
                <span className="text-sky-300 font-medium">{connectedGamepad.label}:</span>
                <span>
                  <strong className="text-slate-200 font-medium">Analógico / D-Pad</strong> Mover
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">✕ / A</strong> Pular
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">□ / R1</strong> Ferrão
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">R2 / L1</strong> Dash
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">○</strong> Curar
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">△ / L2</strong> Alma
                </span>
              </>
            ) : (
              <>
                <span>
                  <strong className="text-slate-200 font-medium">Setas / WASD</strong> Mover e Mirar
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">Z / Espaço</strong> Pular (2x Duplo)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">X / Clique</strong> Ferrão (Baixo no ar = Pogo)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">Shift / C</strong> Dash
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">F</strong> Curar (33 Alma)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-200 font-medium">Q</strong> Alma Vingativa
                </span>
              </>
            )}
          </div>
          <div className="flex md:hidden items-center gap-2 text-[11px] text-slate-400">
            <span>
              {connectedGamepad
                ? `${connectedGamepad.label} ativo`
                : 'Ative os botões na tela pelo botão Tela no topo'}
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
