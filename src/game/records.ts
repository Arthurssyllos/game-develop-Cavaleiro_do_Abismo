const ENDLESS_RECORD_KEY = 'cavaleiro_abismo_sobrevivencia_v1';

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
