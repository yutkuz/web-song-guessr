import { GameDifficulty } from '@/types';

export const STAGE_DURATIONS = [0.7, 2.7, 10] as const;  // saniye
export const MAX_STAGES = 3;
export const PREVIEW_DURATION = 30;    // saniye (doğru tahmin sonrası)
export const DEBOUNCE_DELAY = 300;     // ms (arama debounce)
export const TOTAL_DURATION = 10;      // progress bar toplam süresi

export interface DifficultyConfig {
  label: string;
  description: string;
  totalSongs: number;
  stageDurations: readonly [number, number, number];
  totalDuration: number;
  marks: readonly [number, number];
  scores: readonly [number, number, number];
}

export const DIFFICULTY_CONFIG: Record<GameDifficulty, DifficultyConfig> = {
  easy: {
    label: 'Kolay',
    description: '5 güncel ve bilindik şarkı · 0.7s / 2.7s / 10s',
    totalSongs: 5,
    stageDurations: [0.7, 2.7, 10],
    totalDuration: 10,
    marks: [0.7, 2.7],
    scores: [100, 70, 40],
  },
  hard: {
    label: 'Zor',
    description: '6 eski ve zorlu şarkı · 0.65s / 2.6s / 7s · Jokerli',
    totalSongs: 6,
    stageDurations: [0.65, 2.6, 7],
    totalDuration: 7,
    marks: [0.65, 2.6],
    scores: [100, 70, 40],
  },
};
