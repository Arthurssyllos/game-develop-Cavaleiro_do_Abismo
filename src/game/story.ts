import { ARENA_HAZARDS, ARENA_PLATFORMS } from './arena';
import { ChapterThemeId, EnemyKind, Hazard, Platform, Rect } from './types';

export type StoryPuzzleKind =
  // Cap. 1 (mantido)
  | 'rune_seal'
  | 'order_orb'
  | 'pressure_plate'
  | 'timed_plate'
  | 'soul_brazier'
  // Cap. 2 (Fúngico / Infecção)
  | 'spore_pod'
  | 'spore_chain'
  | 'mycelium_pad'
  | 'infection_heart'
  // Cap. 3 (Marcial / Santuário)
  | 'blade_gong'
  | 'guard_totem'
  | 'pogo_bell'
  | 'master_crest'
  // Cap. 4 (Solar / Superfície)
  | 'sun_prism'
  | 'sun_altar'
  | 'eclipse_seal';

export interface StoryPuzzleDef {
  id: string;
  kind: StoryPuzzleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  orderIndex?: number;    // For 'order_orb' (1, 2, 3)
  duration?: number;      // For 'timed_plate', 'spore_chain', or 'sun_altar'
  requiredHits?: number;  // For multi-hit puzzles ('infection_heart', 'master_crest', 'sun_prism')
}

export interface StoryPuzzleState extends StoryPuzzleDef {
  activated: boolean;
  timer: number;
  flashTimer: number;
  hits: number;
  charge: number;
}

export interface StorySpawnDef {
  kind: EnemyKind;
  x: number;
  y: number;
  facing: 1 | -1;
  bossVariant?: 'primary' | 'secondary';
}

export interface StoryStageDef {
  stageNumber: number; // 1..5
  title: string;
  subtitle: string;
  objectiveHint: string;
  isBossStage?: boolean;
  playerSpawn: { x: number; y: number; facing: 1 | -1 };
  platforms: Platform[];
  hazards: Hazard[];
  puzzles: StoryPuzzleDef[];
  gate: Rect | null;
  exitPortal: Rect | null;
  spawns: StorySpawnDef[];
  grantsCharmReward?: boolean;
}

export interface StoryChapterDef {
  chapterNumber: number; // 1..4
  title: string;
  subtitle: string;
  theme: ChapterThemeId;
  bossName: string;
  stages: StoryStageDef[];
}

const OUTER_WALLS: Platform[] = [
  { x: 0, y: 0, w: 16, h: 270, kind: 'solid' },
  { x: 464, y: 0, w: 16, h: 270, kind: 'solid' },
  { x: 0, y: 0, w: 480, h: 16, kind: 'solid' },
];

export const STORY_CHAPTERS: StoryChapterDef[] = [
  // =========================================================================
  // CAPÍTULO 1 · PROFUNDEZAS DO ABISMO (Tema: abyss · Chefe: Guardião do Abismo)
  // =========================================================================
  {
    chapterNumber: 1,
    title: 'Profundezas do Abismo',
    subtitle: 'Capítulo 1 · O Despertar nas Trevas',
    theme: 'abyss',
    bossName: 'Guardião do Abismo',
    stages: [
      {
        stageNumber: 1,
        title: 'Átrio dos Selos',
        subtitle: 'Cap. 1 · Fase 1 · Selos Rúnicos',
        objectiveHint: 'Quebre os 2 Selos Rúnicos e derrote os inimigos para abrir o portal.',
        playerSpawn: { x: 42, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 128, h: 32, kind: 'solid' },
          { x: 144, y: 252, w: 40, h: 18, kind: 'solid' },
          { x: 184, y: 238, w: 280, h: 32, kind: 'solid' },
          { x: 384, y: 158, w: 80, h: 16, kind: 'solid' },
          { x: 48, y: 182, w: 68, h: 10, kind: 'oneway' },
          { x: 196, y: 142, w: 96, h: 10, kind: 'oneway' },
          { x: 312, y: 182, w: 64, h: 10, kind: 'oneway' },
        ],
        hazards: [{ x: 144, y: 238, w: 40, h: 32, kind: 'spikes' }],
        puzzles: [
          { id: 'c1s1_seal_1', kind: 'rune_seal', x: 74, y: 164, w: 16, h: 18, label: 'Selo I' },
          { id: 'c1s1_seal_2', kind: 'rune_seal', x: 236, y: 124, w: 16, h: 18, label: 'Selo II' },
        ],
        gate: { x: 384, y: 174, w: 14, h: 64 },
        exitPortal: { x: 424, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'crawlid', x: 230, y: 224, facing: -1 },
          { kind: 'crawlid', x: 226, y: 128, facing: 1 },
          { kind: 'vengefly', x: 320, y: 82, facing: -1 },
        ],
      },
      {
        stageNumber: 2,
        title: 'Câmara da Ordem',
        subtitle: 'Cap. 1 · Fase 2 · Sequência Rúnica',
        objectiveHint: 'Ative os Orbes na ordem I → II → III e derrote os inimigos.',
        playerSpawn: { x: 38, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 96, h: 32, kind: 'solid' },
          { x: 112, y: 252, w: 40, h: 18, kind: 'solid' },
          { x: 152, y: 238, w: 176, h: 32, kind: 'solid' },
          { x: 328, y: 252, w: 40, h: 18, kind: 'solid' },
          { x: 368, y: 238, w: 96, h: 32, kind: 'solid' },
          { x: 392, y: 160, w: 72, h: 16, kind: 'solid' },
          { x: 36, y: 174, w: 72, h: 10, kind: 'oneway' },
          { x: 184, y: 124, w: 112, h: 10, kind: 'oneway' },
          { x: 312, y: 174, w: 72, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 112, y: 238, w: 40, h: 32, kind: 'spikes' },
          { x: 328, y: 238, w: 40, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c1s2_ord_1', kind: 'order_orb', x: 64, y: 156, w: 16, h: 18, orderIndex: 1, label: 'I' },
          { id: 'c1s2_ord_2', kind: 'order_orb', x: 232, y: 106, w: 16, h: 18, orderIndex: 2, label: 'II' },
          { id: 'c1s2_ord_3', kind: 'order_orb', x: 340, y: 156, w: 16, h: 18, orderIndex: 3, label: 'III' },
        ],
        gate: { x: 392, y: 176, w: 14, h: 62 },
        exitPortal: { x: 426, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'crawlid', x: 212, y: 224, facing: 1 },
          { kind: 'vengefly', x: 136, y: 76, facing: 1 },
          { kind: 'vengefly', x: 334, y: 76, facing: -1 },
          { kind: 'aspid', x: 236, y: 60, facing: -1 },
        ],
      },
      {
        stageNumber: 3,
        title: 'Fosso dos Ecos',
        subtitle: 'Cap. 1 · Fase 3 · Placa e Cristal',
        objectiveHint: 'Pise na Placa (10s) e quebre o Cristal no alto; derrote os inimigos.',
        playerSpawn: { x: 36, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 112, h: 32, kind: 'solid' },
          { x: 128, y: 252, w: 200, h: 18, kind: 'solid' },
          { x: 328, y: 238, w: 136, h: 32, kind: 'solid' },
          { x: 392, y: 160, w: 72, h: 16, kind: 'solid' },
          { x: 36, y: 170, w: 72, h: 10, kind: 'oneway' },
          { x: 168, y: 186, w: 48, h: 10, kind: 'oneway' },
          { x: 248, y: 158, w: 48, h: 10, kind: 'oneway' },
          { x: 328, y: 126, w: 56, h: 10, kind: 'oneway' },
        ],
        hazards: [{ x: 128, y: 238, w: 200, h: 32, kind: 'spikes' }],
        puzzles: [
          { id: 'c1s3_plate', kind: 'timed_plate', x: 60, y: 162, w: 24, h: 8, duration: 10, label: 'Placa' },
          { id: 'c1s3_crystal', kind: 'rune_seal', x: 348, y: 108, w: 16, h: 18, label: 'Cristal' },
        ],
        gate: { x: 392, y: 176, w: 14, h: 62 },
        exitPortal: { x: 426, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 344, y: 214, facing: -1 },
          { kind: 'aspid', x: 200, y: 80, facing: 1 },
          { kind: 'vengefly', x: 292, y: 74, facing: -1 },
        ],
      },
      {
        stageNumber: 4,
        title: 'Santuário da Alma',
        subtitle: 'Cap. 1 · Fase 4 · Braseiros Antigos',
        objectiveHint: 'Acenda os 2 Braseiros, pise no Altar central e vença os guardas.',
        playerSpawn: { x: 234, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 120, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 168, y: 238, w: 144, h: 32, kind: 'solid' },
          { x: 312, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 360, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 40, y: 170, w: 72, h: 10, kind: 'oneway' },
          { x: 368, y: 170, w: 72, h: 10, kind: 'oneway' },
          { x: 192, y: 118, w: 96, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 120, y: 238, w: 48, h: 32, kind: 'spikes' },
          { x: 312, y: 238, w: 48, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c1s4_braz_l', kind: 'soul_brazier', x: 68, y: 150, w: 16, h: 20, label: 'Braseiro I' },
          { id: 'c1s4_braz_r', kind: 'soul_brazier', x: 396, y: 150, w: 16, h: 20, label: 'Braseiro II' },
          { id: 'c1s4_plate', kind: 'pressure_plate', x: 228, y: 230, w: 24, h: 8, label: 'Altar' },
        ],
        gate: null,
        exitPortal: { x: 229, y: 84, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 48, y: 214, facing: 1 },
          { kind: 'husk', x: 406, y: 214, facing: -1 },
          { kind: 'aspid', x: 142, y: 74, facing: 1 },
          { kind: 'aspid', x: 322, y: 74, facing: -1 },
        ],
      },
      {
        stageNumber: 5,
        title: 'Trono do Guardião',
        subtitle: 'Cap. 1 · Chefe · Guardião do Abismo',
        objectiveHint: 'Derrote o Guardião do Abismo para pegar a Chave e destrancar o portal acima.',
        isBossStage: true,
        playerSpawn: { x: 80, y: 220, facing: 1 },
        platforms: ARENA_PLATFORMS,
        hazards: ARENA_HAZARDS,
        puzzles: [],
        gate: null,
        exitPortal: { x: 229, y: 94, w: 22, h: 34 },
        spawns: [{ kind: 'boss', x: 360, y: 200, facing: -1 }],
        grantsCharmReward: true,
      },
    ],
  },

  // =========================================================================
  // CAPÍTULO 2 · CAVERNAS DA INFECÇÃO (Tema: fungal · Chefe: Receptáculo Quebrado)
  // =========================================================================
  {
    chapterNumber: 2,
    title: 'Cavernas da Infecção',
    subtitle: 'Capítulo 2 · Esporos Fluorescentes',
    theme: 'fungal',
    bossName: 'Receptáculo Quebrado',
    stages: [
      {
        stageNumber: 1,
        title: 'Galeria dos Esporos',
        subtitle: 'Cap. 2 · Fase 1 · Esporos Fúngicos',
        objectiveHint: 'Estoure as 3 Cápsulas de Esporos nas plataformas e elimine as pragas.',
        playerSpawn: { x: 234, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 96, h: 32, kind: 'solid' },
          { x: 112, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 160, y: 238, w: 160, h: 32, kind: 'solid' },
          { x: 320, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 368, y: 238, w: 96, h: 32, kind: 'solid' },
          { x: 34, y: 176, w: 68, h: 10, kind: 'oneway' },
          { x: 378, y: 176, w: 68, h: 10, kind: 'oneway' },
          { x: 184, y: 132, w: 112, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 112, y: 238, w: 48, h: 32, kind: 'spikes' },
          { x: 320, y: 238, w: 48, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c2s1_spore_l', kind: 'spore_pod', x: 60, y: 158, w: 16, h: 18, label: 'Esporo I' },
          { id: 'c2s1_spore_c', kind: 'spore_pod', x: 232, y: 114, w: 16, h: 18, label: 'Esporo II' },
          { id: 'c2s1_spore_r', kind: 'spore_pod', x: 404, y: 158, w: 16, h: 18, label: 'Esporo III' },
        ],
        gate: null,
        exitPortal: { x: 229, y: 98, w: 22, h: 34 },
        spawns: [
          { kind: 'crawlid', x: 46, y: 224, facing: 1 },
          { kind: 'crawlid', x: 406, y: 224, facing: -1 },
          { kind: 'aspid', x: 140, y: 74, facing: 1 },
          { kind: 'vengefly', x: 332, y: 74, facing: -1 },
        ],
      },
      {
        stageNumber: 2,
        title: 'Lagoa Ácida',
        subtitle: 'Cap. 2 · Fase 2 · Esporos Regenerativos',
        objectiveHint: 'Estoure os 3 Esporos Instáveis em até 9s antes que se regenerem.',
        playerSpawn: { x: 38, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 92, h: 32, kind: 'solid' },
          { x: 108, y: 252, w: 120, h: 18, kind: 'solid' },
          { x: 228, y: 238, w: 56, h: 32, kind: 'solid' },
          { x: 284, y: 252, w: 96, h: 18, kind: 'solid' },
          { x: 380, y: 238, w: 84, h: 32, kind: 'solid' },
          { x: 392, y: 160, w: 72, h: 16, kind: 'solid' },
          { x: 132, y: 184, w: 56, h: 10, kind: 'oneway' },
          { x: 224, y: 142, w: 64, h: 10, kind: 'oneway' },
          { x: 312, y: 182, w: 56, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 108, y: 238, w: 120, h: 32, kind: 'spikes' },
          { x: 284, y: 238, w: 96, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c2s2_chain_1', kind: 'spore_chain', x: 152, y: 166, w: 16, h: 18, duration: 9, label: 'Instável I' },
          { id: 'c2s2_chain_2', kind: 'spore_chain', x: 248, y: 124, w: 16, h: 18, duration: 9, label: 'Instável II' },
          { id: 'c2s2_chain_3', kind: 'spore_chain', x: 332, y: 164, w: 16, h: 18, duration: 9, label: 'Instável III' },
        ],
        gate: { x: 392, y: 176, w: 14, h: 62 },
        exitPortal: { x: 426, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 242, y: 214, facing: -1 },
          { kind: 'vengefly', x: 168, y: 74, facing: 1 },
          { kind: 'aspid', x: 320, y: 76, facing: -1 },
        ],
      },
      {
        stageNumber: 3,
        title: 'Ninho das Áspides',
        subtitle: 'Cap. 2 · Fase 3 · Tapetes Miceliais',
        objectiveHint: 'Salte sobre os 3 Tapetes Miceliais para ganhar impulso e abrir o portão.',
        playerSpawn: { x: 42, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 136, h: 32, kind: 'solid' },
          { x: 152, y: 252, w: 56, h: 18, kind: 'solid' },
          { x: 208, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 312, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 360, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 386, y: 162, w: 78, h: 16, kind: 'solid' },
          { x: 50, y: 168, w: 76, h: 10, kind: 'oneway' },
          { x: 196, y: 118, w: 88, h: 10, kind: 'oneway' },
          { x: 298, y: 168, w: 72, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 152, y: 238, w: 56, h: 32, kind: 'spikes' },
          { x: 312, y: 238, w: 48, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c2s3_pad_1', kind: 'mycelium_pad', x: 76, y: 160, w: 24, h: 8, label: 'Micélio I' },
          { id: 'c2s3_pad_2', kind: 'mycelium_pad', x: 228, y: 110, w: 24, h: 8, label: 'Micélio II' },
          { id: 'c2s3_pad_3', kind: 'mycelium_pad', x: 322, y: 160, w: 24, h: 8, label: 'Micélio III' },
        ],
        gate: { x: 386, y: 178, w: 14, h: 60 },
        exitPortal: { x: 422, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'aspid', x: 132, y: 74, facing: 1 },
          { kind: 'aspid', x: 334, y: 74, facing: -1 },
          { kind: 'husk', x: 228, y: 214, facing: -1 },
          { kind: 'vengefly', x: 244, y: 54, facing: 1 },
        ],
      },
      {
        stageNumber: 4,
        title: 'Bacia Quebrada',
        subtitle: 'Cap. 2 · Fase 4 · Corações da Infecção',
        objectiveHint: 'Quebre os 3 Corações da Infecção (2 golpes cada) e derrote os guardas.',
        playerSpawn: { x: 40, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 108, h: 32, kind: 'solid' },
          { x: 124, y: 252, w: 56, h: 18, kind: 'solid' },
          { x: 180, y: 238, w: 120, h: 32, kind: 'solid' },
          { x: 300, y: 252, w: 56, h: 18, kind: 'solid' },
          { x: 356, y: 238, w: 108, h: 32, kind: 'solid' },
          { x: 56, y: 174, w: 72, h: 10, kind: 'oneway' },
          { x: 352, y: 174, w: 72, h: 10, kind: 'oneway' },
          { x: 188, y: 126, w: 104, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 124, y: 238, w: 56, h: 32, kind: 'spikes' },
          { x: 300, y: 238, w: 56, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c2s4_heart_l', kind: 'infection_heart', x: 83, y: 154, w: 18, h: 20, requiredHits: 2, label: 'Coração I' },
          { id: 'c2s4_heart_c', kind: 'infection_heart', x: 231, y: 218, w: 18, h: 20, requiredHits: 2, label: 'Coração II' },
          { id: 'c2s4_heart_r', kind: 'infection_heart', x: 379, y: 154, w: 18, h: 20, requiredHits: 2, label: 'Coração III' },
        ],
        gate: null,
        exitPortal: { x: 229, y: 92, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 196, y: 214, facing: -1 },
          { kind: 'husk', x: 384, y: 214, facing: -1 },
          { kind: 'aspid', x: 120, y: 72, facing: 1 },
          { kind: 'vengefly', x: 340, y: 70, facing: -1 },
        ],
      },
      {
        stageNumber: 5,
        title: 'Berço da Infecção',
        subtitle: 'Cap. 2 · Chefe · Receptáculo Quebrado',
        objectiveHint: 'Derrote o Receptáculo Quebrado para pegar a Chave e destrancar o portal acima.',
        isBossStage: true,
        playerSpawn: { x: 74, y: 220, facing: 1 },
        platforms: ARENA_PLATFORMS,
        hazards: ARENA_HAZARDS,
        puzzles: [],
        gate: null,
        exitPortal: { x: 229, y: 94, w: 22, h: 34 },
        spawns: [{ kind: 'broken_vessel', x: 356, y: 212, facing: -1 }],
        grantsCharmReward: true,
      },
    ],
  },

  // =========================================================================
  // CAPÍTULO 3 · SANTUÁRIO DOS MESTRES (Tema: sanctuary · Chefes: Oro & Mato)
  // =========================================================================
  {
    chapterNumber: 3,
    title: 'Santuário dos Mestres',
    subtitle: 'Capítulo 3 · Provação das Lâminas',
    theme: 'sanctuary',
    bossName: 'Irmãos do Ferrão · Oro & Mato',
    stages: [
      {
        stageNumber: 1,
        title: 'Pátio da Disciplina',
        subtitle: 'Cap. 3 · Fase 1 · Gongos Marciais',
        objectiveHint: 'Toque os 3 Gongos com golpes do Ferrão (corpo a corpo) e vença os sentinelas.',
        playerSpawn: { x: 38, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 112, h: 32, kind: 'solid' },
          { x: 128, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 176, y: 238, w: 128, h: 32, kind: 'solid' },
          { x: 304, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 352, y: 238, w: 112, h: 32, kind: 'solid' },
          { x: 388, y: 160, w: 76, h: 16, kind: 'solid' },
          { x: 48, y: 174, w: 68, h: 10, kind: 'oneway' },
          { x: 196, y: 136, w: 88, h: 10, kind: 'oneway' },
          { x: 308, y: 180, w: 68, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 128, y: 238, w: 48, h: 32, kind: 'spikes' },
          { x: 304, y: 238, w: 48, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c3s1_gong_1', kind: 'blade_gong', x: 73, y: 154, w: 18, h: 20, label: 'Gongo I' },
          { id: 'c3s1_gong_2', kind: 'blade_gong', x: 231, y: 116, w: 18, h: 20, label: 'Gongo II' },
          { id: 'c3s1_gong_3', kind: 'blade_gong', x: 333, y: 160, w: 18, h: 20, label: 'Gongo III' },
        ],
        gate: { x: 388, y: 176, w: 14, h: 62 },
        exitPortal: { x: 424, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 212, y: 214, facing: -1 },
          { kind: 'crawlid', x: 226, y: 124, facing: 1 },
          { kind: 'aspid', x: 322, y: 70, facing: -1 },
        ],
      },
      {
        stageNumber: 2,
        title: 'Salão dos Estandartes',
        subtitle: 'Cap. 3 · Fase 2 · Totens de Guarda',
        objectiveHint: 'Acerte os 3 Totens de Guarda pelo lado aberto (pelas costas ou por cima).',
        playerSpawn: { x: 234, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 120, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 168, y: 238, w: 144, h: 32, kind: 'solid' },
          { x: 312, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 360, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 40, y: 168, w: 72, h: 10, kind: 'oneway' },
          { x: 368, y: 168, w: 72, h: 10, kind: 'oneway' },
          { x: 192, y: 118, w: 96, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 120, y: 238, w: 48, h: 32, kind: 'spikes' },
          { x: 312, y: 238, w: 48, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c3s2_guard_1', kind: 'guard_totem', x: 396, y: 148, w: 16, h: 20, label: 'Totem I' },
          { id: 'c3s2_guard_2', kind: 'guard_totem', x: 68, y: 148, w: 16, h: 20, label: 'Totem II' },
          { id: 'c3s2_guard_3', kind: 'guard_totem', x: 232, y: 98, w: 16, h: 20, label: 'Totem III' },
        ],
        gate: null,
        exitPortal: { x: 422, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 50, y: 214, facing: 1 },
          { kind: 'husk', x: 396, y: 214, facing: -1 },
          { kind: 'vengefly', x: 132, y: 74, facing: 1 },
          { kind: 'aspid', x: 332, y: 66, facing: -1 },
        ],
      },
      {
        stageNumber: 3,
        title: 'Ponte das Espadas',
        subtitle: 'Cap. 3 · Fase 3 · Sinos Aéreos (Pogo)',
        objectiveHint: 'Bata nos 3 Sinos no ar (ou com Pogo) cruzando a ponte de espinhos.',
        playerSpawn: { x: 38, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 96, h: 32, kind: 'solid' },
          { x: 112, y: 252, w: 248, h: 18, kind: 'solid' },
          { x: 360, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 388, y: 162, w: 76, h: 16, kind: 'solid' },
          { x: 44, y: 176, w: 68, h: 10, kind: 'oneway' },
          { x: 148, y: 152, w: 64, h: 10, kind: 'oneway' },
          { x: 248, y: 152, w: 64, h: 10, kind: 'oneway' },
          { x: 320, y: 196, w: 58, h: 10, kind: 'oneway' },
        ],
        hazards: [{ x: 112, y: 238, w: 248, h: 32, kind: 'spikes' }],
        puzzles: [
          { id: 'c3s3_bell_1', kind: 'pogo_bell', x: 171, y: 132, w: 18, h: 20, label: 'Sino I' },
          { id: 'c3s3_bell_2', kind: 'pogo_bell', x: 271, y: 132, w: 18, h: 20, label: 'Sino II' },
          { id: 'c3s3_bell_3', kind: 'pogo_bell', x: 340, y: 176, w: 18, h: 20, label: 'Sino III' },
        ],
        gate: { x: 388, y: 178, w: 14, h: 60 },
        exitPortal: { x: 424, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'aspid', x: 178, y: 74, facing: 1 },
          { kind: 'aspid', x: 300, y: 74, facing: -1 },
          { kind: 'vengefly', x: 236, y: 56, facing: 1 },
          { kind: 'husk', x: 366, y: 214, facing: -1 },
        ],
      },
      {
        stageNumber: 4,
        title: 'Antesala dos Mestres',
        subtitle: 'Cap. 3 · Fase 4 · Rito dos Mestres',
        objectiveHint: 'Toque os 2 Gongos e quebre o Brasão dos Mestres (3 golpes) no alto.',
        playerSpawn: { x: 234, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 120, h: 32, kind: 'solid' },
          { x: 136, y: 252, w: 40, h: 18, kind: 'solid' },
          { x: 176, y: 238, w: 128, h: 32, kind: 'solid' },
          { x: 304, y: 252, w: 40, h: 18, kind: 'solid' },
          { x: 344, y: 238, w: 120, h: 32, kind: 'solid' },
          { x: 48, y: 174, w: 84, h: 10, kind: 'oneway' },
          { x: 348, y: 174, w: 84, h: 10, kind: 'oneway' },
          { x: 184, y: 126, w: 112, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 136, y: 238, w: 40, h: 32, kind: 'spikes' },
          { x: 304, y: 238, w: 40, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c3s4_gong_l', kind: 'blade_gong', x: 81, y: 154, w: 18, h: 20, label: 'Gongo I' },
          { id: 'c3s4_gong_r', kind: 'blade_gong', x: 381, y: 154, w: 18, h: 20, label: 'Gongo II' },
          { id: 'c3s4_crest', kind: 'master_crest', x: 231, y: 106, w: 18, h: 20, requiredHits: 3, label: 'Brasão' },
        ],
        gate: null,
        exitPortal: { x: 229, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 48, y: 214, facing: 1 },
          { kind: 'husk', x: 406, y: 214, facing: -1 },
          { kind: 'aspid', x: 146, y: 70, facing: 1 },
          { kind: 'aspid', x: 318, y: 70, facing: -1 },
          { kind: 'vengefly', x: 232, y: 54, facing: 1 },
        ],
      },
      {
        stageNumber: 5,
        title: 'Dojo das Lâminas Gêmeas',
        subtitle: 'Cap. 3 · Chefes · Irmãos Oro & Mato',
        objectiveHint: 'Vença a dupla Oro & Mato para pegar a Chave e destrancar o portal acima.',
        isBossStage: true,
        playerSpawn: { x: 234, y: 220, facing: 1 },
        platforms: ARENA_PLATFORMS,
        hazards: ARENA_HAZARDS,
        puzzles: [],
        gate: null,
        exitPortal: { x: 229, y: 94, w: 22, h: 34 },
        spawns: [
          { kind: 'nailmaster', x: 48, y: 210, facing: 1, bossVariant: 'primary' },
          { kind: 'nailmaster', x: 396, y: 210, facing: -1, bossVariant: 'secondary' },
        ],
        grantsCharmReward: true,
      },
    ],
  },

  // =========================================================================
  // CAPÍTULO 4 · RUÍNAS DA SUPERFÍCIE (Tema: surface · Chefe: Receptáculo Maculado)
  // =========================================================================
  {
    chapterNumber: 4,
    title: 'Ruínas da Superfície',
    subtitle: 'Capítulo 4 · Ascensão ao Amanhecer',
    theme: 'surface',
    bossName: 'Receptáculo Maculado',
    stages: [
      {
        stageNumber: 1,
        title: 'Escadaria da Alvorada',
        subtitle: 'Cap. 4 · Fase 1 · Prismas Solares',
        objectiveHint: 'Desperte os 2 Prismas Solares (2 golpes cada) e derrote os últimos guardas.',
        playerSpawn: { x: 38, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 120, h: 32, kind: 'solid' },
          { x: 136, y: 252, w: 52, h: 18, kind: 'solid' },
          { x: 188, y: 238, w: 112, h: 32, kind: 'solid' },
          { x: 300, y: 252, w: 52, h: 18, kind: 'solid' },
          { x: 352, y: 238, w: 112, h: 32, kind: 'solid' },
          { x: 388, y: 160, w: 76, h: 16, kind: 'solid' },
          { x: 44, y: 176, w: 72, h: 10, kind: 'oneway' },
          { x: 196, y: 134, w: 88, h: 10, kind: 'oneway' },
          { x: 308, y: 176, w: 66, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 136, y: 238, w: 52, h: 32, kind: 'spikes' },
          { x: 300, y: 238, w: 52, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c4s1_prism_1', kind: 'sun_prism', x: 72, y: 156, w: 16, h: 20, requiredHits: 2, label: 'Prisma I' },
          { id: 'c4s1_prism_2', kind: 'sun_prism', x: 232, y: 114, w: 16, h: 20, requiredHits: 2, label: 'Prisma II' },
        ],
        gate: { x: 388, y: 176, w: 14, h: 62 },
        exitPortal: { x: 424, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 220, y: 214, facing: -1 },
          { kind: 'aspid', x: 154, y: 74, facing: 1 },
          { kind: 'aspid', x: 326, y: 74, facing: -1 },
          { kind: 'crawlid', x: 220, y: 120, facing: 1 },
        ],
      },
      {
        stageNumber: 2,
        title: 'Torres Partidas',
        subtitle: 'Cap. 4 · Fase 2 · Altares Solares',
        objectiveHint: 'Permaneça sobre cada um dos 3 Altares Solares para canalizar a luz até 100%.',
        playerSpawn: { x: 38, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 96, h: 32, kind: 'solid' },
          { x: 112, y: 252, w: 56, h: 18, kind: 'solid' },
          { x: 168, y: 238, w: 144, h: 32, kind: 'solid' },
          { x: 312, y: 252, w: 56, h: 18, kind: 'solid' },
          { x: 368, y: 238, w: 96, h: 32, kind: 'solid' },
          { x: 392, y: 160, w: 72, h: 16, kind: 'solid' },
          { x: 40, y: 172, w: 68, h: 10, kind: 'oneway' },
          { x: 188, y: 122, w: 104, h: 10, kind: 'oneway' },
          { x: 312, y: 172, w: 68, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 112, y: 238, w: 56, h: 32, kind: 'spikes' },
          { x: 312, y: 238, w: 56, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c4s2_altar_1', kind: 'sun_altar', x: 61, y: 164, w: 26, h: 8, duration: 1.1, label: 'Altar I' },
          { id: 'c4s2_altar_2', kind: 'sun_altar', x: 227, y: 114, w: 26, h: 8, duration: 1.1, label: 'Altar II' },
          { id: 'c4s2_altar_3', kind: 'sun_altar', x: 333, y: 164, w: 26, h: 8, duration: 1.1, label: 'Altar III' },
        ],
        gate: { x: 392, y: 176, w: 14, h: 62 },
        exitPortal: { x: 426, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 212, y: 214, facing: 1 },
          { kind: 'aspid', x: 132, y: 68, facing: 1 },
          { kind: 'aspid', x: 336, y: 68, facing: -1 },
          { kind: 'vengefly', x: 236, y: 54, facing: -1 },
        ],
      },
      {
        stageNumber: 3,
        title: 'Ponte do Crepúsculo',
        subtitle: 'Cap. 4 · Fase 3 · Selos do Eclipse',
        objectiveHint: 'Acerte os 2 Selos do Eclipse durante a fase dourada de Alvorada.',
        playerSpawn: { x: 36, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 120, y: 252, w: 224, h: 18, kind: 'solid' },
          { x: 344, y: 238, w: 120, h: 32, kind: 'solid' },
          { x: 392, y: 160, w: 72, h: 16, kind: 'solid' },
          { x: 44, y: 172, w: 68, h: 10, kind: 'oneway' },
          { x: 156, y: 184, w: 54, h: 10, kind: 'oneway' },
          { x: 244, y: 154, w: 54, h: 10, kind: 'oneway' },
          { x: 322, y: 122, w: 60, h: 10, kind: 'oneway' },
        ],
        hazards: [{ x: 120, y: 238, w: 224, h: 32, kind: 'spikes' }],
        puzzles: [
          { id: 'c4s3_eclipse_1', kind: 'eclipse_seal', x: 70, y: 152, w: 16, h: 20, label: 'Eclipse I' },
          { id: 'c4s3_eclipse_2', kind: 'eclipse_seal', x: 344, y: 102, w: 16, h: 20, label: 'Eclipse II' },
        ],
        gate: { x: 392, y: 176, w: 14, h: 62 },
        exitPortal: { x: 426, y: 204, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 356, y: 214, facing: -1 },
          { kind: 'aspid', x: 190, y: 74, facing: 1 },
          { kind: 'aspid', x: 292, y: 68, facing: -1 },
          { kind: 'vengefly', x: 124, y: 64, facing: 1 },
        ],
      },
      {
        stageNumber: 4,
        title: 'Altar da Superfície',
        subtitle: 'Cap. 4 · Fase 4 · Convergência Solar',
        objectiveHint: 'Desperte os 2 Prismas e canalize o Altar Solar central para abrir a ascensão.',
        playerSpawn: { x: 234, y: 220, facing: 1 },
        platforms: [
          ...OUTER_WALLS,
          { x: 16, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 120, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 168, y: 238, w: 144, h: 32, kind: 'solid' },
          { x: 312, y: 252, w: 48, h: 18, kind: 'solid' },
          { x: 360, y: 238, w: 104, h: 32, kind: 'solid' },
          { x: 40, y: 168, w: 72, h: 10, kind: 'oneway' },
          { x: 368, y: 168, w: 72, h: 10, kind: 'oneway' },
          { x: 192, y: 116, w: 96, h: 10, kind: 'oneway' },
        ],
        hazards: [
          { x: 120, y: 238, w: 48, h: 32, kind: 'spikes' },
          { x: 312, y: 238, w: 48, h: 32, kind: 'spikes' },
        ],
        puzzles: [
          { id: 'c4s4_prism_l', kind: 'sun_prism', x: 68, y: 148, w: 16, h: 20, requiredHits: 2, label: 'Prisma I' },
          { id: 'c4s4_prism_r', kind: 'sun_prism', x: 396, y: 148, w: 16, h: 20, requiredHits: 2, label: 'Prisma II' },
          { id: 'c4s4_altar_c', kind: 'sun_altar', x: 227, y: 230, w: 26, h: 8, duration: 1.1, label: 'Altar Solar' },
        ],
        gate: null,
        exitPortal: { x: 229, y: 82, w: 22, h: 34 },
        spawns: [
          { kind: 'husk', x: 46, y: 214, facing: 1 },
          { kind: 'husk', x: 406, y: 214, facing: -1 },
          { kind: 'aspid', x: 138, y: 72, facing: 1 },
          { kind: 'aspid', x: 326, y: 72, facing: -1 },
          { kind: 'vengefly', x: 234, y: 52, facing: 1 },
        ],
      },
      {
        stageNumber: 5,
        title: 'Pico do Amanhecer',
        subtitle: 'Cap. 4 · Chefe Final · Receptáculo Maculado',
        objectiveHint: 'Derrote o Receptáculo Maculado para pegar a Chave da Superfície.',
        isBossStage: true,
        playerSpawn: { x: 74, y: 220, facing: 1 },
        platforms: ARENA_PLATFORMS,
        hazards: ARENA_HAZARDS,
        puzzles: [],
        gate: null,
        exitPortal: { x: 229, y: 94, w: 22, h: 34 },
        spawns: [{ kind: 'hollow_vessel', x: 356, y: 198, facing: -1 }],
        grantsCharmReward: false,
      },
    ],
  },
];

// Keep backward-compatible flat reference to Chapter 1 stages if needed
export const STORY_STAGES: StoryStageDef[] = STORY_CHAPTERS[0].stages;
