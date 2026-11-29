import { CharmId } from './types';

export type UnlockedCharmsStore = Record<CharmId, boolean>;

export interface CharmDefinition {
  id: CharmId;
  name: string;
  bonus: string;
  desc: string;
  unlockHint: string;
}

export const CHARMS_CATALOG: CharmDefinition[] = [
  {
    id: 'longnail',
    name: 'Ferrão Longo',
    bonus: '+Alcance do Golpe',
    desc: 'Aumenta o alcance do arco do ferrão em todas as direções.',
    unlockHint: 'Desbloqueado desde o início.',
  },
  {
    id: 'soul_catcher',
    name: 'Apanhador de Almas',
    bonus: '+50% de Alma',
    desc: 'Coleta mais Alma a cada golpe acertado em inimigos.',
    unlockHint: 'Modo História: derrote o chefão do Capítulo 1.',
  },
  {
    id: 'dashmaster',
    name: 'Mestre do Dash',
    bonus: '-45% Recarga de Dash',
    desc: 'Reduz quase pela metade o intervalo entre avanços sombrios.',
    unlockHint: 'Modo História: derrote o chefão do Capítulo 2.',
  },
  {
    id: 'fragile_heart',
    name: 'Coração Frágil',
    bonus: '+2 Máscaras de Vida',
    desc: 'Começa a partida com 7 Máscaras de Vida em vez de 5.',
    unlockHint: 'Modo História: derrote o chefão do Capítulo 3.',
  },
];

const LEGACY_CHARMS_STORAGE_KEY = 'cavaleiro_abismo_amuletos_desbloqueados_v1';
const CHARMS_STORAGE_KEY = 'cavaleiro_abismo_amuletos_desbloqueados_v2';

export function createDefaultUnlockedCharms(): UnlockedCharmsStore {
  return {
    longnail: true,
    soul_catcher: false,
    dashmaster: false,
    fragile_heart: false,
  };
}

export function loadUnlockedCharms(): UnlockedCharmsStore {
  const fallback = createDefaultUnlockedCharms();
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    window.localStorage.removeItem(LEGACY_CHARMS_STORAGE_KEY);
    const raw = window.localStorage.getItem(CHARMS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UnlockedCharmsStore>;
    return {
      longnail: true,
      soul_catcher: Boolean(parsed.soul_catcher),
      dashmaster: Boolean(parsed.dashmaster),
      fragile_heart: Boolean(parsed.fragile_heart),
    };
  } catch {
    return fallback;
  }
}

export function saveUnlockedCharms(store: UnlockedCharmsStore): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      CHARMS_STORAGE_KEY,
      JSON.stringify({ ...store, longnail: true })
    );
  } catch {
    // Ignore storage access errors
  }
}

export function resetUnlockedCharms(): UnlockedCharmsStore {
  const fresh = createDefaultUnlockedCharms();
  saveUnlockedCharms(fresh);
  return fresh;
}

export function unlockCharmInStore(
  store: UnlockedCharmsStore,
  charm: CharmId
): { nextStore: UnlockedCharmsStore; newlyUnlocked: boolean } {
  if (store[charm]) {
    return { nextStore: store, newlyUnlocked: false };
  }
  const nextStore: UnlockedCharmsStore = {
    ...store,
    longnail: true,
    [charm]: true,
  };
  saveUnlockedCharms(nextStore);
  return { nextStore, newlyUnlocked: true };
}

export const STORY_CHAPTER_CHARM_MAP: Partial<Record<number, CharmId>> = {
  1: 'soul_catcher',
  2: 'dashmaster',
  3: 'fragile_heart',
};

export function unlockStoryChapterCharmInStore(
  store: UnlockedCharmsStore,
  chapterNumber: number
): { nextStore: UnlockedCharmsStore; unlockedCharm: CharmDefinition | null } {
  const targetCharmId = STORY_CHAPTER_CHARM_MAP[chapterNumber];
  if (!targetCharmId) {
    return { nextStore: store, unlockedCharm: null };
  }
  const { nextStore, newlyUnlocked } = unlockCharmInStore(store, targetCharmId);
  if (!newlyUnlocked) {
    return { nextStore: store, unlockedCharm: null };
  }
  const unlockedCharm = CHARMS_CATALOG.find((c) => c.id === targetCharmId) ?? null;
  return { nextStore, unlockedCharm };
}

export function unlockNextStoryCharmInStore(
  store: UnlockedCharmsStore
): { nextStore: UnlockedCharmsStore; unlockedCharm: CharmDefinition | null } {
  const nextLocked = CHARMS_CATALOG.find((c) => !store[c.id]);
  if (!nextLocked) {
    return { nextStore: store, unlockedCharm: null };
  }
  const { nextStore } = unlockCharmInStore(store, nextLocked.id);
  return { nextStore, unlockedCharm: nextLocked };
}
