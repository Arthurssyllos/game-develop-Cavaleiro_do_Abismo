export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 270;
export const RENDER_SCALE = 4;
export const SCENE_PIXEL_SCALE = 2;
export const TILE_SIZE = 16;

export type GamePhase =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'CAMPFIRE'
  | 'VICTORY'
  | 'GAME_OVER';

export type GameMode = 'classic' | 'abyss' | 'boss_rush' | 'endless' | 'story';

export type ChapterThemeId = 'abyss' | 'fungal' | 'sanctuary' | 'surface';

export type CharmId = 'longnail' | 'soul_catcher' | 'dashmaster' | 'fragile_heart';

export interface RunConfig {
  mode: GameMode;
  charm: CharmId;
}

export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface GameSettings {
  muted: boolean;
  musicEnabled: boolean;
  screenShake: boolean;
  scanlines: boolean;
  beginnerTips: boolean;
  gamepadEnabled: boolean;
  hapticsEnabled: boolean;
  touchControlsMode: TouchControlsMode;
}

export interface ContextualTip {
  id: 'heal' | 'dash' | 'pogo' | 'cast' | 'double_jump';
  title: string;
  detail: string;
}

export type SlashDirection = 'left' | 'right' | 'up' | 'down';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Platform extends Rect {
  kind: 'solid' | 'oneway';
}

export interface Hazard extends Rect {
  kind: 'spikes';
}

export interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  hp: number;
  maxHp: number;
  soul: number; // 0..99
  maxSoul: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDir: 1 | -1;
  dashTrailTimer: number;
  dashWallHitThisDash: boolean;
  canAirDash: boolean;
  canDoubleJump: boolean;
  doubleJumpTimer: number;
  slashTimer: number;
  slashCooldown: number;
  slashDir: SlashDirection;
  slashHitIds: Set<number>;
  focusTimer: number;
  focusCooldown: number;
  castTimer: number;
  castCooldown: number;
  animTime: number;
  walkCycle: number;
  landSquashTimer: number;
  jumpSquashTimer: number;
  tiltAngle: number;
  afterimages: Array<{
    x: number;
    y: number;
    facing: 1 | -1;
    alpha: number;
    shadowKey?: string;
    trailKey?: string;
    footAdjustY?: number;
  }>;
}

export type EnemyKind =
  | 'crawlid'
  | 'vengefly'
  | 'aspid'
  | 'husk'
  | 'boss'
  | 'broken_vessel'
  | 'nailmaster'
  | 'hollow_vessel';

export type BossState =
  | 'idle'
  | 'windup_jump'
  | 'jumping'
  | 'slam_recover'
  | 'windup_dash'
  | 'dashing'
  | 'windup_rain'
  | 'staggered';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  onGround: boolean;
  animTime: number;
  flashTimer: number;
  aiTimer: number;
  aiPhase: number;
  bossState?: BossState;
  bossVariant?: 'primary' | 'secondary';
  staggerDamage?: number;
  windupTimer?: number;
  wasOnGround?: boolean;
  spawnTimer?: number;
  knockbackTimer?: number;
  spikeCooldown?: number;
}

export interface Projectile {
  id: number;
  from: 'player' | 'enemy';
  kind: 'vengeful_spirit' | 'infection_orb' | 'shockwave';
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  hitIds: Set<number>;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity?: number;
  kind?: 'dot' | 'spark' | 'shard' | 'flare' | 'dust' | 'glint';
  angle?: number;
  spin?: number;
}

export type AmbientMoteKind = 'depth_ash' | 'falling_leaf' | 'light_wisp' | 'lantern_fly';

export interface AmbientMote {
  kind: AmbientMoteKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  swayAmp: number;
  swaySpeed: number;
  baseAlpha: number;
  color: string;
  anchorX?: number;
  anchorY?: number;
}

export type WeatherKind = 'snow' | 'dust' | 'spore' | 'petal';

export interface WeatherParticle {
  kind: WeatherKind;
  band: 'far' | 'mid';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  swayAmp: number;
  swaySpeed: number;
  alpha: number;
  color: string;
  glowColor?: string;
}

export interface AtmosphericDustParticle {
  depth: 'deep' | 'recess';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  bobSpeed: number;
  bobAmp: number;
  swaySpeed: number;
  swayAmp: number;
  alpha: number;
  color: string;
  haloColor: string;
}

export interface WaterPuddle {
  x: number;
  y: number;
  w: number;
  theme: ChapterThemeId;
}

export interface WaterRippleParticle {
  kind: 'ring' | 'droplet';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  highlightColor: string;
  puddleX: number;
  puddleW: number;
}

export interface DashCollisionSparkParticle {
  kind: 'flash' | 'shockring' | 'streak' | 'ember' | 'chip';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  length: number;
  angle: number;
  spin: number;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  bounce: number;
  color: string;
  coreColor: string;
  wallNormalX: 1 | -1;
}

export interface HudSnapshot {
  mode: GameMode;
  hp: number;
  maxHp: number;
  soul: number;
  maxSoul: number;
  wave: number;
  totalWaves: number | null;
  wavesSurvived: number;
  waveTitle: string;
  speedMultiplier: number;
  score: number;
  kills: number;
  elapsedSeconds: number;
  comboCount: number;
  comboMultiplier: number;
  comboTimeRemaining: number;
  comboBrokenSeq: number;
  comboBrokenMultiplier: number;
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    staggered: boolean;
  } | null;
  bannerText: string | null;
  bannerId: number;
  contextualTip: ContextualTip | null;
  storyInfo: {
    chapterNumber: number;
    totalChapters: number;
    chapterTitle: string;
    theme: ChapterThemeId;
    stageNumber: number;
    totalStages: number;
    title: string;
    objectiveHint: string;
    puzzleSolved: number;
    puzzleTotal: number;
    puzzleComplete: boolean;
    enemiesRemaining: number;
    portalOpen: boolean;
    nearCampfire: boolean;
    campfireAvailable: boolean;
    hasPortalKey: boolean;
    isBossStage: boolean;
    checkpointActive: boolean;
  } | null;
  campfireInfo: {
    clearedChapter: number;
    clearedChapterTitle: string;
    nextChapter: number;
    nextChapterTitle: string;
    nextTheme: ChapterThemeId;
  } | null;
}

export interface StoryCheckpoint {
  chapterIndex: number;
  charm: CharmId;
  score: number;
  kills: number;
  elapsedSeconds: number;
  hasPortalKey: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  attackPressed: boolean;
  dashPressed: boolean;
  focusHeld: boolean;
  castPressed: boolean;
}
