import { EnemyKind, GameMode } from './types';

export type AchievementId =
  | 'first_slay'
  | 'pogo_acolyte'
  | 'soul_weaver'
  | 'guardian_slayer'
  | 'radiant_duel'
  | 'abyss_conqueror';

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  target: number;
}

export interface AchievementStats {
  totalKills: number;
  totalPogos: number;
  totalSpiritKills: number;
  bossKills: number;
  bossNoHitKills: number;
  abyssVictories: number;
}

export interface AchievementStore {
  stats: AchievementStats;
  unlocked: Partial<Record<AchievementId, string>>;
}

export type GameAchievementEvent =
  | {
      type: 'enemy_killed';
      kind: EnemyKind;
      bySpirit: boolean;
      tookDamageVsBoss: boolean;
      mode: GameMode;
    }
  | { type: 'pogo' }
  | { type: 'victory'; mode: GameMode };

const STORAGE_KEY = 'cavaleiro_abismo_conquistas_v1';

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_slay',
    title: 'Despertar do Ferrão',
    description: 'Derrote 15 inimigos na arena.',
    target: 15,
  },
  {
    id: 'pogo_acolyte',
    title: 'Dança nos Espinhos',
    description: 'Execute 5 ataques Pogo em espinhos ou inimigos.',
    target: 5,
  },
  {
    id: 'soul_weaver',
    title: 'Alma Incandescente',
    description: 'Elimine 3 inimigos usando a Alma Vingativa.',
    target: 3,
  },
  {
    id: 'guardian_slayer',
    title: 'Queda do Guardião',
    description: 'Derrote o Guardião da Encruzilhada.',
    target: 1,
  },
  {
    id: 'radiant_duel',
    title: 'Sombra Intocada',
    description: 'Derrote o Chefe sem sofrer dano na batalha contra ele.',
    target: 1,
  },
  {
    id: 'abyss_conqueror',
    title: 'Senhor do Abismo',
    description: 'Vença uma partida no modo Fúria do Abismo.',
    target: 1,
  },
];

export function createEmptyAchievementStore(): AchievementStore {
  return {
    stats: {
      totalKills: 0,
      totalPogos: 0,
      totalSpiritKills: 0,
      bossKills: 0,
      bossNoHitKills: 0,
      abyssVictories: 0,
    },
    unlocked: {},
  };
}

export function loadAchievementStore(): AchievementStore {
  const fallback = createEmptyAchievementStore();
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AchievementStore>;
    return {
      stats: {
        ...fallback.stats,
        ...(parsed.stats ?? {}),
      },
      unlocked: parsed.unlocked && typeof parsed.unlocked === 'object' ? parsed.unlocked : {},
    };
  } catch {
    return fallback;
  }
}

export function saveAchievementStore(store: AchievementStore): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetAchievementStore(): AchievementStore {
  const empty = createEmptyAchievementStore();
  saveAchievementStore(empty);
  return empty;
}

function getStatValue(id: AchievementId, stats: AchievementStats): number {
  switch (id) {
    case 'first_slay':
      return stats.totalKills;
    case 'pogo_acolyte':
      return stats.totalPogos;
    case 'soul_weaver':
      return stats.totalSpiritKills;
    case 'guardian_slayer':
      return stats.bossKills;
    case 'radiant_duel':
      return stats.bossNoHitKills;
    case 'abyss_conqueror':
      return stats.abyssVictories;
  }
}

export function getAchievementProgress(
  def: AchievementDefinition,
  store: AchievementStore
): { current: number; target: number; unlocked: boolean } {
  const unlocked = Boolean(store.unlocked[def.id]);
  const raw = getStatValue(def.id, store.stats);
  const current = unlocked ? def.target : Math.min(def.target, raw);
  return { current, target: def.target, unlocked };
}

export function applyAchievementEvent(
  store: AchievementStore,
  event: GameAchievementEvent
): { nextStore: AchievementStore; newlyUnlocked: AchievementDefinition[] } {
  const nextStats: AchievementStats = { ...store.stats };
  const nextUnlocked: Partial<Record<AchievementId, string>> = { ...store.unlocked };

  if (event.type === 'enemy_killed') {
    nextStats.totalKills += 1;
    if (event.bySpirit) {
      nextStats.totalSpiritKills += 1;
    }
    if (
      event.kind === 'boss' ||
      event.kind === 'broken_vessel' ||
      event.kind === 'nailmaster' ||
      event.kind === 'hollow_vessel'
    ) {
      nextStats.bossKills += 1;
      if (!event.tookDamageVsBoss) {
        nextStats.bossNoHitKills += 1;
      }
    }
  } else if (event.type === 'pogo') {
    nextStats.totalPogos += 1;
  } else if (event.type === 'victory') {
    if (event.mode === 'abyss') {
      nextStats.abyssVictories += 1;
    }
  }

  const newlyUnlocked: AchievementDefinition[] = [];
  const nowIso = new Date().toISOString();

  for (const def of ACHIEVEMENTS) {
    if (!nextUnlocked[def.id] && getStatValue(def.id, nextStats) >= def.target) {
      nextUnlocked[def.id] = nowIso;
      newlyUnlocked.push(def);
    }
  }

  return {
    nextStore: {
      stats: nextStats,
      unlocked: nextUnlocked,
    },
    newlyUnlocked,
  };
}
