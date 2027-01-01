import type { SaveData, StageRecord } from './types';

const STORAGE_KEY = 'wayframe_save_v1';

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { stages: {}, muted: false };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      stages: parsed.stages && typeof parsed.stages === 'object' ? parsed.stages : {},
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { stages: {}, muted: false };
  }
}

export function writeSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

export function recordStageClear(
  data: SaveData,
  levelId: number,
  slides: number,
  timeSec: number,
  relics: number
): SaveData {
  const prev: StageRecord = data.stages[levelId] ?? {
    completed: false,
    bestSlides: null,
    bestTime: null,
    bestRelics: 0,
  };

  const nextRecord: StageRecord = {
    completed: true,
    bestSlides: prev.bestSlides === null ? slides : Math.min(prev.bestSlides, slides),
    bestTime: prev.bestTime === null ? timeSec : Math.min(prev.bestTime, timeSec),
    bestRelics: Math.max(prev.bestRelics, relics),
  };

  const next: SaveData = {
    ...data,
    stages: {
      ...data.stages,
      [levelId]: nextRecord,
    },
  };
  writeSaveData(next);
  return next;
}
