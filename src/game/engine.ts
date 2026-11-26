import { GameAchievementEvent } from './achievements';
import { ARENA_HAZARDS, ARENA_PLATFORMS, LANTERN_POSITIONS, getArenaBackground } from './arena';
import { sound } from './audio';
import { BestiaryEvent } from './bestiary';
import { getSprites, SpriteSet } from './sprites';
import {
  AmbientMote,
  ContextualTip,
  Enemy,
  EnemyKind,
  GAME_HEIGHT,
  GAME_WIDTH,
  GameMode,
  GamePhase,
  HudSnapshot,
  InputState,
  Particle,
  PlayerState,
  Projectile,
  Rect,
  RunConfig,
  SlashDirection,
} from './types';

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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
  private usedDoubleJumpInRun = false;
  private onPhaseChange: (phase: GamePhase) => void;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onAchievementEvent?: (event: GameAchievementEvent) => void;
  private onBestiaryEvent?: (event: BestiaryEvent) => void;
  private onWaveSurvived?: (wavesSurvived: number, score: number, mode: GameMode) => void;
  private tookDamageVsBoss = false;
  private hudThrottleTimer = 0;

  constructor(
    onPhaseChange: (phase: GamePhase) => void,
    onHudUpdate: (hud: HudSnapshot) => void,
    onAchievementEvent?: (event: GameAchievementEvent) => void,
    onBestiaryEvent?: (event: BestiaryEvent) => void,
    onWaveSurvived?: (wavesSurvived: number, score: number, mode: GameMode) => void
  ) {
    this.onPhaseChange = onPhaseChange;
    this.onHudUpdate = onHudUpdate;
    this.onAchievementEvent = onAchievementEvent;
    this.onBestiaryEvent = onBestiaryEvent;
    this.onWaveSurvived = onWaveSurvived;
    this.initMotes();
    this.resetWorld();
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

    // 4. Tiny Lumafly light specks orbiting each hanging lantern
    for (const lantern of LANTERN_POSITIONS) {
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
    this.hitstopTimer = 0;
    this.damageFlashTimer = 0;
    this.introTimer = 0;
    this.introLanded = false;
    this.introSlashDone = false;
    this.focusBurstTimer = 0;
    this.soulAbsorbTimer = 0;
    this.shakeTimer = 0;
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
    this.usedDoubleJumpInRun = false;
  }

  public startNewGame(config?: RunConfig) {
    if (config) {
      this.runConfig = config;
    }
    this.resetWorld();
    this.player.x = 234;
    this.player.y = 148;
    this.player.facing = 1;
    this.player.onGround = false;
    this.player.vx = 0;
    this.player.vy = 0;
    this.introTimer = this.introDuration;
    this.introLanded = false;
    this.introSlashDone = false;
    this.phase = 'PLAYING';
    this.onPhaseChange('PLAYING');
    this.showBanner(
      this.runConfig.mode === 'boss_rush' ? 'Chefe Final · Prepare-se' : 'Onda 1 · Prepare-se',
      1.25
    );
    this.spawnParticles(240, 156, 16, '#bae6fd', 70, -25);
    this.spawnParticles(240, 156, 10, '#38bdf8', 50, -10);
    sound.playDoubleJump();
    this.emitHud(true);
  }

  public returnToTitle() {
    this.resetWorld();
    this.phase = 'TITLE_MENU';
    this.onPhaseChange('TITLE_MENU');
    this.emitHud(true);
  }

  public setPhase(phase: GamePhase) {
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
    } else if (wave > 1) {
      this.triggerShake(0.14, 1.4);
      sound.playWaveStart();
    }
  }

  private spawnEnemy(kind: EnemyKind, x: number, y: number, facing: 1 | -1) {
    const id = this.nextId++;
    const abyss = this.runConfig.mode === 'abyss';
    const endlessBossBonus =
      this.runConfig.mode === 'endless' && kind === 'boss'
        ? Math.min(18, Math.floor((this.wave - 4) / 4) * 5)
        : 0;
    const configs: Record<EnemyKind, { w: number; h: number; hp: number }> = {
      crawlid: { w: 14, h: 10, hp: abyss ? 4 : 3 },
      vengefly: { w: 14, h: 12, hp: abyss ? 4 : 3 },
      aspid: { w: 16, h: 14, hp: abyss ? 5 : 4 },
      husk: { w: 18, h: 22, hp: abyss ? 8 : 6 },
      boss: { w: 34, h: 38, hp: (abyss ? 46 : 36) + endlessBossBonus },
    };
    const cfg = configs[kind];
    const speedMult = this.getSpeedMultiplier();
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
      onGround: false,
      animTime: Math.random() * 2,
      flashTimer: 0,
      aiTimer: kind === 'boss' ? 1.0 : 0.6 + Math.random() * 0.8,
      aiPhase: 0,
      bossState: kind === 'boss' ? 'jumping' : undefined,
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
    const grayShades = ['#475569', '#64748b', '#94a3b8', '#cbd5e1'];
    for (let i = 0; i < count; i++) {
      const baseAngle =
        normalX !== 0 || normalY !== 0
          ? Math.atan2(normalY, normalX) + (Math.random() - 0.5) * 2.1
          : Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      const life = 0.2 + Math.random() * 0.34;
      this.particles.push({
        x,
        y,
        vx: Math.cos(baseAngle) * spd,
        vy: Math.sin(baseAngle) * spd - (normalY === 0 ? 20 : 0),
        size: Math.random() > 0.5 ? 2 : 1,
        color: grayShades[Math.floor(Math.random() * grayShades.length)],
        alpha: 1,
        life,
        maxLife: life,
        gravity: 220,
      });
    }
  }

  public update(dt: number, input: InputState) {
    this.globalTime += dt;
    this.updateMotes(dt);

    if (this.phase === 'TITLE_MENU') {
      this.player.animTime += dt;
      return;
    }

    if (this.phase !== 'PLAYING') {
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

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt * 0.35);
      return;
    }

    if (this.introTimer > 0) {
      this.updateIntro(dt);
      this.updateParticles(dt);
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
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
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

    if (elapsed < 0.42) {
      const t = clamp(elapsed / 0.42, 0, 1);
      p.y = 148 + (220 - 148) * t * t;
      p.vy = (144 * t) / 0.42;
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
      p.y = 220;
      p.vy = 0;
      p.onGround = true;
      this.triggerShake(0.14, 1.8);
      sound.playWallHit();
      this.spawnGrayDebris(240, 238, 12, 95, 0, -1);
      this.spawnParticles(240, 234, 14, '#e0f2fe', 95, 65);
    }

    if (elapsed >= 0.68 && !this.introSlashDone) {
      this.introSlashDone = true;
      sound.playSlash();
      this.spawnParticles(p.x + p.w + 7, p.y + 8, 8, '#ffffff', 65, -20);
      this.spawnParticles(p.x + p.w + 7, p.y + 8, 6, '#bae6fd', 50, 10);
    }

    if (this.introTimer <= 0) {
      this.introTimer = 0;
      p.y = 220;
      p.vy = 0;
      p.onGround = true;
      this.spawnWave(this.runConfig.mode === 'boss_rush' ? 3 : 1);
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
    const boss = this.enemies.find((e) => e.kind === 'boss') ?? null;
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
      boss: boss
        ? {
            name: 'Guardião da Encruzilhada',
            hp: Math.max(0, boss.hp),
            maxHp: boss.maxHp,
            staggered: boss.bossState === 'staggered',
          }
        : null,
      bannerText: this.bannerText,
      bannerId: this.bannerSeq,
      contextualTip: this.activeTip,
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

    // Update dash afterimages
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].alpha -= dt * 3.8;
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
    const moveAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (p.dashTimer <= 0 && moveAxis !== 0) {
      p.facing = moveAxis > 0 ? 1 : -1;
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
      p.dashTimer = 0.15;
      p.dashCooldown = this.runConfig.charm === 'dashmaster' ? 0.3 : 0.55;
      p.dashDir = p.facing;
      p.dashTrailTimer = 0.018;
      p.focusTimer = 0;
      if (!p.onGround) p.canAirDash = false;
      p.vy = 0;
      this.usedDashInRun = true;
      this.completeTipEarly('dash');
      sound.playDash();
      p.afterimages.push({ x: p.x, y: p.y, facing: p.facing, alpha: 0.92 });
      const launchX = p.x + p.w / 2;
      const launchY = p.y + p.h / 2;
      this.spawnParticles(launchX, launchY, 6, '#4a5d82', 60, 15);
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
        p.dashTrailTimer += 0.018;
        p.afterimages.push({ x: p.x, y: p.y, facing: p.facing, alpha: 0.88 });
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
      // Standard horizontal movement
      const targetVx = moveAxis * 128;
      const accel = p.onGround ? 1400 : 950;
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
        p.focusTimer = 0;
        sound.playJump();
        this.spawnParticles(p.x + p.w / 2, p.y + p.h, 5, '#8fa8cc', 40, 80);
      } else if (p.jumpBufferTimer > 0 && p.canDoubleJump) {
        p.vy = -255;
        p.canDoubleJump = false;
        p.doubleJumpTimer = 0.28;
        p.jumpBufferTimer = 0;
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

    // Move & Collide X
    p.x += p.vx * dt;
    for (const plat of ARENA_PLATFORMS) {
      if (plat.kind !== 'solid') continue;
      if (rectsOverlap(p, plat)) {
        if (p.vx > 0) p.x = plat.x - p.w;
        else if (p.vx < 0) p.x = plat.x + plat.w;
        p.vx = 0;
      }
    }

    // Move & Collide Y
    const prevBottom = p.y + p.h;
    p.y += p.vy * dt;
    p.onGround = false;

    for (const plat of ARENA_PLATFORMS) {
      if (plat.kind === 'solid') {
        if (rectsOverlap(p, plat)) {
          if (p.vy > 0) {
            p.y = plat.y - p.h;
            p.vy = 0;
            p.onGround = true;
          } else if (p.vy < 0) {
            p.y = plat.y + plat.h;
            p.vy = 0;
          }
        }
      } else if (plat.kind === 'oneway') {
        if (p.vy >= 0 && prevBottom <= plat.y + 3 && rectsOverlap(p, plat)) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
        }
      }
    }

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

    // Spike hazard collision
    for (const h of ARENA_HAZARDS) {
      const spikeHitbox: Rect = { x: h.x + 2, y: h.y + 2, w: h.w - 4, h: h.h };
      if (rectsOverlap(p, spikeHitbox)) {
        this.damagePlayer(1, p.x + p.w / 2 < h.x + h.w / 2 ? -1 : 1, true);
        break;
      }
    }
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
    for (const h of ARENA_HAZARDS) {
      if (p.y + p.h > h.y + 4) continue;
      const spikeTop: Rect = { x: h.x, y: h.y - 4, w: h.w, h: 14 };
      if (rectsOverlap(downBox, spikeTop)) {
        return h;
      }
    }
    return null;
  }

  private checkSlashHits() {
    const p = this.player;
    const slashBox = this.getSlashRect();

    // Check Spike Pogo!
    if (p.slashDir === 'down' && !p.slashHitIds.has(-999)) {
      for (const h of ARENA_HAZARDS) {
        const spikeTop: Rect = { x: h.x, y: h.y - 4, w: h.w, h: 14 };
        if (rectsOverlap(slashBox, spikeTop)) {
          p.slashHitIds.add(-999);
          p.vy = -255;
          p.canAirDash = true;
          p.canDoubleJump = true;
          sound.playHit(true);
          this.usedPogoInRun = true;
          this.completeTipEarly('pogo');
          this.onAchievementEvent?.({ type: 'pogo' });
          this.spawnPogoImpactParticles(p.x + p.w / 2, h.y, 'spike');
          break;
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
          this.usedPogoInRun = true;
          this.completeTipEarly('pogo');
          this.onAchievementEvent?.({ type: 'pogo' });
          const contactX = clamp(p.x + p.w / 2, e.x + 2, e.x + e.w - 2);
          this.spawnPogoImpactParticles(contactX, e.y + 3, e.kind === 'boss' ? 'boss' : 'enemy');
        } else {
          p.vx = (p.slashDir === 'right' ? -1 : 1) * 85;
          sound.playHit(false);
        }
      }
    }

    // Check Stone Wall / Surface Impact (gray pixel sparks)
    if (!p.slashHitIds.has(-998)) {
      for (const plat of ARENA_PLATFORMS) {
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
  }

  private damageEnemy(e: Enemy, amount: number, sourceDir: SlashDirection | 'spirit') {
    if (e.hp <= 0) return;

    const isBossCritPogo = e.kind === 'boss' && sourceDir === 'down';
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
      this.triggerShake(0.08, e.kind === 'boss' ? 2 : 1.2);
    }

    const cx = e.x + e.w / 2;
    const cy = e.y + e.h / 2;
    if (isBossCritPogo) {
      this.spawnParticles(cx, e.y + 4, 14, '#ffffff', 145, 70);
      this.spawnParticles(cx, e.y + 4, 10, '#7dd3fc', 125, 85);
    } else {
      this.spawnParticles(cx, cy, 8, '#ffffff', 110, 80);
      this.spawnParticles(cx, cy, 6, '#ff8800', 95, 110);
    }

    // Knockback non-bosses
    if (e.kind !== 'boss') {
      if (sourceDir === 'right') e.vx = 110;
      else if (sourceDir === 'left') e.vx = -110;
      else if (sourceDir === 'up') e.vy = -120;
    } else {
      // Boss stagger build-up
      e.staggerDamage = (e.staggerDamage ?? 0) + finalDamage;
      if (e.staggerDamage >= 10 && e.bossState !== 'staggered' && e.hp > 0) {
        e.staggerDamage = 0;
        e.bossState = 'staggered';
        e.aiTimer = 2.6;
        e.vx = 0;
        this.spawnParticles(cx, cy, 16, '#ffd166', 120, 120);
        this.showBanner('Guardião Atordoado!', 1.5);
      }
    }

    if (e.hp <= 0) {
      this.kills += 1;
      const points: Record<EnemyKind, number> = {
        crawlid: 100,
        vengefly: 150,
        aspid: 220,
        husk: 300,
        boss: 1500,
      };
      this.score += Math.round(points[e.kind] * comboMultiplier);
      this.spawnParticles(cx, cy, e.kind === 'boss' ? 42 : 16, '#ff7b00', 140, 100);
      this.spawnParticles(cx, cy, e.kind === 'boss' ? 24 : 8, '#ffffff', 120, 60);
      this.spawnGrayDebris(cx, cy, e.kind === 'boss' ? 36 : 16, e.kind === 'boss' ? 165 : 125);
      if (e.kind === 'boss') {
        sound.playVictory();
        this.triggerShake(0.4, 4);
      }
      this.onAchievementEvent?.({
        type: 'enemy_killed',
        kind: e.kind,
        bySpirit: sourceDir === 'spirit',
        tookDamageVsBoss: this.tookDamageVsBoss,
        mode: this.runConfig.mode,
      });
      this.onBestiaryEvent?.({ type: 'defeat', kind: e.kind });
    }

    this.emitHud(true);
  }

  private damagePlayer(amount: number, knockDir: number, fromSpikes = false) {
    const p = this.player;
    if (p.invulnTimer > 0 || this.phase !== 'PLAYING') return;

    this.comboCount = 0;
    this.comboTimer = 0;

    if (this.wave === 3 || this.enemies.some((e) => e.kind === 'boss')) {
      this.tookDamageVsBoss = true;
    }

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 1.15;
    p.focusTimer = 0;
    p.dashTimer = 0;
    p.vx = knockDir * 145;
    p.vy = fromSpikes ? -230 : -180;
    this.hitstopTimer = 0.08;
    this.damageFlashTimer = this.damageFlashDuration;
    this.triggerShake(0.22, 3.2);
    sound.playDamage();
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

      if (e.kind !== 'boss' && enemySpeed >= 1.2 && Math.random() < (enemySpeed - 1.15) * 0.22) {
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
        if (!(e.windupTimer && e.windupTimer > 0)) {
          e.facing = dx >= 0 ? 1 : -1;
        }
        if (e.onGround) {
          // Check if a spike pit lies directly ahead of the Husk
          const probeX = e.facing > 0 ? e.x + e.w + 14 : e.x - 14;
          const pitAhead = ARENA_HAZARDS.some(
            (h) => probeX >= h.x - 4 && probeX <= h.x + h.w + 4 && e.y + e.h >= 234
          );
          if (pitAhead) {
            // Leap cleanly over the spike pit
            e.windupTimer = 0;
            e.vy = -255;
            e.vx = e.facing * 145 * Math.min(1.35, enemySpeed);
            e.aiTimer = 0.7 / enemySpeed;
            this.spawnParticles(ex, e.y + e.h, 5, '#64748b', 55, 80);
          } else if (e.windupTimer && e.windupTimer > 0) {
            e.windupTimer -= dt;
            e.vx *= 0.7;
            if (e.windupTimer <= 0) {
              e.windupTimer = 0;
              e.vy = -215;
              e.vx = e.facing * 124 * Math.min(1.5, enemySpeed);
              e.aiTimer = Math.max(0.55, 1.35 / enemySpeed);
              this.spawnParticles(ex, e.y + e.h, 6, '#ffb703', 60, 70);
            }
          } else if (e.aiTimer <= 0) {
            const lungeRange = 120 * Math.min(1.45, enemySpeed);
            if (Math.abs(dx) < lungeRange) {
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
        this.moveGroundEntity(e, dt, false);
        if (!prevGround && e.onGround) {
          this.spawnParticles(ex, e.y + e.h, 5, '#64748b', 50, 90);
        }
      } else if (e.kind === 'boss') {
        this.updateBoss(e, dt, px);
      }

      // Contact damage (not while boss is staggered or enemy is materializing)
      if ((e.spawnTimer ?? 0) <= 0.12 && e.bossState !== 'staggered' && rectsOverlap(p, e)) {
        this.damagePlayer(1, px < ex ? -1 : 1);
      }
    }
  }

  private moveGroundEntity(e: Enemy, dt: number, patrolTurns: boolean) {
    const patrolSpeed = 42 * this.getSpeedMultiplier();
    // Look-ahead check before moving so patrolling enemies turn around before spike pits or platform edges
    if (patrolTurns && e.onGround && Math.abs(e.vx) > 1) {
      const nextEdgeX = e.vx > 0 ? e.x + e.w + 3 : e.x - 3;
      const footY = e.y + e.h + 2;
      const intoPit = ARENA_HAZARDS.some(
        (h) => nextEdgeX >= h.x - 2 && nextEdgeX <= h.x + h.w + 2 && e.y + e.h >= h.y - 6
      );
      const hasGroundAhead = ARENA_PLATFORMS.some(
        (plat) =>
          nextEdgeX >= plat.x &&
          nextEdgeX <= plat.x + plat.w &&
          footY >= plat.y &&
          footY <= plat.y + 8
      );
      if (intoPit || !hasGroundAhead) {
        e.facing = e.vx > 0 ? -1 : 1;
        e.vx = e.facing * patrolSpeed;
      }
    }

    e.x += e.vx * dt;
    for (const plat of ARENA_PLATFORMS) {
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

    for (const plat of ARENA_PLATFORMS) {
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
      } else if (plat.kind === 'oneway' && e.vy >= 0 && prevBottom <= plat.y + 3 && rectsOverlap(e, plat)) {
        e.y = plat.y - e.h;
        e.vy = 0;
        e.onGround = true;
      }
    }

    // If an enemy gets knocked into a spike pit, make it survive and hop back onto safe ground
    for (const h of ARENA_HAZARDS) {
      if (e.x + e.w > h.x + 2 && e.x < h.x + h.w - 2 && e.y + e.h >= 244) {
        const pitCenter = h.x + h.w / 2;
        const escapeDir: 1 | -1 = e.x + e.w / 2 < pitCenter ? -1 : 1;
        e.facing = escapeDir;
        e.vy = -245;
        e.vx = escapeDir * 115;
        e.onGround = false;
        break;
      }
    }

    // Hard arena bounds safety clamp
    e.x = clamp(e.x, 16, GAME_WIDTH - 16 - e.w);
    if (e.y > 238 - e.h && !ARENA_HAZARDS.some((h) => e.x + e.w > h.x && e.x < h.x + h.w)) {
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
          this.triggerShake(0.18, 2.5);
          const count = enraged ? 5 : 4;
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
        for (const e of this.enemies) {
          if (!proj.hitIds.has(e.id) && rectsOverlap(proj, e)) {
            proj.hitIds.add(e.id);
            this.damageEnemy(e, proj.damage, 'spirit');
          }
        }
      } else if (!remove && proj.from === 'enemy') {
        if (rectsOverlap(proj, p)) {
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
      pt.vy += (pt.gravity ?? 120) * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.alpha = pt.life / pt.maxLife;
    }
  }

  private handleWaveProgression(dt: number) {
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
    if (kind === 'husk') return { w: 18, h: 22 };
    if (kind === 'aspid') return { w: 16, h: 14 };
    if (kind === 'vengefly') return { w: 14, h: 12 };
    return { w: 14, h: 10 };
  }

  private renderWaveTransition(ctx: CanvasRenderingContext2D) {
    if (this.phase !== 'PLAYING') return;

    if (this.waveDelayTimer > 0) {
      const progress = clamp(1 - this.waveDelayTimer / this.waveDelayDuration, 0, 1);

      // Phase 1: Expanding Cyan Soul wave across arena floor when clearing a wave
      if (progress < 0.55) {
        const waveT = clamp(progress / 0.55, 0, 1);
        const rx = 18 + waveT * 230;
        const ry = 4 + waveT * 22;
        ctx.save();
        ctx.globalAlpha = (1 - waveT) * 0.65;
        ctx.strokeStyle = waveT < 0.35 ? '#ffffff' : '#7dd3fc';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(GAME_WIDTH / 2, 238, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Soft vertical Soul sweep rising across background
        ctx.globalAlpha = (1 - waveT) * 0.14;
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(0, Math.round(238 - waveT * 210), GAME_WIDTH, 14);
        ctx.restore();
      }

      // Phase 2: Contracting Amber / Crimson Spawn Telegraph Portals at exact spawn points
      if (progress >= 0.4 && this.upcomingWaveSpawns.length > 0) {
        const telT = clamp((progress - 0.4) / 0.6, 0, 1);
        for (const s of this.upcomingWaveSpawns) {
          const dim = this.getEnemyPreviewSize(s.kind);
          const cx = Math.round(s.x + dim.w / 2);
          const cy = Math.round(s.y + dim.h / 2);
          const isBoss = s.kind === 'boss';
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
          ctx.arc(cx, cy, outerR, this.globalTime * 5, this.globalTime * 5 + Math.PI * 1.45);
          ctx.stroke();

          ctx.globalAlpha = 0.7 + telT * 0.3;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx, cy, innerR * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Phase 3: Arena-wide flash ring right as the new wave materializes
    if (this.waveSpawnFlashTimer > 0) {
      const t = clamp(1 - this.waveSpawnFlashTimer / this.waveSpawnFlashDuration, 0, 1);
      const isBossWave = this.enemies.some((e) => e.kind === 'boss');
      ctx.save();
      ctx.globalAlpha = (1 - t) * (isBossWave ? 0.32 : 0.2);
      ctx.strokeStyle = isBossWave ? '#ff7b00' : '#bae6fd';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      const barW = Math.round(GAME_WIDTH * (0.25 + t * 0.75));
      ctx.globalAlpha = (1 - t) * 0.45;
      ctx.fillStyle = isBossWave ? '#ffd166' : '#e0f2fe';
      ctx.fillRect(Math.round((GAME_WIDTH - barW) / 2), 36, barW, 1);
      ctx.restore();
    }
  }

  public render(ctx: CanvasRenderingContext2D) {
    const sprites = getSprites();
    const bg = getArenaBackground();

    ctx.save();
    if (this.shakeTimer > 0) {
      const sx = Math.round((Math.random() - 0.5) * 2 * this.shakeMagnitude);
      const sy = Math.round((Math.random() - 0.5) * 2 * this.shakeMagnitude);
      ctx.translate(sx, sy);
    }

    // 1. Pre-rendered gothic cavern background
    ctx.drawImage(bg, 0, 0);

    // 2. Subtle Cathedral Light Shafts & Flickering Lumafly lantern glow halos
    const shaftCenters = [88, 240, 392];
    for (let i = 0; i < shaftCenters.length; i++) {
      const cx = shaftCenters[i];
      const beamAlpha = 0.025 + Math.sin(this.globalTime * 0.9 + i * 1.4) * 0.012;
      ctx.fillStyle = `rgba(186, 230, 253, ${beamAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(cx - 12, 16);
      ctx.lineTo(cx + 12, 16);
      ctx.lineTo(cx + 34, 238);
      ctx.lineTo(cx - 26, 238);
      ctx.closePath();
      ctx.fill();
    }

    for (let i = 0; i < LANTERN_POSITIONS.length; i++) {
      const l = LANTERN_POSITIONS[i];
      const pulse = 0.13 + Math.sin(this.globalTime * 4 + i * 1.7) * 0.04;
      ctx.fillStyle = `rgba(123, 223, 242, ${pulse})`;
      ctx.beginPath();
      ctx.arc(l.x + 1, l.y - 1, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Layered Ambient Background Particles (depth ash, falling leaves, light wisps & lumafly orbiters)
    for (const m of this.motes) {
      const mx = Math.round(m.x);
      const my = Math.round(m.y);
      const shimmer = Math.sin(m.phase * 1.7);

      if (m.kind === 'falling_leaf') {
        const tilt = Math.cos(m.phase * 1.35);
        ctx.globalAlpha = clamp(m.baseAlpha + shimmer * 0.08, 0.1, 0.6);
        ctx.fillStyle = m.color;
        if (tilt > 0.35) {
          ctx.fillRect(mx, my, 2, 1);
          ctx.fillRect(mx + 1, my + 1, 1, 1);
        } else if (tilt < -0.35) {
          ctx.fillRect(mx + 1, my, 1, 1);
          ctx.fillRect(mx, my + 1, 2, 1);
        } else {
          ctx.fillRect(mx, my, 1, 2);
        }
      } else if (m.kind === 'light_wisp' || m.kind === 'lantern_fly') {
        const alpha = clamp(m.baseAlpha + shimmer * 0.14, 0.08, 0.72);
        if (m.size > 1 || m.kind === 'lantern_fly') {
          ctx.globalAlpha = alpha * 0.28;
          ctx.fillStyle = m.color;
          ctx.fillRect(mx - 1, my - 1, m.size + 2, m.size + 2);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = m.color;
        ctx.fillRect(mx, my, m.size, m.size);
      } else {
        // depth_ash
        ctx.globalAlpha = clamp(m.baseAlpha + shimmer * 0.06, 0.08, 0.35);
        ctx.fillStyle = m.color;
        ctx.fillRect(mx, my, m.size, m.size);
      }
    }
    ctx.globalAlpha = 1;

    // 3.5. Wave transition portals, soul sweep & spawn flash
    this.renderWaveTransition(ctx);

    // 4. Enemies & Boss
    for (const e of this.enemies) {
      this.renderEnemy(ctx, e, sprites);
    }

    // 5. Player afterimages & Knight
    this.renderPlayer(ctx, sprites);

    // 6. Nail Slash Arc
    if (this.player.slashTimer > 0) {
      this.renderSlashArc(ctx);
    }

    // 7. Projectiles
    for (const proj of this.projectiles) {
      if (proj.kind === 'vengeful_spirit') {
        const frame = Math.floor((this.globalTime + proj.id * 0.07) * 16) % 2;
        const sp = frame === 0 ? sprites.spirit_1 : sprites.spirit_2;
        const img = proj.vx >= 0 ? sp.normal : sp.flipped;

        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.arc(
          Math.round(proj.x + proj.w / 2),
          Math.round(proj.y + proj.h / 2),
          9,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();

        const drawX = Math.round(proj.x) - (proj.vx >= 0 ? 4 : 0);
        const drawY = Math.round(proj.y) - 1;
        ctx.drawImage(img, drawX, drawY);
      } else if (proj.kind === 'shockwave') {
        ctx.fillStyle = '#ff6d00';
        ctx.fillRect(Math.round(proj.x), Math.round(proj.y), proj.w, proj.h);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(Math.round(proj.x) + 2, Math.round(proj.y) + 1, proj.w - 4, proj.h - 3);
      } else {
        ctx.fillStyle = '#ff6d00';
        ctx.fillRect(Math.round(proj.x), Math.round(proj.y), proj.w, proj.h);
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(Math.round(proj.x) + 2, Math.round(proj.y) + 2, 2, 2);
      }
    }

    // 8. Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = clamp(pt.alpha, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 9. Low-HP subtle dark crimson edge vignette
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
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, sprites: Record<string, SpriteSet>) {
    const p = this.player;

    // Dash speed trail & spectral afterimages
    const dashTrailSprite = sprites.knight_dash_trail ?? sprites.knight_dash;
    const trailOx = Math.round((dashTrailSprite.w - p.w) / 2);
    const trailOy = Math.round(dashTrailSprite.h - p.h);
    for (const a of p.afterimages) {
      const fade = clamp(a.alpha, 0, 1);
      const streakLen = Math.round(6 + fade * 12);
      const tailDir = -a.facing;
      const baseX = Math.round(a.x + (a.facing > 0 ? 1 : p.w - 1));

      // Horizontal motion streaks trailing from the ghost
      ctx.globalAlpha = fade * 0.45;
      ctx.fillStyle = fade > 0.55 ? '#e0f2fe' : '#38bdf8';
      ctx.fillRect(
        tailDir > 0 ? baseX : baseX - streakLen,
        Math.round(a.y + 4),
        streakLen,
        1
      );
      ctx.fillRect(
        tailDir > 0 ? baseX + 1 : baseX - Math.round(streakLen * 0.75) - 1,
        Math.round(a.y + 9),
        Math.round(streakLen * 0.75),
        1
      );
      ctx.fillRect(
        tailDir > 0 ? baseX + 2 : baseX - Math.round(streakLen * 0.55) - 2,
        Math.round(a.y + 13),
        Math.round(streakLen * 0.55),
        1
      );

      // Spectral silhouette afterimage aligned with Knight dash pose
      ctx.globalAlpha = fade * 0.72;
      const img = a.facing > 0 ? dashTrailSprite.normal : dashTrailSprite.flipped;
      ctx.drawImage(img, Math.round(a.x - trailOx), Math.round(a.y - trailOy));
    }

    // Active high-velocity wind streaks directly behind the dashing Knight
    if (p.dashTimer > 0) {
      const tailDir = -p.dashDir;
      const anchorX = Math.round(p.x + (p.dashDir > 0 ? 0 : p.w));
      const streaks = [
        { dy: 3, len: 18, color: '#ffffff', alpha: 0.78 },
        { dy: 7, len: 24, color: '#bae6fd', alpha: 0.72 },
        { dy: 11, len: 20, color: '#7dd3fc', alpha: 0.65 },
        { dy: 14, len: 13, color: '#38bdf8', alpha: 0.55 },
      ];
      for (const s of streaks) {
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        ctx.fillRect(tailDir > 0 ? anchorX : anchorX - s.len, Math.round(p.y + s.dy), s.len, 1);
      }
    }
    ctx.globalAlpha = 1;

    // Focus Soul channeling aura, ground rune, contracting ring & orbiting Soul motes
    if (p.focusTimer > 0) {
      const progress = clamp(p.focusTimer / 0.62, 0, 1);
      const cx = Math.round(p.x + p.w / 2);
      const cy = Math.round(p.y + p.h / 2);
      const footY = Math.round(p.y + p.h);

      ctx.save();
      // Rising vertical Soul mist column around Knight
      ctx.globalAlpha = 0.12 + progress * 0.22;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(cx - 8, Math.round(p.y - 6 - progress * 8), 16, Math.round(p.h + 6 + progress * 8));

      // Ground focus sigil beneath Knight's feet
      ctx.globalAlpha = 0.35 + progress * 0.5;
      ctx.strokeStyle = progress > 0.72 ? '#ffffff' : '#7dd3fc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, footY, 7 + progress * 9, 2 + progress * 1.4, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inner pulsing Soul core aura
      ctx.globalAlpha = 0.16 + progress * 0.24;
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(cx, cy, 8 + progress * 5 + Math.sin(this.globalTime * 20) * 1.2, 0, Math.PI * 2);
      ctx.fill();

      // Contracting gathering halo
      const gatherR = 22 - progress * 13 + Math.sin(this.globalTime * 22) * 0.8;
      ctx.globalAlpha = 0.3 + progress * 0.6;
      ctx.strokeStyle = progress > 0.75 ? '#ffffff' : '#bae6fd';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, gatherR, 0, Math.PI * 2);
      ctx.stroke();

      // 4 inward-spiraling Soul motes
      const orbitR = 17 - progress * 11;
      for (let m = 0; m < 4; m++) {
        const ang = this.globalTime * (7 + progress * 5) + (m * Math.PI) / 2;
        const mx = Math.round(cx + Math.cos(ang) * orbitR);
        const my = Math.round(cy + Math.sin(ang) * orbitR);
        ctx.globalAlpha = 0.75 + progress * 0.25;
        ctx.fillStyle = m % 2 === 0 ? '#ffffff' : '#7dd3fc';
        ctx.fillRect(mx - 1, my - 1, 2, 2);
      }
      ctx.restore();
    }

    // Soul Heal Completion Burst (expanding shockwave + cross flare)
    if (this.focusBurstTimer > 0) {
      const bt = clamp(1 - this.focusBurstTimer / this.focusBurstDuration, 0, 1);
      const cx = Math.round(p.x + p.w / 2);
      const cy = Math.round(p.y + p.h / 2);
      ctx.save();
      ctx.globalAlpha = (1 - bt) * 0.9;
      ctx.strokeStyle = bt < 0.35 ? '#ffffff' : '#7dd3fc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, 7 + bt * 22, 0, Math.PI * 2);
      ctx.stroke();

      if (bt < 0.55) {
        const arm = Math.round(4 + (1 - bt / 0.55) * 9);
        ctx.globalAlpha = (1 - bt / 0.55) * 0.95;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - arm, cy, arm * 2 + 1, 1);
        ctx.fillRect(cx, cy - arm, 1, arm * 2 + 1);
      }
      ctx.restore();
    }

    // Brief Soul recharge pulse rim when Nail strikes replenish Soul
    if (this.soulAbsorbTimer > 0 && p.focusTimer <= 0) {
      const st = clamp(this.soulAbsorbTimer / 0.28, 0, 1);
      const cx = Math.round(p.x + p.w / 2);
      const cy = Math.round(p.y + p.h / 2);
      ctx.save();
      ctx.globalAlpha = st * 0.55;
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 10 + (1 - st) * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Blink on invulnerability
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 24) % 2 === 0) {
      return;
    }

    // Monarch Wings double-jump ethereal pulse ring beneath feet
    if (p.doubleJumpTimer > 0.08) {
      const burstProgress = clamp((0.28 - p.doubleJumpTimer) / 0.2, 0, 1);
      const rx = 5 + burstProgress * 12;
      const ry = 1.5 + burstProgress * 2.5;
      ctx.save();
      ctx.globalAlpha = (1 - burstProgress) * 0.72;
      ctx.strokeStyle = burstProgress < 0.4 ? '#ffffff' : '#bae6fd';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(Math.round(p.x + p.w / 2), Math.round(p.y + p.h + 1), rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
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
      ctx.globalAlpha = portalAlpha * 0.92;
      ctx.fillStyle = '#050812';
      ctx.beginPath();
      ctx.ellipse(240, 152, 16 * portalScale, 5 * portalScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(240, 152, 18 * portalScale, 5.5 * portalScale, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = portalAlpha * 0.45;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(239, 152, 2, Math.round(14 * portalScale));
      ctx.restore();
    }

    // Impact shockwave ring on stone floor when Knight touches down
    if (inIntro && introElapsed >= 0.42 && introElapsed < 0.8) {
      const ringProgress = clamp((introElapsed - 0.42) / 0.38, 0, 1);
      const rx = 6 + ringProgress * 22;
      const ry = 1.5 + ringProgress * 2.8;
      ctx.save();
      ctx.globalAlpha = (1 - ringProgress) * 0.85;
      ctx.strokeStyle = ringProgress < 0.35 ? '#ffffff' : '#7dd3fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(240, 238, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    let sprite =
      Math.floor(p.animTime * 2) % 2 === 0 ? sprites.knight_idle : sprites.knight_idle_2;
    let bodyScaleX = 1;
    let bodyScaleY = 1;
    let bodyJitterX = 0;

    if (inIntro) {
      if (introElapsed < 0.22) {
        sprite =
          Math.floor(introElapsed * 18) % 2 === 0 ? sprites.knight_wings_2 : sprites.knight_wings_1;
        bodyScaleX = 1.04;
        bodyScaleY = 0.96;
      } else if (introElapsed < 0.42) {
        sprite = sprites.knight_fall;
        bodyScaleX = 0.88;
        bodyScaleY = 1.15;
      } else if (introElapsed < 0.68) {
        sprite = sprites.knight_focus_1;
        const recover = clamp((introElapsed - 0.42) / 0.26, 0, 1);
        const eased = 1 - Math.pow(1 - recover, 2);
        bodyScaleX = 1.28 - 0.28 * eased;
        bodyScaleY = 0.74 + 0.26 * eased;
      } else if (introElapsed < 0.86) {
        sprite = sprites.knight_slash;
        bodyScaleX = 1.06;
        bodyScaleY = 0.95;
      } else {
        sprite = sprites.knight_idle;
      }
    } else if (p.dashTimer > 0) {
      sprite = sprites.knight_dash;
    } else if (p.focusTimer > 0) {
      const progress = clamp(p.focusTimer / 0.62, 0, 1);
      sprite =
        Math.floor(p.animTime * 14) % 2 === 0 ? sprites.knight_focus_1 : sprites.knight_focus_2;
      bodyScaleX = 1 + Math.sin(this.globalTime * 24) * 0.03 - progress * 0.04;
      bodyScaleY = 1 - Math.sin(this.globalTime * 24) * 0.03 + progress * 0.05;
      if (progress > 0.72) {
        bodyJitterX = Math.round(Math.sin(this.globalTime * 64));
      }
    } else if (p.slashTimer > 0) {
      const firstHalf = p.slashTimer > 0.075;
      if (p.slashDir === 'up') {
        sprite = firstHalf ? sprites.knight_slash_up : sprites.knight_slash_up_2;
      } else if (p.slashDir === 'down') {
        sprite = firstHalf ? sprites.knight_slash_down : sprites.knight_slash_down_2;
      } else {
        sprite = firstHalf ? sprites.knight_slash : sprites.knight_slash_2;
      }
    } else if (p.castTimer > 0) {
      sprite = sprites.knight_cast;
    } else if (!p.onGround) {
      if (p.doubleJumpTimer > 0) {
        const wingElapsed = 0.28 - p.doubleJumpTimer;
        if (wingElapsed < 0.09) sprite = sprites.knight_wings_1;
        else if (wingElapsed < 0.19) sprite = sprites.knight_wings_2;
        else sprite = sprites.knight_wings_3;
      } else {
        sprite = p.vy < 25 ? sprites.knight_jump : sprites.knight_fall;
      }
    } else if (Math.abs(p.vx) > 20) {
      const runFrames = [
        sprites.knight_run_1,
        sprites.knight_run_2,
        sprites.knight_run_3,
        sprites.knight_run_4,
      ];
      sprite = runFrames[Math.floor(p.animTime * 12) % 4];
    }

    const ox = Math.round((sprite.w - p.w) / 2);
    const oy = Math.round(sprite.h - p.h);
    const img = p.facing > 0 ? sprite.normal : sprite.flipped;
    if (bodyScaleX !== 1 || bodyScaleY !== 1 || bodyJitterX !== 0) {
      const footX = Math.round(p.x + p.w / 2) + bodyJitterX;
      const footY = Math.round(p.y + p.h);
      ctx.save();
      ctx.translate(footX, footY);
      ctx.scale(bodyScaleX, bodyScaleY);
      ctx.drawImage(img, -Math.round(sprite.w / 2), -sprite.h);
      ctx.restore();
    } else {
      ctx.drawImage(img, Math.round(p.x - ox), Math.round(p.y - oy));
    }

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

    // Dynamic Pogo-ready pixel indicator above Knight when positioned over spikes
    const pogoHazard = !inIntro ? this.getPogoTargetHazard() : null;
    if (pogoHazard) {
      this.renderPogoIndicator(ctx, pogoHazard);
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
    }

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
        : Math.round((sprite.w - e.w) / 2);
    const oy = Math.round(sprite.h - e.h);
    const jitterX =
      e.kind === 'boss' &&
      (e.bossState === 'windup_jump' ||
        e.bossState === 'windup_dash' ||
        e.bossState === 'windup_rain')
        ? Math.round(Math.sin(e.animTime * 58))
        : 0;

    // Boss windup, rain, dash, slam, and stagger visual cues
    if (e.kind === 'boss') {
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

        // Heavy overhead mace slam swing trail arc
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

    if (e.kind === 'boss') {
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
        const eyeX = Math.round(e.x + (e.facing >= 0 ? 18 : 14)) + jitterX;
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
          ctx.fillRect(mx - 1, my - 1, 2, 2);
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
    if (e.kind === 'boss' && e.flashTimer > 0.1) {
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
    const cx = Math.round(p.x + p.w / 2);
    const cy = Math.round(p.y + p.h / 2);

    ctx.save();
    ctx.translate(cx, cy);
    if (p.slashDir === 'left') ctx.scale(-1, 1);
    else if (p.slashDir === 'up') ctx.rotate(-Math.PI / 2);
    else if (p.slashDir === 'down') ctx.rotate(Math.PI / 2);

    const reach = this.runConfig.charm === 'longnail' ? 5 : 0;
    const baseR = 16 + reach;

    // Progressive sweeping crescent from top (-1.25 rad) down to bottom (+1.25 rad)
    const headAngle = -1.25 + progress * 2.55;
    const tailAngle = Math.max(-1.3, headAngle - (1.75 - progress * 0.45));
    const fade = 1 - progress * 0.38;

    // Soft cyan ethereal trail behind crescent
    ctx.globalAlpha = 0.48 * fade;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(4, 0, baseR, tailAngle, headAngle);
    ctx.stroke();

    // Tapered luminous blade crescent
    const segments = 8;
    ctx.globalAlpha = 0.92 * fade;
    ctx.fillStyle = progress < 0.45 ? '#ffffff' : '#dff6ff';
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const a = tailAngle + (headAngle - tailAngle) * t;
      const thickness = Math.sin(t * Math.PI) * 3.2 + t * 0.9;
      const rOuter = baseR + 2.2 + thickness * 0.5;
      const px = 4 + Math.cos(a) * rOuter;
      const py = Math.sin(a) * rOuter;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = segments; i >= 0; i--) {
      const t = i / segments;
      const a = tailAngle + (headAngle - tailAngle) * t;
      const thickness = Math.sin(t * Math.PI) * 3.2 + t * 0.9;
      const rInner = baseR + 1.5 - thickness * 0.65;
      const px = 4 + Math.cos(a) * rInner;
      const py = Math.sin(a) * rInner;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Bright white leading edge highlight + tip spark
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(4, 0, baseR + 1.5, Math.max(tailAngle, headAngle - 0.85), headAngle);
    ctx.stroke();

    const tipX = Math.round(4 + Math.cos(headAngle) * (baseR + 1.5));
    const tipY = Math.round(Math.sin(headAngle) * (baseR + 1.5));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(tipX - 1, tipY - 1, 2, 2);

    ctx.restore();
  }
}
