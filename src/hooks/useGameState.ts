'use client';

import { useCallback, useEffect, useState } from 'react';
import { GameMode, GameState, GameStatus, GameStats, GuessResult, Stage, Track } from '@/types';
import { STAGE_DURATIONS, MAX_STAGES } from '@/constants/game';
const INITIAL_STATS: GameStats = {
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  maxStreak: 0,
  distribution: [0, 0, 0],
  lastPlayedDate: '',
};
const PLAYED_INDEXES_KEY = 'song-guessr-played-catalog-indexes';
const FALLBACK_TRACKS_KEY = 'song-guessr-last-valid-tracks';

const readPlayedIndexes = (): number[] => {
  if (typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(window.sessionStorage.getItem(PLAYED_INDEXES_KEY) || '[]');
    return Array.isArray(value) ? value.filter((index): index is number => Number.isInteger(index) && index >= 0) : [];
  } catch {
    return [];
  }
};

const savePlayedIndexes = (indexes: number[]) => {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(PLAYED_INDEXES_KEY, JSON.stringify([...new Set(indexes)]));
};

const readFallbackTracks = (): Track[] => {
  if (typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(window.sessionStorage.getItem(FALLBACK_TRACKS_KEY) || '[]');
    return Array.isArray(value) && value.length >= 5
      ? value.slice(0, 5).filter((track): track is Track => Boolean(track?.id && track?.title && track?.artist && track?.previewUrl))
      : [];
  } catch {
    return [];
  }
};

const saveFallbackTracks = (tracks: Track[]) => {
  if (typeof window !== 'undefined') window.sessionStorage.setItem(FALLBACK_TRACKS_KEY, JSON.stringify(tracks));
};

export type Feedback = 'correct' | 'wrong' | null;

export interface UseGameStateReturn {
  track: Track | null;
  stages: Stage[];
  currentStageIndex: number;
  status: GameStatus;
  mode: GameMode;
  selectedTrack: Track | null;
  stats: GameStats;
  score: number;
  error: string | null;
  isLoading: boolean;
  songNumber: number;
  totalSongs: number;
  feedback: Feedback;
  roundComplete: boolean;
  selectTrack: (track: Track | null) => void;
  submitGuess: () => void;
  skipStage: () => void;
  resetGame: () => Promise<void>;
  setStatus: React.Dispatch<React.SetStateAction<GameStatus>>;
  gameState: GameState;
  nextSong: () => void;
}

export const createInitialStages = (): Stage[] =>
  STAGE_DURATIONS.map((duration, index) => ({ index, duration, result: 'pending' as GuessResult, guess: null }));

export function useGameState(mode: GameMode = 'unlimited'): UseGameStateReturn {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [songIndex, setSongIndex] = useState(0);
  const [stages, setStages] = useState<Stage[]>(createInitialStages);
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [status, setStatus] = useState<GameStatus>('loading');
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [stats, setStats] = useState<GameStats>(INITIAL_STATS);
  const [score, setScore] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [roundComplete, setRoundComplete] = useState(false);

  const initGame = useCallback(async () => {
    setStatus('loading'); setError(null); setFeedback(null); setRoundComplete(false); setScore(0);
    try {
      const selectedIndexes: number[] = [];
      const previousIndexes = readPlayedIndexes();
      let excludeIndexes = [...previousIndexes];
      const loadedTracks: Track[] = [];

      for (let songNumber = 0; songNumber < 5; songNumber += 1) {
        const exclude = [...excludeIndexes, ...selectedIndexes].join(',');
        const response = await fetch(`/api/daily-tracks?count=1${exclude ? `&exclude=${exclude}` : ''}`, { cache: 'no-store' });
        if (!response.ok && previousIndexes.length > 0) {
          excludeIndexes = [];
          const retry = await fetch(`/api/daily-tracks?count=1${selectedIndexes.length ? `&exclude=${selectedIndexes.join(',')}` : ''}`, { cache: 'no-store' });
          if (!retry.ok) throw new Error(`Şarkılar alınamadı (HTTP ${retry.status})`);
          const data = await retry.json() as Track & { catalogIndex?: number };
          if (!data || typeof data.id !== 'number' || typeof data.catalogIndex !== 'number') throw new Error('Beş şarkılık liste hazırlanamadı');
          loadedTracks.push(data);
          selectedIndexes.push(data.catalogIndex);
          continue;
        }
        if (!response.ok) throw new Error(`Şarkılar alınamadı (HTTP ${response.status})`);
        const data = await response.json() as Track & { catalogIndex?: number };
        if (!data || typeof data.id !== 'number') throw new Error('Beş şarkılık liste hazırlanamadı');
        loadedTracks.push(data);
        if (typeof data.catalogIndex !== 'number') throw new Error('Şarkı seçim bilgisi alınamadı');
        selectedIndexes.push(data.catalogIndex);
      }

      if (loadedTracks.length !== 5) throw new Error('Beş şarkılık liste hazırlanamadı');
      const allPlayedIndexes = [...previousIndexes, ...selectedIndexes];
      savePlayedIndexes(allPlayedIndexes.length >= 95 ? [] : allPlayedIndexes);
      saveFallbackTracks(loadedTracks);
      setTracks(loadedTracks); setSongIndex(0); setStages(createInitialStages()); setCurrentStageIndex(0); setSelectedTrack(null); setStatus('ready');
      setStats(INITIAL_STATS);
      setScore(0);
    } catch (err) {
      const fallbackTracks = readFallbackTracks();
      if (fallbackTracks.length >= 5) {
        setTracks(fallbackTracks); setSongIndex(0); setStages(createInitialStages()); setCurrentStageIndex(0); setSelectedTrack(null); setStatus('ready');
        setError('Deezer geçici olarak kullanılamıyor; son geçerli şarkı havuzu kullanılıyor.');
        setStats(INITIAL_STATS);
        return;
      }
      setError(err instanceof Error ? err.message : 'Şarkılar yüklenemedi');
      setStatus('ready');
    }
  }, [mode]);

  useEffect(() => { initGame(); }, [initGame]);

  const track = tracks[songIndex] ?? null;
  const selectTrack = useCallback((value: Track | null) => setSelectedTrack(value), []);

  const advance = useCallback(() => {
    if (songIndex >= tracks.length - 1) {
      setStatus('won');
      return;
    }
    setSongIndex((index) => index + 1);
    setStages(createInitialStages());
    setCurrentStageIndex(0);
    setSelectedTrack(null);
    setStatus('ready');
  }, [songIndex, tracks.length]);

  const nextSong = useCallback(() => {
    setRoundComplete(false);
    advance();
  }, [advance]);

  const submitGuess = useCallback(() => {
    if (!selectedTrack || !track || status === 'loading' || status === 'won') return;
    const correct = selectedTrack.id === track.id || (selectedTrack.title.toLocaleLowerCase('tr-TR') === track.title.toLocaleLowerCase('tr-TR') && selectedTrack.artist.toLocaleLowerCase('tr-TR') === track.artist.toLocaleLowerCase('tr-TR'));
    setFeedback(correct ? 'correct' : 'wrong');
    setTimeout(() => setFeedback(null), 650);
    setStages((previous) => previous.map((stage, index) => index === currentStageIndex ? { ...stage, result: correct ? 'correct' : 'wrong', guess: selectedTrack } : stage));
    setSelectedTrack(null);
    if (correct) setScore((previous) => previous + [100, 70, 40][currentStageIndex]);
    if (correct || currentStageIndex >= MAX_STAGES - 1) {
      setRoundComplete(true);
    } else {
      setCurrentStageIndex((index) => index + 1);
    }
  }, [selectedTrack, track, status, currentStageIndex]);

  const skipStage = useCallback(() => {
    if (!track || status === 'loading' || status === 'won') return;
    setFeedback('wrong'); setTimeout(() => setFeedback(null), 650);
    setStages((previous) => previous.map((stage, index) => index === currentStageIndex ? { ...stage, result: 'skipped' } : stage));
    setSelectedTrack(null);
    if (currentStageIndex >= MAX_STAGES - 1) setRoundComplete(true);
    else setCurrentStageIndex((index) => index + 1);
  }, [track, status, currentStageIndex]);

  const resetGame = useCallback(async () => { await initGame(); }, [initGame]);
  const gameState: GameState = { track, stages, currentStageIndex, status, mode, selectedTrack };
  return { track, stages, currentStageIndex, status, mode, selectedTrack, stats, score, error, isLoading: status === 'loading', songNumber: Math.min(songIndex + 1, 5), totalSongs: 5, feedback, roundComplete, selectTrack, submitGuess, skipStage, resetGame, setStatus, gameState, nextSong };
}

export default useGameState;
