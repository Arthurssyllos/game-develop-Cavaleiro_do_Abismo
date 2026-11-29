import { CharmId, StoryCheckpoint } from './types';

const ENDLESS_RECORD_KEY = 'cavaleiro_abismo_sobrevivencia_v1';
const STORY_CHECKPOINT_KEY = 'cavaleiro_abismo_historia_checkpoint_v1';

export interface SurvivalRecordStore {
  bestWavesSurvived: number;
  bestScore: number;
}

export function loadSurvivalRecord(): SurvivalRecordStore {
  const fallback: SurvivalRecordStore = { bestWavesSurvived: 0, bestScore: 0 };
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(ENDLESS_RECORD_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SurvivalRecordStore>;
    return {
      bestWavesSurvived:
        typeof parsed.bestWavesSurvived === 'number' && parsed.bestWavesSurvived >= 0
          ? Math.floor(parsed.bestWavesSurvived)
          : 0,
      bestScore:
        typeof parsed.bestScore === 'number' && parsed.bestScore >= 0
          ? Math.floor(parsed.bestScore)
          : 0,
    };
  } catch {
    return fallback;
  }
}

export function saveSurvivalRecord(record: SurvivalRecordStore): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ENDLESS_RECORD_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

const VALID_CHARMS = new Set<CharmId>(['longnail', 'soul_catcher', 'dashmaster', 'fragile_heart']);

export function loadStoryCheckpoint(): StoryCheckpoint | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STORY_CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoryCheckpoint>;
    if (
      typeof parsed.chapterIndex !== 'number' ||
      parsed.chapterIndex < 0 ||
      parsed.chapterIndex > 2
    ) {
      return null;
    }
    const charm: CharmId =
      parsed.charm && VALID_CHARMS.has(parsed.charm) ? parsed.charm : 'longnail';
    return {
      chapterIndex: Math.floor(parsed.chapterIndex),
      charm,
      score: typeof parsed.score === 'number' && parsed.score >= 0 ? Math.floor(parsed.score) : 0,
      kills: typeof parsed.kills === 'number' && parsed.kills >= 0 ? Math.floor(parsed.kills) : 0,
      elapsedSeconds:
        typeof parsed.elapsedSeconds === 'number' && parsed.elapsedSeconds >= 0
          ? Math.floor(parsed.elapsedSeconds)
          : 0,
      hasPortalKey: Boolean(parsed.hasPortalKey),
    };
  } catch {
    return null;
  }
}

export function saveStoryCheckpoint(checkpoint: StoryCheckpoint): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORY_CHECKPOINT_KEY, JSON.stringify(checkpoint));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearStoryCheckpoint(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(STORY_CHECKPOINT_KEY);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
