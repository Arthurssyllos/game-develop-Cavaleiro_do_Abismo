import { GameAchievementEvent } from './achievements';
import {
  ARENA_HAZARDS,
  ARENA_PLATFORMS,
  LANTERN_POSITIONS,
  PARALLAX_BLEED_X,
  PARALLAX_BLEED_Y,
  StageLanternPlacement,
  ThemeAtmosphere,
  buildStageForeground,
  getArenaForeground,
  getParallaxBackdrop,
  getStageLanternPositions,
  getThemeAtmosphere,
  getTitleMenuLayers,
} from './arena';
import { sound } from './audio';
import { BestiaryEvent } from './bestiary';
import { haptics } from './haptics';
import { getSprites, SpriteSet } from './sprites';
import {
  STORY_CHAPTERS,
  StoryChapterDef,
  StoryPuzzleState,
  StoryStageDef,
} from './story';
import {
  AmbientMote,
  AtmosphericDustParticle,
  ChapterThemeId,
  CharmId,
  ContextualTip,
  DashCollisionSparkParticle,
  Enemy,
  EnemyKind,
  GAME_HEIGHT,
  GAME_WIDTH,
  GameMode,
  GamePhase,
  Hazard,
  HudSnapshot,
  InputState,
  Particle,
  Platform,
  PlayerState,
  Projectile,
  RENDER_SCALE,
  Rect,
  RunConfig,
  SlashDirection,
  StoryCheckpoint,
  WaterPuddle,
  WaterRippleParticle,
  WeatherKind,
  WeatherParticle,
} from './types';

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isBossKind(kind: EnemyKind): boolean {
  return (
    kind === 'boss' ||
    kind === 'broken_vessel' ||
    kind === 'nailmaster' ||
    kind === 'hollow_vessel'
  );
}

export class HollowArenaEngine {
  private player!: PlayerState;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private motes: AmbientMote[] = [];

  private nextId = 1;
  private wave = 1;
  private wavesSurvived = 0;
  private readonly totalWaves = 3;
  private waveDelayTimer = 0;
  private waveDelayDuration = 1.6;
  private waveSpawnFlashTimer = 0;
  private readonly waveSpawnFlashDuration = 0.48;
  private waveTelegraphActive = false;
  private upcomingWaveSpawns: Array<{ kind: EnemyKind; x: number; y: number; facing: 1 | -1 }> = [];
  private classicAggressionStage = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private bannerSeq = 0;

  private score = 0;
  private kills = 0;
  private elapsedSeconds = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private readonly comboDuration = 4.5;
  private comboBrokenSeq = 0;
  private comboBrokenMultiplier = 1;
  private hitstopTimer = 0;
  private damageFlashTimer = 0;
  private readonly damageFlashDuration = 0.36;
  private introTimer = 0;
  private readonly introDuration = 1.05;
  private introLanded = false;
  private introSlashDone = false;
  private focusBurstTimer = 0;
  private readonly focusBurstDuration = 0.42;
  private soulAbsorbTimer = 0;
  private shakeTimer = 0;
  private shakeMagnitude = 0;
  private camX = 0;
  private camY = 0;
  private camVelX = 0;
  private camVelY = 0;
  private globalTime = 0;

  private phase: GamePhase = 'TITLE_MENU';
  private runConfig: RunConfig = { mode: 'classic', charm: 'longnail' };
  private screenShakeEnabled = true;
  private beginnerTipsEnabled = true;
  private activeTip: ContextualTip | null = null;
  private activeTipTimer = 0;
  private tipCooldown = 0;
  private shownTips = new Set<ContextualTip['id']>();
  private usedDashInRun = false;
  private usedHealInRun = false;
  private usedCastInRun = false;
  private usedPogoInRun = false;
  private pogoEncourageAirRemaining = 16;
  private usedDoubleJumpInRun = false;
  private onPhaseChange: (phase: GamePhase) => void;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onAchievementEvent?: (event: GameAchievementEvent) => void;
  private onBestiaryEvent?: (event: BestiaryEvent) => void;
  private onWaveSurvived?: (wavesSurvived: number, score: number, mode: GameMode) => void;
  private onStoryComplete?: (stageNumber: number) => void;
  private onCheckpointChange?: (checkpoint: StoryCheckpoint | null) => void;
  private tookDamageVsBoss = false;
  private hudThrottleTimer = 0;

  private storyChapterIndex = 0;
  private storyStageIndex = 0;
  private storyPuzzles: StoryPuzzleState[] = [];
  private storyPuzzlesCompleted = false;
  private storyGateOpen = false;
  private storyOrderProgress = 0;
  private storyPortalReadyAnnounced = false;
  private storyRewardGrantedChapters = new Set<number>();
  private storyBossDefeated = false;
  private storyPortalKey: {
    x: number;
    y: number;
    w: number;
    h: number;
    baseY: number;
    bobTime: number;
  } | null = null;
  private storyHasPortalKey = false;
  private storyCampfirePos: { x: number; y: number } | null = null;
  private storyNearCampfire = false;
  private storyCampfireCooldown = 0;
  private storyCheckpointSavedThisStage = false;
  private activeStoryCheckpoint: StoryCheckpoint | null = null;
  private prevUpHeld = false;
  private lastBossDefeatPos: { x: number; y: number } | null = null;
  private storyBgCache = new Map<string, HTMLCanvasElement>();
  private mistPuffCache = new Map<string, HTMLCanvasElement>();
  private weatherTheme: ChapterThemeId = 'abyss';
  private weatherParticles: WeatherParticle[] = [];
  private atmosphericDustTheme: ChapterThemeId = 'abyss';
  private atmosphericDust: AtmosphericDustParticle[] = [];
  private puddlesKey = '';
  private puddles: WaterPuddle[] = [];
  private waterRipples: WaterRippleParticle[] = [];
  private dashCollisionSparks: DashCollisionSparkParticle[] = [];

  constructor(
    onPhaseChange: (phase: GamePhase) => void,
    onHudUpdate: (hud: HudSnapshot) => void,
    onAchievementEvent?: (event: GameAchievementEvent) => void,
    onBestiaryEvent?: (event: BestiaryEvent) => void,
    onWaveSurvived?: (wavesSurvived: number, score: number, mode: GameMode) => void,
    onStoryComplete?: (stageNumber: number) => void,
    onCheckpointChange?: (checkpoint: StoryCheckpoint | null) => void
  ) {
    this.onPhaseChange = onPhaseChange;
    this.onHudUpdate = onHudUpdate;
    this.onAchievementEvent = onAchievementEvent;
    this.onBestiaryEvent = onBestiaryEvent;
    this.onWaveSurvived = onWaveSurvived;
    this.onStoryComplete = onStoryComplete;
    this.onCheckpointChange = onCheckpointChange;
    this.initMotes();
    this.initWeatherParticles('abyss');
    this.initAtmosphericDust('abyss');
    this.resetWorld();
    this.syncStagePuddles();
  }

  public setScreenShake(enabled: boolean) {
    this.screenShakeEnabled = enabled;
    if (!enabled) {
      this.shakeTimer = 0;
      this.shakeMagnitude = 0;
    }
  }

  public setBeginnerTips(enabled: boolean) {
    this.beginnerTipsEnabled = enabled;
    if (!enabled) {
      this.activeTip = null;
      this.activeTipTimer = 0;
      this.emitHud(true);
    }
  }

  private initMotes() {
    this.motes = [];

    // 1. Distant depth dust / ash drifting slowly across cathedral arches
    for (let i = 0; i < 26; i++) {
      this.motes.push({
        kind: 'depth_ash',
        x: 16 + Math.random() * (GAME_WIDTH - 32),
        y: 18 + Math.random() * (GAME_HEIGHT - 54),
        vx: -2.5 - Math.random() * 3.5,
        vy: 3.5 + Math.random() * 5,
        size: 1,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 3 + Math.random() * 4,
        swaySpeed: 0.9 + Math.random() * 0.8,
        baseAlpha: 0.14 + Math.random() * 0.14,
        color: Math.random() > 0.5 ? '#64748b' : '#94a3b8',
      });
    }

    // 2. Subtle falling cavern leaves & pale root-blossom petals
    const leafColors = ['#4d7c6f', '#639a88', '#8aa3b8', '#cbd5e1'];
    for (let i = 0; i < 18; i++) {
      this.motes.push({
        kind: 'falling_leaf',
        x: 20 + Math.random() * (GAME_WIDTH - 40),
        y: 18 + Math.random() * (GAME_HEIGHT - 56),
        vx: -4 - Math.random() * 5,
        vy: 9 + Math.random() * 7,
        size: 2,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 10 + Math.random() * 8,
        swaySpeed: 1.5 + Math.random() * 1.1,
        baseAlpha: 0.28 + Math.random() * 0.18,
        color: leafColors[i % leafColors.length],
      });
    }

    // 3. Rising Lumafly / Soul light particles
    for (let i = 0; i < 22; i++) {
      this.motes.push({
        kind: 'light_wisp',
        x: 20 + Math.random() * (GAME_WIDTH - 40),
        y: 22 + Math.random() * (GAME_HEIGHT - 58),
        vx: (Math.random() - 0.5) * 6,
        vy: -3.5 - Math.random() * 5.5,
        size: Math.random() > 0.72 ? 2 : 1,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 4 + Math.random() * 5,
        swaySpeed: 1.3 + Math.random() * 0.9,
        baseAlpha: 0.2 + Math.random() * 0.2,
        color: i % 5 === 0 ? '#fde68a' : Math.random() > 0.35 ? '#7bdff2' : '#c8d6eb',
      });
    }

    // 4. Tiny Lumafly light specks orbiting each stage lantern
    this.syncLanternMotes();
  }

  private initWeatherParticles(theme: ChapterThemeId) {
    this.weatherTheme = theme;
    this.weatherParticles = [];

    const minX = -PARALLAX_BLEED_X - 8;
    const spanX = GAME_WIDTH + (PARALLAX_BLEED_X + 8) * 2;
    const minY = 12;
    const spanY = GAME_HEIGHT - 34;

    const pushParticle = (
      kind: WeatherKind,
      band: 'far' | 'mid',
      vx: number,
      vy: number,
      size: number,
      swayAmp: number,
      swaySpeed: number,
      alpha: number,
      color: string,
      glowColor?: string
    ) => {
      this.weatherParticles.push({
        kind,
        band,
        x: minX + Math.random() * spanX,
        y: minY + Math.random() * spanY,
        vx,
        vy,
        size,
        phase: Math.random() * Math.PI * 2,
        swayAmp,
        swaySpeed,
        alpha,
        color,
        glowColor,
      });
    };

    if (theme === 'surface') {
      // Cap. 4 - Ruínas da Superfície: nevasca fria e flocos soprados pelo vento
      const snowColors = ['#e2e8f0', '#f8fafc', '#cbd5e1', '#bae6fd'];
      for (let i = 0; i < 66; i++) {
        const band: 'far' | 'mid' = i < 32 ? 'far' : 'mid';
        const isLarge = band === 'mid' && i % 3 === 0;
        const speedScale = band === 'far' ? 0.64 : 1;
        pushParticle(
          'snow',
          band,
          (-5 - Math.random() * 8) * speedScale,
          (14 + Math.random() * 14) * speedScale,
          isLarge ? 1.5 : band === 'mid' ? 1 : 0.5,
          (4.5 + Math.random() * 5.5) * speedScale,
          1.3 + Math.random() * 1.2,
          band === 'far' ? 0.34 + Math.random() * 0.22 : 0.56 + Math.random() * 0.3,
          snowColors[i % snowColors.length],
          isLarge ? '#e0f2fe' : undefined
        );
      }
      return;
    }

    if (theme === 'fungal') {
      // Cap. 2 - Cavernas da Infecção: esporos bioluminescentes e poeira úmida
      const sporeColors = ['#5eead4', '#6ee7b7', '#99f6e4', '#fde68a'];
      const dustColors = ['#4b7a75', '#679992', '#94b8b2'];
      for (let i = 0; i < 48; i++) {
        const band: 'far' | 'mid' = i < 22 ? 'far' : 'mid';
        const isSpore = i % 3 !== 0;
        const speedScale = band === 'far' ? 0.68 : 1;
        if (isSpore) {
          const color = sporeColors[i % sporeColors.length];
          pushParticle(
            'spore',
            band,
            (Math.random() - 0.5) * 4.5,
            (-3.2 - Math.random() * 5.2) * speedScale,
            band === 'mid' && i % 4 === 0 ? 1 : 0.5,
            (3.5 + Math.random() * 4.5) * speedScale,
            0.95 + Math.random() * 0.9,
            band === 'far' ? 0.3 + Math.random() * 0.2 : 0.48 + Math.random() * 0.28,
            color,
            color === '#fde68a' ? '#f59e0b' : '#2dd4bf'
          );
        } else {
          pushParticle(
            'dust',
            band,
            (-1.8 - Math.random() * 2.5) * speedScale,
            (2.2 + Math.random() * 3.4) * speedScale,
            band === 'mid' ? 1 : 0.5,
            2.5 + Math.random() * 3,
            0.8 + Math.random() * 0.7,
            band === 'far' ? 0.22 + Math.random() * 0.14 : 0.32 + Math.random() * 0.18,
            dustColors[i % dustColors.length]
          );
        }
      }
      return;
    }

    if (theme === 'sanctuary') {
      // Cap. 3 - Santuário Marcial: poeira de incenso dourada e pétalas ao vento
      const petalColors = ['#c4b5fd', '#e2e8f0', '#ddd6fe', '#a5b4fc'];
      const incenseColors = ['#a5b4fc', '#cbd5e1', '#fde68a', '#94a3b8'];
      for (let i = 0; i < 46; i++) {
        const band: 'far' | 'mid' = i < 20 ? 'far' : 'mid';
        const isPetal = i % 3 === 0;
        const speedScale = band === 'far' ? 0.68 : 1;
        if (isPetal) {
          pushParticle(
            'petal',
            band,
            (-4.2 - Math.random() * 5.5) * speedScale,
            (6.5 + Math.random() * 6.5) * speedScale,
            1,
            (6 + Math.random() * 6.5) * speedScale,
            1.2 + Math.random() * 1.0,
            band === 'far' ? 0.28 + Math.random() * 0.18 : 0.45 + Math.random() * 0.25,
            petalColors[i % petalColors.length]
          );
        } else {
          const rises = i % 2 === 0;
          pushParticle(
            'dust',
            band,
            ((Math.random() - 0.5) * 4 - 1.5) * speedScale,
            (rises ? -2.4 - Math.random() * 3.6 : 2.2 + Math.random() * 3.2) * speedScale,
            band === 'mid' && i % 5 === 0 ? 1 : 0.5,
            3 + Math.random() * 3.5,
            0.85 + Math.random() * 0.85,
            band === 'far' ? 0.22 + Math.random() * 0.15 : 0.34 + Math.random() * 0.22,
            incenseColors[i % incenseColors.length]
          );
        }
      }
      return;
    }

    // Cap. 1 - Profundezas do Abismo (e modos clássicos/menu): cinzas frias e poeira em suspensão
    const abyssColors = ['#64748b', '#94a3b8', '#cbd5e1', '#7dd3fc'];
    for (let i = 0; i < 44; i++) {
      const band: 'far' | 'mid' = i < 22 ? 'far' : 'mid';
      const speedScale = band === 'far' ? 0.66 : 1;
      const isPaleSpeck = i % 6 === 0;
      pushParticle(
        'dust',
        band,
        (-2.2 - Math.random() * 3.2) * speedScale,
        (2.8 + Math.random() * 4.4) * speedScale,
        band === 'mid' && i % 4 === 0 ? 1 : 0.5,
        (2.4 + Math.random() * 3.4) * speedScale,
        0.8 + Math.random() * 0.8,
        band === 'far' ? 0.2 + Math.random() * 0.16 : 0.32 + Math.random() * 0.22,
        isPaleSpeck ? abyssColors[3] : abyssColors[i % 3],
        isPaleSpeck ? '#38bdf8' : undefined
      );
    }
  }

  private initAtmosphericDust(theme: ChapterThemeId) {
    this.atmosphericDustTheme = theme;
    this.atmosphericDust = [];

    const minX = -PARALLAX_BLEED_X - 10;
    const spanX = GAME_WIDTH + (PARALLAX_BLEED_X + 10) * 2;
    const minY = 14;
    const spanY = GAME_HEIGHT - 36;

    const paletteByTheme: Record<
      ChapterThemeId,
      { colors: string[]; halos: string[] }
    > = {
      abyss: {
        colors: ['#cbd5e1', '#e2e8f0', '#94a3b8', '#bae6fd'],
        halos: ['rgba(125, 211, 252, 0.32)', 'rgba(148, 163, 184, 0.24)'],
      },
      fungal: {
        colors: ['#a7f3d0', '#d9f99d', '#fde68a', '#99f6e4'],
        halos: ['rgba(52, 211, 153, 0.3)', 'rgba(251, 191, 36, 0.24)'],
      },
      sanctuary: {
        colors: ['#e9d5ff', '#fde68a', '#cbd5e1', '#fbcfe8'],
        halos: ['rgba(216, 180, 254, 0.3)', 'rgba(251, 191, 36, 0.24)'],
      },
      surface: {
        colors: ['#fef9c3', '#f8fafc', '#e2e8f0', '#bae6fd'],
        halos: ['rgba(253, 224, 71, 0.28)', 'rgba(186, 230, 253, 0.26)'],
      },
    };

    const pal = paletteByTheme[theme] ?? paletteByTheme.abyss;

    for (let i = 0; i < 64; i++) {
      const depth: 'deep' | 'recess' = i < 30 ? 'deep' : 'recess';
      const isDeep = depth === 'deep';
      this.atmosphericDust.push({
        depth,
        x: minX + Math.random() * spanX,
        y: minY + Math.random() * spanY,
        vx: (Math.random() - 0.52) * (isDeep ? 2.4 : 3.6),
        vy: (Math.random() - 0.48) * (isDeep ? 1.8 : 2.6),
        radius: isDeep ? 0.45 + Math.random() * 0.45 : 0.65 + Math.random() * 0.75,
        phase: Math.random() * Math.PI * 2,
        bobSpeed: 0.45 + Math.random() * 0.55,
        bobAmp: isDeep ? 1.2 + Math.random() * 1.4 : 1.8 + Math.random() * 2.2,
        swaySpeed: 0.35 + Math.random() * 0.45,
        swayAmp: isDeep ? 1.6 + Math.random() * 1.8 : 2.2 + Math.random() * 2.6,
        alpha: isDeep ? 0.16 + Math.random() * 0.18 : 0.24 + Math.random() * 0.26,
        color: pal.colors[i % pal.colors.length],
        haloColor: pal.halos[i % pal.halos.length],
      });
    }
  }

  public resetWorld() {
    const startMaxHp = this.runConfig.charm === 'fragile_heart' ? 7 : 5;
    const startSoul = this.runConfig.mode === 'boss_rush' ? 66 : 33;

    this.player = {
      x: 232,
      y: 220,
      w: 12,
      h: 18,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      hp: startMaxHp,
      maxHp: startMaxHp,
      soul: startSoul,
      maxSoul: 99,
      invulnTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: 1,
      dashTrailTimer: 0,
      dashWallHitThisDash: false,
      canAirDash: true,
      canDoubleJump: true,
      doubleJumpTimer: 0,
      slashTimer: 0,
      slashCooldown: 0,
      slashDir: 'right',
      slashHitIds: new Set<number>(),
      focusTimer: 0,
      focusCooldown: 0,
      castTimer: 0,
      castCooldown: 0,
      animTime: 0,
      walkCycle: 0,
      landSquashTimer: 0,
      jumpSquashTimer: 0,
      tiltAngle: 0,
      afterimages: [],
    };
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
    this.wave = this.runConfig.mode === 'boss_rush' ? 3 : 1;
    this.wavesSurvived = 0;
    this.waveDelayTimer = 0;
    this.waveDelayDuration = 1.6;
    this.waveSpawnFlashTimer = 0;
    this.waveTelegraphActive = false;
    this.upcomingWaveSpawns = [];
    this.classicAggressionStage = 0;
    this.score = 0;
    this.kills = 0;
    this.elapsedSeconds = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.comboBrokenSeq = 0;
    this.comboBrokenMultiplier = 1;
    this.hitstopTimer = 0;
    this.damageFlashTimer = 0;
    this.introTimer = 0;
    this.introLanded = false;
    this.introSlashDone = false;
    this.focusBurstTimer = 0;
    this.soulAbsorbTimer = 0;
    this.shakeTimer = 0;
    this.camX = 0;
    this.camY = 0;
    this.camVelX = 0;
    this.camVelY = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.bannerSeq = 0;
    this.tookDamageVsBoss = false;
    this.activeTip = null;
    this.activeTipTimer = 0;
    this.tipCooldown = 0.8;
    this.shownTips.clear();
    this.usedDashInRun = false;
    this.usedHealInRun = false;
    this.usedCastInRun = false;
    this.usedPogoInRun = false;
    this.pogoEncourageAirRemaining = 16;
    this.usedDoubleJumpInRun = false;

    this.storyChapterIndex = 0;
    this.storyStageIndex = 0;
    this.storyPuzzles = [];
    this.storyPuzzlesCompleted = false;
    this.storyGateOpen = false;
    this.storyOrderProgress = 0;
    this.storyPortalReadyAnnounced = false;
    this.storyRewardGrantedChapters.clear();
    this.storyBossDefeated = false;
    this.storyPortalKey = null;
    this.storyHasPortalKey = false;
    this.storyCampfirePos = null;
    this.storyNearCampfire = false;
    this.storyCampfireCooldown = 0;
    this.storyCheckpointSavedThisStage = false;
    this.prevUpHeld = false;
    this.lastBossDefeatPos = null;
    this.waterRipples = [];
    this.dashCollisionSparks = [];
    this.puddlesKey = '';
    this.syncStagePuddles();
  }

  private isStoryMode(): boolean {
    return this.runConfig.mode === 'story';
  }

  private getCurrentStoryChapter(): StoryChapterDef {
    return STORY_CHAPTERS[clamp(this.storyChapterIndex, 0, STORY_CHAPTERS.length - 1)];
  }

  private getCurrentStoryStage(): StoryStageDef {
    const chapter = this.getCurrentStoryChapter();
    return chapter.stages[clamp(this.storyStageIndex, 0, chapter.stages.length - 1)];
  }

  private getActiveTheme(): ChapterThemeId {
    return this.isStoryMode() ? this.getCurrentStoryChapter().theme : 'abyss';
  }

  private getActivePlatforms(): Platform[] {
    if (!this.isStoryMode()) return ARENA_PLATFORMS;
    const stage = this.getCurrentStoryStage();
    if (stage.gate && !this.storyGateOpen) {
      return [...stage.platforms, { ...stage.gate, kind: 'solid' }];
    }
    return stage.platforms;
  }

  private getActiveHazards(): Hazard[] {
    if (!this.isStoryMode()) return ARENA_HAZARDS;
    return this.getCurrentStoryStage().hazards;
  }

  private getActiveStoryBlockedRects(): Rect[] {
    if (!this.isStoryMode()) return [];
    const stage = this.getCurrentStoryStage();
    const rects: Rect[] = [...stage.puzzles];
    if (stage.gate) rects.push(stage.gate);
    if (stage.exitPortal) rects.push(stage.exitPortal);
    rects.push({
      x: stage.playerSpawn.x - 10,
      y: stage.playerSpawn.y - 24,
      w: 34,
      h: 42,
    });
    return rects;
  }

  private getActiveLanternPositions(): StageLanternPlacement[] {
    if (!this.isStoryMode()) {
      return LANTERN_POSITIONS.map((l) => ({
        x: l.x,
        y: l.y,
        footY: l.y < 120 ? 128 : 176,
      }));
    }
    const stage = this.getCurrentStoryStage();
    return getStageLanternPositions(
      stage.platforms,
      stage.hazards,
      this.getActiveStoryBlockedRects()
    );
  }

  private syncLanternMotes() {
    this.motes = this.motes.filter((m) => m.kind !== 'lantern_fly');
    const lanterns = this.getActiveLanternPositions();
    for (const lantern of lanterns) {
      for (let j = 0; j < 3; j++) {
        this.motes.push({
          kind: 'lantern_fly',
          x: lantern.x,
          y: lantern.y,
          vx: 0,
          vy: 0,
          size: 1,
          phase: (j * Math.PI * 2) / 3 + Math.random(),
          swayAmp: 9 + j * 3,
          swaySpeed: 1.4 + j * 0.35,
          baseAlpha: 0.36 + j * 0.08,
          color: j === 0 ? '#ffffff' : '#7dd3fc',
          anchorX: lantern.x + 1,
          anchorY: lantern.y - 1,
        });
      }
    }
  }

  private getActiveBackground(): HTMLCanvasElement {
    if (!this.isStoryMode()) return getArenaForeground();
    const chapter = this.getCurrentStoryChapter();
    const stage = this.getCurrentStoryStage();
    const cacheKey = `${chapter.theme}-${chapter.chapterNumber}-${stage.stageNumber}-${stage.title}`;
    const cached = this.storyBgCache.get(cacheKey);
    if (cached) return cached;
    const built = buildStageForeground(stage.platforms, stage.hazards, chapter.theme, {
      blockedRects: this.getActiveStoryBlockedRects(),
    });
    this.storyBgCache.set(cacheKey, built);
    return built;
  }

  private initStoryStageState(stageIndex: number) {
    const chapter = this.getCurrentStoryChapter();
    this.storyStageIndex = clamp(stageIndex, 0, chapter.stages.length - 1);
    this.wave = this.storyStageIndex + 1;
    const stage = this.getCurrentStoryStage();
    this.storyPuzzles = stage.puzzles.map((pz) => ({
      ...pz,
      activated: false,
      timer: 0,
      flashTimer: 0,
      hits: 0,
      charge: 0,
    }));
    this.storyPuzzlesCompleted = stage.puzzles.length === 0;
    this.storyGateOpen = stage.puzzles.length === 0 || stage.gate === null;
    this.storyOrderProgress = 0;
    this.storyPortalReadyAnnounced = false;
    this.storyBossDefeated = false;
    this.storyPortalKey = null;
    this.storyHasPortalKey = false;
    this.storyCampfirePos = null;
    this.storyNearCampfire = false;
    this.storyCampfireCooldown = 0;
    this.storyCheckpointSavedThisStage = false;
    this.lastBossDefeatPos = null;
    this.camX = 0;
    this.camY = 0;
    this.camVelX = 0;
    this.camVelY = 0;
    this.waterRipples = [];
    this.dashCollisionSparks = [];
    this.puddlesKey = '';
    this.syncStagePuddles();
    this.syncLanternMotes();
  }

  private spawnStoryStageEnemies() {
    const stage = this.getCurrentStoryStage();
    const hasBoss = stage.spawns.some((s) => isBossKind(s.kind));
    if (hasBoss) {
      this.tookDamageVsBoss = false;
    }
    for (const s of stage.spawns) {
      this.spawnEnemy(s.kind, s.x, s.y, s.facing, s.bossVariant);
    }
    this.waveSpawnFlashTimer = this.waveSpawnFlashDuration;
    this.showBanner(`${stage.subtitle} · ${stage.title}`, 2.5);
    if (hasBoss) {
      this.triggerShake(0.28, 3);
      sound.playBossSlam();
      haptics.playBossSlam();
    } else if (stage.stageNumber > 1) {
      this.triggerShake(0.14, 1.4);
      sound.playWaveStart();
    }
  }

  private advanceToStoryStage(nextIndex: number) {
    this.initStoryStageState(nextIndex);
    const stage = this.getCurrentStoryStage();

    this.enemies = [];
    this.projectiles = [];
    this.player.x = stage.playerSpawn.x;
    this.player.y = stage.playerSpawn.y;
    this.player.facing = stage.playerSpawn.facing;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.onGround = true;
    this.player.invulnTimer = 0.65;
    this.player.dashTimer = 0;
    this.player.focusTimer = 0;
    this.player.slashTimer = 0;

    if (stage.isBossStage) {
      this.player.soul = Math.max(this.player.soul, 66);
    }

    this.spawnParticles(
      this.player.x + this.player.w / 2,
      this.player.y + this.player.h / 2,
      16,
      '#bae6fd',
      80,
      -20
    );
    this.spawnStoryStageEnemies();
    this.emitHud(true);
  }

  private saveCurrentCampfireCheckpoint(announce: boolean) {
    if (!this.isStoryMode() || !this.storyCampfirePos) return;
    const cp: StoryCheckpoint = {
      chapterIndex: this.storyChapterIndex,
      charm: this.runConfig.charm,
      score: this.score,
      kills: this.kills,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      hasPortalKey: this.storyHasPortalKey,
    };
    this.activeStoryCheckpoint = cp;
    this.onCheckpointChange?.(cp);
    if (!this.storyCheckpointSavedThisStage) {
      this.storyCheckpointSavedThisStage = true;
      if (announce) {
        sound.playWaveStart();
        this.spawnParticles(
          this.storyCampfirePos.x,
          this.storyCampfirePos.y - 10,
          14,
          '#fbbf24',
          75,
          -35
        );
        this.spawnParticles(
          this.storyCampfirePos.x,
          this.storyCampfirePos.y - 10,
          8,
          '#ffffff',
          50,
          -25
        );
        this.showBanner('Checkpoint Salvo na Fogueira!', 2.2);
      }
      this.emitHud(true);
    }
  }

  public openCampfireMenu() {
    if (!this.isStoryMode() || !this.storyCampfirePos || this.phase !== 'PLAYING') return;
    this.saveCurrentCampfireCheckpoint(false);
    this.player.vx = 0;
    this.player.focusTimer = 0;
    this.setPhase('CAMPFIRE');
    this.emitHud(true);
  }

  public closeCampfireMenu() {
    if (!this.isStoryMode() || this.phase !== 'CAMPFIRE') return;
    this.storyCampfireCooldown = 0.35;
    this.setPhase('PLAYING');
    this.emitHud(true);
  }

  public setEquippedCharmInCampfire(charm: CharmId) {
    if (!this.isStoryMode() || this.phase !== 'CAMPFIRE') return;
    this.runConfig = { ...this.runConfig, charm };
    const newMaxHp = charm === 'fragile_heart' ? 7 : 5;
    this.player.maxHp = newMaxHp;
    // Campfire never restores lost HP
    this.player.hp = Math.min(newMaxHp, this.player.hp);
    this.saveCurrentCampfireCheckpoint(false);
    this.spawnParticles(
      this.player.x + this.player.w / 2,
      this.player.y + this.player.h / 2,
      10,
      '#fde68a',
      55,
      -20
    );
    this.emitHud(true);
  }

  public continueToNextStoryChapter(nextCharm?: CharmId) {
    if (!this.isStoryMode() || (this.phase !== 'CAMPFIRE' && this.phase !== 'PLAYING')) return;
    if (nextCharm) {
      this.runConfig = { ...this.runConfig, charm: nextCharm };
    }
    const newMaxHp = this.runConfig.charm === 'fragile_heart' ? 7 : 5;
    this.player.maxHp = newMaxHp;
    // Preserve player's current HP across the chapter transition (campfire does not heal)
    this.player.hp = Math.min(newMaxHp, this.player.hp);

    this.storyChapterIndex = Math.min(STORY_CHAPTERS.length - 1, this.storyChapterIndex + 1);
    this.initStoryStageState(0);
    const chapter = this.getCurrentStoryChapter();
    const stage = this.getCurrentStoryStage();

    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
    this.dashCollisionSparks = [];
    this.player.x = stage.playerSpawn.x;
    this.player.y = stage.playerSpawn.y - 72;
    this.player.facing = stage.playerSpawn.facing;
    this.player.onGround = false;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 0.5;
    this.player.dashTimer = 0;
    this.player.focusTimer = 0;
    this.player.slashTimer = 0;

    this.introTimer = this.introDuration;
    this.introLanded = false;
    this.introSlashDone = false;
    this.phase = 'PLAYING';
    this.onPhaseChange('PLAYING');
    this.showBanner(`${chapter.subtitle} · ${chapter.title}`, 2.4);

    const burstX = this.player.x + this.player.w / 2;
    const burstY = this.player.y + 8;
    this.spawnParticles(burstX, burstY, 16, '#bae6fd', 70, -25);
    sound.playDoubleJump();
    this.emitHud(true);
  }

  public startNewGame(config?: RunConfig) {
    if (config) {
      this.runConfig = config;
    }
    this.activeStoryCheckpoint = null;
    if (this.runConfig.mode === 'story') {
      this.onCheckpointChange?.(null);
    }
    this.resetWorld();
    if (this.isStoryMode()) {
      this.initStoryStageState(0);
      const stage = this.getCurrentStoryStage();
      this.player.x = stage.playerSpawn.x;
      this.player.y = stage.playerSpawn.y - 72;
      this.player.facing = stage.playerSpawn.facing;
    } else {
      this.syncLanternMotes();
      this.player.x = 234;
      this.player.y = 148;
      this.player.facing = 1;
    }
    this.player.onGround = false;
    this.player.vx = 0;
    this.player.vy = 0;
    this.introTimer = this.introDuration;
    this.introLanded = false;
    this.introSlashDone = false;
    this.phase = 'PLAYING';
    this.onPhaseChange('PLAYING');
    this.showBanner(
      this.isStoryMode()
        ? `${this.getCurrentStoryStage().subtitle} · Prepare-se`
        : this.runConfig.mode === 'boss_rush'
          ? 'Chefe Final · Prepare-se'
          : 'Onda 1 · Prepare-se',
      1.25
    );
    const burstX = this.player.x + this.player.w / 2;
    const burstY = this.player.y + 8;
    this.spawnParticles(burstX, burstY, 16, '#bae6fd', 70, -25);
    this.spawnParticles(burstX, burstY, 10, '#38bdf8', 50, -10);
    sound.playDoubleJump();
    this.emitHud(true);
  }

  public startFromCheckpoint(checkpoint: StoryCheckpoint) {
    this.runConfig = { mode: 'story', charm: checkpoint.charm };
    this.resetWorld();
    this.storyChapterIndex = clamp(checkpoint.chapterIndex, 0, STORY_CHAPTERS.length - 2);
    this.initStoryStageState(4);

    const chapter = this.getCurrentStoryChapter();
    this.score = checkpoint.score;
    this.kills = checkpoint.kills;
    this.elapsedSeconds = checkpoint.elapsedSeconds;

    this.enemies = [];
    this.projectiles = [];
    this.storyBossDefeated = true;
    this.storyCampfirePos = { x: 240, y: 238 };
    this.storyCheckpointSavedThisStage = true;
    this.activeStoryCheckpoint = { ...checkpoint };
    this.storyHasPortalKey = checkpoint.hasPortalKey;
    if (!checkpoint.hasPortalKey) {
      this.storyPortalKey = {
        x: 264,
        y: 220,
        w: 12,
        h: 14,
        baseY: 220,
        bobTime: 0,
      };
    }

    const startMaxHp = this.runConfig.charm === 'fragile_heart' ? 7 : 5;
    this.player.maxHp = startMaxHp;
    this.player.hp = startMaxHp;
    this.player.soul = 33;
    this.player.x = 204;
    this.player.y = 220;
    this.player.facing = 1;
    this.player.onGround = true;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 0.7;

    this.introTimer = 0;
    this.introLanded = true;
    this.introSlashDone = true;
    this.phase = 'PLAYING';
    this.onPhaseChange('PLAYING');
    this.showBanner(`Checkpoint · Fogueira Cap. ${chapter.chapterNumber}`, 2.2);
    this.spawnParticles(240, 226, 16, '#fb923c', 75, -35);
    this.spawnParticles(210, 228, 12, '#fde68a', 60, -25);
    sound.playDoubleJump();
    this.emitHud(true);
  }

  public returnToTitle() {
    haptics.stop();
    this.resetWorld();
    this.phase = 'TITLE_MENU';
    this.onPhaseChange('TITLE_MENU');
    this.emitHud(true);
  }

  public setPhase(phase: GamePhase) {
    if (phase !== 'PLAYING') {
      haptics.stop();
    }
    this.phase = phase;
    this.onPhaseChange(phase);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private showBanner(text: string, duration = 2.4) {
    this.bannerText = text;
    this.bannerTimer = duration;
    this.bannerSeq += 1;
  }

  private getSpeedMultiplier(): number {
    if (this.runConfig.mode === 'endless') {
      return Math.min(2.2, 1 + (this.wave - 1) * 0.08);
    }
    if (this.runConfig.mode === 'classic') {
      return Math.min(1.85, 1 + this.elapsedSeconds * 0.0065);
    }
    return 1;
  }

  private getComboMultiplier(combo = this.comboCount): number {
    if (combo >= 20) return 3;
    if (combo >= 12) return 2.5;
    if (combo >= 7) return 2;
    if (combo >= 3) return 1.5;
    return 1;
  }

  private getWaveTitle(wave: number): string {
    if (this.isStoryMode()) {
      return this.getCurrentStoryStage().title;
    }
    if (this.runConfig.mode === 'endless') {
      return wave % 4 === 0 ? 'Guardião do Abismo' : 'Sobrevivência Infinita';
    }
    if (wave === 1) return 'Encruzilhadas Esquecidas';
    if (wave === 2) return 'Câmara da Infecção';
    return 'Guardião da Encruzilhada';
  }

  private getWaveSpawns(
    wave: number
  ): Array<{ kind: EnemyKind; x: number; y: number; facing: 1 | -1 }> {
    if (this.runConfig.mode === 'endless') {
      if (wave % 4 === 0) {
        const list: Array<{ kind: EnemyKind; x: number; y: number; facing: 1 | -1 }> = [
          { kind: 'boss', x: 360, y: 44, facing: -1 },
        ];
        if (wave >= 8) {
          list.push({ kind: 'vengefly', x: 96, y: 68, facing: 1 });
        }
        return list;
      }
      if (wave === 1) {
        return [
          { kind: 'crawlid', x: 72, y: 160, facing: 1 },
          { kind: 'crawlid', x: 380, y: 160, facing: -1 },
          { kind: 'vengefly', x: 120, y: 74, facing: 1 },
          { kind: 'vengefly', x: 340, y: 74, facing: -1 },
        ];
      }
      if (wave === 2) {
        return [
          { kind: 'husk', x: 84, y: 214, facing: 1 },
          { kind: 'aspid', x: 110, y: 82, facing: 1 },
          { kind: 'aspid', x: 350, y: 82, facing: -1 },
          { kind: 'vengefly', x: 232, y: 54, facing: 1 },
        ];
      }
      if (wave === 3) {
        return [
          { kind: 'husk', x: 72, y: 214, facing: 1 },
          { kind: 'husk', x: 392, y: 214, facing: -1 },
          { kind: 'aspid', x: 120, y: 78, facing: 1 },
          { kind: 'aspid', x: 340, y: 78, facing: -1 },
          { kind: 'crawlid', x: 224, y: 120, facing: 1 },
        ];
      }
      const count = Math.min(8, 4 + Math.floor(wave / 3));
      const groundSpots: Array<{ x: number; y: number; facing: 1 | -1 }> = [
        { x: 64, y: 214, facing: 1 },
        { x: 394, y: 214, facing: -1 },
        { x: 78, y: 160, facing: 1 },
        { x: 374, y: 160, facing: -1 },
        { x: 228, y: 120, facing: 1 },
      ];
      const airSpots: Array<{ x: number; y: number; facing: 1 | -1 }> = [
        { x: 105, y: 74, facing: 1 },
        { x: 355, y: 74, facing: -1 },
        { x: 230, y: 54, facing: 1 },
        { x: 170, y: 88, facing: 1 },
        { x: 300, y: 88, facing: -1 },
      ];
      const pool: EnemyKind[] = [
        'husk',
        'aspid',
        'vengefly',
        'crawlid',
        'aspid',
        'husk',
        'vengefly',
        'aspid',
      ];
      const spawns: Array<{ kind: EnemyKind; x: number; y: number; facing: 1 | -1 }> = [];
      for (let i = 0; i < count; i++) {
        const kind = pool[(wave + i) % pool.length];
        const spot =
          kind === 'vengefly' || kind === 'aspid'
            ? airSpots[(wave + i) % airSpots.length]
            : groundSpots[(wave + i) % groundSpots.length];
        spawns.push({ kind, x: spot.x, y: spot.y, facing: spot.facing });
      }
      return spawns;
    }

    if (wave === 1) {
      return [
        { kind: 'crawlid', x: 72, y: 160, facing: 1 },
        { kind: 'crawlid', x: 380, y: 160, facing: -1 },
        { kind: 'vengefly', x: 120, y: 74, facing: 1 },
        { kind: 'vengefly', x: 340, y: 74, facing: -1 },
      ];
    }
    if (wave === 2) {
      return [
        { kind: 'husk', x: 84, y: 214, facing: 1 },
        { kind: 'aspid', x: 110, y: 82, facing: 1 },
        { kind: 'aspid', x: 350, y: 82, facing: -1 },
        { kind: 'vengefly', x: 232, y: 54, facing: 1 },
        { kind: 'crawlid', x: 390, y: 224, facing: -1 },
      ];
    }
    if (wave === 3) {
      return [{ kind: 'boss', x: 360, y: 44, facing: -1 }];
    }
    return [];
  }

  private spawnWave(wave: number) {
    this.wave = wave;
    const speedMult = this.getSpeedMultiplier();
    const speedLabel =
      this.runConfig.mode === 'endless' && wave > 1
        ? ` (${Math.round(speedMult * 100)}% Vel.)`
        : '';
    this.showBanner(`Onda ${wave} · ${this.getWaveTitle(wave)}${speedLabel}`, 2.5);

    const spawns = this.getWaveSpawns(wave);
    const hasBoss = spawns.some((s) => s.kind === 'boss');
    if (hasBoss) {
      this.tookDamageVsBoss = false;
    }
    for (const s of spawns) {
      this.spawnEnemy(s.kind, s.x, s.y, s.facing);
    }

    this.waveSpawnFlashTimer = this.waveSpawnFlashDuration;
    if (hasBoss) {
      this.triggerShake(0.28, 3);
      sound.playBossSlam();
      haptics.playBossSlam();
    } else if (wave > 1) {
      this.triggerShake(0.14, 1.4);
      sound.playWaveStart();
    }
  }

  private spawnEnemy(
    kind: EnemyKind,
    x: number,
    y: number,
    facing: 1 | -1,
    bossVariant?: 'primary' | 'secondary'
  ) {
    const id = this.nextId++;
    const abyss = this.runConfig.mode === 'abyss';
    const storyBoss = this.isStoryMode() && kind === 'boss';
    const endlessBossBonus =
      this.runConfig.mode === 'endless' && kind === 'boss'
        ? Math.min(18, Math.floor((this.wave - 4) / 4) * 5)
        : 0;
    const configs: Record<EnemyKind, { w: number; h: number; hp: number }> = {
      crawlid: { w: 14, h: 10, hp: abyss ? 4 : 3 },
      vengefly: { w: 14, h: 12, hp: abyss ? 4 : 3 },
      aspid: { w: 16, h: 14, hp: abyss ? 5 : 4 },
      husk: { w: 18, h: 22, hp: abyss ? 8 : 6 },
      boss: { w: 34, h: 38, hp: storyBoss ? 24 : (abyss ? 46 : 36) + endlessBossBonus },
      broken_vessel: { w: 26, h: 26, hp: 28 },
      nailmaster: { w: 28, h: 28, hp: 22 },
      hollow_vessel: { w: 32, h: 40, hp: 42 },
    };
    const cfg = configs[kind];
    const speedMult = this.getSpeedMultiplier();
    const isBoss = isBossKind(kind);
    this.enemies.push({
      id,
      kind,
      x,
      y,
      w: cfg.w,
      h: cfg.h,
      vx: kind === 'crawlid' ? facing * 42 * speedMult : 0,
      vy: 0,
      hp: cfg.hp,
      maxHp: cfg.hp,
      facing,
      onGround: isBoss && y + cfg.h >= 238,
      animTime: Math.random() * 2,
      flashTimer: 0,
      aiTimer: isBoss
        ? bossVariant === 'secondary'
          ? 1.15
          : 0.8
        : 0.6 + Math.random() * 0.8,
      aiPhase: bossVariant === 'secondary' ? 1 : 0,
      bossState: isBoss ? (kind === 'boss' && !storyBoss && y < 180 ? 'jumping' : 'idle') : undefined,
      bossVariant,
      staggerDamage: 0,
      spawnTimer: 0.34,
    });
    this.onBestiaryEvent?.({ type: 'encounter', kind });
    this.spawnParticles(x + cfg.w / 2, y + cfg.h / 2, 12, '#ff9f1c', 85);
    this.spawnParticles(x + cfg.w / 2, y + cfg.h / 2, 6, '#ffffff', 65);
  }

  private triggerShake(duration: number, magnitude: number) {
    if (!this.screenShakeEnabled) return;
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    gravity = 120
  ) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.8) * speed;
      const life = 0.2 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 15,
        size: Math.random() > 0.65 ? 2 : 1,
        color,
        alpha: 1,
        life,
        maxLife: life,
        gravity,
      });
    }
  }

  private spawnGrayDebris(
    x: number,
    y: number,
    count: number,
    speed: number,
    normalX = 0,
    normalY = 0
  ) {
    const grayShades = ['#2c3547', '#3f4c63', '#64748b', '#94a3b8'];
    for (let i = 0; i < count; i++) {
      const baseAngle =
        normalX !== 0 || normalY !== 0
          ? Math.atan2(normalY, normalX) + (Math.random() - 0.5) * 2.1
          : Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      const life = 0.24 + Math.random() * 0.36;
      this.particles.push({
        x,
        y,
        vx: Math.cos(baseAngle) * spd,
        vy: Math.sin(baseAngle) * spd - (normalY === 0 ? 22 : 0),
        size: 1.5 + Math.random() * 2.2,
        color: grayShades[Math.floor(Math.random() * grayShades.length)],
        alpha: 1,
        life,
        maxLife: life,
        gravity: 230,
        kind: 'shard',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
      });
    }
  }

  private spawnImpactBurst(
    x: number,
    y: number,
    sparkCount: number,
    shardCount: number,
    speed: number,
    palette: 'fiery' | 'soul' = 'fiery'
  ) {
    // Central radiant flash flare
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 11,
      color: palette === 'fiery' ? '#fff7d6' : '#e0f2fe',
      alpha: 1,
      life: 0.14,
      maxLife: 0.14,
      gravity: 0,
      kind: 'flare',
      angle: Math.random() * Math.PI,
    });

    // Sharp radial spark needles (matching image_e5d0f1ed.png burst rays)
    const sparkPalette =
      palette === 'fiery'
        ? ['#ffffff', '#fef08a', '#fb923c', '#f97316']
        : ['#ffffff', '#e0f2fe', '#7dd3fc', '#fde68a'];
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (0.55 + Math.random() * 0.85) * speed;
      const life = 0.16 + Math.random() * 0.18;
      this.particles.push({
        x: x + Math.cos(ang) * 2,
        y: y + Math.sin(ang) * 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 10,
        size: 2.2 + Math.random() * 2.5,
        color: sparkPalette[i % sparkPalette.length],
        alpha: 1,
        life,
        maxLife: life,
        gravity: 115,
        kind: 'spark',
        angle: ang,
      });
    }

    // Dark inked angular chitin/stone shards flying outward
    const shardShades = ['#1b2333', '#2a354a', '#475569', '#0d1320'];
    for (let i = 0; i < shardCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.45 + Math.random() * 0.85) * (speed * 0.88);
      const life = 0.28 + Math.random() * 0.28;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 4,
        y: y + (Math.random() - 0.5) * 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 26,
        size: 1.8 + Math.random() * 2.4,
        color: shardShades[i % shardShades.length],
        alpha: 0.98,
        life,
        maxLife: life,
        gravity: 240,
        kind: 'shard',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 16,
      });
    }
  }

  private spawnEnemyAttackSparks(
    x: number,
    y: number,
    sourceDir: SlashDirection | 'spirit',
    isBoss: boolean,
    isCrit: boolean
  ) {
    if (this.particles.length > 320) return;

    const isSpirit = sourceDir === 'spirit';
    const useSoulPalette = isSpirit || isCrit;
    const sparkColors = useSoulPalette
      ? ['#ffffff', '#e0f2fe', '#7dd3fc', '#38bdf8']
      : ['#ffffff', '#fef9c3', '#fde047', '#fb923c'];
    const glintColors = useSoulPalette
      ? ['#ffffff', '#e0f2fe', '#7dd3fc']
      : ['#ffffff', '#fef08a', '#bae6fd'];

    const baseAngle =
      sourceDir === 'right'
        ? 0
        : sourceDir === 'left'
          ? Math.PI
          : sourceDir === 'down'
            ? Math.PI / 2
            : sourceDir === 'up'
              ? -Math.PI / 2
              : Math.random() * Math.PI * 2;

    // Central crisp 4-point contact glint right where blade/spell connects
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: isCrit ? 6.8 : isBoss ? 5.6 : 4.8,
      color: useSoulPalette ? '#bae6fd' : '#fef08a',
      alpha: 1,
      life: 0.13,
      maxLife: 0.13,
      gravity: 0,
      kind: 'glint',
      angle: baseAngle + Math.PI * 0.25,
      spin: 3.5,
    });

    // Twinkling floating hit glints around the impact point
    const glintCount = isCrit ? 5 : isBoss ? 4 : 3;
    for (let i = 0; i < glintCount; i++) {
      const ang = baseAngle + (Math.random() - 0.5) * 2.4;
      const spd = 16 + Math.random() * 34;
      const life = 0.16 + Math.random() * 0.15;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 4,
        y: y + (Math.random() - 0.5) * 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 6,
        size: 2.2 + Math.random() * 1.8,
        color: glintColors[i % glintColors.length],
        alpha: 1,
        life,
        maxLife: life,
        gravity: -14,
        kind: 'glint',
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 6,
      });
    }

    // Fast ricocheting metallic/energy sparks fanning along the attack vector
    const sparkCount = isCrit ? 10 : isBoss ? 8 : 6;
    for (let i = 0; i < sparkCount; i++) {
      const spread = i < sparkCount - 2 ? 1.85 : Math.PI * 2;
      const ang = baseAngle + (Math.random() - 0.5) * spread;
      const spd = 110 + Math.random() * (isCrit ? 115 : 85);
      const life = 0.14 + Math.random() * 0.14;
      this.particles.push({
        x: x + Math.cos(ang) * 1.5,
        y: y + Math.sin(ang) * 1.5,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 12,
        size: 1.6 + Math.random() * 1.8,
        color: sparkColors[i % sparkColors.length],
        alpha: 1,
        life,
        maxLife: life,
        gravity: 135,
        kind: 'spark',
        angle: ang,
      });
    }
  }

  private spawnCombatDustAndDebris(
    x: number,
    y: number,
    debrisCount: number,
    dustCount: number,
    speed: number,
    normalX = 0,
    normalY = -0.35
  ) {
    const stoneShades = ['#283347', '#3b4861', '#5a6b8a', '#94a3b8'];
    const dustShades = ['#64748b', '#94a3b8', '#cbd5e1'];

    // Falling stone / carapace angular chips
    for (let i = 0; i < debrisCount; i++) {
      const angle =
        normalX !== 0 || normalY !== 0
          ? Math.atan2(normalY, normalX) + (Math.random() - 0.5) * 1.9
          : Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      const life = 0.24 + Math.random() * 0.32;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 4,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 24,
        size: 1.4 + Math.random() * 2.0,
        color: stoneShades[Math.floor(Math.random() * stoneShades.length)],
        alpha: 0.95,
        life,
        maxLife: life,
        gravity: 245,
        kind: 'shard',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
      });
    }

    // Soft lingering dust puffs
    for (let i = 0; i < dustCount; i++) {
      const angle =
        normalX !== 0 || normalY !== 0
          ? Math.atan2(normalY, normalX) + (Math.random() - 0.5) * 2.4
          : Math.random() * Math.PI * 2;
      const spd = (0.18 + Math.random() * 0.45) * speed;
      const life = 0.28 + Math.random() * 0.24;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 10,
        size: 2.2 + Math.random() * 2.2,
        color: dustShades[Math.floor(Math.random() * dustShades.length)],
        alpha: 0.55,
        life,
        maxLife: life,
        gravity: 16,
        kind: 'dust',
      });
    }
  }

  private getGroundDustColors(): [string, string, string] {
    switch (this.getActiveTheme()) {
      case 'fungal':
        return ['#4f7774', '#7ba39b', '#b8dcd2'];
      case 'sanctuary':
        return ['#6b6e94', '#9498c2', '#cbd0ea'];
      case 'surface':
        return ['#7889a3', '#a5b4cc', '#e2e8f0'];
      case 'abyss':
      default:
        return ['#5f708a', '#94a3b8', '#cbd5e1'];
    }
  }

  private getWaterPalette(theme: ChapterThemeId): {
    deep: string;
    mid: string;
    surface: string;
    ripple: string;
    highlight: string;
  } {
    switch (theme) {
      case 'fungal':
        return {
          deep: '#071c1e',
          mid: '#0f3638',
          surface: '#2dd4bf',
          ripple: '#5eead4',
          highlight: '#ccfbf1',
        };
      case 'sanctuary':
        return {
          deep: '#11122b',
          mid: '#222452',
          surface: '#818cf8',
          ripple: '#a5b4fc',
          highlight: '#e0e7ff',
        };
      case 'surface':
        return {
          deep: '#0b1e33',
          mid: '#193b5c',
          surface: '#7dd3fc',
          ripple: '#bae6fd',
          highlight: '#f0f9ff',
        };
      case 'abyss':
      default:
        return {
          deep: '#081526',
          mid: '#122c47',
          surface: '#38bdf8',
          ripple: '#7dd3fc',
          highlight: '#e0f2fe',
        };
    }
  }

  private syncStagePuddles() {
    const isTitle = this.phase === 'TITLE_MENU';
    const theme: ChapterThemeId = isTitle ? 'abyss' : this.getActiveTheme();
    const key = isTitle
      ? 'title'
      : this.isStoryMode()
        ? `story-${this.storyChapterIndex}-${this.storyStageIndex}-${theme}`
        : `arena-${theme}`;
    if (key === this.puddlesKey) return;
    this.puddlesKey = key;
    this.puddles = [];

    const platforms = isTitle ? ARENA_PLATFORMS : this.getActivePlatforms();
    const floorSlabs = platforms.filter(
      (pl) => pl.kind === 'solid' && pl.y === 238 && pl.w >= 54
    );

    for (const slab of floorSlabs) {
      if (isTitle || !this.isStoryMode()) {
        if (slab.x < 100) {
          this.puddles.push({
            x: slab.x + 36,
            y: slab.y,
            w: Math.min(36, slab.w - 48),
            theme,
          });
        } else if (slab.x < 260) {
          this.puddles.push({
            x: slab.x + 16,
            y: slab.y,
            w: 32,
            theme,
          });
          this.puddles.push({
            x: slab.x + slab.w - 48,
            y: slab.y,
            w: 30,
            theme,
          });
        } else {
          this.puddles.push({
            x: slab.x + 40,
            y: slab.y,
            w: Math.min(36, slab.w - 52),
            theme,
          });
        }
      } else {
        if (slab.w >= 148) {
          this.puddles.push({
            x: slab.x + 16,
            y: slab.y,
            w: 34,
            theme,
          });
          this.puddles.push({
            x: slab.x + slab.w - 48,
            y: slab.y,
            w: 32,
            theme,
          });
        } else if (slab.w >= 88) {
          const pw = 32;
          this.puddles.push({
            x: slab.x + Math.round((slab.w - pw) * 0.52),
            y: slab.y,
            w: pw,
            theme,
          });
        } else {
          const pw = 24;
          this.puddles.push({
            x: slab.x + Math.round((slab.w - pw) * 0.5),
            y: slab.y,
            w: pw,
            theme,
          });
        }
      }
    }
  }

  private findPuddleAt(x: number, footY: number): WaterPuddle | null {
    for (const p of this.puddles) {
      if (Math.abs(footY - p.y) <= 2.5 && x >= p.x + 1 && x <= p.x + p.w - 1) {
        return p;
      }
    }
    return null;
  }

  private spawnWaterRipple(
    x: number,
    puddle: WaterPuddle,
    variant: 'step' | 'turn' | 'dash_start' | 'dash_trail' | 'land' | 'drip',
    moveDir: number,
    intensity = 1
  ) {
    if (this.waterRipples.length > 90) return;

    const pal = this.getWaterPalette(puddle.theme);
    const rx = clamp(x, puddle.x + 2, puddle.x + puddle.w - 2);
    const dir = moveDir >= 0 ? 1 : -1;

    if (variant === 'drip') {
      const life = 0.44;
      this.waterRipples.push({
        kind: 'ring',
        x: rx,
        y: puddle.y,
        vx: 0,
        vy: 0,
        radius: 1,
        maxRadius: 5.5,
        alpha: 0.6,
        life,
        maxLife: life,
        color: pal.ripple,
        highlightColor: pal.highlight,
        puddleX: puddle.x,
        puddleW: puddle.w,
      });
      return;
    }

    const ringCount = variant === 'land' || variant === 'dash_start' ? 2 : 1;
    for (let i = 0; i < ringCount; i++) {
      const life =
        variant === 'land' || variant === 'dash_start'
          ? 0.52 + i * 0.14
          : variant === 'dash_trail'
            ? 0.42
            : 0.46;
      const maxRadius =
        variant === 'land'
          ? (intensity > 1 ? 13 : 10.5) - i * 2.2
          : variant === 'dash_start'
            ? 12 - i * 2.4
            : variant === 'dash_trail'
              ? 9.5
              : 8.2;
      this.waterRipples.push({
        kind: 'ring',
        x: rx + (i === 1 ? -dir * 2 : 0),
        y: puddle.y,
        vx: 0,
        vy: 0,
        radius: 1.4 + i * 0.6,
        maxRadius,
        alpha: 0.92,
        life,
        maxLife: life,
        color: pal.ripple,
        highlightColor: pal.highlight,
        puddleX: puddle.x,
        puddleW: puddle.w,
      });
    }

    const dropCount =
      variant === 'land'
        ? intensity > 1
          ? 6
          : 4
        : variant === 'dash_start'
          ? 5
          : variant === 'dash_trail'
            ? 2
            : 2 + (Math.random() < 0.45 ? 1 : 0);

    for (let i = 0; i < dropCount; i++) {
      const side =
        variant === 'land'
          ? i % 2 === 0
            ? -1
            : 1
          : i === 0
            ? -dir
            : Math.random() < 0.5
              ? -dir
              : dir;
      const speedX =
        variant === 'dash_trail'
          ? 24 + Math.random() * 28
          : 10 + Math.random() * 24;
      const speedY =
        variant === 'land' || variant === 'dash_start'
          ? -28 - Math.random() * 26
          : -18 - Math.random() * 18;
      const life = 0.24 + Math.random() * 0.14;

      this.waterRipples.push({
        kind: 'droplet',
        x: rx + (Math.random() - 0.5) * 3,
        y: puddle.y - 0.5,
        vx: side * speedX,
        vy: speedY,
        radius: 0.75,
        maxRadius: 1,
        alpha: 0.95,
        life,
        maxLife: life,
        color: pal.surface,
        highlightColor: pal.highlight,
        puddleX: puddle.x,
        puddleW: puddle.w,
      });
    }
  }

  private updateWaterRipples(dt: number) {
    this.syncStagePuddles();

    // Subtle ambient cavern drips into puddles
    if (this.puddles.length > 0 && Math.random() < dt * 1.15) {
      const puddle = this.puddles[Math.floor(Math.random() * this.puddles.length)];
      const rx = puddle.x + 3 + Math.random() * Math.max(2, puddle.w - 6);
      this.spawnWaterRipple(rx, puddle, 'drip', 1, 1);
    }

    for (let i = this.waterRipples.length - 1; i >= 0; i--) {
      const r = this.waterRipples[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.waterRipples.splice(i, 1);
        continue;
      }

      if (r.kind === 'ring') {
        r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 6.8);
        r.alpha = Math.pow(r.life / r.maxLife, 1.15);
      } else {
        r.vy += 185 * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.alpha = r.life / r.maxLife;
        if (r.y > 239.2 && r.vy > 0) {
          this.waterRipples.splice(i, 1);
        }
      }
    }
  }

  private renderWaterPuddles(ctx: CanvasRenderingContext2D) {
    if (this.puddles.length === 0) return;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const t = this.globalTime;

    for (let i = 0; i < this.puddles.length; i++) {
      const p = this.puddles[i];
      const pal = this.getWaterPalette(p.theme);
      const x = Math.round(p.x);
      const y = p.y;
      const w = Math.round(p.w);

      // Subtle recessed wet stone rim
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = pal.deep;
      ctx.fillRect(x, y - 0.5, w, 2);
      ctx.fillRect(x + 1, y + 1.5, w - 2, 0.5);

      // Main shallow reflective water sheet
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = pal.mid;
      ctx.fillRect(x + 1, y, w - 2, 1.5);

      // Animated subtle water sheen & meniscus highlight
      const shimmerShift = Math.round(Math.sin(t * 2.1 + i * 1.7) * 2) * 0.5;
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = pal.surface;
      ctx.fillRect(x + 2, y, w - 4, 0.5);

      ctx.globalAlpha = 0.55;
      ctx.fillStyle = pal.highlight;
      ctx.fillRect(x + 4 + shimmerShift, y, Math.max(3, Math.round(w * 0.28)), 0.5);
      ctx.fillRect(x + w - 10 - shimmerShift, y + 0.5, Math.max(2, Math.round(w * 0.16)), 0.5);
    }

    ctx.restore();
  }

  private renderWaterRipples(ctx: CanvasRenderingContext2D) {
    if (this.waterRipples.length === 0) return;

    ctx.save();
    for (const r of this.waterRipples) {
      const a = clamp(r.alpha, 0, 1);
      if (r.kind === 'ring') {
        const maxSide = Math.max(1.2, Math.min(r.x - r.puddleX, r.puddleX + r.puddleW - r.x));
        const rx = Math.min(r.radius, maxSide);
        const ry = Math.max(0.55, rx * 0.22);

        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = a * 0.76;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y + 0.55, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp front highlight arc on expanding wave crest
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = r.highlightColor;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y + 0.45, Math.max(0.8, rx * 0.85), Math.max(0.4, ry * 0.8), 0, Math.PI * 0.1, Math.PI * 0.9);
        ctx.stroke();
      } else {
        ctx.imageSmoothingEnabled = false;
        const dx = Math.round(r.x * 2) * 0.5;
        const dy = Math.round(r.y * 2) * 0.5;
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = r.color;
        ctx.fillRect(dx, dy, 1, 1);
        ctx.globalAlpha = a * 0.95;
        ctx.fillStyle = r.highlightColor;
        ctx.fillRect(dx, dy, 0.5, 0.5);
      }
    }
    ctx.restore();
  }

  private spawnGroundDust(
    x: number,
    footY: number,
    moveDir: number,
    variant: 'step' | 'turn' | 'dash_start' | 'dash_trail' | 'land',
    intensity = 1
  ) {
    const puddle = this.findPuddleAt(x, footY);
    if (puddle) {
      this.spawnWaterRipple(x, puddle, variant, moveDir, intensity);
      return;
    }

    if (this.particles.length > 260 && variant === 'step') return;
    const shades = this.getGroundDustColors();
    const dir = moveDir >= 0 ? 1 : -1;

    if (variant === 'step') {
      const count = 2 + (Math.random() < 0.45 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const life = 0.22 + Math.random() * 0.12;
        this.particles.push({
          x: x - dir * (1.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 2,
          y: footY - 0.5 - Math.random() * 1.5,
          vx: -dir * (14 + Math.random() * 24),
          vy: -8 - Math.random() * 15,
          size: 1.3 + Math.random() * 0.9,
          color: shades[i % shades.length],
          alpha: 0.62,
          life,
          maxLife: life,
          gravity: 10,
          kind: 'dust',
        });
      }
      return;
    }

    if (variant === 'turn') {
      for (let i = 0; i < 3; i++) {
        const life = 0.24 + Math.random() * 0.12;
        this.particles.push({
          x: x - dir * (1 + Math.random() * 3),
          y: footY - 0.5 - Math.random() * 2,
          vx: -dir * (24 + Math.random() * 28),
          vy: -9 - Math.random() * 16,
          size: 1.5 + Math.random() * 1.1,
          color: shades[(i + 1) % shades.length],
          alpha: 0.72,
          life,
          maxLife: life,
          gravity: 12,
          kind: 'dust',
        });
      }
      return;
    }

    if (variant === 'dash_start') {
      for (let i = 0; i < 7; i++) {
        const life = 0.25 + Math.random() * 0.16;
        const speed = 28 + Math.random() * 62;
        this.particles.push({
          x: x - dir * (2 + Math.random() * 6),
          y: footY - 0.5 - Math.random() * 3.5,
          vx: -dir * speed,
          vy: -7 - Math.random() * 22,
          size: 1.7 + Math.random() * 1.4,
          color: shades[i % shades.length],
          alpha: 0.82,
          life,
          maxLife: life,
          gravity: 12,
          kind: 'dust',
        });
      }
      return;
    }

    if (variant === 'dash_trail') {
      const count = Math.random() < 0.55 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const life = 0.19 + Math.random() * 0.12;
        this.particles.push({
          x: x - dir * (3 + Math.random() * 4),
          y: footY - 0.5 - Math.random() * 2.5,
          vx: -dir * (36 + Math.random() * 48),
          vy: -5 - Math.random() * 14,
          size: 1.5 + Math.random() * 1.0,
          color: shades[(i + 1) % shades.length],
          alpha: 0.72,
          life,
          maxLife: life,
          gravity: 8,
          kind: 'dust',
        });
      }
      return;
    }

    // 'land'
    const puffCount = intensity > 1 ? 7 : 4;
    for (let i = 0; i < puffCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const life = 0.22 + Math.random() * 0.12;
      this.particles.push({
        x: x + side * (2 + Math.random() * 3),
        y: footY - 1,
        vx: side * (22 + Math.random() * 34),
        vy: -8 - Math.random() * 16,
        size: 1.5 + Math.random() * 0.9,
        color: shades[(i + 1) % shades.length],
        alpha: 0.72,
        life,
        maxLife: life,
        gravity: 14,
        kind: 'dust',
      });
    }
  }

  private spawnDashCollisionSparks(
    x: number,
    y: number,
    wallNormalX: 1 | -1,
    mode: 'impact' | 'scrape' = 'impact'
  ) {
    if (this.dashCollisionSparks.length > 140) return;

    const theme = this.getActiveTheme();
    const isImpact = mode === 'impact';
    const baseAngle = wallNormalX > 0 ? 0 : Math.PI;
    const sparkPalette =
      theme === 'sanctuary'
        ? ['#ffffff', '#fef08a', '#f59e0b', '#c4b5fd']
        : theme === 'fungal'
          ? ['#ffffff', '#fef08a', '#fb923c', '#5eead4']
          : ['#ffffff', '#fef9c3', '#fde047', '#fb923c'];
    const shockColor =
      theme === 'sanctuary'
        ? '#fde68a'
        : theme === 'surface'
          ? '#bae6fd'
          : '#7dd3fc';

    if (isImpact) {
      // 1. White-hot incandescent wall-contact flash
      this.dashCollisionSparks.push({
        kind: 'flash',
        x: x + wallNormalX * 1.5,
        y,
        vx: wallNormalX * 6,
        vy: 0,
        size: 13.5,
        length: 0,
        angle: 0,
        spin: 0,
        alpha: 1,
        life: 0.12,
        maxLife: 0.12,
        gravity: 0,
        bounce: 0,
        color: '#fde047',
        coreColor: '#ffffff',
        wallNormalX,
      });

      // 2. Directional kinetic shock-arc bursting outward off the solid surface
      this.dashCollisionSparks.push({
        kind: 'shockring',
        x: x + wallNormalX * 1,
        y,
        vx: wallNormalX * 16,
        vy: 0,
        size: 3.5,
        length: 19,
        angle: baseAngle,
        spin: 0,
        alpha: 0.96,
        life: 0.17,
        maxLife: 0.17,
        gravity: 0,
        bounce: 0,
        color: shockColor,
        coreColor: '#ffffff',
        wallNormalX,
      });
    }

    // 3. High-velocity ricocheting incandescent spark streaks fanning from wall & skidding vertically
    const streakCount = isImpact ? 18 : 3;
    for (let i = 0; i < streakCount; i++) {
      const verticalSkid = isImpact && i >= streakCount - 4;
      const ang = verticalSkid
        ? (i % 2 === 0 ? -Math.PI / 2 : Math.PI / 2) + wallNormalX * (0.14 + Math.random() * 0.25)
        : baseAngle + (Math.random() - 0.5) * (isImpact ? 2.15 : 1.75);
      const speed = (isImpact ? 115 : 75) + Math.random() * (isImpact ? 165 : 95);
      const life = (isImpact ? 0.18 : 0.12) + Math.random() * 0.2;
      this.dashCollisionSparks.push({
        kind: 'streak',
        x: x + wallNormalX * (0.5 + Math.random() * 1.5),
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - (isImpact ? 18 : 8),
        size: 1.15 + Math.random() * 0.9,
        length: (isImpact ? 5.5 : 3.5) + Math.random() * 6.5,
        angle: ang,
        spin: 0,
        alpha: 1,
        life,
        maxLife: life,
        gravity: 225 + Math.random() * 75,
        bounce: 0.45 + Math.random() * 0.22,
        color: sparkPalette[i % sparkPalette.length],
        coreColor: '#ffffff',
        wallNormalX,
      });
    }

    // 4. Floating glowing embers & molten sparks lingering in the air
    const emberCount = isImpact ? 10 : 2;
    for (let i = 0; i < emberCount; i++) {
      const ang = baseAngle + (Math.random() - 0.5) * 2.4;
      const speed = 34 + Math.random() * 78;
      const life = 0.26 + Math.random() * 0.24;
      this.dashCollisionSparks.push({
        kind: 'ember',
        x: x + wallNormalX * (1 + Math.random() * 2.5),
        y: y + (Math.random() - 0.5) * 11,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 22,
        size: 1.1 + Math.random() * 1.1,
        length: 0,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 8,
        alpha: 0.95,
        life,
        maxLife: life,
        gravity: 85,
        bounce: 0.35,
        color: i % 3 === 0 ? '#fb923c' : i % 2 === 0 ? '#fde047' : '#bae6fd',
        coreColor: '#ffffff',
        wallNormalX,
      });
    }

    // 5. Sharp chipped stone/mineral fragments knocked off the solid wall
    if (isImpact) {
      const chipShades = ['#334155', '#475569', '#64748b', '#94a3b8'];
      for (let i = 0; i < 5; i++) {
        const ang = baseAngle + (Math.random() - 0.5) * 1.8;
        const speed = 62 + Math.random() * 88;
        const life = 0.26 + Math.random() * 0.22;
        this.dashCollisionSparks.push({
          kind: 'chip',
          x: x + wallNormalX * 1.5,
          y: y + (Math.random() - 0.5) * 9,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 36,
          size: 1.3 + Math.random() * 1.4,
          length: 0,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 18,
          alpha: 0.96,
          life,
          maxLife: life,
          gravity: 310,
          bounce: 0.38,
          color: chipShades[i % chipShades.length],
          coreColor: '#cbd5e1',
          wallNormalX,
        });
      }
    }
  }

  private updateDashCollisionSparks(dt: number) {
    if (this.dashCollisionSparks.length === 0) return;

    const platforms = this.phase === 'TITLE_MENU' ? ARENA_PLATFORMS : this.getActivePlatforms();

    for (let i = this.dashCollisionSparks.length - 1; i >= 0; i--) {
      const sp = this.dashCollisionSparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.dashCollisionSparks.splice(i, 1);
        continue;
      }

      const lifeRatio = clamp(sp.life / sp.maxLife, 0, 1);

      if (sp.kind === 'flash' || sp.kind === 'shockring') {
        sp.x += sp.vx * dt;
        sp.vx *= Math.max(0, 1 - dt * 8);
        if (sp.kind === 'shockring') {
          sp.size += (sp.length - sp.size) * Math.min(1, dt * 16);
        }
        sp.alpha = Math.pow(lifeRatio, 0.85);
        continue;
      }

      const drag = sp.kind === 'ember' ? Math.max(0, 1 - dt * 3.6) : Math.max(0, 1 - dt * 1.65);
      sp.vx *= drag;
      sp.vy += sp.gravity * dt;

      const prevX = sp.x;
      const prevY = sp.y;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.angle += sp.spin * dt;

      // Ricochet against arena walls & solid platforms for visceral physical spark bounce
      if (sp.bounce > 0) {
        if (sp.x <= 16.5 && sp.vx < 0) {
          sp.x = 16.5;
          sp.vx = -sp.vx * sp.bounce;
        } else if (sp.x >= GAME_WIDTH - 16.5 && sp.vx > 0) {
          sp.x = GAME_WIDTH - 16.5;
          sp.vx = -sp.vx * sp.bounce;
        }

        for (const plat of platforms) {
          if (
            sp.vy > 0 &&
            prevY <= plat.y + 1.5 &&
            sp.y >= plat.y &&
            sp.x >= plat.x &&
            sp.x <= plat.x + plat.w
          ) {
            sp.y = plat.y - 0.5;
            sp.vy = -Math.abs(sp.vy) * sp.bounce;
            sp.vx *= 0.82;
            break;
          }
          if (
            plat.kind === 'solid' &&
            sp.y > plat.y &&
            sp.y < plat.y + plat.h
          ) {
            if (sp.vx > 0 && prevX <= plat.x && sp.x >= plat.x) {
              sp.x = plat.x - 0.5;
              sp.vx = -sp.vx * sp.bounce;
              break;
            }
            if (sp.vx < 0 && prevX >= plat.x + plat.w && sp.x <= plat.x + plat.w) {
              sp.x = plat.x + plat.w + 0.5;
              sp.vx = -sp.vx * sp.bounce;
              break;
            }
          }
        }
      }

      sp.alpha = Math.pow(lifeRatio, sp.kind === 'streak' ? 0.78 : 1.05);
    }
  }

  private renderDashCollisionSparks(ctx: CanvasRenderingContext2D) {
    if (this.dashCollisionSparks.length === 0) return;

    ctx.save();
    ctx.imageSmoothingEnabled = true;

    // 1. Stone/mineral debris chips first in normal blend mode
    for (const sp of this.dashCollisionSparks) {
      if (sp.kind !== 'chip') continue;
      const a = clamp(sp.alpha, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.angle);
      const s = sp.size;
      ctx.fillStyle = sp.color;
      ctx.strokeStyle = '#060810';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(-s * 0.75, -s * 0.45);
      ctx.lineTo(s * 0.8, -s * 0.25);
      ctx.lineTo(s * 0.4, s * 0.7);
      ctx.lineTo(-s * 0.6, s * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Incandescent flashes, shock-arcs, high-speed streaks & glowing embers in additive blend mode
    ctx.globalCompositeOperation = 'lighter';

    for (const sp of this.dashCollisionSparks) {
      if (sp.kind === 'chip') continue;
      const a = clamp(sp.alpha, 0, 1);

      if (sp.kind === 'flash') {
        const progress = 1 - a;
        const r = sp.size * (0.65 + progress * 0.7);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.scale(0.72, 1.35);
        const grad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, r);
        grad.addColorStop(0, `rgba(255, 255, 255, ${(a * 0.98).toFixed(3)})`);
        grad.addColorStop(0.32, `rgba(254, 240, 138, ${(a * 0.78).toFixed(3)})`);
        grad.addColorStop(0.68, `rgba(251, 146, 60, ${(a * 0.34).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (sp.kind === 'shockring') {
        const r = Math.max(2, sp.size);
        const arcSpan = Math.PI * 0.62;
        const startAng = sp.angle - arcSpan;
        const endAng = sp.angle + arcSpan;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.globalAlpha = a * 0.58;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, startAng, endAng);
        ctx.stroke();

        ctx.globalAlpha = a * 0.92;
        ctx.strokeStyle = sp.coreColor;
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 0.95, startAng + 0.14, endAng - 0.14);
        ctx.stroke();
        ctx.restore();
      } else if (sp.kind === 'streak') {
        const speedMag = Math.hypot(sp.vx, sp.vy);
        const ang = speedMag > 6 ? Math.atan2(sp.vy, sp.vx) : sp.angle;
        const tailLen = Math.min(13.5, Math.max(3, sp.length * (0.45 + speedMag / 175) * (0.45 + a * 0.55)));
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang);
        ctx.lineCap = 'round';

        // Outer incandescent halo tail
        ctx.globalAlpha = a * 0.42;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.size * 1.95;
        ctx.beginPath();
        ctx.moveTo(-tailLen, 0);
        ctx.lineTo(1.5, 0);
        ctx.stroke();

        // Crisp glowing spark body
        ctx.globalAlpha = a * 0.95;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.size * 1.05;
        ctx.beginPath();
        ctx.moveTo(-tailLen * 0.85, 0);
        ctx.lineTo(1.6, 0);
        ctx.stroke();

        // White-hot leading tip
        ctx.globalAlpha = a;
        ctx.strokeStyle = sp.coreColor;
        ctx.lineWidth = Math.max(0.65, sp.size * 0.55);
        ctx.beginPath();
        ctx.moveTo(-tailLen * 0.38, 0);
        ctx.lineTo(1.8, 0);
        ctx.stroke();
        ctx.restore();
      } else {
        // 'ember'
        const flicker = 0.68 + 0.32 * Math.sin(this.globalTime * 36 + sp.angle);
        ctx.save();
        ctx.globalAlpha = a * 0.4 * flicker;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * 2.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = a * 0.96 * flicker;
        ctx.fillStyle = sp.coreColor;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(0.55, sp.size * 0.65), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  public update(dt: number, input: InputState) {
    this.globalTime += dt;
    this.updateMotes(dt);
    const activeTheme = this.phase === 'TITLE_MENU' ? 'abyss' : this.getActiveTheme();
    this.updateWeatherParticles(dt, activeTheme);
    this.updateAtmosphericDust(dt, activeTheme);
    this.updateWaterRipples(dt);
    const upPressed = input.up && !this.prevUpHeld;
    this.prevUpHeld = input.up;
    if (this.storyCampfireCooldown > 0) {
      this.storyCampfireCooldown = Math.max(0, this.storyCampfireCooldown - dt);
    }

    if (this.phase === 'TITLE_MENU') {
      this.player.animTime += dt;
      const calmDecay = Math.exp(-10 * dt);
      this.camVelX *= calmDecay;
      this.camVelY *= calmDecay;
      return;
    }

    if (this.phase === 'CAMPFIRE') {
      this.player.animTime += dt;
      const calmDecay = Math.exp(-10 * dt);
      this.camVelX *= calmDecay;
      this.camVelY *= calmDecay;
      const cx = this.storyCampfirePos?.x ?? 240;
      const fy = this.storyCampfirePos?.y ?? 238;
      if (Math.random() < dt * 16) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 14,
          y: fy - 8 + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 14,
          vy: -24 - Math.random() * 28,
          size: Math.random() > 0.6 ? 2 : 1,
          color: Math.random() > 0.4 ? '#fb923c' : '#fde68a',
          alpha: 0.9,
          life: 0.45 + Math.random() * 0.4,
          maxLife: 0.85,
          gravity: -18,
        });
      }
      this.updateParticles(dt);
      return;
    }

    if (this.phase !== 'PLAYING') {
      const calmDecay = Math.exp(-10 * dt);
      this.camVelX *= calmDecay;
      this.camVelY *= calmDecay;
      if (this.phase === 'GAME_OVER' && this.damageFlashTimer > 0) {
        this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
      }
      return;
    }

    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeMagnitude = 0;
    }

    // Smooth parallax camera tracking around arena center
    const targetCamX = clamp(
      (this.player.x + this.player.w / 2 - GAME_WIDTH / 2) * 0.05,
      -9.5,
      9.5
    );
    const targetCamY = clamp(
      (this.player.y + this.player.h / 2 - GAME_HEIGHT / 2) * 0.04,
      -4.2,
      4.2
    );
    const prevCamX = this.camX;
    const prevCamY = this.camY;
    const camLerp = 1 - Math.exp(-8.5 * dt);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    const safeDt = Math.max(dt, 1 / 120);
    const rawCamVx = (this.camX - prevCamX) / safeDt;
    const rawCamVy = (this.camY - prevCamY) / safeDt;
    const activePlayer = this.player;
    const speedBoostX =
      this.hitstopTimer > 0
        ? 0
        : activePlayer.dashTimer > 0
          ? activePlayer.vx * 0.085
          : Math.abs(activePlayer.vx) > 95
            ? (activePlayer.vx - Math.sign(activePlayer.vx) * 95) * 0.06
            : 0;
    const speedBoostY =
      this.hitstopTimer > 0
        ? 0
        : Math.abs(activePlayer.vy) > 155
          ? (activePlayer.vy - Math.sign(activePlayer.vy) * 155) * 0.04
          : 0;
    const blurVelLerp = 1 - Math.exp(-13 * dt);
    this.camVelX += (rawCamVx + speedBoostX - this.camVelX) * blurVelLerp;
    this.camVelY += (rawCamVy + speedBoostY - this.camVelY) * blurVelLerp;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt * 0.35);
      this.updateDashCollisionSparks(dt * 0.35);
      return;
    }

    if (this.introTimer > 0) {
      this.updateIntro(dt);
      this.updateParticles(dt);
      this.updateDashCollisionSparks(dt);
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.bannerText = null;
      }
      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer >= 0.05) {
        this.hudThrottleTimer = 0;
        this.emitHud(false);
      }
      return;
    }

    this.elapsedSeconds += dt;

    if (this.waveSpawnFlashTimer > 0) {
      this.waveSpawnFlashTimer = Math.max(0, this.waveSpawnFlashTimer - dt);
    }
    if (this.focusBurstTimer > 0) {
      this.focusBurstTimer = Math.max(0, this.focusBurstTimer - dt);
    }
    if (this.soulAbsorbTimer > 0) {
      this.soulAbsorbTimer = Math.max(0, this.soulAbsorbTimer - dt);
    }

    if (this.comboTimer > 0 && this.waveDelayTimer <= 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0 && this.comboCount > 0) {
        this.comboCount = 0;
        this.emitHud(true);
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }

    if (this.runConfig.mode === 'classic') {
      const pct = Math.round(this.getSpeedMultiplier() * 100);
      const stage = Math.floor((pct - 100) / 20);
      if (stage > this.classicAggressionStage && this.bannerTimer <= 0) {
        this.classicAggressionStage = stage;
        this.showBanner(`Agressividade Aumentada · ${100 + stage * 20}%`, 2.0);
        this.emitHud(true);
      }
    }

    this.updatePlayer(dt, input);
    if (this.isStoryMode()) {
      this.updateStoryPuzzles(dt);
      if (this.storyCampfirePos) {
        const pcx = this.player.x + this.player.w / 2;
        const pbot = this.player.y + this.player.h;
        const isPassing =
          Math.abs(pcx - this.storyCampfirePos.x) <= 28 &&
          Math.abs(pbot - this.storyCampfirePos.y) <= 18;
        if (isPassing && !this.storyCheckpointSavedThisStage) {
          this.saveCurrentCampfireCheckpoint(true);
        }
        const isNear =
          this.player.onGround &&
          Math.abs(pcx - this.storyCampfirePos.x) <= 24 &&
          Math.abs(pbot - this.storyCampfirePos.y) <= 10;
        if (isNear !== this.storyNearCampfire) {
          this.storyNearCampfire = isNear;
          this.emitHud(true);
        }
        if (isNear && upPressed && this.storyCampfireCooldown <= 0) {
          this.openCampfireMenu();
          return;
        }
        if (Math.random() < dt * 14) {
          this.particles.push({
            x: this.storyCampfirePos.x + (Math.random() - 0.5) * 12,
            y: this.storyCampfirePos.y - 8 + (Math.random() - 0.5) * 4,
            vx: (Math.random() - 0.5) * 14,
            vy: -22 - Math.random() * 24,
            size: Math.random() > 0.6 ? 2 : 1,
            color: Math.random() > 0.4 ? '#fb923c' : '#fde68a',
            alpha: 0.9,
            life: 0.4 + Math.random() * 0.35,
            maxLife: 0.75,
            gravity: -18,
          });
        }
      } else if (this.storyNearCampfire) {
        this.storyNearCampfire = false;
      }
    }
    if (
      this.kills >= 10 &&
      !this.usedPogoInRun &&
      !this.player.onGround &&
      this.pogoEncourageAirRemaining > 0
    ) {
      this.pogoEncourageAirRemaining = Math.max(0, this.pogoEncourageAirRemaining - dt);
    }
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateDashCollisionSparks(dt);
    this.updateContextualTips(dt);
    this.handleWaveProgression(dt);

    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.05) {
      this.hudThrottleTimer = 0;
      this.emitHud(false);
    }
  }

  private updateIntro(dt: number) {
    this.introTimer = Math.max(0, this.introTimer - dt);
    const elapsed = this.introDuration - this.introTimer;
    const p = this.player;
    p.animTime += dt;

    const targetY = this.isStoryMode() ? this.getCurrentStoryStage().playerSpawn.y : 220;
    const startY = targetY - 72;
    const centerX = Math.round(p.x + p.w / 2);

    if (elapsed < 0.42) {
      const t = clamp(elapsed / 0.42, 0, 1);
      p.y = startY + (targetY - startY) * t * t;
      p.vy = ((targetY - startY) * 2 * t) / 0.42;
      p.onGround = false;
      if (Math.random() < dt * 28) {
        this.spawnParticles(
          p.x + p.w / 2 + (Math.random() - 0.5) * 6,
          p.y + 4,
          1,
          t < 0.5 ? '#e0f2fe' : '#7dd3fc',
          24,
          -18
        );
      }
    } else if (!this.introLanded) {
      this.introLanded = true;
      p.y = targetY;
      p.vy = 0;
      p.onGround = true;
      this.triggerShake(0.14, 1.8);
      sound.playWallHit();
      this.spawnGrayDebris(centerX, targetY + p.h, 12, 95, 0, -1);
      this.spawnParticles(centerX, targetY + p.h - 4, 14, '#e0f2fe', 95, 65);
    }

    if (elapsed >= 0.68 && !this.introSlashDone) {
      this.introSlashDone = true;
      sound.playSlash();
      this.spawnParticles(p.x + p.w + 7, p.y + 8, 8, '#ffffff', 65, -20);
      this.spawnParticles(p.x + p.w + 7, p.y + 8, 6, '#bae6fd', 50, 10);
    }

    if (this.introTimer <= 0) {
      this.introTimer = 0;
      p.y = targetY;
      p.vy = 0;
      p.onGround = true;
      if (this.isStoryMode()) {
        this.spawnStoryStageEnemies();
      } else {
        this.spawnWave(this.runConfig.mode === 'boss_rush' ? 3 : 1);
      }
      this.emitHud(true);
    }
  }

  private completeTipEarly(id: ContextualTip['id']) {
    if (this.activeTip?.id === id) {
      this.activeTipTimer = Math.min(this.activeTipTimer, 0.45);
    }
  }

  private updateContextualTips(dt: number) {
    if (!this.beginnerTipsEnabled || this.phase !== 'PLAYING' || this.wave > 2) {
      if (this.activeTip) {
        this.activeTip = null;
        this.activeTipTimer = 0;
      }
      return;
    }

    if (this.activeTipTimer > 0) {
      this.activeTipTimer -= dt;
      if (this.activeTipTimer <= 0) {
        this.activeTip = null;
        this.tipCooldown = 1.6;
        this.emitHud(true);
      }
      return;
    }

    if (this.tipCooldown > 0) {
      this.tipCooldown -= dt;
      return;
    }

    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;

    const dangerNearby =
      this.enemies.some((e) => Math.hypot(e.x + e.w / 2 - px, e.y + e.h / 2 - py) < 88) ||
      this.projectiles.some(
        (pr) => pr.from === 'enemy' && Math.hypot(pr.x - px, pr.y - py) < 95
      );

    let candidate: ContextualTip | null = null;

    if (p.hp <= p.maxHp - 2 && p.soul >= 33 && !this.usedHealInRun && !this.shownTips.has('heal')) {
      candidate = {
        id: 'heal',
        title: 'Curar mantém você vivo',
        detail: 'No chão, segure F ou L para usar Alma e recuperar 1 Máscara.',
      };
    } else if (
      (p.hp < p.maxHp || dangerNearby) &&
      !this.usedDashInRun &&
      !this.shownTips.has('dash')
    ) {
      candidate = {
        id: 'dash',
        title: 'Use Dash para evitar ataques',
        detail: 'Pressione Shift ou C para desviar rapidamente de golpes e projéteis.',
      };
    } else if (
      this.getPogoTargetHazard() !== null &&
      !this.usedPogoInRun &&
      !this.shownTips.has('pogo')
    ) {
      candidate = {
        id: 'pogo',
        title: 'Pogo sobre os espinhos',
        detail: 'Segure Baixo + Ferrão (X) no ar para quicar e resetar o Dash.',
      };
    } else if (p.soul >= 66 && !this.usedCastInRun && !this.shownTips.has('cast')) {
      candidate = {
        id: 'cast',
        title: 'Dispare Alma Vingativa',
        detail: 'Pressione Q ou V para lançar energia à distância contra os inimigos.',
      };
    } else if (
      this.wave === 1 &&
      this.elapsedSeconds >= 1.4 &&
      !this.usedDoubleJumpInRun &&
      !this.shownTips.has('double_jump')
    ) {
      candidate = {
        id: 'double_jump',
        title: 'Explore com Pulo Duplo',
        detail: 'Pressione Espaço ou Z novamente no ar para alcançar plataformas altas.',
      };
    }

    if (candidate) {
      this.activeTip = candidate;
      this.activeTipTimer = 5.5;
      this.shownTips.add(candidate.id);
      this.emitHud(true);
    }
  }

  private emitHud(force: boolean) {
    if (!force && this.phase === 'TITLE_MENU') return;
    const bosses = this.enemies.filter((e) => isBossKind(e.kind));
    const storyMode = this.isStoryMode();
    const chapter = storyMode ? this.getCurrentStoryChapter() : null;
    const stage = storyMode ? this.getCurrentStoryStage() : null;
    const nextChapter =
      storyMode && this.storyChapterIndex + 1 < STORY_CHAPTERS.length
        ? STORY_CHAPTERS[this.storyChapterIndex + 1]
        : null;
    const puzzleSolved = storyMode
      ? this.storyPuzzlesCompleted
        ? this.storyPuzzles.length
        : this.storyPuzzles.filter((pz) => pz.activated).length
      : 0;
    const puzzleTotal = storyMode ? this.storyPuzzles.length : 0;

    const bossHp = bosses.reduce((sum, b) => sum + Math.max(0, b.hp), 0);
    const bossMaxHp = bosses.reduce((sum, b) => sum + b.maxHp, 0);
    const bossAllStaggered =
      bosses.length > 0 && bosses.every((b) => b.bossState === 'staggered');

    this.onHudUpdate({
      mode: this.runConfig.mode,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      soul: Math.floor(this.player.soul),
      maxSoul: this.player.maxSoul,
      wave: this.wave,
      totalWaves:
        this.runConfig.mode === 'endless'
          ? null
          : storyMode && chapter
            ? chapter.stages.length
            : this.runConfig.mode === 'boss_rush'
              ? 1
              : this.totalWaves,
      wavesSurvived: this.wavesSurvived,
      waveTitle: this.getWaveTitle(this.wave),
      speedMultiplier: this.getSpeedMultiplier(),
      score: this.score,
      kills: this.kills,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      comboCount: this.comboCount,
      comboMultiplier: this.getComboMultiplier(),
      comboTimeRemaining:
        this.comboCount > 0 ? clamp(this.comboTimer / this.comboDuration, 0, 1) : 0,
      comboBrokenSeq: this.comboBrokenSeq,
      comboBrokenMultiplier: this.comboBrokenMultiplier,
      boss:
        bosses.length > 0
          ? {
              name: chapter ? chapter.bossName : 'Guardião da Encruzilhada',
              hp: bossHp,
              maxHp: bossMaxHp,
              staggered: bossAllStaggered,
            }
          : null,
      bannerText: this.bannerText,
      bannerId: this.bannerSeq,
      contextualTip: this.activeTip,
      storyInfo:
        chapter && stage
          ? {
              chapterNumber: chapter.chapterNumber,
              totalChapters: STORY_CHAPTERS.length,
              chapterTitle: chapter.title,
              theme: chapter.theme,
              stageNumber: stage.stageNumber,
              totalStages: chapter.stages.length,
              title: stage.title,
              objectiveHint: stage.isBossStage
                ? !this.storyBossDefeated
                  ? stage.objectiveHint
                  : !this.storyHasPortalKey
                    ? 'Pegue a Chave caída na arena para destrancar o portal no topo!'
                    : this.storyCampfirePos
                      ? 'Portal destrancado! Suba ao portal acima (ou use a fogueira [↑]).'
                      : 'Portal destrancado! Suba até o portal no topo da câmara.'
                : stage.objectiveHint,
              puzzleSolved,
              puzzleTotal,
              puzzleComplete: this.storyPuzzlesCompleted,
              enemiesRemaining: this.enemies.length,
              portalOpen: stage.isBossStage
                ? this.storyHasPortalKey
                : !stage.isBossStage && this.storyPuzzlesCompleted && this.enemies.length === 0,
              nearCampfire: this.storyNearCampfire,
              campfireAvailable: Boolean(this.storyCampfirePos),
              hasPortalKey: this.storyHasPortalKey,
              isBossStage: Boolean(stage.isBossStage),
              checkpointActive: Boolean(this.activeStoryCheckpoint),
            }
          : null,
      campfireInfo:
        this.phase === 'CAMPFIRE' && chapter && nextChapter
          ? {
              clearedChapter: chapter.chapterNumber,
              clearedChapterTitle: chapter.title,
              nextChapter: nextChapter.chapterNumber,
              nextChapterTitle: nextChapter.title,
              nextTheme: nextChapter.theme,
            }
          : null,
    });
  }

  private updateMotes(dt: number) {
    for (const m of this.motes) {
      m.phase += dt * m.swaySpeed;

      if (m.kind === 'lantern_fly') {
        const ax = m.anchorX ?? GAME_WIDTH / 2;
        const ay = m.anchorY ?? 120;
        m.x = ax + Math.cos(m.phase) * m.swayAmp;
        m.y = ay + Math.sin(m.phase * 1.45) * (m.swayAmp * 0.55);
        continue;
      }

      if (m.kind === 'falling_leaf') {
        m.x += (m.vx + Math.sin(m.phase) * m.swayAmp) * dt;
        m.y += (m.vy + Math.cos(m.phase * 1.6) * 2.5) * dt;
        if (m.y > GAME_HEIGHT - 34) {
          m.y = 18;
          m.x = 22 + Math.random() * (GAME_WIDTH - 44);
        }
        if (m.x < 18) m.x = GAME_WIDTH - 20;
        if (m.x > GAME_WIDTH - 18) m.x = 20;
        continue;
      }

      if (m.kind === 'depth_ash') {
        m.x += (m.vx + Math.sin(m.phase) * m.swayAmp) * dt;
        m.y += m.vy * dt;
        if (m.y > GAME_HEIGHT - 32) {
          m.y = 18;
          m.x = 18 + Math.random() * (GAME_WIDTH - 36);
        }
        if (m.x < 18) m.x = GAME_WIDTH - 20;
        if (m.x > GAME_WIDTH - 18) m.x = 20;
        continue;
      }

      // light_wisp
      m.x += (m.vx + Math.sin(m.phase) * m.swayAmp) * dt;
      m.y += m.vy * dt;
      if (m.y < 18) {
        m.y = GAME_HEIGHT - 36;
        m.x = 20 + Math.random() * (GAME_WIDTH - 40);
      }
      if (m.x < 18) m.x = GAME_WIDTH - 20;
      if (m.x > GAME_WIDTH - 18) m.x = 20;
    }
  }

  private updateWeatherParticles(dt: number, theme: ChapterThemeId) {
    if (this.weatherTheme !== theme || this.weatherParticles.length === 0) {
      this.initWeatherParticles(theme);
    }

    const minX = -PARALLAX_BLEED_X - 8;
    const maxX = GAME_WIDTH + PARALLAX_BLEED_X + 8;
    const spanX = maxX - minX;
    const minY = 12;
    const maxY = GAME_HEIGHT - 22;

    const gustWave =
      Math.sin(this.globalTime * 0.42) * 0.6 +
      Math.sin(this.globalTime * 1.13 + 1.4) * 0.4;

    const windX =
      theme === 'surface'
        ? -8 + gustWave * 14
        : theme === 'sanctuary'
          ? -3.5 + gustWave * 6.5
          : theme === 'fungal'
            ? gustWave * 4.2
            : -2 + gustWave * 3.8;

    for (const p of this.weatherParticles) {
      p.phase += dt * p.swaySpeed;
      const depthFactor = p.band === 'far' ? 0.62 : 1;
      const swayX = Math.sin(p.phase) * p.swayAmp;
      const swayY = p.kind === 'spore' ? Math.cos(p.phase * 1.2) * 2.1 : 0;

      p.x += (p.vx + windX * depthFactor + swayX) * dt;
      p.y += (p.vy + swayY) * dt;

      if (p.x < minX) p.x += spanX;
      else if (p.x > maxX) p.x -= spanX;

      if (p.vy >= 0 && p.y > maxY) {
        p.y = minY;
        p.x = minX + Math.random() * spanX;
      } else if (p.vy < 0 && p.y < minY) {
        p.y = maxY;
        p.x = minX + Math.random() * spanX;
      }
    }
  }

  private renderWeatherParticles(
    ctx: CanvasRenderingContext2D,
    band: 'far' | 'mid',
    parallaxFactor = 0,
    blurVx = 0,
    blurVy = 0
  ) {
    ctx.save();
    const parallaxSpeed = Math.hypot(blurVx, blurVy) * parallaxFactor;
    const parallaxBlurIntensity = clamp((parallaxSpeed - 2.4) / 14, 0, 1);

    for (const p of this.weatherParticles) {
      if (p.band !== band) continue;
      const shimmer = 0.78 + 0.22 * Math.sin(p.phase * 1.65);
      const alpha = clamp(p.alpha * shimmer, 0.08, 0.92);
      const px = Math.round(p.x * 2) * 0.5;
      const py = Math.round(p.y * 2) * 0.5;

      const relVx = p.vx - blurVx * parallaxFactor;
      const relVy = p.vy - blurVy * parallaxFactor;
      const relSpeed = Math.hypot(relVx, relVy);
      const streakLen =
        parallaxBlurIntensity > 0.04
          ? clamp((relSpeed - 8) * 0.16 * (0.45 + 0.55 * parallaxBlurIntensity), 0, 4.6)
          : 0;

      if (streakLen > 0.65 && relSpeed > 0.001) {
        const ux = relVx / relSpeed;
        const uy = relVy / relSpeed;
        const tailX = p.x - ux * streakLen;
        const tailY = p.y - uy * streakLen;
        const headX = p.x + ux * (streakLen * 0.35);
        const headY = p.y + uy * (streakLen * 0.35);

        ctx.imageSmoothingEnabled = true;
        ctx.lineCap = 'round';

        if (p.glowColor) {
          ctx.globalAlpha = alpha * 0.24;
          ctx.strokeStyle = p.glowColor;
          ctx.lineWidth = p.size + 1.1;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(headX, headY);
          ctx.stroke();
        }

        ctx.globalAlpha = alpha * 0.42;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.65, p.size * 0.9);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(headX, headY);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.82;
        ctx.lineWidth = Math.max(0.5, p.size * 0.55);
        ctx.beginPath();
        ctx.moveTo(p.x - ux * (streakLen * 0.35), p.y - uy * (streakLen * 0.35));
        ctx.lineTo(headX, headY);
        ctx.stroke();
        continue;
      }

      ctx.imageSmoothingEnabled = false;

      if (p.glowColor) {
        const glowPad = p.size >= 1.5 ? 1 : 0.5;
        ctx.globalAlpha = alpha * 0.3;
        ctx.fillStyle = p.glowColor;
        ctx.fillRect(px - glowPad, py - glowPad, p.size + glowPad * 2, p.size + glowPad * 2);
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;

      if (p.kind === 'snow') {
        if (p.size >= 1.5 && band === 'mid') {
          ctx.fillRect(px, py, 1, 1);
          ctx.globalAlpha = alpha * 0.58;
          ctx.fillRect(px - 0.5, py, 0.5, 0.5);
          ctx.fillRect(px + 1, py + 0.5, 0.5, 0.5);
          ctx.fillRect(px + 0.5, py - 0.5, 0.5, 0.5);
          ctx.fillRect(px, py + 1, 0.5, 0.5);
        } else {
          ctx.fillRect(px, py, p.size, p.size);
        }
      } else if (p.kind === 'petal') {
        const tilt = Math.sin(p.phase) >= 0 ? 0.5 : -0.5;
        ctx.fillRect(px, py, 1, 0.5);
        ctx.fillRect(px + tilt, py + 0.5, 1, 0.5);
      } else {
        ctx.fillRect(px, py, p.size, p.size);
      }
    }

    ctx.restore();
  }

  private updateAtmosphericDust(dt: number, theme: ChapterThemeId) {
    if (this.atmosphericDustTheme !== theme || this.atmosphericDust.length === 0) {
      this.initAtmosphericDust(theme);
    }

    const minX = -PARALLAX_BLEED_X - 10;
    const maxX = GAME_WIDTH + PARALLAX_BLEED_X + 10;
    const spanX = maxX - minX;
    const minY = 14;
    const maxY = GAME_HEIGHT - 22;
    const spanY = maxY - minY;

    const driftWave = Math.sin(this.globalTime * 0.28) * 1.2;

    for (const d of this.atmosphericDust) {
      d.phase += dt * d.swaySpeed;
      const depthScale = d.depth === 'deep' ? 0.65 : 1;
      const swayX = Math.sin(d.phase) * d.swayAmp;
      const bobY = Math.cos(d.phase * (d.bobSpeed / Math.max(0.2, d.swaySpeed))) * d.bobAmp;

      d.x += (d.vx + driftWave * depthScale + swayX) * dt;
      d.y += (d.vy + bobY) * dt;

      if (d.x < minX) d.x += spanX;
      else if (d.x > maxX) d.x -= spanX;

      if (d.y < minY) d.y += spanY;
      else if (d.y > maxY) d.y -= spanY;
    }
  }

  private renderAtmosphericDust(
    ctx: CanvasRenderingContext2D,
    depth: 'deep' | 'recess',
    parallaxFactor: number,
    blurVx: number,
    blurVy: number,
    shaftCenters: number[]
  ) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;

    const parallaxSpeed = Math.hypot(blurVx, blurVy) * parallaxFactor;
    const blurInt = clamp((parallaxSpeed - 2.6) / 14, 0, 1);

    for (const d of this.atmosphericDust) {
      if (d.depth !== depth) continue;

      const shimmer = 0.72 + 0.28 * Math.sin(this.globalTime * 1.35 + d.phase * 1.9);
      let beamBoost = 0;
      for (let i = 0; i < shaftCenters.length; i++) {
        const dist = Math.abs(d.x - shaftCenters[i]);
        if (dist < 46) {
          beamBoost = Math.max(beamBoost, (1 - dist / 46) * (depth === 'recess' ? 0.36 : 0.2));
        }
      }

      const alpha = clamp((d.alpha + beamBoost) * shimmer, 0.08, 0.78);
      const streakDx = blurInt > 0.05 ? clamp(-blurVx * parallaxFactor * 0.11, -2.6, 2.6) * blurInt : 0;
      const streakDy = blurInt > 0.05 ? clamp(-blurVy * parallaxFactor * 0.11, -1.6, 1.6) * blurInt : 0;

      if (blurInt > 0.08 && Math.hypot(streakDx, streakDy) > 0.45) {
        ctx.globalAlpha = alpha * 0.6;
        ctx.strokeStyle = d.color;
        ctx.lineWidth = Math.max(0.55, d.radius * 1.25);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(d.x - streakDx, d.y - streakDy);
        ctx.lineTo(d.x + streakDx * 0.35, d.y + streakDy * 0.35);
        ctx.stroke();
        continue;
      }

      // Soft outer halo when catching cathedral light shafts or drifting across dark arches
      if (beamBoost > 0.06 || d.radius >= 0.85) {
        ctx.globalAlpha = alpha * (0.45 + beamBoost * 0.65);
        ctx.fillStyle = d.haloColor;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius * (2.2 + beamBoost * 1.3), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderParallaxCanvasWithMotionBlur(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    parallaxFactor: number,
    blurVx: number,
    blurVy: number,
    isOpaque: boolean
  ) {
    const x = -PARALLAX_BLEED_X;
    const y = -PARALLAX_BLEED_Y;
    const w = GAME_WIDTH + PARALLAX_BLEED_X * 2;
    const h = GAME_HEIGHT + PARALLAX_BLEED_Y * 2;

    const layerSpeed = Math.hypot(blurVx, blurVy) * parallaxFactor;
    const threshold = 2.6;

    if (layerSpeed <= threshold) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, x, y, w, h);
      return;
    }

    const intensity = clamp((layerSpeed - threshold) / 14.5, 0, 1);
    const maxStreak = isOpaque ? 1.8 : 3.6;
    const scale = clamp(layerSpeed * 0.16, 0, maxStreak) / Math.max(layerSpeed, 0.001);
    const dx = -blurVx * parallaxFactor * scale;
    const dy = -blurVy * parallaxFactor * scale;

    ctx.save();
    if (isOpaque) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, x, y, w, h);
      ctx.imageSmoothingEnabled = true;
      const taps = [
        { t: -0.65, alpha: 0.14 * intensity },
        { t: 0.45, alpha: 0.16 * intensity },
        { t: 0.9, alpha: 0.11 * intensity },
      ];
      for (const tap of taps) {
        ctx.globalAlpha = tap.alpha;
        ctx.drawImage(canvas, x + dx * tap.t, y + dy * tap.t, w, h);
      }
    } else {
      ctx.imageSmoothingEnabled = true;
      const backTaps = [
        { t: -0.95, alpha: 0.15 * intensity },
        { t: -0.5, alpha: 0.24 * intensity },
      ];
      for (const tap of backTaps) {
        ctx.globalAlpha = tap.alpha;
        ctx.drawImage(canvas, x + dx * tap.t, y + dy * tap.t, w, h);
      }

      ctx.globalAlpha = 1 - 0.28 * intensity;
      ctx.imageSmoothingEnabled = intensity > 0.35;
      ctx.drawImage(canvas, x, y, w, h);

      const frontTaps = [
        { t: 0.35, alpha: 0.2 * intensity },
        { t: 0.78, alpha: 0.13 * intensity },
      ];
      ctx.imageSmoothingEnabled = true;
      for (const tap of frontTaps) {
        ctx.globalAlpha = tap.alpha;
        ctx.drawImage(canvas, x + dx * tap.t, y + dy * tap.t, w, h);
      }
    }
    ctx.restore();
  }

  private updatePlayer(dt: number, input: InputState) {
    const p = this.player;
    p.animTime += dt;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.doubleJumpTimer > 0) p.doubleJumpTimer = Math.max(0, p.doubleJumpTimer - dt);
    if (p.slashCooldown > 0) p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    if (p.slashTimer > 0) p.slashTimer = Math.max(0, p.slashTimer - dt);
    if (p.focusCooldown > 0) p.focusCooldown = Math.max(0, p.focusCooldown - dt);
    if (p.castTimer > 0) p.castTimer = Math.max(0, p.castTimer - dt);
    if (p.castCooldown > 0) p.castCooldown = Math.max(0, p.castCooldown - dt);
    if (p.landSquashTimer > 0) p.landSquashTimer = Math.max(0, p.landSquashTimer - dt);
    if (p.jumpSquashTimer > 0) p.jumpSquashTimer = Math.max(0, p.jumpSquashTimer - dt);

    // Update dash afterimages (smooth Metroidvania decay curve)
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].alpha -= dt * 3.05;
      if (p.afterimages[i].alpha <= 0) {
        p.afterimages.splice(i, 1);
      }
    }

    // Jump buffer & coyote time
    if (input.jumpPressed) {
      p.jumpBufferTimer = 0.11;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.onGround) {
      p.coyoteTimer = 0.09;
      p.canAirDash = true;
      p.canDoubleJump = true;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Facing direction (not locked during dash)
    const prevFacing = p.facing;
    const moveAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (p.dashTimer <= 0 && moveAxis !== 0) {
      p.facing = moveAxis > 0 ? 1 : -1;
      if (p.onGround && prevFacing !== p.facing && Math.abs(p.vx) > 38) {
        this.spawnGroundDust(p.x + p.w / 2, p.y + p.h, p.facing, 'turn');
      }
    }

    // Focus Heal (hold Focus when grounded & >=33 soul & hp < maxHp)
    const wantsFocus =
      input.focusHeld &&
      p.onGround &&
      p.dashTimer <= 0 &&
      p.slashTimer <= 0 &&
      p.soul >= 33 &&
      p.hp < p.maxHp &&
      p.focusCooldown <= 0;

    if (wantsFocus && moveAxis === 0 && !input.jumpHeld) {
      p.focusTimer += dt;
      p.vx *= 0.7;
      const focusProgress = clamp(p.focusTimer / 0.62, 0, 1);
      const pcx = p.x + p.w / 2;
      const pcy = p.y + p.h / 2;

      // Inward swirling Soul wisps pulled toward the Knight's shell
      if (Math.random() < 0.5 + focusProgress * 0.35) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 20 - focusProgress * 7;
        const tangentX = -Math.sin(ang) * 18;
        const tangentY = Math.cos(ang) * 18;
        this.particles.push({
          x: pcx + Math.cos(ang) * dist,
          y: pcy + Math.sin(ang) * dist,
          vx: -Math.cos(ang) * (46 + focusProgress * 22) + tangentX,
          vy: -Math.sin(ang) * (46 + focusProgress * 22) + tangentY,
          size: Math.random() > 0.45 ? 2 : 1,
          color: focusProgress > 0.65 ? '#ffffff' : '#bae6fd',
          alpha: 0.95,
          life: 0.32,
          maxLife: 0.32,
          gravity: 0,
        });
      }

      // Delicate ascending Soul sparks rising from the Knight's horns/cloak
      if (Math.random() < 0.32) {
        this.particles.push({
          x: pcx + (Math.random() - 0.5) * 10,
          y: p.y + p.h - 2,
          vx: (Math.random() - 0.5) * 12,
          vy: -32 - Math.random() * 24,
          size: 1,
          color: '#7dd3fc',
          alpha: 0.85,
          life: 0.36,
          maxLife: 0.36,
          gravity: -15,
        });
      }

      if (p.focusTimer >= 0.62) {
        p.focusTimer = 0;
        p.focusCooldown = 0.35;
        p.soul = Math.max(0, p.soul - 33);
        p.hp = Math.min(p.maxHp, p.hp + 1);
        this.focusBurstTimer = this.focusBurstDuration;
        this.usedHealInRun = true;
        this.completeTipEarly('heal');
        sound.playHeal();
        haptics.playHeal();
        this.triggerShake(0.1, 1.3);
        this.spawnParticles(pcx, pcy, 14, '#ffffff', 110, -25);
        this.spawnParticles(pcx, pcy, 12, '#7dd3fc', 85, -15);
        this.emitHud(true);
      }
    } else {
      p.focusTimer = Math.max(0, p.focusTimer - dt * 2.5);
    }

    // Cast Vengeful Spirit
    if (input.castPressed && p.soul >= 33 && p.castCooldown <= 0 && p.dashTimer <= 0) {
      p.soul = Math.max(0, p.soul - 33);
      p.castTimer = 0.2;
      p.castCooldown = 0.35;
      p.focusTimer = 0;
      p.vx = -p.facing * 55;
      this.usedCastInRun = true;
      this.completeTipEarly('cast');
      sound.playCast();
      haptics.playCast();
      const muzzleX = p.x + (p.facing > 0 ? p.w + 2 : -2);
      const muzzleY = p.y + 9;
      this.projectiles.push({
        id: this.nextId++,
        from: 'player',
        kind: 'vengeful_spirit',
        x: p.x + (p.facing > 0 ? p.w : -14),
        y: p.y + 4,
        w: 16,
        h: 10,
        vx: p.facing * 310,
        vy: 0,
        damage: 3,
        life: 1.5,
        hitIds: new Set<number>(),
      });
      this.spawnParticles(muzzleX, muzzleY, 10, '#e0f2fe', 95, 0);
      for (let k = 0; k < 6; k++) {
        this.particles.push({
          x: muzzleX,
          y: muzzleY + (Math.random() - 0.5) * 8,
          vx: p.facing * (70 + Math.random() * 110),
          vy: (Math.random() - 0.5) * 65,
          size: k % 2 === 0 ? 2 : 1,
          color: k % 3 === 0 ? '#ffffff' : '#7dd3fc',
          alpha: 0.95,
          life: 0.24,
          maxLife: 0.24,
          gravity: 0,
        });
      }
      this.triggerShake(0.08, 1.5);
      this.emitHud(true);
    }

    // Mothwing Cloak Dash
    if (input.dashPressed && p.dashCooldown <= 0 && (p.onGround || p.canAirDash)) {
      const wasGroundedDash = p.onGround || p.coyoteTimer > 0;
      p.dashTimer = 0.15;
      p.dashCooldown = this.runConfig.charm === 'dashmaster' ? 0.3 : 0.55;
      p.dashDir = p.facing;
      p.dashTrailTimer = 0.013;
      p.dashWallHitThisDash = false;
      p.focusTimer = 0;
      if (!p.onGround) p.canAirDash = false;
      p.vy = 0;
      this.usedDashInRun = true;
      this.completeTipEarly('dash');
      sound.playPlayerDash();
      haptics.playDash();
      p.afterimages.push({
        x: p.x,
        y: p.y,
        facing: p.facing,
        alpha: 0.96,
        shadowKey: 'knight_dash_shadow_1',
        trailKey: 'knight_dash_trail_1',
        footAdjustY: p.onGround ? 2 : 0,
      });
      const launchX = p.x + p.w / 2;
      const launchY = p.y + p.h / 2;
      this.spawnParticles(launchX, launchY, 6, '#4a5d82', 60, 15);
      if (wasGroundedDash) {
        this.spawnGroundDust(launchX, p.y + p.h, p.dashDir, 'dash_start');
      }
      for (let k = 0; k < 10; k++) {
        this.particles.push({
          x: launchX - p.dashDir * (2 + Math.random() * 5),
          y: p.y + 2 + Math.random() * (p.h - 4),
          vx: -p.dashDir * (130 + Math.random() * 110),
          vy: (Math.random() - 0.5) * 28,
          size: k % 3 === 0 ? 2 : 1,
          color: k % 2 === 0 ? '#e0f2fe' : '#7dd3fc',
          alpha: 0.95,
          life: 0.18 + Math.random() * 0.08,
          maxLife: 0.26,
          gravity: 0,
        });
      }
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDir * 320;
      p.vy = 0;
      p.dashTrailTimer -= dt;
      let spawned = 0;
      while (p.dashTrailTimer <= 0 && spawned < 4) {
        p.dashTrailTimer += 0.013;
        const dashProg = clamp(1 - p.dashTimer / 0.15, 0, 0.999);
        const dashIdx = clamp(Math.floor(dashProg * 4), 0, 3);
        const footAdj = p.onGround ? (dashIdx === 0 ? 2 : dashIdx === 3 ? 1 : 3) : 0;
        p.afterimages.push({
          x: p.x,
          y: p.y,
          facing: p.facing,
          alpha: 0.92,
          shadowKey: `knight_dash_shadow_${dashIdx + 1}`,
          trailKey: `knight_dash_trail_${dashIdx + 1}`,
          footAdjustY: footAdj,
        });
        if (p.afterimages.length > 14) {
          p.afterimages.shift();
        }
        if (p.onGround) {
          this.spawnGroundDust(p.x + p.w / 2, p.y + p.h, p.dashDir, 'dash_trail');
        }
        spawned++;
      }
      if (Math.random() < 0.85) {
        this.particles.push({
          x: p.x + p.w / 2 - p.dashDir * 6,
          y: p.y + 3 + Math.random() * (p.h - 6),
          vx: -p.dashDir * (95 + Math.random() * 85),
          vy: (Math.random() - 0.5) * 14,
          size: 1,
          color: Math.random() < 0.4 ? '#ffffff' : '#bae6fd',
          alpha: 0.85,
          life: 0.14 + Math.random() * 0.08,
          maxLife: 0.22,
          gravity: 0,
        });
      }
    } else {
      // Standard horizontal movement (snappy walk start -> smooth ramp into full sprint run)
      const targetVx = moveAxis * 136;
      const acceleratingInMoveDir = moveAxis !== 0 && p.vx * moveAxis >= 0;
      let accel = p.onGround ? 1400 : 950;
      if (acceleratingInMoveDir && Math.abs(p.vx) >= 92) {
        accel = p.onGround ? 210 : 320;
      }
      if (p.vx < targetVx) {
        p.vx = Math.min(targetVx, p.vx + accel * dt);
      } else if (p.vx > targetVx) {
        p.vx = Math.max(targetVx, p.vx - accel * dt);
      }

      // Jump execution (ground/coyote jump OR Monarch Wings double jump)
      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.vy = -275;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.jumpSquashTimer = 0.14;
        p.landSquashTimer = 0;
        p.focusTimer = 0;
        sound.playJump();
        this.spawnParticles(p.x + p.w / 2, p.y + p.h, 5, '#8fa8cc', 40, 80);
      } else if (p.jumpBufferTimer > 0 && p.canDoubleJump) {
        p.vy = -255;
        p.canDoubleJump = false;
        p.doubleJumpTimer = 0.28;
        p.jumpBufferTimer = 0;
        p.jumpSquashTimer = 0.14;
        p.landSquashTimer = 0;
        p.focusTimer = 0;
        this.usedDoubleJumpInRun = true;
        this.completeTipEarly('double_jump');
        sound.playDoubleJump();
        const cx = p.x + p.w / 2;
        const footY = p.y + p.h - 2;
        this.spawnParticles(cx, footY, 8, '#e0f2fe', 70, 35);
        for (let k = 0; k < 8; k++) {
          const side = k % 2 === 0 ? -1 : 1;
          this.particles.push({
            x: cx + side * (3 + Math.random() * 6),
            y: footY - Math.random() * 8,
            vx: side * (26 + Math.random() * 44),
            vy: 20 + Math.random() * 45,
            size: k % 3 === 0 ? 2 : 1,
            color: k % 2 === 0 ? '#ffffff' : '#bae6fd',
            alpha: 0.95,
            life: 0.26 + Math.random() * 0.14,
            maxLife: 0.4,
            gravity: 25,
          });
        }
      }

      // Variable jump height cut
      if (!input.jumpHeld && p.vy < -110) {
        p.vy *= 0.62;
      }

      // Gravity
      p.vy = Math.min(340, p.vy + 760 * dt);
    }

    // Sub-stepped swept collision resolution (prevents tunneling during dashes/falls + ceiling corner forgiveness)
    const activePlatforms = this.getActivePlatforms();
    const activeHazards = this.getActiveHazards();
    const wasOnGround = p.onGround;
    const preLandVy = p.vy;
    const maxStepDisp = Math.max(Math.abs(p.vx * dt), Math.abs(p.vy * dt));
    const subSteps = clamp(Math.ceil(maxStepDisp / 3.5), 1, 5);
    const stepDt = dt / subSteps;

    p.onGround = false;
    let dashImpact: { x: number; y: number; normalX: 1 | -1 } | null = null;
    for (let step = 0; step < subSteps; step++) {
      // Move & Collide X
      const preStepVx = p.vx;
      p.x += p.vx * stepDt;
      for (const plat of activePlatforms) {
        if (plat.kind !== 'solid') continue;
        if (rectsOverlap(p, plat)) {
          if (preStepVx > 0) {
            p.x = plat.x - p.w;
            if (p.dashTimer > 0 && !dashImpact) {
              const overlapTop = Math.max(p.y, plat.y);
              const overlapBottom = Math.min(p.y + p.h, plat.y + plat.h);
              dashImpact = {
                x: plat.x,
                y: (overlapTop + overlapBottom) * 0.5,
                normalX: -1,
              };
            }
          } else if (preStepVx < 0) {
            p.x = plat.x + plat.w;
            if (p.dashTimer > 0 && !dashImpact) {
              const overlapTop = Math.max(p.y, plat.y);
              const overlapBottom = Math.min(p.y + p.h, plat.y + plat.h);
              dashImpact = {
                x: plat.x + plat.w,
                y: (overlapTop + overlapBottom) * 0.5,
                normalX: 1,
              };
            }
          }
          p.vx = 0;
        }
      }
      // Hard arena walls safety clamp
      if (p.x < 16) {
        p.x = 16;
        if (preStepVx < 0) {
          if (p.dashTimer > 0 && !dashImpact) {
            dashImpact = {
              x: 16,
              y: p.y + p.h * 0.5,
              normalX: 1,
            };
          }
          p.vx = 0;
        }
      } else if (p.x + p.w > GAME_WIDTH - 16) {
        p.x = GAME_WIDTH - 16 - p.w;
        if (preStepVx > 0) {
          if (p.dashTimer > 0 && !dashImpact) {
            dashImpact = {
              x: GAME_WIDTH - 16,
              y: p.y + p.h * 0.5,
              normalX: -1,
            };
          }
          p.vx = 0;
        }
      }

      // Move & Collide Y
      const prevBottom = p.y + p.h;
      p.y += p.vy * stepDt;

      for (const plat of activePlatforms) {
        if (plat.kind === 'solid') {
          if (rectsOverlap(p, plat)) {
            if (p.vy > 0) {
              p.y = plat.y - p.h;
              p.vy = 0;
              p.onGround = true;
            } else if (p.vy < 0) {
              // Ceiling corner forgiveness: nudge horizontally up to 3.5px around block corners
              const overlapFromLeftEdge = p.x + p.w - plat.x;
              const overlapFromRightEdge = plat.x + plat.w - p.x;
              let cornerNudged = false;
              if (overlapFromLeftEdge > 0 && overlapFromLeftEdge <= 3.5) {
                const candidate: Rect = { ...p, x: plat.x - p.w - 0.1 };
                if (
                  candidate.x >= 16 &&
                  !activePlatforms.some((other) => other.kind === 'solid' && rectsOverlap(candidate, other))
                ) {
                  p.x = candidate.x;
                  cornerNudged = true;
                }
              } else if (overlapFromRightEdge > 0 && overlapFromRightEdge <= 3.5) {
                const candidate: Rect = { ...p, x: plat.x + plat.w + 0.1 };
                if (
                  candidate.x + candidate.w <= GAME_WIDTH - 16 &&
                  !activePlatforms.some((other) => other.kind === 'solid' && rectsOverlap(candidate, other))
                ) {
                  p.x = candidate.x;
                  cornerNudged = true;
                }
              }
              if (!cornerNudged) {
                p.y = plat.y + plat.h;
                p.vy = 0;
              }
            }
          }
        } else if (plat.kind === 'oneway') {
          if (
            p.vy >= 0 &&
            prevBottom <= plat.y + 4.5 &&
            p.y + p.h >= plat.y &&
            p.x + p.w > plat.x + 0.5 &&
            p.x < plat.x + plat.w - 0.5
          ) {
            p.y = plat.y - p.h;
            p.vy = 0;
            p.onGround = true;
          }
        }
      }
    }

    if (dashImpact && p.dashTimer > 0) {
      if (!p.dashWallHitThisDash) {
        p.dashWallHitThisDash = true;
        this.spawnDashCollisionSparks(dashImpact.x, dashImpact.y, dashImpact.normalX, 'impact');
        this.triggerShake(0.085, 1.85);
        sound.playWallHit();
      } else if (Math.random() < 0.72) {
        this.spawnDashCollisionSparks(dashImpact.x, dashImpact.y, dashImpact.normalX, 'scrape');
      }
    }

    // Smooth locomotion animation state updates (landing squash, gait cycle, torso lean)
    if (!wasOnGround && p.onGround && preLandVy > 65) {
      p.landSquashTimer = 0.14;
      this.spawnGroundDust(p.x + p.w / 2, p.y + p.h, p.facing, 'land', preLandVy > 210 ? 2 : 1);
    }

    if (p.onGround && Math.abs(p.vx) > 16 && p.dashTimer <= 0) {
      const prevStepPhase = Math.floor(p.walkCycle / Math.PI);
      p.walkCycle += Math.abs(p.vx) * dt * 0.145;
      const nextStepPhase = Math.floor(p.walkCycle / Math.PI);
      if (nextStepPhase !== prevStepPhase) {
        const travelDir = Math.abs(p.vx) > 8 ? Math.sign(p.vx) : p.facing;
        this.spawnGroundDust(p.x + p.w / 2, p.y + p.h, travelDir, 'step');
      }
    } else if (!p.onGround) {
      p.walkCycle = 0;
    }

    const desiredTilt =
      p.dashTimer > 0
        ? 0.2
        : p.slashTimer > 0
          ? p.slashDir === 'up'
            ? -0.09
            : p.slashDir === 'down'
              ? 0.08
              : 0.14
          : p.castTimer > 0
            ? -0.14
            : p.onGround
              ? clamp(Math.abs(p.vx) / 135, 0, 1) * 0.09
              : clamp(p.vy / 340, -1, 1) * 0.06;
    p.tiltAngle += (desiredTilt - p.tiltAngle) * Math.min(1, dt * 18);

    // Nail Attack
    if (input.attackPressed && p.slashCooldown <= 0 && p.dashTimer <= 0) {
      let dir: SlashDirection = p.facing > 0 ? 'right' : 'left';
      if (input.up) dir = 'up';
      else if (input.down && !p.onGround) dir = 'down';

      p.slashDir = dir;
      p.slashTimer = 0.14;
      p.slashCooldown = 0.24;
      p.slashHitIds = new Set<number>();
      p.focusTimer = 0;
      sound.playSlash();
      haptics.playAttack();

      if (dir === 'down') {
        const swingX = p.x + p.w / 2;
        const swingY = p.y + p.h + 4;
        for (let i = 0; i < 6; i++) {
          const life = 0.14 + Math.random() * 0.1;
          this.particles.push({
            x: swingX + (Math.random() - 0.5) * 14,
            y: swingY + Math.random() * 4,
            vx: (Math.random() - 0.5) * 65,
            vy: 20 + Math.random() * 45,
            size: 1,
            color: i % 2 === 0 ? '#e0f2fe' : '#94a3b8',
            alpha: 0.8,
            life,
            maxLife: life,
            gravity: 40,
          });
        }
      }
    }

    if (p.slashTimer > 0) {
      this.checkSlashHits();
    }

    // Fair inner hurtbox for spike hazard collision (avoids unfair ledge-edge & horn-tip hits)
    const hurtbox = this.getPlayerHurtbox();
    for (const h of activeHazards) {
      const spikeHitbox: Rect = { x: h.x + 3, y: h.y + 3, w: Math.max(4, h.w - 6), h: Math.max(4, h.h - 4) };
      if (rectsOverlap(hurtbox, spikeHitbox)) {
        this.damagePlayer(1, p.x + p.w / 2 < h.x + h.w / 2 ? -1 : 1, true);
        break;
      }
    }
  }

  private getPlayerHurtbox(): Rect {
    const p = this.player;
    return {
      x: p.x + 2,
      y: p.y + 3,
      w: Math.max(4, p.w - 4),
      h: Math.max(6, p.h - 4),
    };
  }

  private getEnemyContactBox(e: Enemy): Rect {
    const insetX = isBossKind(e.kind) ? 4 : 2;
    const insetY = isBossKind(e.kind) ? 4 : 2;
    return {
      x: e.x + insetX,
      y: e.y + insetY,
      w: Math.max(4, e.w - insetX * 2),
      h: Math.max(6, e.h - insetY * 1.5),
    };
  }

  private getDownSlashRect(): Rect {
    const p = this.player;
    const reach = this.runConfig.charm === 'longnail' ? 8 : 0;
    return { x: p.x - 8, y: p.y + p.h - 2, w: 28, h: 24 + reach };
  }

  private getSlashRect(): Rect {
    const p = this.player;
    const reach = this.runConfig.charm === 'longnail' ? 8 : 0;
    switch (p.slashDir) {
      case 'right':
        return { x: p.x + p.w - 2, y: p.y - 4, w: 26 + reach, h: 26 };
      case 'left':
        return { x: p.x - 24 - reach, y: p.y - 4, w: 26 + reach, h: 26 };
      case 'up':
        return { x: p.x - 8, y: p.y - 24 - reach, w: 28, h: 24 + reach };
      case 'down':
        return this.getDownSlashRect();
    }
  }

  public getPogoTargetHazard(): Rect | null {
    const p = this.player;
    if (this.phase !== 'PLAYING' || p.onGround || p.dashTimer > 0 || p.vy < -140) {
      return null;
    }
    const downBox = this.getDownSlashRect();
    for (const h of this.getActiveHazards()) {
      if (p.y + p.h > h.y + 4) continue;
      const spikeTop: Rect = { x: h.x - 1, y: h.y - 6, w: h.w + 2, h: 16 };
      if (rectsOverlap(downBox, spikeTop)) {
        return h;
      }
    }
    return null;
  }

  public shouldShowPogoAirHint(): boolean {
    if (this.phase !== 'PLAYING' || this.introTimer > 0) return false;
    if (this.player.onGround) return false;
    if (this.kills < 10 || this.usedPogoInRun) return false;
    return this.pogoEncourageAirRemaining > 0;
  }

  private isFloorPuzzleKind(kind: StoryPuzzleState['kind']): boolean {
    return (
      kind === 'pressure_plate' ||
      kind === 'timed_plate' ||
      kind === 'mycelium_pad' ||
      kind === 'sun_altar'
    );
  }

  private updateStoryPuzzles(dt: number) {
    const p = this.player;
    let changed = false;

    for (const pz of this.storyPuzzles) {
      if (pz.flashTimer > 0) {
        pz.flashTimer = Math.max(0, pz.flashTimer - dt);
      }

      if (pz.kind === 'pressure_plate' && !pz.activated) {
        const triggerBox: Rect = { x: pz.x - 2, y: pz.y - 6, w: pz.w + 4, h: pz.h + 8 };
        if (rectsOverlap(p, triggerBox)) {
          pz.activated = true;
          pz.flashTimer = 0.35;
          sound.playWaveStart();
          this.spawnParticles(pz.x + pz.w / 2, pz.y, 12, '#7dd3fc', 75, -20);
          changed = true;
        }
      } else if (pz.kind === 'timed_plate') {
        const triggerBox: Rect = { x: pz.x - 2, y: pz.y - 6, w: pz.w + 4, h: pz.h + 8 };
        if (rectsOverlap(p, triggerBox)) {
          if (!pz.activated) {
            pz.activated = true;
            pz.flashTimer = 0.3;
            sound.playWaveStart();
            this.spawnParticles(pz.x + pz.w / 2, pz.y, 10, '#7dd3fc', 70, -20);
            changed = true;
          }
          pz.timer = pz.duration ?? 10;
        } else if (pz.activated && !this.storyPuzzlesCompleted) {
          pz.timer = Math.max(0, pz.timer - dt);
          if (pz.timer <= 0) {
            pz.activated = false;
            pz.flashTimer = 0.25;
            sound.playWallHit();
            this.spawnParticles(pz.x + pz.w / 2, pz.y, 8, '#f59e0b', 55, -15);
            changed = true;
          }
        }
      } else if (pz.kind === 'mycelium_pad') {
        if (pz.timer > 0) pz.timer = Math.max(0, pz.timer - dt);
        const triggerBox: Rect = { x: pz.x - 2, y: pz.y - 6, w: pz.w + 4, h: pz.h + 8 };
        if (pz.timer <= 0 && p.vy >= -40 && rectsOverlap(p, triggerBox)) {
          p.vy = -290;
          p.onGround = false;
          p.canAirDash = true;
          p.canDoubleJump = true;
          pz.timer = 0.25;
          pz.flashTimer = 0.34;
          sound.playJump();
          this.spawnParticles(pz.x + pz.w / 2, pz.y, 12, '#d8b4fe', 85, -35);
          this.spawnParticles(pz.x + pz.w / 2, pz.y, 6, '#fb923c', 65, -20);
          if (!pz.activated) {
            pz.activated = true;
            changed = true;
          }
        }
      } else if (pz.kind === 'spore_chain' && pz.activated && !this.storyPuzzlesCompleted) {
        pz.timer = Math.max(0, pz.timer - dt);
        if (pz.timer <= 0) {
          pz.activated = false;
          pz.flashTimer = 0.32;
          sound.playWallHit();
          this.spawnParticles(pz.x + pz.w / 2, pz.y + pz.h / 2, 10, '#fb923c', 65, -25);
          changed = true;
        }
      } else if (pz.kind === 'sun_altar' && !pz.activated) {
        const triggerBox: Rect = { x: pz.x - 3, y: pz.y - 10, w: pz.w + 6, h: pz.h + 12 };
        const duration = pz.duration ?? 1.1;
        if (rectsOverlap(p, triggerBox)) {
          pz.charge = Math.min(1, pz.charge + dt / duration);
          pz.flashTimer = 0.12;
          if (Math.random() < 0.35) {
            this.spawnParticles(pz.x + pz.w / 2, pz.y - 2, 1, '#fde047', 35, -35);
          }
          if (pz.charge >= 1) {
            pz.charge = 1;
            pz.activated = true;
            pz.flashTimer = 0.45;
            sound.playHeal();
            this.spawnParticles(pz.x + pz.w / 2, pz.y - 2, 16, '#fde047', 95, -35);
            this.spawnParticles(pz.x + pz.w / 2, pz.y - 2, 8, '#ffffff', 70, -25);
            changed = true;
          }
        } else if (pz.charge > 0) {
          pz.charge = Math.max(0, pz.charge - dt * 0.35);
        }
      }
    }

    if (changed) {
      this.checkStoryPuzzleCompletion();
      this.emitHud(true);
    }
  }

  private hitStoryPuzzleNode(idx: number, fromSlash: boolean, projectileVx = 0) {
    const pz = this.storyPuzzles[idx];
    if (!pz || this.isFloorPuzzleKind(pz.kind)) return;

    const cx = pz.x + pz.w / 2;
    const cy = pz.y + pz.h / 2;

    const grantDownPogo = () => {
      if (fromSlash && this.player.slashDir === 'down') {
        this.player.vy = -245;
        this.player.canAirDash = true;
        this.player.canDoubleJump = true;
      }
    };

    if (pz.kind === 'rune_seal' || pz.kind === 'soul_brazier') {
      if (pz.activated) return;
      pz.activated = true;
      pz.flashTimer = 0.4;
      if (pz.kind === 'soul_brazier') {
        sound.playHeal();
        this.spawnParticles(cx, cy, 16, '#7dd3fc', 95, -30);
        this.spawnParticles(cx, cy, 8, '#ffffff', 75, -20);
      } else {
        sound.playHit(true);
        this.spawnParticles(cx, cy, 14, '#7dd3fc', 100, 40);
        this.spawnCombatDustAndDebris(cx, cy, 6, 4, 85, 0, -0.5);
      }
      this.triggerShake(0.08, 1.3);
      grantDownPogo();
      this.checkStoryPuzzleCompletion();
      this.emitHud(true);
      return;
    }

    if (pz.kind === 'order_orb') {
      if (pz.activated) return;
      const expected = this.storyOrderProgress + 1;
      if (pz.orderIndex === expected) {
        pz.activated = true;
        pz.flashTimer = 0.4;
        this.storyOrderProgress += 1;
        sound.playWaveStart();
        this.spawnParticles(cx, cy, 14, '#7dd3fc', 95, -20);
        this.spawnParticles(cx, cy, 8, '#ffffff', 65, 0);
        this.triggerShake(0.07, 1.1);
        grantDownPogo();
        this.checkStoryPuzzleCompletion();
      } else {
        this.storyOrderProgress = 0;
        for (const node of this.storyPuzzles) {
          if (node.kind === 'order_orb') {
            node.activated = false;
            node.flashTimer = 0.45;
            this.spawnParticles(node.x + node.w / 2, node.y + node.h / 2, 8, '#ef4444', 75, 20);
          }
        }
        sound.playWallHit();
        this.triggerShake(0.1, 1.5);
        this.showBanner('Ordem Incorreta · Comece pelo Orbe I', 1.7);
      }
      this.emitHud(true);
      return;
    }

    if (pz.kind === 'spore_pod' || pz.kind === 'spore_chain') {
      if (pz.activated) return;
      pz.activated = true;
      pz.flashTimer = 0.38;
      if (pz.kind === 'spore_chain') {
        pz.timer = pz.duration ?? 9;
      }
      sound.playHit(true);
      this.spawnParticles(cx, cy, 14, '#fb923c', 105, 30);
      this.spawnParticles(cx, cy, 8, '#d8b4fe', 85, -25);
      this.triggerShake(0.08, 1.2);
      grantDownPogo();
      this.checkStoryPuzzleCompletion();
      this.emitHud(true);
      return;
    }

    if (pz.kind === 'infection_heart' || pz.kind === 'master_crest' || pz.kind === 'sun_prism') {
      if (pz.activated) return;
      const needed = pz.requiredHits ?? (pz.kind === 'master_crest' ? 3 : 2);
      pz.hits += 1;
      pz.flashTimer = 0.32;
      const primaryColor =
        pz.kind === 'infection_heart'
          ? '#fb923c'
          : pz.kind === 'master_crest'
            ? '#38bdf8'
            : '#fde047';
      grantDownPogo();
      if (pz.hits >= needed) {
        pz.activated = true;
        pz.flashTimer = 0.45;
        sound.playHeal();
        this.spawnParticles(cx, cy, 16, primaryColor, 110, -25);
        this.spawnParticles(cx, cy, 8, '#ffffff', 85, 0);
        this.triggerShake(0.1, 1.6);
        this.checkStoryPuzzleCompletion();
      } else {
        sound.playHit(false);
        this.spawnParticles(cx, cy, 9, primaryColor, 85, 25);
        this.triggerShake(0.06, 1.0);
      }
      this.emitHud(true);
      return;
    }

    if (pz.kind === 'blade_gong') {
      if (pz.activated) return;
      if (!fromSlash) {
        pz.flashTimer = 0.22;
        sound.playWallHit();
        this.spawnParticles(cx, cy, 6, '#94a3b8', 65, 20);
        this.showBanner('Golpeie o Gongo com o Ferrão!', 1.5);
        return;
      }
      pz.activated = true;
      pz.flashTimer = 0.45;
      sound.playWaveStart();
      this.spawnParticles(cx, cy, 16, '#fbbf24', 105, -20);
      this.spawnParticles(cx, cy, 8, '#e2e8f0', 80, 0);
      this.triggerShake(0.09, 1.4);
      grantDownPogo();
      this.checkStoryPuzzleCompletion();
      this.emitHud(true);
      return;
    }

    if (pz.kind === 'guard_totem') {
      if (pz.activated) return;
      const shieldDir: 1 | -1 = Math.floor(this.globalTime / 2.2) % 2 === 0 ? 1 : -1;
      const attackFromRight = fromSlash
        ? this.player.slashDir === 'left' ||
          (this.player.slashDir === 'up' && this.player.x + this.player.w / 2 > cx)
        : projectileVx < 0;
      const blockedByShield =
        !(fromSlash && this.player.slashDir === 'down') &&
        ((attackFromRight && shieldDir === 1) || (!attackFromRight && shieldDir === -1));

      if (blockedByShield) {
        pz.flashTimer = 0.22;
        sound.playWallHit();
        this.spawnParticles(cx + shieldDir * 6, cy, 8, '#f8fafc', 75, 20);
        if (fromSlash) {
          this.player.vx = shieldDir * 95;
        }
        this.showBanner('Escudo bloqueou · Ataque por trás ou por cima!', 1.5);
        return;
      }
      pz.activated = true;
      pz.flashTimer = 0.42;
      sound.playHit(true);
      this.spawnParticles(cx, cy, 14, '#7dd3fc', 100, 20);
      this.spawnCombatDustAndDebris(cx, cy, 6, 4, 85, 0, -0.5);
      this.triggerShake(0.08, 1.3);
      grantDownPogo();
      this.checkStoryPuzzleCompletion();
      this.emitHud(true);
      return;
    }

    if (pz.kind === 'pogo_bell') {
      if (pz.activated) return;
      const validAerial = fromSlash && (!this.player.onGround || this.player.slashDir === 'down');
      if (!validAerial) {
        pz.flashTimer = 0.22;
        sound.playWallHit();
        this.spawnParticles(cx, cy, 6, '#94a3b8', 65, 20);
        this.showBanner('Bata no Sino no ar (ou com Pogo)!', 1.5);
        return;
      }
      pz.activated = true;
      pz.flashTimer = 0.45;
      sound.playWaveStart();
      this.spawnParticles(cx, cy, 16, '#fde047', 105, -25);
      this.spawnParticles(cx, cy, 8, '#7dd3fc', 85, 0);
      this.triggerShake(0.09, 1.4);
      if (this.player.slashDir === 'down') {
        this.player.vy = -265;
        this.player.canAirDash = true;
        this.player.canDoubleJump = true;
      }
      this.checkStoryPuzzleCompletion();
      this.emitHud(true);
      return;
    }

    if (pz.kind === 'eclipse_seal') {
      if (pz.activated) return;
      const cycle = (this.globalTime + pz.x * 0.01) % 3.6;
      const isDawn = cycle < 2.5;
      if (!isDawn) {
        pz.flashTimer = 0.24;
        sound.playWallHit();
        this.spawnParticles(cx, cy, 8, '#6366f1', 75, 20);
        this.showBanner('Eclipse ativo · Aguarde a fase dourada!', 1.5);
        return;
      }
      pz.activated = true;
      pz.flashTimer = 0.45;
      sound.playHeal();
      this.spawnParticles(cx, cy, 16, '#fde047', 105, -25);
      this.spawnParticles(cx, cy, 8, '#ffffff', 75, 0);
      this.triggerShake(0.09, 1.3);
      grantDownPogo();
      this.checkStoryPuzzleCompletion();
      this.emitHud(true);
    }
  }

  private checkStoryPuzzleCompletion() {
    if (this.storyPuzzlesCompleted) return;
    if (this.storyPuzzles.length === 0 || this.storyPuzzles.every((pz) => pz.activated)) {
      this.storyPuzzlesCompleted = true;
      const stage = this.getCurrentStoryStage();
      if (stage.gate && !this.storyGateOpen) {
        this.storyGateOpen = true;
        sound.playWaveClear();
        this.triggerShake(0.16, 2.0);
        this.spawnGrayDebris(
          stage.gate.x + stage.gate.w / 2,
          stage.gate.y + stage.gate.h / 2,
          14,
          110
        );
        this.spawnParticles(
          stage.gate.x + stage.gate.w / 2,
          stage.gate.y + stage.gate.h / 2,
          16,
          '#7dd3fc',
          95,
          -15
        );
        this.showBanner('Portão Rúnico Aberto!', 2.0);
      } else {
        sound.playWaveClear();
        this.showBanner('Enigma Resolvido!', 1.8);
      }
    }
  }

  private checkSlashHits() {
    const p = this.player;
    const slashBox = this.getSlashRect();
    const activeHazards = this.getActiveHazards();
    const activePlatforms = this.getActivePlatforms();

    // Check Spike Pogo!
    if (p.slashDir === 'down' && !p.slashHitIds.has(-999)) {
      for (const h of activeHazards) {
        const spikeTop: Rect = { x: h.x - 1, y: h.y - 6, w: h.w + 2, h: 16 };
        if (rectsOverlap(slashBox, spikeTop)) {
          p.slashHitIds.add(-999);
          p.vy = -255;
          p.canAirDash = true;
          p.canDoubleJump = true;
          sound.playHit(true);
          haptics.playAttackHit(true);
          this.usedPogoInRun = true;
          this.completeTipEarly('pogo');
          this.onAchievementEvent?.({ type: 'pogo' });
          this.spawnPogoImpactParticles(p.x + p.w / 2, h.y, 'spike');
          break;
        }
      }
    }

    // Check Story Puzzle Nodes
    if (this.isStoryMode()) {
      for (let i = 0; i < this.storyPuzzles.length; i++) {
        const pz = this.storyPuzzles[i];
        if (this.isFloorPuzzleKind(pz.kind)) continue;
        const hitKey = -1000 - i;
        if (p.slashHitIds.has(hitKey)) continue;
        if (rectsOverlap(slashBox, pz)) {
          p.slashHitIds.add(hitKey);
          this.hitStoryPuzzleNode(i, true);
        }
      }
    }

    // Check Enemy Hits
    for (const e of this.enemies) {
      if (p.slashHitIds.has(e.id)) continue;
      if (rectsOverlap(slashBox, e)) {
        p.slashHitIds.add(e.id);
        this.damageEnemy(e, 1, p.slashDir);

        // Pogo or horizontal recoil
        if (p.slashDir === 'down') {
          p.vy = -260;
          p.canAirDash = true;
          p.canDoubleJump = true;
          sound.playHit(true);
          haptics.playAttackHit(true);
          this.usedPogoInRun = true;
          this.completeTipEarly('pogo');
          this.onAchievementEvent?.({ type: 'pogo' });
          const contactX = clamp(p.x + p.w / 2, e.x + 2, e.x + e.w - 2);
          this.spawnPogoImpactParticles(
            contactX,
            e.y + 3,
            isBossKind(e.kind) ? 'boss' : 'enemy'
          );
        } else {
          p.vx = (p.slashDir === 'right' ? -1 : 1) * 85;
          sound.playHit(false);
          haptics.playAttackHit(isBossKind(e.kind));
        }
      }
    }

    // Check Stone Wall / Surface Impact (gray pixel sparks)
    if (!p.slashHitIds.has(-998)) {
      for (const plat of activePlatforms) {
        if (p.slashDir === 'left' || p.slashDir === 'right') {
          if (plat.kind !== 'solid') continue;
          if (plat.y >= p.y + p.h - 2 || plat.y + plat.h <= p.y + 2) continue;
          if (rectsOverlap(slashBox, plat)) {
            p.slashHitIds.add(-998);
            const hitX = p.slashDir === 'right' ? plat.x : plat.x + plat.w;
            const hitY = clamp(p.y + p.h / 2, plat.y + 2, plat.y + plat.h - 2);
            this.spawnGrayDebris(hitX, hitY, 10, 95, p.slashDir === 'right' ? -1 : 1, -0.25);
            p.vx = (p.slashDir === 'right' ? -1 : 1) * 45;
            sound.playWallHit();
            this.triggerShake(0.05, 0.8);
            break;
          }
        } else if (p.slashDir === 'up') {
          if (plat.kind !== 'solid') continue;
          if (plat.y + plat.h > p.y + 2) continue;
          if (rectsOverlap(slashBox, plat)) {
            p.slashHitIds.add(-998);
            const hitX = clamp(p.x + p.w / 2, plat.x + 2, plat.x + plat.w - 2);
            const hitY = plat.y + plat.h;
            this.spawnGrayDebris(hitX, hitY, 10, 95, 0, 1);
            sound.playWallHit();
            this.triggerShake(0.05, 0.8);
            break;
          }
        } else if (p.slashDir === 'down') {
          if (plat.y < p.y + p.h - 2 || plat.y >= 250) continue;
          if (rectsOverlap(slashBox, plat)) {
            p.slashHitIds.add(-998);
            const hitX = clamp(p.x + p.w / 2, plat.x + 2, plat.x + plat.w - 2);
            this.spawnGrayDebris(hitX, plat.y, 9, 85, 0, -1);
            this.spawnPogoImpactParticles(hitX, plat.y, 'stone');
            sound.playWallHit();
            break;
          }
        }
      }
    }
  }

  private spawnPogoImpactParticles(
    x: number,
    y: number,
    variant: 'spike' | 'enemy' | 'boss' | 'stone'
  ) {
    const sparkCount = variant === 'boss' ? 16 : variant === 'spike' ? 14 : 11;
    const dustCount = variant === 'boss' ? 10 : 7;

    // Sharp upward & lateral sparks radiating from nail impact point
    for (let i = 0; i < sparkCount; i++) {
      const spreadAngle = -Math.PI + Math.random() * Math.PI;
      const speed = (variant === 'boss' ? 95 : 70) + Math.random() * 115;
      const life = 0.16 + Math.random() * 0.18;
      let color = '#ffffff';
      if (variant === 'spike') {
        color = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#fde68a' : '#bae6fd';
      } else if (variant === 'boss') {
        color = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#7dd3fc' : '#ffd166';
      } else if (variant === 'enemy') {
        color = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#bae6fd' : '#ffb703';
      } else {
        color = i % 2 === 0 ? '#fde68a' : '#e2e8f0';
      }
      this.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 3,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 18,
        size: i % 4 === 0 ? 2 : 1,
        color,
        alpha: 1,
        life,
        maxLife: life,
        gravity: 210,
      });
    }

    // Lateral dust puffs billowing outward beneath the Knight
    for (let i = 0; i < dustCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const life = 0.24 + Math.random() * 0.2;
      this.particles.push({
        x: x + side * (2 + Math.random() * 5),
        y: y + (Math.random() - 0.5) * 4,
        vx: side * (28 + Math.random() * 55),
        vy: -12 - Math.random() * 28,
        size: Math.random() > 0.45 ? 2 : 1,
        color: i % 2 === 0 ? '#cbd5e1' : '#64748b',
        alpha: 0.78,
        life,
        maxLife: life,
        gravity: 25,
      });
    }

    // Chunky falling stone/chitin debris chips + gray dust cloud from Pogo impact
    this.spawnCombatDustAndDebris(
      x,
      y,
      variant === 'boss' ? 9 : 6,
      variant === 'boss' ? 6 : 4,
      variant === 'boss' ? 120 : 92,
      0,
      -0.85
    );
  }

  private damageEnemy(e: Enemy, amount: number, sourceDir: SlashDirection | 'spirit') {
    if (e.hp <= 0) return;

    const eIsBoss = isBossKind(e.kind);
    const isBossCritPogo = eIsBoss && sourceDir === 'down';
    const finalDamage = isBossCritPogo ? Math.max(amount, 2) : amount;

    e.hp -= finalDamage;
    e.flashTimer = isBossCritPogo ? 0.19 : 0.1;

    this.comboCount += 1;
    this.comboTimer = this.comboDuration;
    const comboMultiplier = this.getComboMultiplier();
    this.score += Math.round(15 * comboMultiplier);

    // Grant Soul on nail hit + emit Soul absorption wisps flowing toward Knight
    if (sourceDir !== 'spirit') {
      const soulGain = this.runConfig.charm === 'soul_catcher' ? 17 : 11;
      const prevSoul = this.player.soul;
      this.player.soul = Math.min(this.player.maxSoul, this.player.soul + soulGain);
      if (this.player.soul > prevSoul) {
        this.soulAbsorbTimer = 0.28;
        const pcx = this.player.x + this.player.w / 2;
        const pcy = this.player.y + this.player.h / 2;
        const exCenter = e.x + e.w / 2;
        const eyCenter = e.y + e.h / 2;
        const dx = pcx - exCenter;
        const dy = pcy - eyCenter;
        for (let s = 0; s < 4; s++) {
          this.particles.push({
            x: exCenter + (Math.random() - 0.5) * 6,
            y: eyCenter + (Math.random() - 0.5) * 6,
            vx: dx * 3.8 + (Math.random() - 0.5) * 24,
            vy: dy * 3.8 - 18 + (Math.random() - 0.5) * 20,
            size: s === 0 ? 2 : 1,
            color: s % 2 === 0 ? '#ffffff' : '#bae6fd',
            alpha: 0.92,
            life: 0.24,
            maxLife: 0.24,
            gravity: 0,
          });
        }
      }
      this.hitstopTimer = isBossCritPogo ? 0.055 : 0.032;
    }

    if (isBossCritPogo) {
      this.triggerShake(0.18, 3.6);
    } else {
      this.triggerShake(0.08, eIsBoss ? 2 : 1.2);
    }

    const cx = e.x + e.w / 2;
    const cy = e.y + e.h / 2;
    const pcx = this.player.x + this.player.w / 2;
    const pcy = this.player.y + this.player.h / 2;
    const hitX =
      sourceDir === 'right'
        ? e.x + Math.min(4, e.w * 0.28)
        : sourceDir === 'left'
          ? e.x + e.w - Math.min(4, e.w * 0.28)
          : sourceDir === 'down' || sourceDir === 'up'
            ? clamp(pcx, e.x + 2, e.x + e.w - 2)
            : cx;
    const hitY =
      sourceDir === 'down'
        ? e.y + Math.min(4, e.h * 0.28)
        : sourceDir === 'up'
          ? e.y + e.h - Math.min(4, e.h * 0.28)
          : sourceDir === 'right' || sourceDir === 'left'
            ? clamp(pcy, e.y + 2, e.y + e.h - 2)
            : cy;

    if (isBossCritPogo) {
      this.spawnImpactBurst(cx, e.y + 4, 14, 7, 155, 'soul');
    } else {
      this.spawnImpactBurst(cx, cy, 11, 6, 130, 'fiery');
    }
    this.spawnEnemyAttackSparks(hitX, hitY, sourceDir, eIsBoss, isBossCritPogo);

    // Directional gray dust & stone/carapace debris on every enemy hit
    const hitNormalX =
      sourceDir === 'right' ? 1 : sourceDir === 'left' ? -1 : 0;
    const hitNormalY =
      sourceDir === 'up'
        ? -1
        : sourceDir === 'down'
          ? -0.65
          : sourceDir === 'spirit'
            ? -0.2
            : -0.35;
    this.spawnCombatDustAndDebris(
      cx,
      sourceDir === 'down' ? e.y + 4 : cy,
      eIsBoss ? 8 : 5,
      eIsBoss ? 6 : 4,
      eIsBoss ? 115 : 88,
      hitNormalX,
      hitNormalY
    );

    // Knockback non-bosses
    if (!eIsBoss) {
      if (sourceDir === 'right') {
        e.vx = 120;
        e.knockbackTimer = 0.38;
      } else if (sourceDir === 'left') {
        e.vx = -120;
        e.knockbackTimer = 0.38;
      } else if (sourceDir === 'up') {
        e.vy = -120;
        e.knockbackTimer = 0.24;
      }
    } else {
      // Boss stagger build-up
      const staggerThreshold =
        e.kind === 'hollow_vessel' ? 11 : e.kind === 'nailmaster' ? 7 : this.isStoryMode() ? 8 : 10;
      e.staggerDamage = (e.staggerDamage ?? 0) + finalDamage;
      if (e.staggerDamage >= staggerThreshold && e.bossState !== 'staggered' && e.hp > 0) {
        e.staggerDamage = 0;
        e.bossState = 'staggered';
        e.aiTimer = e.kind === 'nailmaster' ? 2.0 : 2.6;
        e.vx = 0;
        if (!e.onGround) {
          e.vy = Math.max(e.vy, 280);
        }
        this.spawnParticles(cx, cy, 16, '#ffd166', 120, 120);
        const staggerLabel =
          e.kind === 'broken_vessel'
            ? 'Receptáculo Atordoado!'
            : e.kind === 'nailmaster'
              ? 'Mestre Atordoado!'
              : e.kind === 'hollow_vessel'
                ? 'Receptáculo Maculado Atordoado!'
                : 'Guardião Atordoado!';
        this.showBanner(staggerLabel, 1.5);
      }
    }

    if (e.hp <= 0) {
      this.finalizeEnemyDeath(e, sourceDir === 'spirit');
    }

    this.emitHud(true);
  }

  private finalizeEnemyDeath(e: Enemy, bySpirit: boolean) {
    const cx = e.x + e.w / 2;
    const cy = e.y + e.h / 2;
    const eIsBoss = isBossKind(e.kind);
    const comboMultiplier = this.getComboMultiplier();
    this.kills += 1;
    const points: Record<EnemyKind, number> = {
      crawlid: 100,
      vengefly: 150,
      aspid: 220,
      husk: 300,
      boss: 1500,
      broken_vessel: 1800,
      nailmaster: 1200,
      hollow_vessel: 2500,
    };
    this.score += Math.round(points[e.kind] * comboMultiplier);
    this.spawnParticles(cx, cy, eIsBoss ? 42 : 16, '#ff7b00', 140, 100);
    this.spawnParticles(cx, cy, eIsBoss ? 24 : 8, '#ffffff', 120, 60);
    this.spawnGrayDebris(cx, cy, eIsBoss ? 36 : 16, eIsBoss ? 165 : 125);
    if (eIsBoss) {
      sound.playVictory();
      this.triggerShake(0.4, 4);
      this.lastBossDefeatPos = { x: cx, y: cy };
    }
    this.onAchievementEvent?.({
      type: 'enemy_killed',
      kind: e.kind,
      bySpirit,
      tookDamageVsBoss: this.tookDamageVsBoss,
      mode: this.runConfig.mode,
    });
    this.onBestiaryEvent?.({ type: 'defeat', kind: e.kind });
  }

  private damagePlayer(amount: number, knockDir: number, fromSpikes = false) {
    const p = this.player;
    if (p.invulnTimer > 0 || this.phase !== 'PLAYING') return;

    const prevComboMultiplier = this.getComboMultiplier();
    if (prevComboMultiplier > 1) {
      this.comboBrokenSeq += 1;
      this.comboBrokenMultiplier = prevComboMultiplier;
    }
    this.comboCount = 0;
    this.comboTimer = 0;

    if (this.wave === 3 || this.enemies.some((e) => isBossKind(e.kind))) {
      this.tookDamageVsBoss = true;
    }

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 1.15;
    p.focusTimer = 0;
    p.dashTimer = 0;
    p.vx = knockDir * 145;
    p.vy = fromSpikes ? -235 : -180;
    if (fromSpikes) {
      p.canAirDash = true;
      p.canDoubleJump = true;
    }
    this.hitstopTimer = 0.08;
    this.damageFlashTimer = this.damageFlashDuration;
    this.triggerShake(0.22, 3.2);
    sound.playDamage();
    haptics.playDamage();
    this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, 14, '#ffffff', 125, 90);
    this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, 8, '#07090f', 95, 110);
    this.emitHud(true);

    if (p.hp <= 0) {
      this.setPhase('GAME_OVER');
    }
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;
    const enemySpeed = this.getSpeedMultiplier();

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        continue;
      }

      e.animTime += dt * enemySpeed;
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if ((e.spawnTimer ?? 0) > 0) e.spawnTimer = Math.max(0, (e.spawnTimer ?? 0) - dt);
      if ((e.knockbackTimer ?? 0) > 0) e.knockbackTimer = Math.max(0, (e.knockbackTimer ?? 0) - dt);
      if ((e.spikeCooldown ?? 0) > 0) e.spikeCooldown = Math.max(0, (e.spikeCooldown ?? 0) - dt);

      if (!isBossKind(e.kind) && enemySpeed >= 1.2 && Math.random() < (enemySpeed - 1.15) * 0.22) {
        this.particles.push({
          x: e.x + Math.random() * e.w,
          y: e.y + Math.random() * e.h,
          vx: (Math.random() - 0.5) * 14,
          vy: -16 - Math.random() * 16,
          size: 1,
          color: Math.random() > 0.45 ? '#ff7b00' : '#ffd166',
          alpha: 0.85,
          life: 0.28,
          maxLife: 0.28,
          gravity: -12,
        });
      }

      const ex = e.x + e.w / 2;
      const ey = e.y + e.h / 2;

      if (e.kind === 'crawlid') {
        e.vy = Math.min(300, e.vy + 700 * dt);
        const patrolSpeed = 42 * enemySpeed;
        if (Math.abs(e.vx) < patrolSpeed * 0.85) e.vx = e.facing * patrolSpeed;
        this.moveGroundEntity(e, dt, true);
      } else if (e.kind === 'vengefly') {
        const dx = px - ex;
        const dy = py - ey;
        const dist = Math.hypot(dx, dy) || 1;
        e.facing = dx >= 0 ? 1 : -1;
        const speed = 64 * enemySpeed;
        const steer = Math.min(1, dt * 3.5 * enemySpeed);
        e.vx += ((dx / dist) * speed - e.vx) * steer;
        e.vy += ((dy / dist) * speed + Math.sin(e.animTime * 6) * 18 * enemySpeed - e.vy) * steer;
        e.x = clamp(e.x + e.vx * dt, 18, GAME_WIDTH - 18 - e.w);
        e.y = clamp(e.y + e.vy * dt, 20, 224 - e.h);
      } else if (e.kind === 'aspid') {
        const dx = px - ex;
        const dy = py - 58 - ey;
        const dist = Math.hypot(dx, dy) || 1;
        e.facing = dx >= 0 ? 1 : -1;
        const desiredSpeed = (dist > 26 ? 55 : 15) * enemySpeed;
        const steer = Math.min(1, dt * 3 * enemySpeed);
        e.vx += ((dx / dist) * desiredSpeed - e.vx) * steer;
        e.vy += ((dy / dist) * desiredSpeed + Math.sin(e.animTime * 4) * 16 * enemySpeed - e.vy) * steer;
        e.x = clamp(e.x + e.vx * dt, 20, GAME_WIDTH - 20 - e.w);
        e.y = clamp(e.y + e.vy * dt, 24, 210 - e.h);

        e.aiTimer -= dt;
        if (e.aiTimer <= 0) {
          e.aiTimer = Math.max(0.95, 2.1 / enemySpeed);
          const aimX = px - ex;
          const aimY = py - ey;
          const aimLen = Math.hypot(aimX, aimY) || 1;
          const baseAngle = Math.atan2(aimY / aimLen, aimX / aimLen);
          const orbSpeed = 120 * Math.min(1.65, enemySpeed);
          const offsets = enemySpeed >= 1.45 ? [-0.26, -0.09, 0.09, 0.26] : [-0.2, 0, 0.2];
          for (const offset of offsets) {
            const ang = baseAngle + offset;
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'infection_orb',
              x: ex - 3,
              y: ey - 3,
              w: 6,
              h: 6,
              vx: Math.cos(ang) * orbSpeed,
              vy: Math.sin(ang) * orbSpeed,
              damage: 1,
              life: 3,
              hitIds: new Set<number>(),
            });
          }
        }
      } else if (e.kind === 'husk') {
        const prevGround = e.onGround;
        e.vy = Math.min(320, e.vy + 720 * dt);
        e.aiTimer -= dt;
        const dx = px - ex;
        const activePlatforms = this.getActivePlatforms();
        const activeHazards = this.getActiveHazards();

        const isSafeFootSpot = (pxTest: number, footY: number) => {
          const overSpike = activeHazards.some(
            (h) => pxTest >= h.x - 4 && pxTest <= h.x + h.w + 4 && footY >= h.y - 10
          );
          if (overSpike) return false;
          return activePlatforms.some(
            (plat) =>
              pxTest >= plat.x + 2 &&
              pxTest <= plat.x + plat.w - 2 &&
              footY >= plat.y - 4 &&
              footY <= plat.y + 12
          );
        };

        if ((e.knockbackTimer ?? 0) > 0) {
          // Allow knockback arc to carry Husk (e.g. if player pushes it into spikes)
          e.windupTimer = 0;
          if (e.onGround) e.vx *= 0.88;
        } else {
          if (!(e.windupTimer && e.windupTimer > 0)) {
            e.facing = dx >= 0 ? 1 : -1;
          }
          if (e.onGround) {
            const aheadEdgeX = e.facing > 0 ? e.x + e.w + 6 : e.x - 6;
            const aheadStepSafe = isSafeFootSpot(aheadEdgeX, e.y + e.h);
            const lungeMidX = ex + e.facing * 22;
            const lungeLandX = ex + e.facing * 48;
            const canLungeSafely =
              aheadStepSafe &&
              isSafeFootSpot(lungeMidX, e.y + e.h) &&
              isSafeFootSpot(lungeLandX, e.y + e.h);

            if (e.windupTimer && e.windupTimer > 0) {
              if (!canLungeSafely) {
                e.windupTimer = 0;
                e.vx = 0;
              } else {
                e.windupTimer -= dt;
                e.vx *= 0.7;
                if (e.windupTimer <= 0) {
                  e.windupTimer = 0;
                  e.vy = -215;
                  e.vx = e.facing * 124 * Math.min(1.5, enemySpeed);
                  e.aiTimer = Math.max(0.55, 1.35 / enemySpeed);
                  this.spawnParticles(ex, e.y + e.h, 6, '#ffb703', 60, 70);
                }
              }
            } else if (!aheadStepSafe) {
              // Hold safely at the edge instead of stepping or lunging into spikes
              e.vx = 0;
              e.aiTimer = Math.min(e.aiTimer, 0.2);
            } else if (e.aiTimer <= 0) {
              const lungeRange = 120 * Math.min(1.45, enemySpeed);
              if (Math.abs(dx) < lungeRange && canLungeSafely) {
                e.windupTimer = Math.max(0.11, 0.24 / enemySpeed);
                e.vx = 0;
              } else {
                e.vx = e.facing * 52 * enemySpeed;
                e.aiTimer = Math.max(0.18, 0.4 / enemySpeed);
              }
            } else {
              e.vx *= 0.9;
            }
          }
        }
        const preventEdgeFall = (e.knockbackTimer ?? 0) <= 0;
        this.moveGroundEntity(e, dt, false, preventEdgeFall);
        if (!prevGround && e.onGround) {
          this.spawnParticles(ex, e.y + e.h, 5, '#64748b', 50, 90);
        }
      } else if (e.kind === 'boss') {
        this.updateBoss(e, dt, px);
      } else if (e.kind === 'broken_vessel') {
        this.updateBrokenVessel(e, dt, px);
      } else if (e.kind === 'nailmaster') {
        this.updateNailmaster(e, dt, px);
      } else if (e.kind === 'hollow_vessel') {
        this.updateHollowVessel(e, dt, px);
      }

      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        continue;
      }

      // Contact damage using fair inset player & enemy hurtboxes (not while boss is staggered or enemy is materializing)
      if (
        (e.spawnTimer ?? 0) <= 0.12 &&
        e.bossState !== 'staggered' &&
        rectsOverlap(this.getPlayerHurtbox(), this.getEnemyContactBox(e))
      ) {
        this.damagePlayer(1, px < ex ? -1 : 1);
      }
    }
  }

  private moveGroundEntity(
    e: Enemy,
    dt: number,
    patrolTurns: boolean,
    preventEdgeFall = false
  ) {
    const patrolSpeed = 42 * this.getSpeedMultiplier();
    const activePlatforms = this.getActivePlatforms();
    const activeHazards = this.getActiveHazards();
    // Look-ahead check before moving so ground enemies don't walk into spike pits or off edges
    if ((patrolTurns || preventEdgeFall) && e.onGround && Math.abs(e.vx) > 0.5) {
      const nextEdgeX = e.vx > 0 ? e.x + e.w + 3 : e.x - 3;
      const footY = e.y + e.h + 2;
      const intoPit = activeHazards.some(
        (h) => nextEdgeX >= h.x - 2 && nextEdgeX <= h.x + h.w + 2 && e.y + e.h >= h.y - 6
      );
      const hasGroundAhead = activePlatforms.some(
        (plat) =>
          nextEdgeX >= plat.x &&
          nextEdgeX <= plat.x + plat.w &&
          footY >= plat.y &&
          footY <= plat.y + 8
      );
      if (intoPit || !hasGroundAhead) {
        if (patrolTurns) {
          e.facing = e.vx > 0 ? -1 : 1;
          e.vx = e.facing * patrolSpeed;
        } else {
          e.vx = 0;
          e.windupTimer = 0;
        }
      }
    }

    e.x += e.vx * dt;
    for (const plat of activePlatforms) {
      if (plat.kind !== 'solid') continue;
      if (rectsOverlap(e, plat)) {
        if (e.vx > 0) {
          e.x = plat.x - e.w;
          e.facing = -1;
          e.vx = patrolTurns ? -Math.abs(e.vx) : 0;
        } else if (e.vx < 0) {
          e.x = plat.x + plat.w;
          e.facing = 1;
          e.vx = patrolTurns ? Math.abs(e.vx) : 0;
        }
      }
    }

    const prevBottom = e.y + e.h;
    e.y += e.vy * dt;
    e.onGround = false;

    for (const plat of activePlatforms) {
      if (plat.kind === 'solid') {
        if (rectsOverlap(e, plat)) {
          if (e.vy > 0) {
            e.y = plat.y - e.h;
            e.vy = 0;
            e.onGround = true;
          } else if (e.vy < 0) {
            e.y = plat.y + plat.h;
            e.vy = 0;
          }
        }
      } else if (
        plat.kind === 'oneway' &&
        e.vy >= 0 &&
        prevBottom <= plat.y + 5 &&
        e.y + e.h >= plat.y &&
        e.x + e.w > plat.x + 0.5 &&
        e.x < plat.x + plat.w - 0.5
      ) {
        e.y = plat.y - e.h;
        e.vy = 0;
        e.onGround = true;
      }
    }

    // Spike contact: Husk takes damage if pushed into spikes; launch cleanly toward nearest safe ledge
    for (const h of activeHazards) {
      if (e.x + e.w > h.x + 2 && e.x < h.x + h.w - 2 && e.y + e.h >= h.y + 5) {
        if (e.kind === 'husk' && (e.spikeCooldown ?? 0) <= 0 && e.hp > 0) {
          e.hp -= 1;
          e.spikeCooldown = 0.5;
          e.flashTimer = 0.16;
          e.windupTimer = 0;
          sound.playHit(false);
          this.spawnParticles(e.x + e.w / 2, e.y + e.h - 2, 10, '#ff8800', 95, 90);
          this.spawnParticles(e.x + e.w / 2, e.y + e.h - 2, 6, '#ffffff', 80, 60);
          if (e.hp <= 0) {
            this.finalizeEnemyDeath(e, false);
            this.emitHud(true);
            return;
          }
          this.emitHud(true);
        }

        const exCenter = e.x + e.w / 2;
        const leftSafe = activePlatforms.some(
          (p2) =>
            p2.kind === 'solid' &&
            p2.y <= h.y + 2 &&
            h.x - 10 >= p2.x &&
            h.x - 10 <= p2.x + p2.w
        );
        const rightSafe = activePlatforms.some(
          (p2) =>
            p2.kind === 'solid' &&
            p2.y <= h.y + 2 &&
            h.x + h.w + 10 >= p2.x &&
            h.x + h.w + 10 <= p2.x + p2.w
        );
        let escapeDir: 1 | -1;
        if (leftSafe && !rightSafe) escapeDir = -1;
        else if (rightSafe && !leftSafe) escapeDir = 1;
        else escapeDir = exCenter < h.x + h.w / 2 ? -1 : 1;

        e.facing = escapeDir;
        e.vy = -255;
        e.vx = escapeDir * 135;
        e.knockbackTimer = 0.45;
        e.onGround = false;
        break;
      }
    }

    // Hard arena bounds safety clamp
    e.x = clamp(e.x, 16, GAME_WIDTH - 16 - e.w);
    if (e.y > 238 - e.h && !activeHazards.some((h) => e.x + e.w > h.x && e.x < h.x + h.w)) {
      e.y = 238 - e.h;
      e.vy = 0;
      e.onGround = true;
    }
  }

  private updateBoss(e: Enemy, dt: number, playerCenterX: number) {
    const ex = e.x + e.w / 2;
    const enraged = e.hp <= e.maxHp * 0.5;
    const baseMode =
      this.runConfig.mode === 'abyss'
        ? 1.18
        : this.runConfig.mode === 'story'
          ? 0.85
          : this.runConfig.mode === 'endless' || this.runConfig.mode === 'classic'
            ? Math.min(1.85, this.getSpeedMultiplier())
            : 1.0;
    const speedMult = (enraged ? 1.25 : 1.0) * baseMode;

    if (enraged && e.bossState !== 'staggered' && Math.random() < 0.25) {
      this.particles.push({
        x: e.x + Math.random() * e.w,
        y: e.y + Math.random() * e.h,
        vx: (Math.random() - 0.5) * 18,
        vy: -25 - Math.random() * 25,
        size: Math.random() > 0.5 ? 2 : 1,
        color: Math.random() > 0.4 ? '#ff7b00' : '#ffd166',
        alpha: 0.9,
        life: 0.4,
        maxLife: 0.4,
        gravity: -15,
      });
    }

    e.vy = Math.min(380, e.vy + 760 * dt);
    e.aiTimer -= dt;

    switch (e.bossState) {
      case 'idle': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx *= 0.85;
        if (e.aiTimer <= 0) {
          const roll = e.aiPhase % 3;
          e.aiPhase += 1;
          if (roll === 0) {
            e.bossState = 'windup_jump';
            e.aiTimer = 0.38 / speedMult;
          } else if (roll === 1) {
            e.bossState = 'windup_dash';
            e.aiTimer = 0.45 / speedMult;
          } else {
            e.bossState = 'windup_rain';
            e.aiTimer = 0.48 / speedMult;
          }
        }
        break;
      }
      case 'windup_jump': {
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'jumping';
          e.vy = -315;
          const dx = clamp(playerCenterX - ex, -180, 180);
          e.vx = dx * 1.15;
          e.aiTimer = 2.0;
          this.spawnParticles(ex, e.y + e.h, 8, '#94a3b8', 85, 160);
        }
        break;
      }
      case 'jumping': {
        if (e.onGround && e.vy >= 0) {
          e.bossState = 'slam_recover';
          e.aiTimer = 0.45 / speedMult;
          e.vx = 0;
          sound.playBossSlam();
          haptics.playBossSlam();
          this.triggerShake(0.22, 3.2);
          this.spawnParticles(ex, e.y + e.h, 14, '#ff9f1c', 120, 140);
          this.spawnGrayDebris(ex, e.y + e.h - 2, 10, 110);
          // Spawn twin floor shockwaves
          for (const dir of [-1, 1]) {
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'shockwave',
              x: ex - 5,
              y: e.y + e.h - 12,
              w: 10,
              h: 12,
              vx: dir * 165 * speedMult,
              vy: 0,
              damage: 1,
              life: 2.2,
              hitIds: new Set<number>(),
            });
          }
        }
        break;
      }
      case 'slam_recover': {
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.7 / speedMult;
        }
        break;
      }
      case 'windup_dash': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (Math.random() < 0.35) {
          this.particles.push({
            x: ex + e.facing * (10 + Math.random() * 14),
            y: e.y + e.h - 2,
            vx: -e.facing * (45 + Math.random() * 40),
            vy: -12 - Math.random() * 15,
            size: 1,
            color: Math.random() > 0.5 ? '#ffd166' : '#94a3b8',
            alpha: 0.8,
            life: 0.22,
            maxLife: 0.22,
            gravity: 30,
          });
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'dashing';
          e.vx = e.facing * 235 * speedMult;
          e.aiTimer = 0.6;
          sound.playDash();
          this.spawnParticles(ex - e.facing * 12, e.y + e.h - 6, 8, '#ffb703', 95, 40);
        }
        break;
      }
      case 'dashing': {
        if (Math.random() < 0.5) {
          this.particles.push({
            x: ex,
            y: e.y + e.h - 2,
            vx: -e.vx * 0.2,
            vy: -25,
            size: 2,
            color: '#ffb703',
            alpha: 0.8,
            life: 0.25,
            maxLife: 0.25,
            gravity: 60,
          });
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.vx = 0;
          e.aiTimer = 0.65 / speedMult;
        }
        break;
      }
      case 'windup_rain': {
        e.vx = 0;
        if (Math.random() < 0.35) {
          this.particles.push({
            x: ex + (Math.random() - 0.5) * 24,
            y: e.y + 8 + Math.random() * 16,
            vx: (Math.random() - 0.5) * 16,
            vy: -45 - Math.random() * 35,
            size: Math.random() > 0.5 ? 2 : 1,
            color: Math.random() > 0.4 ? '#ff7b00' : '#ffd166',
            alpha: 0.9,
            life: 0.35,
            maxLife: 0.35,
            gravity: -20,
          });
        }
        if (e.aiTimer <= 0) {
          sound.playBossSlam();
          haptics.playBossSlam();
          this.triggerShake(0.18, 2.5);
          const count = this.isStoryMode() ? (enraged ? 4 : 3) : enraged ? 5 : 4;
          for (let k = 0; k < count; k++) {
            const targetX = 48 + (k + 0.5) * ((GAME_WIDTH - 96) / count);
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'infection_orb',
              x: targetX,
              y: 22,
              w: 7,
              h: 7,
              vx: (Math.random() - 0.5) * 26,
              vy: 45 + Math.random() * 35,
              damage: 1,
              life: 3.5,
              hitIds: new Set<number>(),
            });
          }
          e.bossState = 'idle';
          e.aiTimer = 0.9 / speedMult;
        }
        break;
      }
      case 'staggered': {
        e.vx = 0;
        if (!e.onGround) {
          e.vy = Math.min(420, Math.max(e.vy, 240) + 900 * dt);
          e.aiTimer += dt;
          break;
        }
        if (Math.random() < 0.18) {
          this.particles.push({
            x: e.x + 6 + Math.random() * (e.w - 12),
            y: e.y + 10 + Math.random() * 14,
            vx: (Math.random() - 0.5) * 22,
            vy: -18 - Math.random() * 20,
            size: 1,
            color: Math.random() > 0.5 ? '#ff7b00' : '#ffd166',
            alpha: 0.85,
            life: 0.32,
            maxLife: 0.32,
            gravity: -8,
          });
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.6;
        }
        break;
      }
    }

    // Move Boss (collides only with solid outer floor/walls, ignores spike pits!)
    e.x += e.vx * dt;
    if (e.x < 18) {
      e.x = 18;
      if (e.bossState === 'dashing') e.vx = 0;
    }
    if (e.x + e.w > GAME_WIDTH - 18) {
      e.x = GAME_WIDTH - 18 - e.w;
      if (e.bossState === 'dashing') e.vx = 0;
    }

    e.y += e.vy * dt;
    e.onGround = false;
    if (e.y + e.h >= 238) {
      e.y = 238 - e.h;
      e.vy = 0;
      e.onGround = true;
    }
  }

  private clampBossToArena(e: Enemy) {
    if (e.x < 18) {
      e.x = 18;
      if (e.bossState === 'dashing') e.vx = 0;
    }
    if (e.x + e.w > GAME_WIDTH - 18) {
      e.x = GAME_WIDTH - 18 - e.w;
      if (e.bossState === 'dashing') e.vx = 0;
    }
    e.onGround = false;
    if (e.y + e.h >= 238) {
      e.y = 238 - e.h;
      e.vy = 0;
      e.onGround = true;
    }
  }

  private updateBrokenVessel(e: Enemy, dt: number, playerCenterX: number) {
    const ex = e.x + e.w / 2;
    const enraged = e.hp <= e.maxHp * 0.5;
    const speedMult = enraged ? 1.22 : 1.0;

    if (e.bossState !== 'staggered' && Math.random() < (enraged ? 0.32 : 0.16)) {
      this.particles.push({
        x: e.x + 4 + Math.random() * (e.w - 8),
        y: e.y + Math.random() * 8,
        vx: (Math.random() - 0.5) * 16,
        vy: -20 - Math.random() * 22,
        size: Math.random() > 0.5 ? 2 : 1,
        color: Math.random() > 0.4 ? '#fb923c' : '#fde68a',
        alpha: 0.85,
        life: 0.34,
        maxLife: 0.34,
        gravity: -10,
      });
    }

    e.vy = Math.min(370, e.vy + 760 * dt);
    e.aiTimer -= dt;

    switch (e.bossState) {
      case 'idle': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx *= 0.82;
        if (e.aiTimer <= 0) {
          const roll = e.aiPhase % 3;
          e.aiPhase += 1;
          if (roll === 0) {
            e.bossState = 'windup_dash';
            e.aiTimer = 0.36 / speedMult;
          } else if (roll === 1) {
            e.bossState = 'windup_jump';
            e.aiTimer = 0.34 / speedMult;
          } else {
            e.bossState = 'windup_rain';
            e.aiTimer = 0.44 / speedMult;
          }
        }
        break;
      }
      case 'windup_dash': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'dashing';
          e.vx = e.facing * 265 * speedMult;
          e.aiTimer = 0.5;
          sound.playDash();
          this.spawnParticles(ex, e.y + e.h - 4, 8, '#fb923c', 90, 30);
        }
        break;
      }
      case 'dashing': {
        if (Math.random() < 0.55) {
          this.particles.push({
            x: ex,
            y: e.y + 8 + Math.random() * 12,
            vx: -e.vx * 0.25,
            vy: -14,
            size: 2,
            color: '#fb923c',
            alpha: 0.85,
            life: 0.22,
            maxLife: 0.22,
            gravity: 30,
          });
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.vx = 0;
          e.aiTimer = 0.48 / speedMult;
        }
        break;
      }
      case 'windup_jump': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'jumping';
          e.vy = -305;
          e.vx = clamp(playerCenterX - ex, -165, 165) * 1.1;
          e.aiTimer = 1.8;
          sound.playJump();
        }
        break;
      }
      case 'jumping': {
        if (e.onGround && e.vy >= 0) {
          e.bossState = 'slam_recover';
          e.aiTimer = 0.36 / speedMult;
          e.vx = 0;
          sound.playBossSlam();
          haptics.playBossSlam();
          this.triggerShake(0.18, 2.5);
          this.spawnParticles(ex, e.y + e.h, 12, '#fb923c', 110, 120);
          for (const dir of [-1, 1]) {
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'infection_orb',
              x: ex - 3,
              y: e.y + e.h - 10,
              w: 6,
              h: 6,
              vx: dir * (135 * speedMult),
              vy: -115,
              damage: 1,
              life: 2.0,
              hitIds: new Set<number>(),
            });
          }
        }
        break;
      }
      case 'slam_recover': {
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.48 / speedMult;
        }
        break;
      }
      case 'windup_rain': {
        e.vx = 0;
        if (e.aiTimer <= 0) {
          sound.playBossSlam();
          haptics.playBossSlam();
          this.triggerShake(0.16, 2.2);
          const count = enraged ? 6 : 4;
          for (let k = 0; k < count; k++) {
            const frac = k / (count - 1) - 0.5;
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'infection_orb',
              x: ex - 3,
              y: e.y + 4,
              w: 6,
              h: 6,
              vx: frac * 220,
              vy: -135 - Math.abs(frac) * 40,
              damage: 1,
              life: 2.8,
              hitIds: new Set<number>(),
            });
          }
          e.bossState = 'idle';
          e.aiTimer = 0.72 / speedMult;
        }
        break;
      }
      case 'staggered': {
        e.vx = 0;
        if (!e.onGround) {
          e.vy = Math.min(420, Math.max(e.vy, 240) + 900 * dt);
          e.aiTimer += dt;
          break;
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.5;
        }
        break;
      }
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;
    this.clampBossToArena(e);
  }

  private updateNailmaster(e: Enemy, dt: number, playerCenterX: number) {
    const ex = e.x + e.w / 2;
    const enraged = e.hp <= e.maxHp * 0.5;
    const speedMult = enraged ? 1.18 : 1.0;

    e.vy = Math.min(370, e.vy + 760 * dt);
    e.aiTimer -= dt;

    switch (e.bossState) {
      case 'idle': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx *= 0.84;
        if (e.aiTimer <= 0) {
          const roll = e.aiPhase % 3;
          e.aiPhase += 1;
          if (roll === 0) {
            e.bossState = 'windup_dash';
            e.aiTimer = 0.42 / speedMult;
          } else if (roll === 1) {
            e.bossState = 'windup_jump';
            e.aiTimer = 0.38 / speedMult;
          } else {
            e.bossState = 'windup_rain';
            e.aiTimer = 0.44 / speedMult;
          }
        }
        break;
      }
      case 'windup_dash': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'dashing';
          e.vx = e.facing * 225 * speedMult;
          e.aiTimer = 0.52;
          sound.playDash();
          sound.playSlash();
        }
        break;
      }
      case 'dashing': {
        if (e.aiTimer <= 0) {
          e.bossState = 'slam_recover';
          e.vx = 0;
          e.aiTimer = 0.35;
          // Great Slash forward shockwave
          this.projectiles.push({
            id: this.nextId++,
            from: 'enemy',
            kind: 'shockwave',
            x: ex + e.facing * 8 - 5,
            y: e.y + e.h - 14,
            w: 10,
            h: 14,
            vx: e.facing * 185 * speedMult,
            vy: 0,
            damage: 1,
            life: 1.6,
            hitIds: new Set<number>(),
          });
        }
        break;
      }
      case 'windup_jump': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'jumping';
          e.vy = -305;
          e.vx = clamp(playerCenterX - ex, -155, 155) * 1.05;
          e.aiTimer = 1.9;
          sound.playJump();
        }
        break;
      }
      case 'jumping': {
        if (e.onGround && e.vy >= 0) {
          e.bossState = 'slam_recover';
          e.aiTimer = 0.42 / speedMult;
          e.vx = 0;
          sound.playBossSlam();
          haptics.playBossSlam();
          this.triggerShake(0.16, 2.2);
          this.spawnGrayDebris(ex, e.y + e.h - 2, 8, 95);
          for (const dir of [-1, 1]) {
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'shockwave',
              x: ex - 4,
              y: e.y + e.h - 11,
              w: 8,
              h: 11,
              vx: dir * 155 * speedMult,
              vy: 0,
              damage: 1,
              life: 1.8,
              hitIds: new Set<number>(),
            });
          }
        }
        break;
      }
      case 'windup_rain': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (e.aiTimer <= 0) {
          sound.playSlash();
          this.projectiles.push({
            id: this.nextId++,
            from: 'enemy',
            kind: 'shockwave',
            x: ex + e.facing * 8 - 5,
            y: e.y + e.h - 14,
            w: 10,
            h: 14,
            vx: e.facing * 200 * speedMult,
            vy: 0,
            damage: 1,
            life: 2.0,
            hitIds: new Set<number>(),
          });
          e.bossState = 'slam_recover';
          e.aiTimer = 0.34;
        }
        break;
      }
      case 'slam_recover': {
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.6 / speedMult;
        }
        break;
      }
      case 'staggered': {
        e.vx = 0;
        if (!e.onGround) {
          e.vy = Math.min(420, Math.max(e.vy, 240) + 900 * dt);
          e.aiTimer += dt;
          break;
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.55;
        }
        break;
      }
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;
    this.clampBossToArena(e);
  }

  private updateHollowVessel(e: Enemy, dt: number, playerCenterX: number) {
    const ex = e.x + e.w / 2;
    const enraged = e.hp <= e.maxHp * 0.5;
    const speedMult = enraged ? 1.24 : 1.0;

    if (enraged && e.bossState !== 'staggered' && Math.random() < 0.28) {
      this.particles.push({
        x: e.x + Math.random() * e.w,
        y: e.y + Math.random() * e.h,
        vx: (Math.random() - 0.5) * 18,
        vy: -24 - Math.random() * 24,
        size: Math.random() > 0.5 ? 2 : 1,
        color: Math.random() > 0.4 ? '#ff7b00' : '#fde68a',
        alpha: 0.9,
        life: 0.38,
        maxLife: 0.38,
        gravity: -14,
      });
    }

    e.vy = Math.min(390, e.vy + 760 * dt);
    e.aiTimer -= dt;

    switch (e.bossState) {
      case 'idle': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx *= 0.85;
        if (e.aiTimer <= 0) {
          const roll = e.aiPhase % 3;
          e.aiPhase += 1;
          if (roll === 0) {
            e.bossState = 'windup_dash';
            e.aiTimer = 0.38 / speedMult;
          } else if (roll === 1) {
            e.bossState = 'windup_jump';
            e.aiTimer = 0.36 / speedMult;
          } else {
            e.bossState = 'windup_rain';
            e.aiTimer = 0.45 / speedMult;
          }
        }
        break;
      }
      case 'windup_dash': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'dashing';
          e.vx = e.facing * 270 * speedMult;
          e.aiTimer = 0.58;
          sound.playDash();
          sound.playSlash();
          this.spawnParticles(ex, e.y + e.h - 6, 10, '#fde68a', 95, 35);
        }
        break;
      }
      case 'dashing': {
        if (Math.random() < 0.6) {
          this.particles.push({
            x: ex,
            y: e.y + e.h - 4,
            vx: -e.vx * 0.25,
            vy: -20,
            size: 2,
            color: '#fb923c',
            alpha: 0.85,
            life: 0.24,
            maxLife: 0.24,
            gravity: 40,
          });
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.vx = 0;
          e.aiTimer = 0.5 / speedMult;
        }
        break;
      }
      case 'windup_jump': {
        e.facing = playerCenterX >= ex ? 1 : -1;
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'jumping';
          e.vy = -335;
          e.vx = clamp(playerCenterX - ex, -185, 185) * 1.15;
          e.aiTimer = 2.0;
          sound.playJump();
        }
        break;
      }
      case 'jumping': {
        if (e.onGround && e.vy >= 0) {
          e.bossState = 'slam_recover';
          e.aiTimer = 0.42 / speedMult;
          e.vx = 0;
          sound.playBossSlam();
          haptics.playBossSlam();
          this.triggerShake(0.24, 3.4);
          this.spawnParticles(ex, e.y + e.h, 16, '#fb923c', 125, 140);
          this.spawnGrayDebris(ex, e.y + e.h - 2, 12, 115);
          for (const dir of [-1, 1]) {
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'shockwave',
              x: ex - 6,
              y: e.y + e.h - 15,
              w: 12,
              h: 15,
              vx: dir * 185 * speedMult,
              vy: 0,
              damage: 1,
              life: 2.2,
              hitIds: new Set<number>(),
            });
          }
        }
        break;
      }
      case 'slam_recover': {
        e.vx = 0;
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.56 / speedMult;
        }
        break;
      }
      case 'windup_rain': {
        e.vx = 0;
        if (e.aiTimer <= 0) {
          sound.playBossSlam();
          haptics.playBossSlam();
          this.triggerShake(0.2, 2.8);
          const count = enraged ? 6 : 5;
          for (let k = 0; k < count; k++) {
            const targetX = 44 + (k + 0.5) * ((GAME_WIDTH - 88) / count);
            this.projectiles.push({
              id: this.nextId++,
              from: 'enemy',
              kind: 'infection_orb',
              x: targetX,
              y: 22,
              w: 7,
              h: 7,
              vx: (Math.random() - 0.5) * 30,
              vy: 55 + Math.random() * 40,
              damage: 1,
              life: 3.4,
              hitIds: new Set<number>(),
            });
          }
          e.bossState = 'idle';
          e.aiTimer = 0.72 / speedMult;
        }
        break;
      }
      case 'staggered': {
        e.vx = 0;
        if (!e.onGround) {
          e.vy = Math.min(420, Math.max(e.vy, 240) + 900 * dt);
          e.aiTimer += dt;
          break;
        }
        if (e.aiTimer <= 0) {
          e.bossState = 'idle';
          e.aiTimer = 0.55;
        }
        break;
      }
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;
    this.clampBossToArena(e);
  }

  private updateProjectiles(dt: number) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (proj.kind === 'vengeful_spirit' && Math.random() < 0.72) {
        const tailX = proj.vx >= 0 ? proj.x + 2 : proj.x + proj.w - 2;
        this.particles.push({
          x: tailX,
          y: proj.y + 2 + Math.random() * (proj.h - 4),
          vx: -Math.sign(proj.vx || 1) * (18 + Math.random() * 26),
          vy: (Math.random() - 0.5) * 22,
          size: Math.random() > 0.65 ? 2 : 1,
          color: Math.random() > 0.45 ? '#bae6fd' : '#ffffff',
          alpha: 0.85,
          life: 0.16 + Math.random() * 0.1,
          maxLife: 0.26,
          gravity: -10,
        });
      }

      if (proj.kind === 'infection_orb' && proj.y < 100 && proj.vy > 0) {
        proj.vy += 120 * dt;
      }

      let remove = proj.life <= 0 || proj.x < 12 || proj.x > GAME_WIDTH - 12 || proj.y > 240;

      if (!remove && proj.from === 'player') {
        if (this.isStoryMode()) {
          for (let pzIdx = 0; pzIdx < this.storyPuzzles.length; pzIdx++) {
            const pz = this.storyPuzzles[pzIdx];
            if (this.isFloorPuzzleKind(pz.kind)) continue;
            const hitKey = -1000 - pzIdx;
            if (!proj.hitIds.has(hitKey) && rectsOverlap(proj, pz)) {
              proj.hitIds.add(hitKey);
              this.hitStoryPuzzleNode(pzIdx, false, proj.vx);
            }
          }
        }
        for (const e of this.enemies) {
          if (!proj.hitIds.has(e.id) && rectsOverlap(proj, e)) {
            proj.hitIds.add(e.id);
            this.damageEnemy(e, proj.damage, 'spirit');
          }
        }
      } else if (!remove && proj.from === 'enemy') {
        const projHitbox: Rect =
          proj.kind === 'shockwave'
            ? { x: proj.x + 2, y: proj.y + 3, w: Math.max(4, proj.w - 4), h: Math.max(6, proj.h - 3) }
            : { x: proj.x + 1, y: proj.y + 1, w: Math.max(3, proj.w - 2), h: Math.max(3, proj.h - 2) };
        if (rectsOverlap(projHitbox, this.getPlayerHurtbox())) {
          this.damagePlayer(proj.damage, proj.vx >= 0 ? 1 : -1);
          remove = true;
        }
      }

      if (remove) {
        this.spawnParticles(
          proj.x + proj.w / 2,
          proj.y + proj.h / 2,
          5,
          proj.from === 'player' ? '#9be7ff' : '#ff8800',
          55,
          60
        );
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (pt.kind === 'dust') {
        const drag = Math.max(0, 1 - dt * 4.2);
        pt.vx *= drag;
        pt.vy *= Math.max(0, 1 - dt * 1.4);
      } else if (pt.kind === 'spark') {
        pt.vx *= Math.max(0, 1 - dt * 2.4);
      } else if (pt.kind === 'glint') {
        const glintDrag = Math.max(0, 1 - dt * 4.5);
        pt.vx *= glintDrag;
        pt.vy *= glintDrag;
      }
      pt.vy += (pt.gravity ?? 120) * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.spin) {
        pt.angle = (pt.angle ?? 0) + pt.spin * dt;
      }
      pt.alpha = pt.life / pt.maxLife;
    }
  }

  private handleWaveProgression(dt: number) {
    if (this.isStoryMode()) {
      const chapter = this.getCurrentStoryChapter();
      const stage = this.getCurrentStoryStage();
      if (this.enemies.length > 0) return;

      if (stage.isBossStage) {
        if (!this.storyBossDefeated) {
          this.storyBossDefeated = true;
          this.projectiles = this.projectiles.filter((pr) => pr.from === 'player');

          if (
            stage.grantsCharmReward &&
            !this.storyRewardGrantedChapters.has(chapter.chapterNumber)
          ) {
            this.storyRewardGrantedChapters.add(chapter.chapterNumber);
            this.onStoryComplete?.(chapter.chapterNumber);
          }

          // Drop the Portal Key on the nearest solid ground bed where the boss fell
          const rawX = this.lastBossDefeatPos?.x ?? 240;
          let keyCenterX = clamp(rawX, 32, GAME_WIDTH - 32);
          if (keyCenterX > 128 && keyCenterX < 182) {
            keyCenterX = keyCenterX < 155 ? 122 : 190;
          } else if (keyCenterX > 298 && keyCenterX < 350) {
            keyCenterX = keyCenterX < 324 ? 290 : 358;
          }
          // Slightly offset from center campfire if Ch 1-3 so both stand out visually
          if (this.storyChapterIndex + 1 < STORY_CHAPTERS.length && Math.abs(keyCenterX - 240) < 18) {
            keyCenterX = 270;
          }
          this.storyPortalKey = {
            x: Math.round(keyCenterX - 6),
            y: 220,
            w: 12,
            h: 14,
            baseY: 220,
            bobTime: 0,
          };
          this.spawnParticles(keyCenterX, 224, 18, '#fbbf24', 85, -30);
          this.spawnParticles(keyCenterX, 224, 10, '#ffffff', 60, -20);

          // Ignite optional charm-swap campfire on center floor for Chapters 1-3 (does not heal)
          if (this.storyChapterIndex + 1 < STORY_CHAPTERS.length) {
            this.storyCampfirePos = { x: 240, y: 238 };
            this.spawnParticles(240, 228, 18, '#fb923c', 75, -35);
            this.spawnParticles(240, 226, 10, '#fde68a', 55, -25);
          }

          this.showBanner('Chefe Derrotado · Pegue a Chave!', 2.6);
          this.emitHud(true);
        }

        // Bob & collect dropped Portal Key
        if (this.storyPortalKey) {
          this.storyPortalKey.bobTime += dt;
          this.storyPortalKey.y =
            this.storyPortalKey.baseY + Math.sin(this.storyPortalKey.bobTime * 4.5) * 2.5;
          if (Math.random() < dt * 6) {
            this.spawnParticles(
              this.storyPortalKey.x + this.storyPortalKey.w / 2,
              this.storyPortalKey.y + this.storyPortalKey.h / 2,
              1,
              '#fde68a',
              26,
              -18
            );
          }
          if (rectsOverlap(this.player, this.storyPortalKey)) {
            const kx = this.storyPortalKey.x + this.storyPortalKey.w / 2;
            const ky = this.storyPortalKey.y + this.storyPortalKey.h / 2;
            this.storyPortalKey = null;
            this.storyHasPortalKey = true;
            sound.playWaveClear();
            haptics.playHeal();
            this.triggerShake(0.14, 1.8);
            this.spawnParticles(kx, ky, 16, '#fbbf24', 90, -25);
            if (stage.exitPortal) {
              const ex = stage.exitPortal.x + stage.exitPortal.w / 2;
              const ey = stage.exitPortal.y + stage.exitPortal.h / 2;
              this.spawnParticles(ex, ey, 20, '#fbbf24', 100, -20);
              this.spawnParticles(ex, ey, 18, '#7dd3fc', 95, -25);
            }
            this.showBanner('Chave obtida · Portal Destrancado!', 2.6);
            if (this.storyCheckpointSavedThisStage) {
              this.saveCurrentCampfireCheckpoint(false);
            }
            this.emitHud(true);
          }
        }

        // Ambient rising Soul sparks from unlocked boss portal
        if (this.storyHasPortalKey && stage.exitPortal && Math.random() < dt * 8) {
          this.spawnParticles(
            stage.exitPortal.x + 4 + Math.random() * (stage.exitPortal.w - 8),
            stage.exitPortal.y + 4 + Math.random() * (stage.exitPortal.h - 8),
            1,
            Math.random() > 0.4 ? '#bae6fd' : '#ffffff',
            22,
            -26
          );
        }

        // Enter unlocked upper portal to advance chapter (or finish Chapter 4)
        if (this.storyHasPortalKey && stage.exitPortal && rectsOverlap(this.player, stage.exitPortal)) {
          sound.playWaveClear();
          sound.playDoubleJump();
          haptics.playHeal();
          if (this.storyChapterIndex + 1 < STORY_CHAPTERS.length) {
            this.continueToNextStoryChapter();
            return;
          }
          this.activeStoryCheckpoint = null;
          this.onCheckpointChange?.(null);
          this.onAchievementEvent?.({ type: 'victory', mode: 'story' });
          this.setPhase('VICTORY');
          this.emitHud(true);
          return;
        }
        return;
      }

      if (!this.storyPuzzlesCompleted) return;

      if (!this.storyPortalReadyAnnounced) {
        this.storyPortalReadyAnnounced = true;
        sound.playWaveClear();
        haptics.playHeal();
        this.showBanner('Portal Aberto · Entre no Portal!', 2.2);
        if (stage.exitPortal) {
          this.spawnParticles(
            stage.exitPortal.x + stage.exitPortal.w / 2,
            stage.exitPortal.y + stage.exitPortal.h / 2,
            18,
            '#7dd3fc',
            85,
            -25
          );
        }
        this.emitHud(true);
      }

      if (stage.exitPortal && Math.random() < dt * 8) {
        this.spawnParticles(
          stage.exitPortal.x + 4 + Math.random() * (stage.exitPortal.w - 8),
          stage.exitPortal.y + 4 + Math.random() * (stage.exitPortal.h - 8),
          1,
          Math.random() > 0.4 ? '#bae6fd' : '#ffffff',
          22,
          -26
        );
      }

      if (stage.exitPortal && rectsOverlap(this.player, stage.exitPortal)) {
        sound.playWaveClear();
        sound.playDoubleJump();
        haptics.playHeal();
        if (this.storyStageIndex + 1 < chapter.stages.length) {
          this.advanceToStoryStage(this.storyStageIndex + 1);
        }
      }
      return;
    }

    if (this.enemies.length > 0) return;

    if (this.runConfig.mode !== 'endless' && this.wave >= this.totalWaves) {
      this.onAchievementEvent?.({ type: 'victory', mode: this.runConfig.mode });
      this.setPhase('VICTORY');
      return;
    }

    if (this.waveDelayTimer <= 0) {
      const delay = this.runConfig.mode === 'endless' ? 1.75 : 1.6;
      this.waveDelayTimer = delay;
      this.waveDelayDuration = delay;
      this.waveTelegraphActive = false;
      this.upcomingWaveSpawns = this.getWaveSpawns(this.wave + 1);

      sound.playWaveClear();
      this.showBanner(
        this.runConfig.mode === 'endless'
          ? `Onda ${this.wave} Sobrevivida`
          : `Onda ${this.wave} Purificada`,
        0.85
      );
      for (let i = 0; i < 16; i++) {
        this.spawnParticles(
          60 + Math.random() * (GAME_WIDTH - 120),
          234,
          1,
          i % 3 === 0 ? '#ffffff' : '#bae6fd',
          48,
          -35
        );
      }

      if (this.runConfig.mode === 'endless') {
        this.wavesSurvived += 1;
        this.player.soul = Math.min(this.player.maxSoul, this.player.soul + 11);
        this.onWaveSurvived?.(this.wavesSurvived, this.score, this.runConfig.mode);
      }
      this.emitHud(true);
    } else {
      this.waveDelayTimer -= dt;
      const progress = clamp(1 - this.waveDelayTimer / this.waveDelayDuration, 0, 1);

      if (progress >= 0.42 && !this.waveTelegraphActive) {
        this.waveTelegraphActive = true;
        const bossComing = this.upcomingWaveSpawns.some((s) => s.kind === 'boss');
        this.showBanner(
          bossComing
            ? 'Alerta · O Guardião se Aproxima'
            : `Preparando Onda ${this.wave + 1}...`,
          0.95
        );
        if (bossComing) {
          this.triggerShake(0.18, 1.5);
        }
        for (const s of this.upcomingWaveSpawns) {
          const dim = this.getEnemyPreviewSize(s.kind);
          this.spawnParticles(
            s.x + dim.w / 2,
            s.y + dim.h / 2,
            s.kind === 'boss' ? 14 : 7,
            s.kind === 'boss' ? '#ff7b00' : '#ffd166',
            55,
            -18
          );
        }
        this.emitHud(true);
      }

      if (progress >= 0.42 && Math.random() < dt * 18) {
        const s =
          this.upcomingWaveSpawns[Math.floor(Math.random() * this.upcomingWaveSpawns.length)];
        if (s) {
          const dim = this.getEnemyPreviewSize(s.kind);
          this.spawnParticles(
            s.x + dim.w / 2 + (Math.random() - 0.5) * 10,
            s.y + dim.h / 2 + (Math.random() - 0.5) * 10,
            1,
            s.kind === 'boss' ? '#ff9f1c' : '#ffd166',
            26,
            -24
          );
        }
      }

      if (this.waveDelayTimer <= 0) {
        this.waveDelayTimer = 0;
        this.waveTelegraphActive = false;
        this.upcomingWaveSpawns = [];
        this.spawnWave(this.wave + 1);
        this.emitHud(true);
      }
    }
  }

  private getEnemyPreviewSize(kind: EnemyKind): { w: number; h: number } {
    if (kind === 'boss') return { w: 34, h: 38 };
    if (kind === 'hollow_vessel') return { w: 32, h: 40 };
    if (kind === 'nailmaster') return { w: 28, h: 28 };
    if (kind === 'broken_vessel') return { w: 26, h: 26 };
    if (kind === 'husk') return { w: 18, h: 22 };
    if (kind === 'aspid') return { w: 16, h: 14 };
    if (kind === 'vengefly') return { w: 14, h: 12 };
    return { w: 14, h: 10 };
  }

  private renderWaveTransition(ctx: CanvasRenderingContext2D) {
    if (this.phase !== 'PLAYING') return;

    if (this.waveDelayTimer > 0) {
      const progress = clamp(1 - this.waveDelayTimer / this.waveDelayDuration, 0, 1);

      // Phase 1: Radiant floor Soul portal ring + vertical ascending beam curtain (matching image_e5d0f1ed.png!)
      if (progress < 0.72) {
        const waveT = clamp(progress / 0.72, 0, 1);
        const fadeOut = waveT < 0.15 ? waveT / 0.15 : 1 - clamp((waveT - 0.35) / 0.65, 0, 1);
        const cx = GAME_WIDTH / 2;
        const cy = 238.5;
        const rx = 28 + Math.sin(waveT * Math.PI * 0.7) * 26;
        const ry = 4.5 + Math.sin(waveT * Math.PI * 0.7) * 3.5;

        ctx.save();
        // Upward volumetric cyan-white beam curtain rising from the floor portal ring
        const beamH = 68;
        const beamGrad = ctx.createLinearGradient(0, cy - beamH, 0, cy + 4);
        beamGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
        beamGrad.addColorStop(0.55, `rgba(125, 211, 252, ${(0.22 * fadeOut).toFixed(3)})`);
        beamGrad.addColorStop(1, `rgba(224, 242, 254, ${(0.45 * fadeOut).toFixed(3)})`);
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(cx - rx * 0.92, cy - beamH);
        ctx.lineTo(cx + rx * 0.92, cy - beamH);
        ctx.lineTo(cx + rx * 1.05, cy);
        ctx.lineTo(cx - rx * 1.05, cy);
        ctx.closePath();
        ctx.fill();

        // Soft floor radial bloom beneath portal ring
        const floorGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx * 1.35);
        floorGlow.addColorStop(0, `rgba(255, 255, 255, ${(0.55 * fadeOut).toFixed(3)})`);
        floorGlow.addColorStop(0.45, `rgba(125, 211, 252, ${(0.34 * fadeOut).toFixed(3)})`);
        floorGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = floorGlow;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 1.35, ry * 2.4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Double luminous portal rings on the floor
        ctx.globalAlpha = 0.85 * fadeOut;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 1.02, ry * 1.04, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 0.98 * fadeOut;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.94, ry * 0.92, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Outer expanding shockwave ripple
        if (waveT < 0.55) {
          const expT = waveT / 0.55;
          ctx.globalAlpha = (1 - expT) * 0.55;
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 28 + expT * 185, 4 + expT * 18, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Phase 2: Contracting Amber / Crimson Spawn Telegraph Portals at exact spawn points
      if (progress >= 0.4 && this.upcomingWaveSpawns.length > 0) {
        const telT = clamp((progress - 0.4) / 0.6, 0, 1);
        for (const s of this.upcomingWaveSpawns) {
          const dim = this.getEnemyPreviewSize(s.kind);
          const cx = s.x + dim.w / 2;
          const cy = s.y + dim.h / 2;
          const isBoss = isBossKind(s.kind);
          const baseRadius = isBoss ? 24 : 11;
          const outerR = baseRadius * (1.5 - 0.65 * telT);
          const innerR = Math.max(2, baseRadius * 0.45 * telT);

          ctx.save();
          if (isBoss) {
            ctx.globalAlpha = 0.22 + telT * 0.28;
            ctx.fillStyle = '#ff6d00';
            ctx.fillRect(cx - 5, 16, 10, Math.max(8, cy - 16));
            ctx.globalAlpha = 0.4 + telT * 0.4;
            ctx.fillStyle = '#ffd166';
            ctx.fillRect(cx - 1, 16, 2, Math.max(8, cy - 16));
          }

          ctx.globalAlpha = 0.35 + telT * 0.55;
          ctx.fillStyle = isBoss ? 'rgba(239, 68, 68, 0.28)' : 'rgba(255, 123, 0, 0.24)';
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = isBoss ? '#ff6d00' : '#ffd166';
          ctx.lineWidth = isBoss ? 1.6 : 1.1;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, this.globalTime * 5.5, this.globalTime * 5.5 + Math.PI * 1.45);
          ctx.stroke();

          ctx.strokeStyle = isBoss ? '#ffd166' : '#fff3b0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(
            cx,
            cy,
            Math.max(2, outerR * 0.62),
            -this.globalTime * 7.5,
            -this.globalTime * 7.5 + Math.PI * 1.25
          );
          ctx.stroke();

          const sparkDist = (1 - telT) * outerR + 2;
          ctx.fillStyle = isBoss ? '#fde68a' : '#ffffff';
          for (let k = 0; k < 4; k++) {
            const ang = this.globalTime * 3.5 + (k * Math.PI) / 2;
            const sx = cx + Math.cos(ang) * sparkDist;
            const sy = cy + Math.sin(ang) * sparkDist;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.1, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.globalAlpha = 0.75 + telT * 0.25;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx, cy, innerR * 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Phase 3: Arena-wide flash ring right as the new wave materializes
    if (this.waveSpawnFlashTimer > 0) {
      const t = clamp(1 - this.waveSpawnFlashTimer / this.waveSpawnFlashDuration, 0, 1);
      const isBossWave = this.enemies.some((e) => isBossKind(e.kind));
      ctx.save();
      ctx.globalAlpha = (1 - t) * (isBossWave ? 0.32 : 0.2);
      ctx.strokeStyle = isBossWave ? '#ff7b00' : '#bae6fd';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      ctx.restore();
    }
  }

  private getMistPuffSprite(mistRgb: string): HTMLCanvasElement {
    const cached = this.mistPuffCache.get(mistRgb);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 80;
    const mctx = canvas.getContext('2d')!;
    mctx.save();
    mctx.translate(80, 40);
    mctx.scale(2, 1);
    const g = mctx.createRadialGradient(0, 0, 2, 0, 0, 40);
    g.addColorStop(0, `rgba(${mistRgb}, 0.9)`);
    g.addColorStop(0.38, `rgba(${mistRgb}, 0.45)`);
    g.addColorStop(0.72, `rgba(${mistRgb}, 0.14)`);
    g.addColorStop(1, `rgba(${mistRgb}, 0)`);
    mctx.fillStyle = g;
    mctx.beginPath();
    mctx.arc(0, 0, 40, 0, Math.PI * 2);
    mctx.fill();
    mctx.restore();

    this.mistPuffCache.set(mistRgb, canvas);
    return canvas;
  }

  private renderBackgroundMist(
    ctx: CanvasRenderingContext2D,
    mistRgb: string,
    depthBand: 'far' | 'mid',
    isTitle: boolean
  ) {
    const puff = this.getMistPuffSprite(mistRgb);
    const t = this.globalTime;
    const minX = -PARALLAX_BLEED_X - 130;
    const spanW = GAME_WIDTH + PARALLAX_BLEED_X * 2 + 260;

    ctx.save();
    if (depthBand === 'far') {
      // Soft atmospheric depth veil separating distant walls from midground arches
      const veil = ctx.createLinearGradient(0, 26, 0, GAME_HEIGHT + PARALLAX_BLEED_Y);
      veil.addColorStop(0, `rgba(${mistRgb}, 0.02)`);
      veil.addColorStop(0.42, `rgba(${mistRgb}, ${isTitle ? 0.07 : 0.085})`);
      veil.addColorStop(0.82, `rgba(${mistRgb}, ${isTitle ? 0.11 : 0.13})`);
      veil.addColorStop(1, `rgba(${mistRgb}, 0.05)`);
      ctx.fillStyle = veil;
      ctx.fillRect(
        -PARALLAX_BLEED_X,
        -PARALLAX_BLEED_Y,
        GAME_WIDTH + PARALLAX_BLEED_X * 2,
        GAME_HEIGHT + PARALLAX_BLEED_Y * 2
      );

      const farLayers = [
        { y: 92, w: 220, h: 56, speed: 5.2, phase: 0, alpha: 0.095 },
        { y: 128, w: 250, h: 64, speed: 6.4, phase: 135, alpha: 0.11 },
        { y: 162, w: 210, h: 54, speed: 4.6, phase: 270, alpha: 0.105 },
        { y: 194, w: 260, h: 66, speed: 7.1, phase: 405, alpha: 0.125 },
        { y: 216, w: 230, h: 58, speed: 5.8, phase: 540, alpha: 0.12 },
        { y: 146, w: 190, h: 48, speed: 8.0, phase: 675, alpha: 0.085 },
      ];

      for (let i = 0; i < farLayers.length; i++) {
        const cfg = farLayers[i];
        const x = minX + ((t * cfg.speed + cfg.phase) % spanW);
        const bobY = cfg.y + Math.sin(t * (0.28 + i * 0.05) + i * 1.7) * 5.5;
        const pulse = 0.88 + 0.12 * Math.sin(t * 0.42 + i * 2.1);
        ctx.globalAlpha = cfg.alpha * (isTitle ? 0.92 : 1) * pulse;
        ctx.drawImage(puff, x - cfg.w / 2, bobY - cfg.h / 2, cfg.w, cfg.h);
      }
    } else {
      // Mid-depth counter-drifting wisps flowing behind platforms & in front of distant arches
      const midLayers = [
        { y: 112, w: 185, h: 38, speed: 8.8, phase: 70, alpha: 0.068 },
        { y: 150, w: 215, h: 44, speed: 10.6, phase: 220, alpha: 0.082 },
        { y: 184, w: 235, h: 48, speed: 9.4, phase: 390, alpha: 0.09 },
        { y: 212, w: 205, h: 42, speed: 11.8, phase: 530, alpha: 0.095 },
        { y: 132, w: 170, h: 34, speed: 7.9, phase: 660, alpha: 0.065 },
      ];

      for (let i = 0; i < midLayers.length; i++) {
        const cfg = midLayers[i];
        const raw = (cfg.phase - t * cfg.speed) % spanW;
        const wrapped = raw < 0 ? raw + spanW : raw;
        const x = minX + wrapped;
        const bobY = cfg.y + Math.cos(t * (0.34 + i * 0.06) + i * 1.9) * 4.5;
        const pulse = 0.86 + 0.14 * Math.sin(t * 0.55 + i * 1.4);
        ctx.globalAlpha = cfg.alpha * (isTitle ? 0.88 : 1) * pulse;
        ctx.drawImage(puff, x - cfg.w / 2, bobY - cfg.h / 2, cfg.w, cfg.h);
      }
    }
    ctx.restore();
  }

  private renderGroundMist(ctx: CanvasRenderingContext2D, mistRgb: string) {
    ctx.save();
    // Base low horizon mist gradient hugging the stone floor
    const baseMist = ctx.createLinearGradient(0, 185, 0, 260);
    baseMist.addColorStop(0, `rgba(${mistRgb}, 0)`);
    baseMist.addColorStop(0.45, `rgba(${mistRgb}, 0.14)`);
    baseMist.addColorStop(0.82, `rgba(${mistRgb}, 0.24)`);
    baseMist.addColorStop(1, `rgba(${mistRgb}, 0.08)`);
    ctx.fillStyle = baseMist;
    ctx.fillRect(16, 185, GAME_WIDTH - 32, 75);

    // Drifting billowing fog plumes across the lower floor
    for (let i = 0; i < 6; i++) {
      const drift = ((this.globalTime * (7 + i * 1.4) + i * 95) % (GAME_WIDTH + 140)) - 70;
      const py = 224 + Math.sin(this.globalTime * 0.8 + i) * 5;
      const rx = 74 + (i % 3) * 20;
      const ry = 20 + (i % 2) * 6;
      const g = ctx.createRadialGradient(drift, py, 2, drift, py, rx);
      g.addColorStop(0, `rgba(${mistRgb}, 0.16)`);
      g.addColorStop(0.6, `rgba(${mistRgb}, 0.06)`);
      g.addColorStop(1, `rgba(${mistRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(drift, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderOrganicAbyssLighting(
    ctx: CanvasRenderingContext2D,
    theme: ChapterThemeId,
    atm: ThemeAtmosphere,
    isTitle: boolean
  ) {
    const t = this.globalTime;
    const primaryRgb =
      theme === 'abyss'
        ? '42, 168, 232'
        : theme === 'fungal'
          ? '52, 211, 153'
          : theme === 'sanctuary'
            ? '192, 132, 252'
            : '253, 224, 71';
    const secondaryRgb =
      theme === 'abyss'
        ? '79, 118, 228'
        : theme === 'fungal'
          ? atm.lanternHaloRgb
          : theme === 'sanctuary'
            ? '244, 114, 182'
            : atm.shaftSecondaryRgb;

    const nodes = [
      { cx: 88, cy: 138, rx: 112, ry: 74, freq: 0.42, phase: 0.2, dx: 9, dy: 6, rgb: primaryRgb, alpha: 0.14 },
      { cx: 242, cy: 108, rx: 138, ry: 88, freq: 0.34, phase: 1.85, dx: 12, dy: 7, rgb: secondaryRgb, alpha: 0.13 },
      { cx: 392, cy: 144, rx: 108, ry: 72, freq: 0.48, phase: 3.4, dx: 8, dy: 5, rgb: primaryRgb, alpha: 0.14 },
      { cx: 240, cy: 204, rx: 170, ry: 52, freq: 0.56, phase: 4.9, dx: 10, dy: 4, rgb: atm.lanternHaloRgb, alpha: 0.1 },
    ];

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'screen';
    const titleFactor = isTitle ? 0.88 : 1;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const wave = 0.5 + 0.5 * Math.sin(t * n.freq + n.phase);
      const secondaryWave = 0.5 + 0.5 * Math.cos(t * (n.freq * 0.67) + i * 1.3);
      const pulseScale = 0.88 + wave * 0.26;
      const alpha = n.alpha * (0.55 + wave * 0.6) * titleFactor;
      const x = n.cx + Math.sin(t * 0.23 + n.phase) * n.dx;
      const y = n.cy + Math.cos(t * 0.19 + n.phase) * n.dy;
      const r = Math.max(n.rx, n.ry) * pulseScale;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(n.rx / Math.max(n.rx, n.ry), n.ry / Math.max(n.rx, n.ry));
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
      grad.addColorStop(0, `rgba(${n.rgb}, ${(alpha * (0.9 + secondaryWave * 0.2)).toFixed(3)})`);
      grad.addColorStop(0.48, `rgba(${n.rgb}, ${(alpha * 0.44).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${n.rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D) {
    const isTitle = this.phase === 'TITLE_MENU';
    const sprites = getSprites();
    const activeTheme = isTitle ? 'abyss' : this.getActiveTheme();
    const atm = getThemeAtmosphere(activeTheme);
    const titleLayers = isTitle ? getTitleMenuLayers() : null;
    const stageBackdrop = isTitle ? null : getParallaxBackdrop(activeTheme);
    const fgStage = isTitle ? titleLayers!.foreground : this.getActiveBackground();

    ctx.save();
    ctx.scale(RENDER_SCALE, RENDER_SCALE);
    ctx.imageSmoothingEnabled = false;

    const zoom = isTitle
      ? 1.045 + Math.sin(this.globalTime * 0.24) * 0.012
      : 1.06;
    const camX = isTitle
      ? -Math.sin(this.globalTime * 0.31) * 6.5
      : this.camX;
    const camY = isTitle
      ? -Math.cos(this.globalTime * 0.22) * 2.8
      : this.camY;
    const sx = !isTitle && this.shakeTimer > 0
      ? (Math.random() - 0.5) * 2 * Math.min(3.2, this.shakeMagnitude)
      : 0;
    const sy = !isTitle && this.shakeTimer > 0
      ? (Math.random() - 0.5) * 2 * Math.min(2.8, this.shakeMagnitude)
      : 0;
    const blurVx = isTitle ? 0 : this.camVelX;
    const blurVy = isTitle ? 0 : this.camVelY;

    const drawWithParallax = (factor: number, fn: () => void) => {
      ctx.save();
      ctx.translate(
        GAME_WIDTH / 2 - camX * factor * zoom + sx * factor,
        GAME_HEIGHT / 2 - camY * factor * zoom + sy * factor
      );
      ctx.scale(zoom, zoom);
      ctx.translate(-GAME_WIDTH / 2, -GAME_HEIGHT / 2);
      fn();
      ctx.restore();
    };

    // 1. Far Distant Backdrop Layer (moves slowest: 0.18x of gameplay plane, subtle blur at peak speed)
    const farCanvas = isTitle ? titleLayers!.far : stageBackdrop!.far;
    drawWithParallax(0.18, () => {
      this.renderParallaxCanvasWithMotionBlur(ctx, farCanvas, 0.18, blurVx, blurVy, true);
    });

    // 1.15. Deep Background Atmospheric Dust (0.21x depth: drifting across far masonry for depth separation)
    const shaftCenters = isTitle || activeTheme === 'abyss' ? [92, 240, 388] : [88, 240, 392];
    drawWithParallax(0.21, () => {
      this.renderAtmosphericDust(ctx, 'deep', 0.21, blurVx, blurVy, shaftCenters);
    });

    // 1.3. Slow Organic Pulsing Abyssal Lighting Layer (0.23x depth: breathing bioluminescent cavern aura)
    drawWithParallax(0.23, () => {
      this.renderOrganicAbyssLighting(ctx, activeTheme, atm, isTitle);
    });

    // 1.5. Deep Drifting Background Mist Veil (0.26x depth)
    drawWithParallax(0.26, () => {
      ctx.imageSmoothingEnabled = true;
      this.renderBackgroundMist(ctx, atm.mistRgb, 'far', isTitle);
    });

    // 1.8. Distant Chapter Weather Particles (0.28x depth: far snow/dust/spores with parallax streaks)
    drawWithParallax(0.28, () => {
      this.renderWeatherParticles(ctx, 'far', 0.28, blurVx, blurVy);
    });

    // 2. Volumetric Cathedral Light Shafts & Twinkling Starlight Dust (0.34x depth)
    drawWithParallax(0.34, () => {
      const shaftBlurDx = clamp(-blurVx * 0.34 * 0.11, -3.2, 3.2);
      const shaftBlurIntensity = clamp((Math.abs(blurVx) * 0.34 - 2.4) / 11, 0, 1);
      for (let i = 0; i < shaftCenters.length; i++) {
        const sway = isTitle ? Math.sin(this.globalTime * 0.45 + i * 1.1) * 2.5 : 0;
        const cx = shaftCenters[i] + sway;
        const pulse = 1 + Math.sin(this.globalTime * 0.85 + i * 1.5) * 0.14;
        const beamTopW = isTitle ? (i === 1 ? 26 : 19) : i === 1 ? 22 : 17;
        const beamBotW = isTitle ? (i === 1 ? 58 : 44) : i === 1 ? 74 : 42;
        const beamAlphaScale = isTitle ? 1.28 : activeTheme === 'abyss' ? 1.18 : 1;

        if (shaftBlurIntensity > 0.05) {
          const smearGrad = ctx.createLinearGradient(0, 14, 0, 240);
          smearGrad.addColorStop(0, `rgba(${atm.shaftRgb}, ${(0.11 * shaftBlurIntensity * beamAlphaScale).toFixed(3)})`);
          smearGrad.addColorStop(1, `rgba(${atm.shaftSecondaryRgb}, 0)`);
          ctx.fillStyle = smearGrad;
          ctx.beginPath();
          ctx.moveTo(cx + shaftBlurDx - beamTopW * 1.1, 14);
          ctx.lineTo(cx + shaftBlurDx + beamTopW * 1.1, 14);
          ctx.lineTo(cx + shaftBlurDx + beamBotW * 1.08, 240);
          ctx.lineTo(cx + shaftBlurDx - beamBotW * 1.08, 240);
          ctx.closePath();
          ctx.fill();
        }

        const beamGrad = ctx.createLinearGradient(0, 14, 0, 240);
        beamGrad.addColorStop(0, `rgba(${atm.shaftRgb}, ${(0.24 * pulse * beamAlphaScale).toFixed(3)})`);
        beamGrad.addColorStop(0.45, `rgba(${atm.shaftSecondaryRgb}, ${(0.12 * pulse * beamAlphaScale).toFixed(3)})`);
        beamGrad.addColorStop(1, `rgba(${atm.shaftSecondaryRgb}, 0)`);

        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(cx - beamTopW, 14);
        ctx.lineTo(cx + beamTopW, 14);
        ctx.lineTo(cx + beamBotW, 240);
        ctx.lineTo(cx - beamBotW, 240);
        ctx.closePath();
        ctx.fill();

        const coreGrad = ctx.createLinearGradient(0, 14, 0, 225);
        coreGrad.addColorStop(0, `rgba(${atm.shaftRgb}, ${(0.18 * pulse * beamAlphaScale).toFixed(3)})`);
        coreGrad.addColorStop(0.6, `rgba(${atm.shaftRgb}, ${(0.06 * pulse * beamAlphaScale).toFixed(3)})`);
        coreGrad.addColorStop(1, `rgba(${atm.shaftRgb}, 0)`);
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.moveTo(cx - beamTopW * 0.46, 14);
        ctx.lineTo(cx + beamTopW * 0.46, 14);
        ctx.lineTo(cx + beamBotW * 0.44, 225);
        ctx.lineTo(cx - beamBotW * 0.44, 225);
        ctx.closePath();
        ctx.fill();

        if (!isTitle && activeTheme === 'abyss' && i === 1) {
          for (const skew of [-34, -14, 14, 34]) {
            const subGrad = ctx.createLinearGradient(cx, 16, cx + skew * 1.4, 190);
            subGrad.addColorStop(0, `rgba(${atm.shaftRgb}, ${(0.11 * pulse).toFixed(3)})`);
            subGrad.addColorStop(1, `rgba(${atm.shaftRgb}, 0)`);
            ctx.fillStyle = subGrad;
            ctx.beginPath();
            ctx.moveTo(cx - 5, 16);
            ctx.lineTo(cx + 5, 16);
            ctx.lineTo(cx + skew * 1.45 + 10, 195);
            ctx.lineTo(cx + skew * 1.45 - 10, 195);
            ctx.closePath();
            ctx.fill();
          }
        }

        if (isTitle || activeTheme === 'abyss') {
          const sparkleCount = isTitle ? 16 : 12;
          for (let s = 0; s < sparkleCount; s++) {
            const seed = i * 37.3 + s * 13.7;
            const speed = 2.6 + ((s * 7) % 5) * 0.75;
            const yNorm = (((seed * 19.3) % 208) + this.globalTime * speed) % 208;
            const py = 20 + yNorm;
            const tBeam = (py - 14) / 226;
            const halfW = (beamTopW + (beamBotW - beamTopW) * tBeam) * 0.88;
            const lane = Math.sin(seed * 2.13) * 0.86 + Math.sin(this.globalTime * 0.65 + seed) * 0.08;
            const px = cx + lane * halfW;
            const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(this.globalTime * (2.2 + (s % 4) * 0.65) + seed * 1.9));
            const rad = (0.45 + ((s * 3) % 5) * 0.14) * (0.75 + twinkle * 0.35);

            ctx.save();
            ctx.globalAlpha = twinkle * (isTitle ? 0.78 : 0.7) * (1 - tBeam * 0.28);
            ctx.fillStyle = s % 3 === 0 ? '#bae6fd' : '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
            if (s % 4 === 0) {
              ctx.globalAlpha *= 0.35;
              ctx.beginPath();
              ctx.arc(px, py, rad * 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }
    });

    // 2.6. Mid-Background Atmospheric Dust (0.40x depth: illuminated specks suspended behind midground pillars)
    drawWithParallax(0.4, () => {
      this.renderAtmosphericDust(ctx, 'recess', 0.4, blurVx, blurVy, shaftCenters);
    });

    // 3. Midground Architecture Layer (columns, arches, stalactites, distant ash: 0.48x depth with directional motion blur)
    const midCanvas = isTitle ? titleLayers!.mid : stageBackdrop!.mid;
    drawWithParallax(0.48, () => {
      this.renderParallaxCanvasWithMotionBlur(ctx, midCanvas, 0.48, blurVx, blurVy, false);
      ctx.imageSmoothingEnabled = true;

      if (isTitle) {
        for (let i = 0; i < LANTERN_POSITIONS.length; i++) {
          const l = LANTERN_POSITIONS[i];
          if (l.y < 120) continue;
          const pulse = 1 + Math.sin(this.globalTime * 3.8 + i * 1.7) * 0.14;
          const r = 34 * pulse;
          const halo = ctx.createRadialGradient(l.x + 0.5, l.y - 1, 1.5, l.x + 0.5, l.y - 1, r);
          halo.addColorStop(0, `rgba(${atm.lanternHaloRgb}, 0.6)`);
          halo.addColorStop(0.32, `rgba(${atm.lanternHaloRgb}, 0.24)`);
          halo.addColorStop(1, `rgba(${atm.lanternHaloRgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(l.x + 0.5, l.y - 1, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const midSpeed = Math.hypot(blurVx, blurVy) * 0.48;
      const midBlurInt = clamp((midSpeed - 2.6) / 14, 0, 1);
      const ashDx = midBlurInt > 0.04 ? clamp(-blurVx * 0.48 * 0.14, -3.2, 3.2) * midBlurInt : 0;
      const ashDy = midBlurInt > 0.04 ? clamp(-blurVy * 0.48 * 0.14, -2.0, 2.0) * midBlurInt : 0;

      for (const m of this.motes) {
        if (m.kind !== 'depth_ash') continue;
        const shimmer = Math.sin(m.phase * 1.7);
        const alpha = clamp(m.baseAlpha + shimmer * 0.08, 0.1, 0.45);
        if (midBlurInt > 0.08 && Math.hypot(ashDx, ashDy) > 0.5) {
          ctx.globalAlpha = alpha * 0.65;
          ctx.strokeStyle = m.color;
          ctx.lineWidth = Math.max(0.65, m.size * 0.9);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(m.x - ashDx, m.y - ashDy);
          ctx.lineTo(m.x + ashDx * 0.45, m.y + ashDy * 0.45);
          ctx.stroke();
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    });

    // 3.3. Midground Chapter Weather Particles (0.54x depth: snow, dust, spores, petals with parallax streaks)
    drawWithParallax(0.54, () => {
      this.renderWeatherParticles(ctx, 'mid', 0.54, blurVx, blurVy);
    });

    // 3.5. Mid-depth Drifting Background Mist Wisps (0.58x depth, behind foreground stage)
    drawWithParallax(0.58, () => {
      this.renderBackgroundMist(ctx, atm.mistRgb, 'mid', isTitle);
    });

    // 4. Primary Gameplay Plane (1.0x speed: crisp pixel-art foreground stage, braziers, player, enemies)
    ctx.save();
    ctx.translate(
      GAME_WIDTH / 2 - camX * zoom + sx,
      GAME_HEIGHT / 2 - camY * zoom + sy
    );
    ctx.scale(zoom, zoom);
    ctx.translate(-GAME_WIDTH / 2, -GAME_HEIGHT / 2);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fgStage, 0, 0, GAME_WIDTH, GAME_HEIGHT);

    if (!isTitle) {
      const stageLanterns = this.getActiveLanternPositions();
      for (let i = 0; i < stageLanterns.length; i++) {
        const l = stageLanterns[i];
        const pulse = 1 + Math.sin(this.globalTime * 3.8 + i * 1.7) * 0.14;
        const r = 34 * pulse;
        ctx.imageSmoothingEnabled = true;
        const halo = ctx.createRadialGradient(l.x + 0.5, l.y - 1, 1.5, l.x + 0.5, l.y - 1, r);
        halo.addColorStop(0, `rgba(${atm.lanternHaloRgb}, 0.6)`);
        halo.addColorStop(0.32, `rgba(${atm.lanternHaloRgb}, 0.24)`);
        halo.addColorStop(1, `rgba(${atm.lanternHaloRgb}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(l.x + 0.5, l.y - 1, r, 0, Math.PI * 2);
        ctx.fill();

        if (activeTheme === 'abyss') {
          const sway = Math.round(Math.sin(this.globalTime * 9.4 + i * 2.3) * 2) * 0.5;
          const tall = Math.round(Math.cos(this.globalTime * 11.2 + i * 1.7) * 2) * 0.5;
          const fx = l.x;
          const fy = l.y + 2;
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          // Crisp stepped pixel-art cyan spirit flame
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(fx - 2.5, fy - 3, 6, 3);
          ctx.fillRect(fx - 2 + sway * 0.5, fy - 5.5, 5, 2.5);
          ctx.fillRect(fx - 1 + sway, fy - 8 - tall, 3, 2.5 + tall);
          ctx.fillRect(fx + sway, fy - 10 - tall, 1.5, 2);

          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(fx - 1.5, fy - 3, 4, 2.5);
          ctx.fillRect(fx - 1 + sway * 0.5, fy - 5.5, 3, 2.5);
          ctx.fillRect(fx - 0.5 + sway, fy - 7.5 - tall * 0.5, 2, 2);

          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(fx - 0.5 + sway * 0.3, fy - 3.5, 2, 2.5);
          ctx.fillRect(fx + sway * 0.3, fy - 4.5, 1, 1);

          for (let sp = 0; sp < 3; sp++) {
            const cycle = (this.globalTime * (0.9 + sp * 0.28) + i * 0.4 + sp * 0.33) % 1;
            const ex = Math.round((l.x + 0.5 + Math.sin(cycle * 7 + sp * 2 + i) * 3.5) * 2) * 0.5;
            const ey = Math.round((l.y - 6 - cycle * 18) * 2) * 0.5;
            ctx.globalAlpha = (1 - cycle) * 0.85;
            ctx.fillStyle = sp === 0 ? '#ffffff' : '#7dd3fc';
            ctx.fillRect(ex, ey, 1, 1);
          }
          ctx.restore();
        }
      }
    } else {
      const altarPulse = 1 + Math.sin(this.globalTime * 2.6) * 0.16;
      const altarHalo = ctx.createRadialGradient(240, 226, 1, 240, 226, 22 * altarPulse);
      altarHalo.addColorStop(0, 'rgba(224, 242, 254, 0.55)');
      altarHalo.addColorStop(0.45, 'rgba(104, 214, 248, 0.24)');
      altarHalo.addColorStop(1, 'rgba(104, 214, 248, 0)');
      ctx.fillStyle = altarHalo;
      ctx.beginPath();
      ctx.arc(240, 226, 22 * altarPulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shallow Reflective Water Puddles & Expanding Ripple Particles
    this.renderWaterPuddles(ctx);
    this.renderWaterRipples(ctx);

    // Drifting Low Cavern Floor Mist
    this.renderGroundMist(ctx, atm.mistRgb);

    // Foreground Ambient Leaves, Wisps & Lumaflies
    for (const m of this.motes) {
      if (m.kind === 'depth_ash') continue;
      const shimmer = Math.sin(m.phase * 1.7);

      if (m.kind === 'falling_leaf') {
        const tilt = Math.cos(m.phase * 1.35);
        ctx.globalAlpha = clamp(m.baseAlpha + shimmer * 0.1, 0.14, 0.72);
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, 1.6, 0.85, tilt * 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const alpha = clamp(m.baseAlpha + shimmer * 0.18, 0.14, 0.88);
        const radius = m.size > 1 || m.kind === 'lantern_fly' ? 1.15 : 0.75;
        ctx.globalAlpha = alpha * 0.34;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, radius * 2.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(m.x, m.y, radius * 0.78, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (!isTitle) {
      // 3.5. Story Mode puzzles, conduits, gate, exit portal, dropped key & campfire
      if (this.isStoryMode()) {
        this.renderStoryElements(ctx);
        if (this.storyCampfirePos) {
          this.renderCampfire(ctx);
        }
      }

      // 3.6. Wave transition floor portal ring, soul sweep & spawn telegraph portals
      this.renderWaveTransition(ctx);

      // 4. Enemies & Boss (crisp pixel sprites over soft ground shadows)
      for (const e of this.enemies) {
        this.renderEnemy(ctx, e, sprites);
      }

      // 5. Player afterimages & Painterly Knight
      this.renderPlayer(ctx, sprites);

      // 6. Luminous Crescent Nail Slash Arc
      if (this.player.slashTimer > 0) {
        this.renderSlashArc(ctx);
      }
    }

    // 7. Projectiles
    for (const proj of this.projectiles) {
      if (proj.kind === 'vengeful_spirit') {
        const frame = Math.floor((this.globalTime + proj.id * 0.07) * 16) % 2;
        const sp = frame === 0 ? sprites.spirit_1 : sprites.spirit_2;
        const img = proj.vx >= 0 ? sp.normal : sp.flipped;
        const pcx = proj.x + proj.w / 2;
        const pcy = proj.y + proj.h / 2;

        const spiritGlow = ctx.createRadialGradient(pcx, pcy, 2, pcx, pcy, 15);
        spiritGlow.addColorStop(0, 'rgba(224, 242, 254, 0.6)');
        spiritGlow.addColorStop(0.5, 'rgba(125, 211, 252, 0.28)');
        spiritGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = spiritGlow;
        ctx.beginPath();
        ctx.arc(pcx, pcy, 15, 0, Math.PI * 2);
        ctx.fill();

        ctx.imageSmoothingEnabled = false;
        const drawX = Math.round(proj.x) - (proj.vx >= 0 ? 4 : 0);
        const drawY = Math.round(proj.y) - 1;
        ctx.drawImage(img, drawX, drawY);
        ctx.imageSmoothingEnabled = true;
      } else if (proj.kind === 'shockwave') {
        const sx = proj.x + proj.w / 2;
        const sy = proj.y + proj.h;
        const waveGlow = ctx.createRadialGradient(sx, sy - proj.h * 0.4, 2, sx, sy - proj.h * 0.4, 15);
        waveGlow.addColorStop(0, 'rgba(255, 237, 179, 0.65)');
        waveGlow.addColorStop(0.5, 'rgba(255, 119, 0, 0.3)');
        waveGlow.addColorStop(1, 'rgba(255, 119, 0, 0)');
        ctx.fillStyle = waveGlow;
        ctx.beginPath();
        ctx.arc(sx, sy - proj.h * 0.4, 15, 0, Math.PI * 2);
        ctx.fill();

        const dir = proj.vx >= 0 ? 1 : -1;
        ctx.fillStyle = '#ff6d00';
        ctx.beginPath();
        ctx.moveTo(sx - dir * 5, sy);
        ctx.quadraticCurveTo(sx + dir * 2, sy - proj.h * 1.1, sx + dir * 7, sy);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.moveTo(sx - dir * 2.5, sy);
        ctx.quadraticCurveTo(sx + dir * 1.5, sy - proj.h * 0.78, sx + dir * 4.5, sy);
        ctx.closePath();
        ctx.fill();
      } else {
        const ocx = proj.x + proj.w / 2;
        const ocy = proj.y + proj.h / 2;
        const orbGlow = ctx.createRadialGradient(ocx, ocy, 1, ocx, ocy, 9);
        orbGlow.addColorStop(0, 'rgba(255, 243, 176, 0.85)');
        orbGlow.addColorStop(0.45, 'rgba(255, 123, 0, 0.42)');
        orbGlow.addColorStop(1, 'rgba(255, 109, 0, 0)');
        ctx.fillStyle = orbGlow;
        ctx.beginPath();
        ctx.arc(ocx, ocy, 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ff6d00';
        ctx.beginPath();
        ctx.arc(ocx, ocy, proj.w * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(ocx - 0.6, ocy - 0.6, proj.w * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 8. Painterly Combat Particles (flares, streak sparks, dark angular shards, dust puffs)
    for (const pt of this.particles) {
      const a = clamp(pt.alpha, 0, 1);
      ctx.globalAlpha = a;
      if (pt.kind === 'flare') {
        const r = pt.size * (0.65 + (1 - a) * 0.75);
        const flareGrad = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, r);
        flareGrad.addColorStop(0, '#ffffff');
        flareGrad.addColorStop(0.38, pt.color);
        flareGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = flareGrad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'spark') {
        const speedMag = Math.hypot(pt.vx, pt.vy);
        const ang = speedMag > 8 ? Math.atan2(pt.vy, pt.vx) : (pt.angle ?? 0);
        const tail = Math.min(11, Math.max(3, pt.size * (1.4 + speedMag / 90)));
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(ang);
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-tail, 0);
        ctx.lineTo(1.5, 0);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(-tail * 0.45, 0);
        ctx.lineTo(1.2, 0);
        ctx.stroke();
        ctx.restore();
      } else if (pt.kind === 'shard') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.angle ?? 0);
        const s = pt.size;
        ctx.fillStyle = pt.color;
        ctx.strokeStyle = '#060810';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-s * 0.7, -s * 0.45);
        ctx.lineTo(s * 0.8, -s * 0.25);
        ctx.lineTo(s * 0.45, s * 0.65);
        ctx.lineTo(-s * 0.6, s * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (pt.kind === 'dust') {
        const progress = 1 - a;
        const r = pt.size * (0.72 + progress * 0.85);
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = a * 0.24;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = a * 0.48;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 0.88, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'glint') {
        const pulse = Math.sin(a * Math.PI);
        const arm = pt.size * (0.45 + pulse * 0.72);
        const inner = Math.max(0.65, arm * 0.24);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.angle ?? 0);

        ctx.globalAlpha = a * 0.34;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, arm * 0.68, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(0, -arm);
        ctx.lineTo(inner, -inner);
        ctx.lineTo(arm, 0);
        ctx.lineTo(inner, inner);
        ctx.lineTo(0, arm);
        ctx.lineTo(-inner, inner);
        ctx.lineTo(-arm, 0);
        ctx.lineTo(-inner, -inner);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.7, arm * 0.22), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.75, pt.size * 0.65), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    this.renderDashCollisionSparks(ctx);
    ctx.restore();

    // 9. Atmospheric Dark Border Vignette + Low-HP Crimson Pulse (screen-space)
    const vig = ctx.createRadialGradient(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH * 0.34,
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH * 0.66
    );
    vig.addColorStop(0, 'rgba(5, 7, 13, 0)');
    vig.addColorStop(1, 'rgba(4, 6, 12, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    if (this.player.hp === 1 && this.phase === 'PLAYING') {
      const pulse = 0.14 + Math.sin(this.globalTime * 7) * 0.06;
      ctx.strokeStyle = `rgba(220, 38, 38, ${pulse})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    }

    ctx.restore();

    // 10. Brief pulsing crimson screen feedback on player damage (screen-space, unaffected by shake)
    if (this.damageFlashTimer > 0 && (this.phase === 'PLAYING' || this.phase === 'GAME_OVER')) {
      const t = clamp(this.damageFlashTimer / this.damageFlashDuration, 0, 1);
      const elapsed = this.damageFlashDuration - this.damageFlashTimer;
      const pulse = 0.45 + 0.55 * Math.abs(Math.cos(elapsed * 18));
      const intensity = Math.pow(t, 0.72) * pulse;

      ctx.save();
      ctx.scale(RENDER_SCALE, RENDER_SCALE);
      const grad = ctx.createRadialGradient(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        64,
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH * 0.62
      );
      grad.addColorStop(0, `rgba(220, 38, 38, ${(0.14 * intensity).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(185, 28, 28, ${(0.34 * intensity).toFixed(3)})`);
      grad.addColorStop(1, `rgba(153, 27, 27, ${(0.62 * intensity).toFixed(3)})`);

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      ctx.strokeStyle = `rgba(248, 113, 113, ${(0.55 * intensity).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      ctx.restore();
    }
  }

  private renderCampfire(ctx: CanvasRenderingContext2D) {
    const cx = this.storyCampfirePos?.x ?? 240;
    const fy = this.storyCampfirePos?.y ?? 238;
    const flicker = Math.sin(this.globalTime * 12);
    const sway = Math.round(Math.sin(this.globalTime * 9) * 1.4);

    // Warm radial hearth glow across the floor and Knight
    const glowR = 54 + flicker * 4;
    const grad = ctx.createRadialGradient(cx, fy - 10, 4, cx, fy - 10, glowR);
    grad.addColorStop(0, 'rgba(251, 146, 60, 0.36)');
    grad.addColorStop(0.5, 'rgba(234, 88, 12, 0.16)');
    grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, fy - 10, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Stone ring & crossed charred logs
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 12, fy - 3, 24, 3);
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - 10, fy - 4, 5, 2);
    ctx.fillRect(cx + 5, fy - 4, 5, 2);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(cx - 8, fy - 6, 16, 4);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(cx - 6, fy - 7, 12, 2);

    // Crackling multi-layer pixel flame
    const tall = Math.round(13 + flicker * 2.5);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(cx - 6, fy - 12, 12, 7);
    ctx.fillRect(cx - 4 + sway, fy - 5 - tall, 8, tall);

    ctx.fillStyle = '#fb923c';
    ctx.fillRect(cx - 4, fy - 11, 8, 6);
    ctx.fillRect(cx - 3 + sway, fy - 4 - Math.round(tall * 0.8), 6, Math.round(tall * 0.75));

    ctx.fillStyle = '#fde047';
    ctx.fillRect(cx - 2, fy - 9, 4, 5);
    ctx.fillRect(cx - 1 + sway, fy - 4 - Math.round(tall * 0.52), 2, Math.round(tall * 0.5));

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1, fy - 7, 2, 3);

    // Crisp upward prompt glyph above campfire when player stands nearby
    if (this.phase === 'PLAYING' && this.storyNearCampfire) {
      const bob = Math.round(Math.sin(this.globalTime * 9) * 1.5);
      const py = fy - 32 + bob;
      ctx.fillStyle = '#050811';
      ctx.fillRect(cx - 6, py - 6, 12, 11);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(cx - 5, py - 5, 10, 1);
      ctx.fillRect(cx - 5, py + 3, 10, 1);
      ctx.fillRect(cx - 5, py - 5, 1, 9);
      ctx.fillRect(cx + 4, py - 5, 1, 9);
      // Up arrow pixel icon
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(cx - 1, py - 3, 2, 1);
      ctx.fillRect(cx - 2, py - 2, 4, 1);
      ctx.fillRect(cx - 3, py - 1, 6, 1);
      ctx.fillRect(cx - 1, py, 2, 2);
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, sprites: Record<string, SpriteSet>) {
    const p = this.player;
    const prevSmoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;

    // Dash Metroidvania shadow afterimages (layered dark void silhouettes + soft spectral rim)
    for (let i = 0; i < p.afterimages.length; i++) {
      const a = p.afterimages[i];
      const fade = clamp(a.alpha, 0, 1);
      const easeFade = fade * fade;
      const shadowSp =
        (a.shadowKey ? sprites[a.shadowKey] : undefined) ?? sprites.knight_dash_trail;
      const rimSp =
        (a.trailKey ? sprites[a.trailKey] : undefined) ?? sprites.knight_dash_trail;
      const footAdj = a.footAdjustY ?? 0;

      if (shadowSp) {
        const cx = a.x + p.w / 2;
        const cy = a.y + p.h / 2 + footAdj;
        const stretchX = 1 + (1 - fade) * 0.14;
        const squashY = 1 - (1 - fade) * 0.06;

        // Subtle atmospheric abyss shadow bloom behind the echo
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        const mist = ctx.createRadialGradient(cx, cy, 2, cx, cy, 15);
        mist.addColorStop(0, `rgba(6, 10, 22, ${(easeFade * 0.38).toFixed(3)})`);
        mist.addColorStop(0.55, `rgba(56, 189, 248, ${(easeFade * 0.14).toFixed(3)})`);
        mist.addColorStop(1, 'rgba(6, 10, 22, 0)');
        ctx.fillStyle = mist;
        ctx.beginPath();
        ctx.ellipse(cx - a.facing * 2, cy, 15 * stretchX, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Trailing spectral cyan silhouette rim offset slightly behind
        if (rimSp) {
          const rimImg = a.facing === 1 ? rimSp.normal : rimSp.flipped;
          const rx = Math.round(cx - a.facing * (1.2 + (1 - fade) * 1.5) - rimSp.w / 2);
          const ry = Math.round(a.y + p.h - rimSp.h + 1 + footAdj);
          ctx.save();
          ctx.globalAlpha = easeFade * 0.34;
          ctx.drawImage(rimImg, rx, ry, rimSp.w, rimSp.h);
          ctx.restore();
        }

        // Crisp dark void-shadow silhouette matching the Knight's exact dash frame
        const shadowImg = a.facing === 1 ? shadowSp.normal : shadowSp.flipped;
        const drawW = shadowSp.w * stretchX;
        const drawH = shadowSp.h * squashY;
        const tx = Math.round(cx - drawW / 2);
        const ty = Math.round(a.y + p.h - drawH + 1 + footAdj);
        ctx.save();
        ctx.globalAlpha = easeFade * 0.72;
        ctx.drawImage(shadowImg, tx, ty, drawW, drawH);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    // Focus Soul channeling aura, ground rune, contracting ring & orbiting Soul motes
    if (p.focusTimer > 0) {
      const progress = clamp(p.focusTimer / 0.62, 0, 1);
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      const footY = p.y + p.h;

      ctx.save();
      const colGrad = ctx.createLinearGradient(0, p.y - 16, 0, footY);
      colGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      colGrad.addColorStop(1, `rgba(186, 230, 253, ${(0.18 + progress * 0.25).toFixed(3)})`);
      ctx.fillStyle = colGrad;
      ctx.fillRect(cx - 9, p.y - 16, 18, p.h + 16);

      ctx.globalAlpha = 0.4 + progress * 0.55;
      ctx.strokeStyle = progress > 0.72 ? '#ffffff' : '#7dd3fc';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(cx, footY, 7 + progress * 9, 2 + progress * 1.4, 0, 0, Math.PI * 2);
      ctx.stroke();

      const gatherR = 22 - progress * 13 + Math.sin(this.globalTime * 22) * 0.8;
      ctx.globalAlpha = 0.35 + progress * 0.6;
      ctx.strokeStyle = progress > 0.75 ? '#ffffff' : '#bae6fd';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, gatherR, 0, Math.PI * 2);
      ctx.stroke();

      const orbitR = 17 - progress * 11;
      for (let m = 0; m < 4; m++) {
        const ang = this.globalTime * (7 + progress * 5) + (m * Math.PI) / 2;
        const mx = Math.round(cx + Math.cos(ang) * orbitR);
        const my = Math.round(cy + Math.sin(ang) * orbitR);
        ctx.globalAlpha = 0.8 + progress * 0.2;
        ctx.fillStyle = m % 2 === 0 ? '#ffffff' : '#7dd3fc';
        ctx.fillRect(mx - 1, my - 1, 2, 2);
      }
      ctx.restore();
    }

    // Soul Heal Completion Burst
    if (this.focusBurstTimer > 0) {
      const bt = clamp(1 - this.focusBurstTimer / this.focusBurstDuration, 0, 1);
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      ctx.save();
      ctx.globalAlpha = (1 - bt) * 0.9;
      ctx.strokeStyle = bt < 0.35 ? '#ffffff' : '#7dd3fc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, 7 + bt * 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Brief Soul recharge pulse rim
    if (this.soulAbsorbTimer > 0 && p.focusTimer <= 0) {
      const st = clamp(this.soulAbsorbTimer / 0.28, 0, 1);
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      ctx.save();
      ctx.globalAlpha = st * 0.55;
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 10 + (1 - st) * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Keep Knight visible during initial damage recoil (invulnTimer > 0.82), then blink
    if (p.invulnTimer > 0 && p.invulnTimer <= 0.82 && Math.floor(p.invulnTimer * 24) % 2 === 0) {
      ctx.imageSmoothingEnabled = prevSmoothing;
      return;
    }

    const inIntro = this.introTimer > 0;
    const introElapsed = this.introDuration - this.introTimer;

    // Abyssal / Soul emergence portal below central arch during opening descent
    if (inIntro && introElapsed < 0.5) {
      const portalAlpha =
        introElapsed < 0.1
          ? introElapsed / 0.1
          : introElapsed > 0.28
            ? clamp(1 - (introElapsed - 0.28) / 0.22, 0, 1)
            : 1;
      const portalScale =
        introElapsed < 0.12
          ? 0.4 + (introElapsed / 0.12) * 0.6
          : introElapsed > 0.28
            ? clamp(1 - (introElapsed - 0.28) / 0.22, 0.1, 1)
            : 1;
      ctx.save();
      ctx.globalAlpha = portalAlpha * 0.45;
      const riftGlow = ctx.createRadialGradient(240, 152, 2, 240, 152, 26 * portalScale);
      riftGlow.addColorStop(0, '#bae6fd');
      riftGlow.addColorStop(1, 'rgba(125, 211, 252, 0)');
      ctx.fillStyle = riftGlow;
      ctx.beginPath();
      ctx.arc(240, 152, 26 * portalScale, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = portalAlpha * 0.94;
      ctx.fillStyle = '#050812';
      ctx.beginPath();
      ctx.ellipse(240, 152, 16 * portalScale, 5 * portalScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(
        240,
        152,
        18 * portalScale,
        5.5 * portalScale,
        0,
        this.globalTime * 8,
        this.globalTime * 8 + Math.PI * 1.6
      );
      ctx.stroke();
      ctx.restore();
    }

    if (inIntro && introElapsed >= 0.42 && introElapsed < 0.8) {
      const ringProgress = clamp((introElapsed - 0.42) / 0.38, 0, 1);
      ctx.save();
      ctx.globalAlpha = (1 - ringProgress) * 0.85;
      ctx.strokeStyle = ringProgress < 0.35 ? '#ffffff' : '#7dd3fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(240, 238, 6 + ringProgress * 22, 1.5 + ringProgress * 2.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Select crisp pixel-art sprite key matching all 8 reference animation rows
    let spriteKey = 'knight_idle';
    let groundFootAdjustY = 0;

    if (p.invulnTimer > 0.82) {
      const dmgElapsed = 1.15 - p.invulnTimer;
      const dmgIdx = clamp(Math.floor((dmgElapsed / 0.33) * 4), 0, 3);
      spriteKey = `knight_damage_${dmgIdx + 1}`;
      groundFootAdjustY = p.onGround ? (dmgIdx === 0 || dmgIdx === 3 ? 3 : 2) : 0;
    } else if (p.dashTimer > 0) {
      const dashProg = clamp(1 - p.dashTimer / 0.15, 0, 0.999);
      const dashIdx = clamp(Math.floor(dashProg * 4), 0, 3);
      spriteKey = `knight_dash_${dashIdx + 1}`;
      groundFootAdjustY = p.onGround ? (dashIdx === 0 ? 2 : dashIdx === 3 ? 1 : 3) : 0;
    } else if (p.slashTimer > 0) {
      const slashProg = clamp(1 - p.slashTimer / 0.14, 0, 0.999);
      if (p.slashDir === 'up') {
        spriteKey = slashProg < 0.5 ? 'knight_slash_up' : 'knight_slash_up_2';
        groundFootAdjustY = p.onGround && slashProg < 0.5 ? 3 : 0;
      } else if (p.slashDir === 'down') {
        spriteKey = slashProg < 0.55 ? 'knight_slash_down' : 'knight_slash_down_2';
      } else {
        const atkIdx = clamp(Math.floor(slashProg * 4), 0, 3);
        spriteKey = `knight_attack_${atkIdx + 1}`;
      }
    } else if (p.focusTimer > 0) {
      const focusIdx = Math.floor(this.globalTime * 10) % 2;
      spriteKey = focusIdx === 0 ? 'knight_focus_1' : 'knight_focus_2';
      groundFootAdjustY = p.onGround ? 1 : 0;
    } else if (p.castTimer > 0.06) {
      spriteKey = 'knight_cast';
      groundFootAdjustY = p.onGround ? 2 : 0;
    } else if (p.doubleJumpTimer > 0) {
      const dblProg = clamp(1 - p.doubleJumpTimer / 0.28, 0, 0.999);
      const dblIdx = clamp(Math.floor(dblProg * 4), 0, 3);
      spriteKey = `knight_dbl_${dblIdx + 1}`;
    } else if (!p.onGround) {
      if (p.jumpSquashTimer > 0) {
        spriteKey = 'knight_jump_1';
      } else if (p.vy < -45) {
        spriteKey = 'knight_jump_2';
      } else if (p.vy <= 45) {
        spriteKey = 'knight_jump_3';
      } else {
        spriteKey = 'knight_jump_4';
      }
    } else if (p.landSquashTimer > 0) {
      spriteKey = 'knight_jump_1';
    } else if (Math.abs(p.vx) > 104) {
      const runIdx = Math.floor(p.walkCycle / 1.45) % 4;
      spriteKey = `knight_run_${runIdx + 1}`;
    } else if (Math.abs(p.vx) > 8) {
      const walkIdx = Math.floor(p.walkCycle / 1.45) % 4;
      spriteKey = `knight_walk_${walkIdx + 1}`;
    } else {
      const idleIdx = Math.floor(p.animTime * 3.8) % 4;
      spriteKey = idleIdx === 0 ? 'knight_idle' : `knight_idle_${idleIdx + 1}`;
    }

    const sp = sprites[spriteKey] ?? sprites.knight_idle;
    const focusJitterX =
      p.focusTimer > 0 && clamp(p.focusTimer / 0.62, 0, 1) > 0.72
        ? Math.round(Math.sin(this.globalTime * 64))
        : 0;
    const centerX = Math.round(p.x + p.w / 2) + focusJitterX;
    const footY = Math.round(p.y + p.h);

    // Subtle crisp ground contact shadow when grounded
    if (p.onGround) {
      ctx.save();
      ctx.fillStyle = 'rgba(4, 6, 12, 0.5)';
      ctx.fillRect(centerX - 6, footY - 1, 12, 2);
      ctx.fillRect(centerX - 4, footY - 2, 8, 1);
      ctx.restore();
    }

    const img = p.facing === 1 ? sp.normal : sp.flipped;
    const drawX = Math.round(centerX - sp.w / 2);
    const drawY = Math.round(footY - sp.h + 1 + groundFootAdjustY);
    ctx.drawImage(img, drawX, drawY);

    // Crisp Nail-draw glint during opening stance
    if (inIntro && introElapsed >= 0.68 && introElapsed < 0.86) {
      const glintT = clamp((introElapsed - 0.68) / 0.18, 0, 1);
      const glintAlpha = Math.sin(glintT * Math.PI);
      const gx = Math.round(p.x + p.w + 8);
      const gy = Math.round(p.y + 8);
      const arm = Math.round(2 + glintAlpha * 4);
      ctx.save();
      ctx.globalAlpha = glintAlpha;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - arm, gy, arm * 2 + 1, 1);
      ctx.fillRect(gx, gy - arm, 1, arm * 2 + 1);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(gx - 1, gy - 1, 3, 3);
      ctx.restore();
    }

    // Vengeful Spirit cast muzzle flash ring & energy flare
    if (p.castTimer > 0.06) {
      const castProgress = clamp((0.2 - p.castTimer) / 0.14, 0, 1);
      const mx = Math.round(p.x + (p.facing > 0 ? p.w + 3 : -3));
      const my = Math.round(p.y + 9);
      ctx.save();
      ctx.globalAlpha = (1 - castProgress) * 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(mx, my, 2 + castProgress * 4, 4 + castProgress * 6, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(mx - 1, my - 1, 2, 2);
      ctx.restore();
    }

    ctx.imageSmoothingEnabled = prevSmoothing;

    // Dynamic Pogo-ready pixel indicator above Knight when positioned over spikes
    if (this.phase !== 'CAMPFIRE') {
      const pogoHazard = !inIntro ? this.getPogoTargetHazard() : null;
      if (pogoHazard) {
        this.renderPogoIndicator(ctx, pogoHazard);
      } else if (!inIntro && this.shouldShowPogoAirHint()) {
        this.renderPogoEncourageArrow(ctx);
      }
    }
  }

  private renderPogoIndicator(ctx: CanvasRenderingContext2D, hazard: Rect) {
    const p = this.player;
    const cx = Math.round(p.x + p.w / 2);
    const bob = Math.round(Math.sin(this.globalTime * 15) * 1.5);
    const topY = Math.round(p.y - 13 + bob);
    const pulse = 0.72 + Math.sin(this.globalTime * 18) * 0.28;

    ctx.save();
    ctx.globalAlpha = pulse;

    // Dark pixel backing for crisp contrast against cavern arches
    ctx.fillStyle = '#05070d';
    ctx.fillRect(cx - 2, topY - 1, 4, 5);
    ctx.fillRect(cx - 4, topY + 3, 8, 2);
    ctx.fillRect(cx - 3, topY + 5, 6, 2);
    ctx.fillRect(cx - 2, topY + 7, 4, 2);
    ctx.fillRect(cx - 1, topY + 9, 2, 1);

    // Luminous cyan outer arrow / nail guard
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(cx - 1, topY, 2, 4);
    ctx.fillRect(cx - 3, topY + 4, 6, 1);
    ctx.fillRect(cx - 2, topY + 5, 4, 1);
    ctx.fillRect(cx - 1, topY + 6, 2, 2);

    // Bright white pixel core
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1, topY + 1, 2, 3);
    ctx.fillRect(cx - 1, topY + 4, 2, 2);

    // Subtle target glint directly over the spike tips beneath the Knight
    const targetX = clamp(cx - 5, hazard.x + 1, hazard.x + hazard.w - 11);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(targetX, hazard.y - 2, 10, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(targetX + 3, hazard.y - 2, 4, 1);

    ctx.restore();
  }

  private renderPogoEncourageArrow(ctx: CanvasRenderingContext2D) {
    const p = this.player;
    const cx = Math.round(p.x + p.w / 2);
    const downBounce = Math.round(Math.abs(Math.sin(this.globalTime * 7.5)) * 2.4);
    const topY = Math.max(4, Math.round(p.y - 13 + downBounce));
    const fade = clamp(this.pogoEncourageAirRemaining / 2, 0, 1);
    const pulse = (0.72 + Math.sin(this.globalTime * 14) * 0.28) * fade;

    ctx.save();
    ctx.globalAlpha = pulse;

    // 1px dark contrast backing so the small arrow reads cleanly over cavern backgrounds
    ctx.fillStyle = '#05070d';
    ctx.fillRect(cx - 2, topY - 1, 4, 4);
    ctx.fillRect(cx - 4, topY + 2, 8, 2);
    ctx.fillRect(cx - 3, topY + 4, 6, 2);
    ctx.fillRect(cx - 2, topY + 6, 4, 2);
    ctx.fillRect(cx - 1, topY + 8, 2, 1);

    // Luminous Soul-cyan downward arrow shaft & head
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(cx - 1, topY, 2, 3);
    ctx.fillRect(cx - 3, topY + 3, 6, 1);
    ctx.fillRect(cx - 2, topY + 4, 4, 2);
    ctx.fillRect(cx - 1, topY + 6, 2, 2);

    // Bright white pixel core
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1, topY + 1, 2, 3);
    ctx.fillRect(cx - 1, topY + 4, 2, 1);

    ctx.restore();
  }

  private renderEnemy(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    sprites: Record<string, SpriteSet>
  ) {
    let sprite: SpriteSet = sprites.crawlid_1;
    if (e.kind === 'crawlid') {
      sprite = Math.floor(e.animTime * 8) % 2 === 0 ? sprites.crawlid_1 : sprites.crawlid_2;
    } else if (e.kind === 'vengefly') {
      sprite = Math.floor(e.animTime * 14) % 2 === 0 ? sprites.vengefly_1 : sprites.vengefly_2;
    } else if (e.kind === 'aspid') {
      sprite = Math.floor(e.animTime * 12) % 2 === 0 ? sprites.aspid_1 : sprites.aspid_2;
    } else if (e.kind === 'husk') {
      if (!e.onGround) {
        sprite = sprites.husk_leap;
      } else if ((e.windupTimer ?? 0) > 0) {
        sprite = sprites.husk_windup;
      } else if (Math.abs(e.vx) > 15) {
        sprite = Math.floor(e.animTime * 9) % 2 === 0 ? sprites.husk_walk_1 : sprites.husk_walk_2;
      } else {
        sprite = Math.floor(e.animTime * 2.6) % 2 === 0 ? sprites.husk_1 : sprites.husk_2;
      }
    } else if (e.kind === 'boss') {
      if (e.bossState === 'staggered') {
        sprite = Math.floor(e.animTime * 5) % 2 === 0 ? sprites.boss_stagger : sprites.boss_stagger_2;
      } else if (e.bossState === 'windup_jump') {
        sprite = Math.floor(e.animTime * 14) % 2 === 0 ? sprites.boss_windup : sprites.boss_windup_2;
      } else if (e.bossState === 'windup_dash') {
        sprite = sprites.boss_dash_windup;
      } else if (e.bossState === 'windup_rain') {
        sprite =
          Math.floor(e.animTime * 12) % 2 === 0 ? sprites.boss_rain_call : sprites.boss_windup_2;
      } else if (e.bossState === 'jumping') {
        sprite = e.vy > 15 ? sprites.boss_fall_slam : sprites.boss_jump;
      } else if (e.bossState === 'dashing') {
        sprite = Math.floor(e.animTime * 12) % 2 === 0 ? sprites.boss_dash_1 : sprites.boss_dash_2;
      } else if (e.bossState === 'slam_recover') {
        sprite = e.aiTimer > 0.2 ? sprites.boss_slam : sprites.boss_slam_2;
      } else {
        sprite = Math.floor(e.animTime * 3) % 2 === 0 ? sprites.boss_idle : sprites.boss_idle_2;
      }
    } else if (e.kind === 'broken_vessel') {
      if (e.bossState === 'staggered') {
        sprite = sprites.bv_stagger;
      } else if (e.bossState === 'windup_dash' || e.bossState === 'windup_jump') {
        sprite = sprites.bv_windup;
      } else if (e.bossState === 'windup_rain') {
        sprite = sprites.bv_cast;
      } else if (e.bossState === 'dashing') {
        sprite = sprites.bv_dash;
      } else if (e.bossState === 'jumping') {
        sprite = sprites.bv_jump;
      } else {
        sprite = Math.floor(e.animTime * 4) % 2 === 0 ? sprites.bv_idle_1 : sprites.bv_idle_2;
      }
    } else if (e.kind === 'nailmaster') {
      const pfx = e.bossVariant === 'secondary' ? 'nm2_' : 'nm_';
      if (e.bossState === 'staggered') {
        sprite = sprites[`${pfx}stagger`];
      } else if (e.bossState === 'windup_dash' || e.bossState === 'windup_jump') {
        sprite = sprites[`${pfx}windup`];
      } else if (e.bossState === 'windup_rain' || e.bossState === 'slam_recover') {
        sprite = sprites[`${pfx}slash`];
      } else if (e.bossState === 'dashing') {
        sprite = sprites[`${pfx}dash`];
      } else if (e.bossState === 'jumping') {
        sprite = sprites[`${pfx}jump`];
      } else {
        sprite =
          Math.floor(e.animTime * 4) % 2 === 0 ? sprites[`${pfx}idle_1`] : sprites[`${pfx}idle_2`];
      }
    } else if (e.kind === 'hollow_vessel') {
      if (e.bossState === 'staggered') {
        sprite = sprites.hv_stagger;
      } else if (e.bossState === 'windup_dash' || e.bossState === 'windup_jump') {
        sprite = sprites.hv_windup;
      } else if (e.bossState === 'windup_rain') {
        sprite = sprites.hv_cast;
      } else if (e.bossState === 'dashing') {
        sprite = sprites.hv_lunge;
      } else if (e.bossState === 'jumping' || e.bossState === 'slam_recover') {
        sprite = sprites.hv_jump;
      } else {
        sprite = Math.floor(e.animTime * 3) % 2 === 0 ? sprites.hv_idle_1 : sprites.hv_idle_2;
      }
    }

    const eIsBoss = isBossKind(e.kind);
    const flash = e.flashTimer > 0;
    const img =
      e.facing >= 0
        ? flash
          ? sprite.flash
          : sprite.normal
        : flash
          ? sprite.flashFlipped
          : sprite.flipped;

    const ox =
      e.kind === 'boss'
        ? e.facing >= 0
          ? 6
          : sprite.w - e.w - 6
        : eIsBoss
          ? e.facing >= 0
            ? 3
            : sprite.w - e.w - 3
          : Math.round((sprite.w - e.w) / 2);
    const oy = Math.round(sprite.h - e.h);
    const jitterX =
      eIsBoss &&
      (e.bossState === 'windup_jump' ||
        e.bossState === 'windup_dash' ||
        e.bossState === 'windup_rain')
        ? Math.round(Math.sin(e.animTime * 58))
        : 0;

    // Boss windup, rain, dash, slam, and stagger visual cues
    if (eIsBoss) {
      const isWindup =
        e.bossState === 'windup_dash' ||
        e.bossState === 'windup_jump' ||
        e.bossState === 'windup_rain';
      const isEnraged = e.hp <= e.maxHp * 0.5 && e.bossState !== 'staggered';
      if (isWindup || isEnraged) {
        ctx.fillStyle = isWindup ? 'rgba(255, 115, 0, 0.24)' : 'rgba(255, 100, 0, 0.11)';
        ctx.beginPath();
        ctx.arc(
          Math.round(e.x + e.w / 2),
          Math.round(e.y + e.h / 2),
          isWindup ? 28 : 24,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      if (e.bossState === 'windup_rain') {
        const ringR = 16 + ((e.animTime * 36) % 18);
        const maceTopX = Math.round(e.x + (e.facing >= 0 ? e.w + 2 : -2));
        ctx.save();
        ctx.globalAlpha = 1 - (ringR - 16) / 18;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2), ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Ascending infection beacon column above raised mace
        ctx.globalAlpha = 0.25 + Math.sin(e.animTime * 22) * 0.12;
        ctx.fillStyle = '#ff9f1c';
        ctx.fillRect(maceTopX - 2, 0, 4, Math.max(8, Math.round(e.y)));
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(maceTopX - 1, 0, 2, Math.max(8, Math.round(e.y)));
        ctx.restore();
      } else if (e.bossState === 'dashing') {
        // Boss heavy charging ghost silhouettes & speed streaks
        for (const ghostIdx of [1, 2]) {
          const gx = Math.round(e.x - ox - e.facing * ghostIdx * 8);
          const gy = Math.round(e.y - oy);
          ctx.save();
          ctx.globalAlpha = ghostIdx === 1 ? 0.34 : 0.18;
          ctx.drawImage(img, gx, gy);
          ctx.restore();
        }
        const trailX = e.facing > 0 ? Math.round(e.x - 14) : Math.round(e.x + e.w + 4);
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(trailX, Math.round(e.y + 10), 12, 1);
        ctx.fillStyle = '#ff9f1c';
        ctx.fillRect(trailX - e.facing * 5, Math.round(e.y + 18), 14, 1);
        ctx.fillRect(trailX - e.facing * 2, Math.round(e.y + 27), 10, 1);
        ctx.restore();
      } else if (e.bossState === 'slam_recover' && e.aiTimer > 0.14) {
        const maceX = Math.round(e.x + (e.facing >= 0 ? e.w + 3 : -3));
        const groundY = Math.round(e.y + e.h);
        const expand = (0.45 - e.aiTimer) * 34;
        const alpha = clamp(e.aiTimer / 0.45, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(maceX, groundY - 2, 6 + expand, 2.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Heavy overhead mace/nail slam swing trail arc
        if (e.aiTimer > 0.24) {
          ctx.globalAlpha = clamp((e.aiTimer - 0.24) / 0.21, 0, 1) * 0.75;
          ctx.strokeStyle = '#fff3b0';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          if (e.facing >= 0) {
            ctx.arc(Math.round(e.x + e.w / 2), groundY - 8, 22, -Math.PI * 0.42, 0.08);
          } else {
            ctx.arc(Math.round(e.x + e.w / 2), groundY - 8, 22, Math.PI - 0.08, Math.PI * 1.42);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Subtle ground contact shadow beneath grounded enemies & bosses
    if (e.onGround) {
      ctx.save();
      ctx.fillStyle = 'rgba(4, 6, 12, 0.45)';
      ctx.beginPath();
      ctx.ellipse(e.x + e.w / 2, e.y + e.h + 0.3, e.w * 0.48, eIsBoss ? 3.2 : 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.imageSmoothingEnabled = false;
    if (eIsBoss) {
      let scaleX = 1;
      let scaleY = 1;
      if (e.bossState === 'idle') {
        const breathe = Math.sin(e.animTime * 3.2);
        scaleY = 1 + breathe * 0.025;
        scaleX = 1 - breathe * 0.015;
      } else if (e.bossState === 'windup_jump') {
        scaleY = 0.88 + Math.sin(e.animTime * 28) * 0.02;
        scaleX = 1.09;
      } else if (e.bossState === 'jumping') {
        if (e.vy < -90) {
          scaleX = 0.91;
          scaleY = 1.1;
        } else if (e.vy > 30) {
          scaleX = 0.94;
          scaleY = 1.06;
        }
      } else if (e.bossState === 'slam_recover') {
        const squash = clamp(e.aiTimer / 0.35, 0, 1);
        scaleY = 1 - squash * 0.16;
        scaleX = 1 + squash * 0.14;
      } else if (e.bossState === 'windup_dash') {
        scaleX = 0.93;
        scaleY = 1.04;
      } else if (e.bossState === 'dashing') {
        scaleX = 1.08;
        scaleY = 0.93;
      } else if (e.bossState === 'windup_rain') {
        scaleY = 1.04 + Math.sin(e.animTime * 20) * 0.03;
      } else if (e.bossState === 'staggered') {
        const pant = Math.sin(e.animTime * 8);
        scaleY = 0.93 + pant * 0.04;
        scaleX = 1.05 - pant * 0.02;
      }

      const spawnT =
        (e.spawnTimer ?? 0) > 0 ? clamp(1 - (e.spawnTimer ?? 0) / 0.34, 0, 1) : 1;
      const pivotX = Math.round(e.x + e.w / 2) + jitterX;
      const pivotY = Math.round(e.y + e.h);
      ctx.save();
      if (spawnT < 1) {
        ctx.globalAlpha = 0.35 + 0.65 * spawnT;
        const sX = scaleX * (0.45 + 0.55 * spawnT);
        const sY = scaleY * (1.28 - 0.28 * spawnT);
        ctx.translate(pivotX, pivotY);
        ctx.scale(sX, sY);
      } else {
        ctx.translate(pivotX, pivotY);
        ctx.scale(scaleX, scaleY);
      }
      ctx.drawImage(
        img,
        Math.round(e.x - ox) - Math.round(e.x + e.w / 2),
        Math.round(e.y - oy) - pivotY
      );
      ctx.restore();

      // Dash windup glowing eye-slit telegraph flare
      if (e.bossState === 'windup_dash') {
        const eyeX = Math.round(e.x + (e.facing >= 0 ? Math.round(e.w * 0.55) : Math.round(e.w * 0.42))) + jitterX;
        const eyeY = Math.round(e.y + 9);
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(eyeX - 4, eyeY, 9, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(eyeX - 1, eyeY - 1, 2, 3);
        ctx.restore();
      }

      // Staggered spinning stun motes above horns
      if (e.bossState === 'staggered') {
        const cx = Math.round(e.x + e.w / 2);
        const cy = Math.round(e.y + 8);
        ctx.save();
        for (let m = 0; m < 3; m++) {
          const ang = e.animTime * 5 + (m * Math.PI * 2) / 3;
          const mx = Math.round(cx + Math.cos(ang) * 11);
          const my = Math.round(cy + Math.sin(ang) * 2.5);
          ctx.fillStyle = m === 0 ? '#ffffff' : '#ffd166';
          ctx.beginPath();
          ctx.arc(mx, my, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    } else if ((e.spawnTimer ?? 0) > 0) {
      const spawnT = clamp(1 - (e.spawnTimer ?? 0) / 0.34, 0, 1);
      const pivotX = Math.round(e.x + e.w / 2) + jitterX;
      const pivotY = Math.round(e.y + e.h);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * spawnT;
      ctx.translate(pivotX, pivotY);
      ctx.scale(0.45 + 0.55 * spawnT, 1.3 - 0.3 * spawnT);
      ctx.drawImage(
        img,
        Math.round(e.x - ox) - Math.round(e.x + e.w / 2),
        Math.round(e.y - oy) - pivotY
      );
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = (1 - spawnT) * 0.85;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2), 6 + spawnT * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.drawImage(img, Math.round(e.x - ox) + jitterX, Math.round(e.y - oy));
    }
    ctx.imageSmoothingEnabled = true;

    // Husk windup glowing eye flare telegraph
    if (e.kind === 'husk' && (e.windupTimer ?? 0) > 0 && e.onGround) {
      const eyeY = Math.round(e.y + 7);
      const eyeX = Math.round(e.x + (e.facing >= 0 ? 11 : 6));
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(eyeX - 2, eyeY, 5, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(eyeX, eyeY - 1, 1, 3);
      ctx.restore();
    }

    // Critical Boss Pogo white flash burst aura & pixel cross glint
    if (eIsBoss && e.flashTimer > 0.1) {
      const cx = Math.round(e.x + e.w / 2);
      const cy = Math.round(e.y + 6);
      const alpha = clamp((e.flashTimer - 0.1) / 0.09, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, Math.round(e.y + e.h / 2), 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 10, cy, 20, 2);
      ctx.fillRect(cx - 1, cy - 8, 2, 16);
      ctx.restore();
    }
  }

  private renderSlashArc(ctx: CanvasRenderingContext2D) {
    const p = this.player;
    const progress = clamp(1 - p.slashTimer / 0.14, 0, 1);
    const isLongnail = this.runConfig.charm === 'longnail';

    // Horizontal attacks already include the crisp pixel-art crescent inside knight_attack_2..4
    if (p.slashDir === 'left' || p.slashDir === 'right') {
      if (!isLongnail || progress < 0.25) return;
      const dir = p.slashDir === 'right' ? 1 : -1;
      const cx = Math.round(p.x + p.w / 2);
      const cy = Math.round(p.y + p.h * 0.45);
      const ext = 16;
      const fade = 1 - (progress - 0.25) / 0.75;
      ctx.save();
      ctx.globalAlpha = fade * 0.85;
      for (let i = -8; i <= 8; i++) {
        const arcOff = Math.round(Math.cos((i / 8) * (Math.PI / 2)) * 3);
        const px = cx + dir * (ext + arcOff);
        const py = cy + i;
        ctx.fillStyle = Math.abs(i) < 4 ? '#ffffff' : '#bae6fd';
        ctx.fillRect(px, py, 2, 1);
      }
      ctx.restore();
      return;
    }

    // Crisp pixel-stepped vertical crescent for up-slash & pogo down-slash
    const cx = Math.round(p.x + p.w / 2);
    const cy = Math.round(p.y + p.h * 0.45);
    const baseR = isLongnail ? 22 : 17;
    const headAngle = -1.25 + progress * 2.5;
    const tailAngle = Math.max(-1.45, headAngle - 2.0);
    const fade = 1 - progress * 0.28;
    const baseRot = p.slashDir === 'up' ? -Math.PI / 2 : Math.PI / 2;

    ctx.save();
    ctx.globalAlpha = fade;
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = baseRot + tailAngle + (headAngle - tailAngle) * t;
      const taper = Math.sin(t * Math.PI);
      const thick = Math.max(1, Math.round(taper * 3));
      const rMid = baseR + (t > 0.55 ? 1 : 0);
      const px = Math.round(cx + Math.cos(a) * rMid);
      const py = Math.round(cy + Math.sin(a) * rMid);
      ctx.fillStyle = t > 0.45 ? '#ffffff' : '#bae6fd';
      ctx.fillRect(px - Math.floor(thick / 2), py - Math.floor(thick / 2), thick, thick);
    }
    ctx.restore();
  }

  private renderStoryElements(ctx: CanvasRenderingContext2D) {
    const stage = this.getCurrentStoryStage();
    const targetRect = stage.gate ?? stage.exitPortal;

    // 1. Subtle floor/air energy conduits connecting puzzle nodes to the stage gate or exit portal
    if (targetRect && this.storyPuzzles.length > 0) {
      const tx = Math.round(targetRect.x + targetRect.w / 2);
      const ty = Math.round(targetRect.y + targetRect.h / 2);
      for (const pz of this.storyPuzzles) {
        const px = Math.round(pz.x + pz.w / 2);
        const py = Math.round(pz.y + pz.h / 2);
        ctx.save();
        ctx.strokeStyle = pz.activated ? '#7dd3fc' : '#1e293b';
        ctx.globalAlpha = pz.activated ? 0.38 + Math.sin(this.globalTime * 6) * 0.12 : 0.35;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Exit Portal (sealed stone arch / padlocked boss portal / swirling Soul vortex)
    if (stage.exitPortal) {
      const ep = stage.exitPortal;
      const open = stage.isBossStage
        ? this.storyHasPortalKey
        : this.storyPuzzlesCompleted && this.enemies.length === 0;
      const cx = Math.round(ep.x + ep.w / 2);
      const cy = Math.round(ep.y + ep.h / 2);
      const t = this.globalTime;

      // Ambient portal aura behind stone archway when open
      if (open) {
        const auraR = 26 + Math.sin(t * 4.5) * 3.5;
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, auraR);
        grad.addColorStop(0, 'rgba(186, 230, 253, 0.42)');
        grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.18)');
        grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Carved stone archway frame + lintel
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(ep.x - 3, ep.y - 3, ep.w + 6, ep.h + 3);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(ep.x - 1, ep.y - 1, ep.w + 2, ep.h + 1);
      ctx.fillStyle = '#050812';
      ctx.fillRect(ep.x, ep.y, ep.w, ep.h);

      // Glowing archway keystone & pillar runes
      ctx.fillStyle = open ? '#bae6fd' : stage.isBossStage ? '#f59e0b' : '#475569';
      ctx.fillRect(ep.x - 3, ep.y - 4, ep.w + 6, 2);
      for (let r = 0; r < 4; r++) {
        const runeY = ep.y + 4 + r * 7;
        const wave = Math.sin(t * 6 - r * 0.9);
        if (open) {
          ctx.fillStyle = wave > 0.2 ? '#ffffff' : '#38bdf8';
        } else if (stage.isBossStage) {
          ctx.fillStyle = wave > 0.35 ? '#fbbf24' : '#78350f';
        } else {
          ctx.fillStyle = wave > 0.4 ? '#64748b' : '#334155';
        }
        ctx.fillRect(ep.x - 2, runeY, 1, 3);
        ctx.fillRect(ep.x + ep.w + 1, runeY, 1, 3);
      }

      if (open) {
        const pulse = 0.78 + Math.sin(t * 6.5) * 0.22;

        // Clip vortex & wisps cleanly inside stone portal interior
        ctx.save();
        ctx.beginPath();
        ctx.rect(ep.x, ep.y, ep.w, ep.h);
        ctx.clip();

        // Deep glowing abyssal gradient inside threshold
        const innerGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, ep.h * 0.6);
        innerGrad.addColorStop(0, 'rgba(224, 242, 254, 0.52)');
        innerGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.32)');
        innerGrad.addColorStop(1, 'rgba(5, 8, 18, 0.95)');
        ctx.fillStyle = innerGrad;
        ctx.fillRect(ep.x, ep.y, ep.w, ep.h);

        // Counter-rotating swirling elliptical vortex arcs (3 concentric rings)
        const rings = [
          { rx: ep.w * 0.44, ry: ep.h * 0.43, speed: 3.4, arc: Math.PI * 1.35, color: '#38bdf8', lw: 1.5 },
          { rx: ep.w * 0.31, ry: ep.h * 0.31, speed: -5.1, arc: Math.PI * 1.45, color: '#bae6fd', lw: 1.3 },
          { rx: ep.w * 0.18, ry: ep.h * 0.19, speed: 7.4, arc: Math.PI * 1.25, color: '#ffffff', lw: 1.1 },
        ];
        for (const ring of rings) {
          const ang = t * ring.speed;
          ctx.globalAlpha = 0.88 * pulse;
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = ring.lw;
          ctx.beginPath();
          ctx.ellipse(cx, cy, ring.rx, ring.ry, 0, ang, ang + ring.arc);
          ctx.stroke();

          ctx.globalAlpha = 0.45 * pulse;
          ctx.beginPath();
          ctx.ellipse(cx, cy, ring.rx, ring.ry, 0, ang + Math.PI, ang + Math.PI + ring.arc * 0.55);
          ctx.stroke();
        }

        // Shimmering undulating Soul core rift down the center
        ctx.globalAlpha = 0.92;
        for (let row = -9; row <= 9; row += 2) {
          const sway = Math.round(Math.sin(t * 9 + row * 0.45) * 1.3);
          const halfW = Math.abs(row) < 4 ? 2 : 1;
          ctx.fillStyle = Math.abs(row) < 5 ? '#ffffff' : '#bae6fd';
          ctx.fillRect(cx - halfW + sway, cy + row, halfW * 2, 2);
        }

        // Orbiting inner energy specks swirling in spiral
        for (let m = 0; m < 6; m++) {
          const phase = t * 4.2 + (m * Math.PI) / 3;
          const distFrac = 0.45 + 0.45 * Math.sin(t * 2.5 + m * 1.7);
          const mx = Math.round(cx + Math.cos(phase) * (ep.w * 0.36 * distFrac));
          const my = Math.round(cy + Math.sin(phase) * (ep.h * 0.38 * distFrac));
          ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 8 + m);
          ctx.fillStyle = m % 2 === 0 ? '#ffffff' : '#7dd3fc';
          ctx.fillRect(mx, my, m % 3 === 0 ? 2 : 1, m % 3 === 0 ? 2 : 1);
        }

        ctx.restore();

        // Rising Soul wisps escaping above the portal arch & floor shimmer
        ctx.save();
        for (let w = 0; w < 3; w++) {
          const rise = ((t * 18 + w * 11) % 16);
          const wx = Math.round(cx + Math.sin(t * 5 + w * 2.2) * 5);
          const wy = Math.round(ep.y + 4 - rise);
          ctx.globalAlpha = clamp(1 - rise / 16, 0, 1) * 0.8;
          ctx.fillStyle = w === 0 ? '#ffffff' : '#bae6fd';
          ctx.fillRect(wx, wy, 1, 2);
        }

        // Threshold floor pulse bar
        ctx.globalAlpha = 0.65 * pulse;
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(ep.x + 2, ep.y + ep.h - 1, ep.w - 4, 1);

        // Bobbing cyan indicator chevron above open portal
        const bob = Math.round(Math.sin(t * 8) * 1.5);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 3, ep.y - 10 + bob, 6, 1);
        ctx.fillRect(cx - 2, ep.y - 9 + bob, 4, 1);
        ctx.fillRect(cx - 1, ep.y - 8 + bob, 2, 1);
        ctx.restore();
      } else if (stage.isBossStage) {
        // Iron chains & golden padlock sealing the upper boss portal with subtle glint
        ctx.fillStyle = '#334155';
        ctx.fillRect(ep.x + 2, ep.y + 8, ep.w - 4, 2);
        ctx.fillRect(ep.x + 2, ep.y + ep.h - 10, ep.w - 4, 2);
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx - 1, ep.y + 2, 2, ep.h - 4);

        const glint = Math.sin(t * 4) > 0.7;
        // Padlock body & shackle
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 3, cy - 6, 6, 1);
        ctx.fillRect(cx - 4, cy - 5, 2, 4);
        ctx.fillRect(cx + 2, cy - 5, 2, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 5, cy - 1, 10, 8);
        ctx.fillStyle = glint ? '#ffffff' : '#fde68a';
        ctx.fillRect(cx - 4, cy, 8, 2);
        ctx.fillStyle = '#090d18';
        ctx.fillRect(cx - 1, cy + 2, 2, 3);
      } else {
        // Dormant faint mist swirl inside sealed puzzle portal
        const mistPhase = t * 1.8;
        ctx.save();
        ctx.globalAlpha = 0.3 + Math.sin(t * 3) * 0.12;
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, ep.w * 0.3, ep.h * 0.32, 0, mistPhase, mistPhase + Math.PI * 1.2);
        ctx.stroke();
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx - 1, cy - 3, 2, 6);
        ctx.restore();
      }
    }

    // 2.5. Dropped Golden Portal Key (post-boss pickup)
    if (this.storyPortalKey) {
      const k = this.storyPortalKey;
      const kx = Math.round(k.x + k.w / 2);
      const ky = Math.round(k.y + k.h / 2);
      const pulse = 0.72 + Math.sin(this.globalTime * 7) * 0.25;

      ctx.save();
      ctx.globalAlpha = 0.28 * pulse;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(kx, ky, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pixel-art Golden Key (bow ring, shaft, double teeth)
      ctx.fillStyle = '#b45309';
      ctx.fillRect(kx - 4, ky - 6, 8, 6);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(kx - 3, ky - 5, 6, 4);
      ctx.fillStyle = '#090d18';
      ctx.fillRect(kx - 1, ky - 4, 2, 2);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(kx - 2, ky - 5, 2, 1);

      // Shaft & key teeth
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(kx - 1, ky, 2, 7);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(kx - 1, ky, 1, 6);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(kx + 1, ky + 3, 3, 2);
      ctx.fillRect(kx + 1, ky + 6, 2, 1);
    }

    // 3. Ornate Iron & Runic Portcullis Gate
    if (stage.gate) {
      const g = stage.gate;
      const gx = Math.round(g.x + g.w / 2);
      const gy = Math.round(g.y + g.h / 2);
      const t = this.globalTime;

      if (!this.storyGateOpen) {
        const pulse = 0.72 + Math.sin(t * 5.2) * 0.28;

        // Warm amber ambient seal aura around central lock crest
        ctx.save();
        const aura = ctx.createRadialGradient(gx, gy, 2, gx, gy, 22);
        aura.addColorStop(0, `rgba(251, 191, 36, ${0.26 * pulse})`);
        aura.addColorStop(0.55, `rgba(245, 158, 11, ${0.1 * pulse})`);
        aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(gx, gy, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Dark shadowed recess behind gate bars
        ctx.fillStyle = '#050812';
        ctx.fillRect(g.x + 2, g.y + 4, g.w - 4, g.h - 8);

        // Twin inner forged vertical portcullis bars with metallic highlight edge
        for (const barX of [g.x + 4, g.x + g.w - 6]) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(barX, g.y + 4, 2, g.h - 8);
          ctx.fillStyle = '#475569';
          ctx.fillRect(barX, g.y + 5, 1, g.h - 10);
        }

        // Faint vertical energy seam down gate center
        ctx.fillStyle = pulse > 0.78 ? '#fde68a' : '#b45309';
        ctx.fillRect(gx - 1, g.y + 5, 2, g.h - 10);

        // Outer heavy dark-iron side pilasters with beveled highlight
        ctx.fillStyle = '#090d18';
        ctx.fillRect(g.x - 1, g.y + 3, 4, g.h - 6);
        ctx.fillRect(g.x + g.w - 3, g.y + 3, 4, g.h - 6);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(g.x, g.y + 4, 2, g.h - 8);
        ctx.fillRect(g.x + g.w - 2, g.y + 4, 2, g.h - 8);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(g.x, g.y + 4, 1, g.h - 8);
        ctx.fillRect(g.x + g.w - 2, g.y + 4, 1, g.h - 8);

        // Horizontal forged crossbeams & metallic rivets
        for (const frac of [0.22, 0.78]) {
          const beamY = Math.round(g.y + g.h * frac);
          ctx.fillStyle = '#090d18';
          ctx.fillRect(g.x - 1, beamY - 2, g.w + 2, 5);
          ctx.fillStyle = '#334155';
          ctx.fillRect(g.x, beamY - 1, g.w, 3);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(g.x, beamY - 1, g.w, 1);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(g.x + 1, beamY, 1, 1);
          ctx.fillRect(g.x + g.w - 2, beamY, 1, 1);
        }

        // Top carved stone lintel & bottom anchored plinth
        ctx.fillStyle = '#090d18';
        ctx.fillRect(g.x - 2, g.y, g.w + 4, 5);
        ctx.fillRect(g.x - 2, g.y + g.h - 5, g.w + 4, 5);
        ctx.fillStyle = '#334155';
        ctx.fillRect(g.x - 1, g.y + 1, g.w + 2, 3);
        ctx.fillRect(g.x - 1, g.y + g.h - 4, g.w + 2, 3);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(g.x - 1, g.y + 1, g.w + 2, 1);
        ctx.fillRect(g.x - 1, g.y + g.h - 4, g.w + 2, 1);

        // Central Ornate Octagonal Runic Lock Crest & Glowing Sigil
        ctx.fillStyle = '#050812';
        ctx.fillRect(gx - 7, gy - 8, 14, 16);
        ctx.fillRect(gx - 8, gy - 6, 16, 12);
        ctx.fillStyle = '#334155';
        ctx.fillRect(gx - 6, gy - 7, 12, 14);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(gx - 5, gy - 6, 10, 1);
        ctx.fillRect(gx - 6, gy - 5, 1, 10);

        // Lock core cavity & pulsing diamond sigil
        ctx.fillStyle = '#090d18';
        ctx.fillRect(gx - 4, gy - 5, 8, 10);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(gx - 3, gy - 4, 6, 8);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(gx - 2, gy - 3, 4, 6);
        ctx.fillRect(gx - 3, gy - 1, 6, 2);
        ctx.fillStyle = pulse > 0.72 ? '#fffbeb' : '#fde68a';
        ctx.fillRect(gx - 1, gy - 2, 2, 4);

        // Small glowing runic pips on top & bottom crossbeams
        ctx.fillStyle = pulse > 0.75 ? '#fde68a' : '#f59e0b';
        ctx.fillRect(gx - 1, Math.round(g.y + g.h * 0.22), 2, 1);
        ctx.fillRect(gx - 1, Math.round(g.y + g.h * 0.78), 2, 1);
      } else {
        // Retracted portcullis teeth under top lintel & glowing cyan open-threshold plinth
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(g.x - 2, g.y, g.w + 4, 4);
        ctx.fillRect(g.x - 2, g.y + g.h - 4, g.w + 4, 4);
        ctx.fillStyle = '#475569';
        ctx.fillRect(g.x + 3, g.y + 4, 2, 3);
        ctx.fillRect(g.x + g.w - 5, g.y + 4, 2, 3);

        ctx.save();
        ctx.globalAlpha = 0.55 + Math.sin(t * 5) * 0.2;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(g.x + 1, g.y + 2, g.w - 2, 1);
        ctx.fillRect(g.x + 1, g.y + g.h - 3, g.w - 2, 1);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(gx - 2, g.y + g.h - 3, 4, 1);
        ctx.restore();
      }
    }

    // 4. Puzzle Nodes (flush-mounted onto platforms)
    const nextOrderExpected = this.storyOrderProgress + 1;
    for (const pz of this.storyPuzzles) {
      const cx = Math.round(pz.x + pz.w / 2);
      const pulse = Math.sin(this.globalTime * 6 + pz.x * 0.1);

      if (pz.kind === 'rune_seal') {
        // Anchored carved stone pedestal resting flush at pz.y + pz.h
        ctx.fillStyle = '#090d18';
        ctx.fillRect(pz.x, pz.y + pz.h - 4, pz.w, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(pz.x + 1, pz.y + pz.h - 3, pz.w - 2, 3);
        ctx.fillStyle = '#475569';
        ctx.fillRect(pz.x + 2, pz.y + pz.h - 4, pz.w - 4, 1);

        if (!pz.activated) {
          const floatY = Math.round(pz.y + 1 + pulse * 1.1);
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(cx - 4, floatY + 2, 8, 8);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(cx - 2, floatY, 4, 12);
          ctx.fillStyle = '#fffbeb';
          ctx.fillRect(cx - 1, floatY + 3, 2, 5);
        } else {
          // Shattered cyan crystal core
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(cx - 3, pz.y + pz.h - 7, 2, 3);
          ctx.fillRect(cx + 1, pz.y + pz.h - 8, 2, 4);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(cx - 1, pz.y + pz.h - 6, 2, 2);
        }
      } else if (pz.kind === 'order_orb') {
        ctx.fillStyle = '#090d18';
        ctx.fillRect(pz.x, pz.y + pz.h - 4, pz.w, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(pz.x + 1, pz.y + pz.h - 3, pz.w - 2, 3);
        ctx.fillStyle = '#475569';
        ctx.fillRect(pz.x + 2, pz.y + pz.h - 4, pz.w - 4, 1);

        const isNext = !pz.activated && pz.orderIndex === nextOrderExpected;
        const floatY = Math.round(pz.y + 2 + pulse * 1.1);
        const orbColor = pz.activated
          ? '#7dd3fc'
          : pz.flashTimer > 0 && !pz.activated
            ? '#ef4444'
            : isNext
              ? '#fbbf24'
              : '#64748b';
        ctx.fillStyle = '#090d18';
        ctx.fillRect(cx - 5, floatY - 1, 10, 10);
        ctx.fillStyle = orbColor;
        ctx.fillRect(cx - 4, floatY, 8, 8);
        ctx.fillStyle = pz.activated ? '#ffffff' : isNext ? '#fef3c7' : '#cbd5e1';
        ctx.fillRect(cx - 2, floatY + 2, 4, 4);

        // Crisp Roman numeral I, II, or III above orb
        const numY = floatY - 7;
        const count = pz.orderIndex ?? 1;
        const totalW = count * 3 - 1;
        const startX = cx - Math.floor(totalW / 2);
        ctx.fillStyle = pz.activated ? '#bae6fd' : isNext ? '#fde68a' : '#94a3b8';
        ctx.fillRect(startX - 1, numY - 1, totalW + 2, 1);
        ctx.fillRect(startX - 1, numY + 5, totalW + 2, 1);
        for (let b = 0; b < count; b++) {
          ctx.fillRect(startX + b * 3, numY, 2, 5);
        }
      } else if (pz.kind === 'soul_brazier') {
        // Dark iron brazier stand & bowl resting flush at pz.y + 20
        ctx.fillStyle = '#090d18';
        ctx.fillRect(cx - 6, pz.y + 17, 12, 3);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 2, pz.y + 12, 4, 8);
        ctx.fillRect(cx - 5, pz.y + 18, 10, 2);
        ctx.fillStyle = '#334155';
        ctx.fillRect(pz.x + 1, pz.y + 8, pz.w - 2, 5);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(pz.x, pz.y + 7, pz.w, 2);

        if (pz.activated) {
          const flicker = Math.round(Math.sin(this.globalTime * 16 + pz.x) * 1.5);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(cx - 4, pz.y + 2, 8, 6);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(cx - 3, pz.y - 1 + flicker, 6, 7);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx - 1, pz.y + 1 + flicker, 2, 5);
        } else {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(cx - 2, pz.y + 6, 4, 1);
        }
      } else if (pz.kind === 'pressure_plate' || pz.kind === 'timed_plate') {
        const pressed = pz.activated;
        // Anchored stone housing flush on platform
        ctx.fillStyle = '#090d18';
        ctx.fillRect(pz.x - 1, pz.y + 5, pz.w + 2, 3);
        ctx.fillStyle = '#334155';
        ctx.fillRect(pz.x, pz.y + 6, pz.w, 2);
        // Moving runic switch top
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(pz.x + 1, pz.y + (pressed ? 4 : 2), pz.w - 2, pressed ? 3 : 5);
        ctx.fillStyle = pressed ? '#7dd3fc' : '#f59e0b';
        ctx.fillRect(pz.x + 3, pz.y + (pressed ? 3 : 1), pz.w - 6, 2);
        ctx.fillStyle = pressed ? '#e0f2fe' : '#fde68a';
        ctx.fillRect(cx - 3, pz.y + (pressed ? 3 : 1), 6, 1);

        if (pz.kind === 'timed_plate' && pz.activated && !this.storyPuzzlesCompleted) {
          const ratio = clamp(pz.timer / (pz.duration ?? 10), 0, 1);
          const barW = pz.w + 4;
          const barX = cx - Math.floor(barW / 2);
          ctx.fillStyle = '#090d18';
          ctx.fillRect(barX, pz.y - 6, barW, 3);
          ctx.fillStyle = ratio > 0.3 ? '#7dd3fc' : '#fb923c';
          ctx.fillRect(barX, pz.y - 6, Math.max(1, Math.round(barW * ratio)), 3);
        }
      } else if (pz.kind === 'spore_pod' || pz.kind === 'spore_chain') {
        const isChain = pz.kind === 'spore_chain';
        // Fungal stalk base resting flush on platform
        ctx.fillStyle = '#2e1065';
        ctx.fillRect(cx - 5, pz.y + pz.h - 4, 10, 4);
        ctx.fillStyle = '#4c1d95';
        ctx.fillRect(cx - 2, pz.y + pz.h - 9, 4, 7);

        if (!pz.activated) {
          const bob = Math.round(pulse * 0.8);
          ctx.fillStyle = isChain ? '#7c2d12' : '#581c87';
          ctx.fillRect(cx - 6, pz.y + 1 + bob, 12, 10);
          ctx.fillStyle = isChain ? '#fb923c' : '#f97316';
          ctx.fillRect(cx - 4, pz.y + 2 + bob, 8, 8);
          ctx.fillStyle = isChain ? '#fef08a' : '#fed7aa';
          ctx.fillRect(cx - 2, pz.y + 4 + bob, 3, 3);
          ctx.fillStyle = '#d8b4fe';
          ctx.fillRect(cx + 2, pz.y + 5 + bob, 2, 2);
        } else {
          // Burst fungal husk
          ctx.fillStyle = '#6b21a8';
          ctx.fillRect(cx - 5, pz.y + pz.h - 7, 3, 3);
          ctx.fillRect(cx + 2, pz.y + pz.h - 7, 3, 3);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(cx - 2, pz.y + pz.h - 6, 4, 2);
          if (isChain && !this.storyPuzzlesCompleted) {
            const ratio = clamp(pz.timer / (pz.duration ?? 9), 0, 1);
            const barW = 18;
            const barX = cx - 9;
            ctx.fillStyle = '#090d18';
            ctx.fillRect(barX, pz.y - 5, barW, 3);
            ctx.fillStyle = ratio > 0.3 ? '#d8b4fe' : '#fb923c';
            ctx.fillRect(barX, pz.y - 5, Math.max(1, Math.round(barW * ratio)), 3);
          }
        }
      } else if (pz.kind === 'mycelium_pad') {
        const squished = pz.flashTimer > 0.1;
        // Anchored fungal cushion flush on platform
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(pz.x, pz.y + 5, pz.w, 3);
        ctx.fillStyle = pz.activated ? '#a855f7' : '#7e22ce';
        ctx.fillRect(pz.x + 1, pz.y + (squished ? 3 : 1), pz.w - 2, squished ? 3 : 5);
        ctx.fillStyle = pz.activated ? '#f3e8ff' : '#fb923c';
        ctx.fillRect(pz.x + 4, pz.y + (squished ? 3 : 0), pz.w - 8, 2);
        // Glowing bounce pips
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(cx - 5, pz.y + (squished ? 4 : 2), 2, 1);
        ctx.fillRect(cx + 3, pz.y + (squished ? 4 : 2), 2, 1);
      } else if (pz.kind === 'infection_heart') {
        const needed = pz.requiredHits ?? 2;
        ctx.fillStyle = '#3b0764';
        ctx.fillRect(pz.x + 2, pz.y + pz.h - 4, pz.w - 4, 4);
        if (!pz.activated) {
          const throb = Math.round(Math.sin(this.globalTime * 8 + pz.x) * 0.8);
          ctx.fillStyle = '#7c2d12';
          ctx.fillRect(cx - 6, pz.y + 2 + throb, 12, 13);
          ctx.fillStyle = pz.flashTimer > 0 ? '#ffffff' : '#ea580c';
          ctx.fillRect(cx - 5, pz.y + 3 + throb, 10, 10);
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(cx - 3, pz.y + 5 + throb, 6, 6);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(cx - 1, pz.y + 6 + throb, 2, 3);
          // Hit pips above
          for (let h = 0; h < needed; h++) {
            const pipX = cx - Math.floor((needed * 5) / 2) + h * 5;
            ctx.fillStyle = h < needed - pz.hits ? '#fb923c' : '#334155';
            ctx.fillRect(pipX, pz.y - 5, 3, 3);
          }
        } else {
          ctx.fillStyle = '#581c87';
          ctx.fillRect(cx - 4, pz.y + pz.h - 7, 8, 3);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(cx - 2, pz.y + pz.h - 6, 4, 2);
        }
      } else if (pz.kind === 'blade_gong') {
        // Martial timber/iron gong frame
        ctx.fillStyle = '#090d18';
        ctx.fillRect(pz.x, pz.y + pz.h - 3, pz.w, 3);
        ctx.fillStyle = '#334155';
        ctx.fillRect(pz.x + 1, pz.y + 2, 2, pz.h - 3);
        ctx.fillRect(pz.x + pz.w - 3, pz.y + 2, 2, pz.h - 3);
        ctx.fillRect(pz.x, pz.y, pz.w, 3);
        const swing = pz.flashTimer > 0 ? Math.round(Math.sin(this.globalTime * 40) * 1.5) : 0;
        ctx.fillStyle = pz.activated ? '#38bdf8' : '#b45309';
        ctx.fillRect(cx - 5 + swing, pz.y + 5, 10, 10);
        ctx.fillStyle = pz.activated ? '#bae6fd' : '#fbbf24';
        ctx.fillRect(cx - 4 + swing, pz.y + 6, 8, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 1 + swing, pz.y + 9, 2, 2);
      } else if (pz.kind === 'guard_totem') {
        ctx.fillStyle = '#090d18';
        ctx.fillRect(pz.x + 1, pz.y + pz.h - 4, pz.w - 2, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 4, pz.y + 3, 8, pz.h - 5);
        if (!pz.activated) {
          const shieldDir = Math.floor(this.globalTime / 2.2) % 2 === 0 ? 1 : -1;
          // Vulnerable glowing core on open side
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(cx - shieldDir * 3 - 1, pz.y + 6, 3, 6);
          // Heavy iron shield slab on shielded side
          const shX = shieldDir > 0 ? cx + 3 : cx - 6;
          ctx.fillStyle = pz.flashTimer > 0 ? '#ffffff' : '#cbd5e1';
          ctx.fillRect(shX, pz.y + 2, 3, pz.h - 5);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(shX + 1, pz.y + 7, 1, 4);
        } else {
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(cx - 2, pz.y + 7, 4, 4);
        }
      } else if (pz.kind === 'pogo_bell') {
        // Suspended sanctuary bell above short pedestal
        ctx.fillStyle = '#334155';
        ctx.fillRect(pz.x + 2, pz.y + pz.h - 3, pz.w - 4, 3);
        const bob = Math.round(pulse * 1.1);
        ctx.fillStyle = pz.activated ? '#38bdf8' : '#d97706';
        ctx.fillRect(cx - 5, pz.y + 3 + bob, 10, 9);
        ctx.fillStyle = pz.activated ? '#e0f2fe' : '#fde047';
        ctx.fillRect(cx - 6, pz.y + 10 + bob, 12, 3);
        // Up/down pogo arrow indicator when unactivated
        if (!pz.activated) {
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(cx - 1, pz.y - 4, 2, 3);
          ctx.fillRect(cx - 2, pz.y - 2, 4, 1);
        }
      } else if (pz.kind === 'master_crest') {
        const needed = pz.requiredHits ?? 3;
        ctx.fillStyle = '#090d18';
        ctx.fillRect(pz.x + 1, pz.y + pz.h - 4, pz.w - 2, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 5, pz.y + 3, 10, pz.h - 6);
        if (!pz.activated) {
          ctx.fillStyle = pz.flashTimer > 0 ? '#ffffff' : '#38bdf8';
          ctx.fillRect(cx - 3, pz.y + 5, 6, 8);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(cx - 1, pz.y + 6, 2, 6);
          for (let h = 0; h < needed; h++) {
            const pipX = cx - Math.floor((needed * 5) / 2) + h * 5;
            ctx.fillStyle = h < needed - pz.hits ? '#38bdf8' : '#334155';
            ctx.fillRect(pipX, pz.y - 5, 3, 3);
          }
        } else {
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(cx - 3, pz.y + 6, 6, 6);
        }
      } else if (pz.kind === 'sun_prism') {
        const needed = pz.requiredHits ?? 2;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(pz.x + 1, pz.y + pz.h - 4, pz.w - 2, 4);
        const bob = Math.round(pulse * 0.9);
        ctx.fillStyle = pz.activated ? '#fef08a' : pz.flashTimer > 0 ? '#ffffff' : '#eab308';
        ctx.fillRect(cx - 4, pz.y + 3 + bob, 8, 10);
        ctx.fillStyle = pz.activated ? '#ffffff' : '#fef9c3';
        ctx.fillRect(cx - 2, pz.y + 1 + bob, 4, 14);
        if (!pz.activated) {
          for (let h = 0; h < needed; h++) {
            const pipX = cx - Math.floor((needed * 5) / 2) + h * 5;
            ctx.fillStyle = h < needed - pz.hits ? '#fde047' : '#334155';
            ctx.fillRect(pipX, pz.y - 5, 3, 3);
          }
        }
      } else if (pz.kind === 'sun_altar') {
        ctx.fillStyle = '#090d18';
        ctx.fillRect(pz.x - 1, pz.y + 5, pz.w + 2, 3);
        ctx.fillStyle = '#334155';
        ctx.fillRect(pz.x, pz.y + 3, pz.w, 4);
        ctx.fillStyle = pz.activated ? '#fde047' : '#ca8a04';
        ctx.fillRect(pz.x + 2, pz.y + 1, pz.w - 4, 3);
        const pct = pz.activated ? 1 : pz.charge;
        if (pct > 0 && !pz.activated) {
          const barW = pz.w;
          const barX = cx - Math.floor(barW / 2);
          ctx.fillStyle = '#090d18';
          ctx.fillRect(barX, pz.y - 6, barW, 3);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(barX, pz.y - 6, Math.max(1, Math.round(barW * pct)), 3);
        }
        if (pz.activated) {
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(cx - 4, pz.y - 2, 8, 3);
        }
      } else if (pz.kind === 'eclipse_seal') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(pz.x + 1, pz.y + pz.h - 4, pz.w - 2, 4);
        const cycle = (this.globalTime + pz.x * 0.01) % 3.6;
        const isDawn = cycle < 2.5;
        const bob = Math.round(pulse * 0.9);
        if (pz.activated) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(cx - 5, pz.y + 3 + bob, 10, 10);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx - 3, pz.y + 5 + bob, 6, 6);
        } else if (isDawn) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(cx - 5, pz.y + 3 + bob, 10, 10);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(cx - 3, pz.y + 5 + bob, 6, 6);
        } else {
          // Dark eclipse corona
          ctx.fillStyle = '#6366f1';
          ctx.fillRect(cx - 5, pz.y + 3 + bob, 10, 10);
          ctx.fillStyle = '#090d18';
          ctx.fillRect(cx - 3, pz.y + 5 + bob, 6, 6);
        }
      }
    }
  }
}
