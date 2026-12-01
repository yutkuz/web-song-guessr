'use client';

import { useCallback, useEffect, useState } from 'react';
import { GameDifficulty, GameMode, GameState, GameStatus, GameStats, GuessResult, Stage, Track } from '@/types';
import { DIFFICULTY_CONFIG, MAX_STAGES } from '@/constants/game';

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

const readPlayedIndexes = (difficulty: GameDifficulty): number[] => {
  if (typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(window.sessionStorage.getItem(`${PLAYED_INDEXES_KEY}-${difficulty}`) || '[]');
    return Array.isArray(value) ? value.filter((index): index is number => Number.isInteger(index) && index >= 0) : [];
  } catch {
    return [];
  }
};

const savePlayedIndexes = (difficulty: GameDifficulty, indexes: number[]) => {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(`${PLAYED_INDEXES_KEY}-${difficulty}`, JSON.stringify([...new Set(indexes)]));
};

const readFallbackTracks = (difficulty: GameDifficulty, requiredCount: number): Track[] => {
  if (typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(window.sessionStorage.getItem(`${FALLBACK_TRACKS_KEY}-${difficulty}`) || '[]');
    return Array.isArray(value) && value.length >= requiredCount
      ? value.slice(0, requiredCount).filter((track): track is Track => Boolean(track?.id && track?.title && track?.artist && track?.previewUrl))
      : [];
  } catch {
    return [];
  }
};

const saveFallbackTracks = (difficulty: GameDifficulty, tracks: Track[]) => {
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(`${FALLBACK_TRACKS_KEY}-${difficulty}`, JSON.stringify(tracks));
  }
};

export interface JokerHint {
  artist: string;
  title: string;
}

const isLetter = (char: string) => /\p{L}/u.test(char);

const createHangmanHint = (artist: string, title: string): JokerHint => {
  const artistChars = [...artist];
  const titleChars = [...title];
  const artistLetterIndices: number[] = [];
  const titleLetterIndices: number[] = [];

  artistChars.forEach((char, index) => {
    if (isLetter(char)) artistLetterIndices.push(index);
  });
  titleChars.forEach((char, index) => {
    if (isLetter(char)) titleLetterIndices.push(index);
  });

  const totalLetters = artistLetterIndices.length + titleLetterIndices.length;
  const totalReveal = Math.min(totalLetters, 4 + Math.floor(Math.random() * 2));

  const shuffle = <T,>(items: T[]): T[] => [...items].sort(() => Math.random() - 0.5);
  const shuffledArtist = shuffle(artistLetterIndices);
  const shuffledTitle = shuffle(titleLetterIndices);

  const artistQuota = Math.min(
    shuffledArtist.length,
    Math.max(totalReveal - shuffledTitle.length, Math.floor(totalReveal / 2)),
  );
  const titleQuota = Math.min(shuffledTitle.length, totalReveal - artistQuota);
  const extraArtist = Math.min(shuffledArtist.length - artistQuota, totalReveal - artistQuota - titleQuota);

  const revealedArtist = new Set(shuffledArtist.slice(0, artistQuota + extraArtist));
  const revealedTitle = new Set(shuffledTitle.slice(0, titleQuota));

  const maskChars = (chars: string[], revealed: Set<number>) =>
    chars.map((char, index) => {
      if (!isLetter(char)) return char;
      return revealed.has(index) ? char : '_';
    }).join('');

  return {
    artist: maskChars(artistChars, revealedArtist),
    title: maskChars(titleChars, revealedTitle),
  };
};

export type Feedback = 'correct' | 'wrong' | null;

export interface UseGameStateReturn {
  track: Track | null;
  stages: Stage[];
  currentStageIndex: number;
  livesLeft: number;
  status: GameStatus;
  mode: GameMode;
  difficulty: GameDifficulty | null;
  selectedTrack: Track | null;
  stats: GameStats;
  score: number;
  error: string | null;
  isLoading: boolean;
  songNumber: number;
  totalSongs: number;
  feedback: Feedback;
  roundComplete: boolean;
  jokerHint: JokerHint | null;
  jokerUsed: boolean;
  selectTrack: (track: Track | null) => void;
  submitGuess: () => void;
  skipStage: () => void;
  skipSong: () => void;
  useJoker: () => void;
  resetGame: () => Promise<void>;
  setStatus: React.Dispatch<React.SetStateAction<GameStatus>>;
  gameState: GameState;
  nextSong: () => void;
}

export const createInitialStages = (difficulty: GameDifficulty = 'easy'): Stage[] =>
  DIFFICULTY_CONFIG[difficulty].stageDurations.map((duration, index) => ({
    index,
    duration,
    result: 'pending' as GuessResult,
    guess: null,
  }));

export function useGameState(
  mode: GameMode = 'unlimited',
  difficulty: GameDifficulty | null = null,
): UseGameStateReturn {
  const activeDifficulty: GameDifficulty = difficulty ?? 'easy';
  const config = DIFFICULTY_CONFIG[activeDifficulty];

  const [tracks, setTracks] = useState<Track[]>([]);
  const [songIndex, setSongIndex] = useState(0);
  const [stages, setStages] = useState<Stage[]>(() => createInitialStages(activeDifficulty));
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [livesLeft, setLivesLeft] = useState(MAX_STAGES);
  const [status, setStatus] = useState<GameStatus>(difficulty ? 'loading' : 'ready');
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [stats, setStats] = useState<GameStats>(INITIAL_STATS);
  const [score, setScore] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [roundComplete, setRoundComplete] = useState(false);
  const [jokerHint, setJokerHint] = useState<JokerHint | null>(null);
  const [jokerUsed, setJokerUsed] = useState(false);

  const initGame = useCallback(async () => {
    if (!difficulty) {
      setTracks([]);
      setStatus('ready');
      setError(null);
      setFeedback(null);
      setRoundComplete(false);
      setScore(0);
      setJokerHint(null);
      setJokerUsed(false);
      setLivesLeft(MAX_STAGES);
      setCurrentStageIndex(0);
      return;
    }

    const diffConfig = DIFFICULTY_CONFIG[difficulty];
    const targetCount = diffConfig.totalSongs;

    setStatus('loading');
    setError(null);
    setFeedback(null);
    setRoundComplete(false);
    setScore(0);
    setJokerHint(null);
    setJokerUsed(false);
    setLivesLeft(MAX_STAGES);
    setCurrentStageIndex(0);

    try {
      const selectedIndexes: number[] = [];
      const previousIndexes = readPlayedIndexes(difficulty);
      let excludeIndexes = [...previousIndexes];
      const loadedTracks: Track[] = [];

      for (let songNumber = 0; songNumber < targetCount; songNumber += 1) {
        const exclude = [...excludeIndexes, ...selectedIndexes].join(',');
        const url = `/api/daily-tracks?count=1&difficulty=${difficulty}${exclude ? `&exclude=${exclude}` : ''}`;
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok && previousIndexes.length > 0) {
          excludeIndexes = [];
          const retryUrl = `/api/daily-tracks?count=1&difficulty=${difficulty}${selectedIndexes.length ? `&exclude=${selectedIndexes.join(',')}` : ''}`;
          const retry = await fetch(retryUrl, { cache: 'no-store' });
          if (!retry.ok) throw new Error(`Şarkılar alınamadı (HTTP ${retry.status})`);
          const data = await retry.json() as Track & { catalogIndex?: number };
          if (!data || typeof data.id !== 'number' || typeof data.catalogIndex !== 'number') {
            throw new Error('Şarkı listesi hazırlanamadı');
          }
          loadedTracks.push(data);
          selectedIndexes.push(data.catalogIndex);
          continue;
        }
        if (!response.ok) throw new Error(`Şarkılar alınamadı (HTTP ${response.status})`);
        const data = await response.json() as Track & { catalogIndex?: number };
        if (!data || typeof data.id !== 'number') throw new Error('Şarkı listesi hazırlanamadı');
        loadedTracks.push(data);
        if (typeof data.catalogIndex !== 'number') throw new Error('Şarkı seçim bilgisi alınamadı');
        selectedIndexes.push(data.catalogIndex);
      }

      if (loadedTracks.length !== targetCount) throw new Error('Şarkı listesi hazırlanamadı');
      const allPlayedIndexes = [...previousIndexes, ...selectedIndexes];
      savePlayedIndexes(difficulty, allPlayedIndexes.length >= 40 ? [] : allPlayedIndexes);
      saveFallbackTracks(difficulty, loadedTracks);
      setTracks(loadedTracks);
      setSongIndex(0);
      setStages(createInitialStages(difficulty));
      setCurrentStageIndex(0);
      setLivesLeft(MAX_STAGES);
      setSelectedTrack(null);
      setJokerHint(null);
      setJokerUsed(false);
      setStatus('ready');
      setStats(INITIAL_STATS);
      setScore(0);
    } catch (err) {
      const fallbackTracks = readFallbackTracks(difficulty, targetCount);
      if (fallbackTracks.length >= targetCount) {
        setTracks(fallbackTracks);
        setSongIndex(0);
        setStages(createInitialStages(difficulty));
        setCurrentStageIndex(0);
        setLivesLeft(MAX_STAGES);
        setSelectedTrack(null);
        setJokerHint(null);
        setJokerUsed(false);
        setStatus('ready');
        setError('Deezer geçici olarak kullanılamıyor; son geçerli şarkı havuzu kullanılıyor.');
        setStats(INITIAL_STATS);
        return;
      }
      setError(err instanceof Error ? err.message : 'Şarkılar yüklenemedi');
      setStatus('ready');
    }
  }, [mode, difficulty]);

  useEffect(() => { initGame(); }, [initGame]);

  const track = tracks[songIndex] ?? null;
  const selectTrack = useCallback((value: Track | null) => setSelectedTrack(value), []);

  const advance = useCallback(() => {
    if (songIndex >= tracks.length - 1) {
      setStatus('won');
      return;
    }
    setSongIndex((index) => index + 1);
    setStages(createInitialStages(activeDifficulty));
    setCurrentStageIndex(0);
    setLivesLeft(MAX_STAGES);
    setSelectedTrack(null);
    setJokerHint(null);
    setJokerUsed(false);
    setStatus('ready');
  }, [songIndex, tracks.length, activeDifficulty]);

  const nextSong = useCallback(() => {
    setRoundComplete(false);
    advance();
  }, [advance]);

  const submitGuess = useCallback(() => {
    if (!selectedTrack || !track || status === 'loading' || status === 'won' || roundComplete) return;
    const correct = selectedTrack.id === track.id || (
      selectedTrack.title.toLocaleLowerCase('tr-TR') === track.title.toLocaleLowerCase('tr-TR') &&
      selectedTrack.artist.toLocaleLowerCase('tr-TR') === track.artist.toLocaleLowerCase('tr-TR')
    );
    setFeedback(correct ? 'correct' : 'wrong');
    setTimeout(() => setFeedback(null), 650);
    setStages((previous) => previous.map((stage, index) =>
      index === currentStageIndex ? { ...stage, result: correct ? 'correct' : 'wrong', guess: selectedTrack } : stage
    ));
    setSelectedTrack(null);

    if (correct) {
      const scoreIndex = Math.min(config.scores.length - 1, Math.max(0, MAX_STAGES - livesLeft));
      setScore((previous) => previous + config.scores[scoreIndex]);
      setRoundComplete(true);
      return;
    }

    if (livesLeft <= 1) {
      setLivesLeft(0);
      setRoundComplete(true);
    } else {
      setLivesLeft((prev) => prev - 1);
      setCurrentStageIndex((index) => Math.min(MAX_STAGES - 1, index + 1));
    }
  }, [selectedTrack, track, status, roundComplete, currentStageIndex, livesLeft, config.scores]);

  const skipStage = useCallback(() => {
    if (!track || status === 'loading' || status === 'won' || roundComplete) return;
    setFeedback('wrong');
    setTimeout(() => setFeedback(null), 650);
    setStages((previous) => previous.map((stage, index) =>
      index === currentStageIndex ? { ...stage, result: 'skipped' } : stage
    ));
    setSelectedTrack(null);
    if (livesLeft <= 1) {
      setLivesLeft(0);
      setRoundComplete(true);
    } else {
      setLivesLeft((prev) => prev - 1);
      setCurrentStageIndex((index) => Math.min(MAX_STAGES - 1, index + 1));
    }
  }, [track, status, roundComplete, currentStageIndex, livesLeft]);

  const skipSong = useCallback(() => {
    if (!track || status === 'loading' || status === 'won' || roundComplete) return;
    setFeedback('wrong');
    setTimeout(() => setFeedback(null), 650);
    setSelectedTrack(null);
    setLivesLeft(0);
    setRoundComplete(true);
  }, [track, status, roundComplete]);

  const useJoker = useCallback(() => {
    if (difficulty !== 'hard' || !track || jokerUsed || livesLeft <= 1 || roundComplete || status === 'loading' || status === 'won') return;
    setJokerHint(createHangmanHint(track.artist, track.title));
    setJokerUsed(true);
    setLivesLeft((prev) => prev - 1);
  }, [difficulty, track, jokerUsed, livesLeft, roundComplete, status]);

  const resetGame = useCallback(async () => { await initGame(); }, [initGame]);
  const gameState: GameState = { track, stages, currentStageIndex, status, mode, selectedTrack };

  return {
    track,
    stages,
    currentStageIndex,
    livesLeft,
    status,
    mode,
    difficulty,
    selectedTrack,
    stats,
    score,
    error,
    isLoading: status === 'loading',
    songNumber: Math.min(songIndex + 1, config.totalSongs),
    totalSongs: config.totalSongs,
    feedback,
    roundComplete,
    jokerHint,
    jokerUsed,
    selectTrack,
    submitGuess,
    skipStage,
    skipSong,
    useJoker,
    resetGame,
    setStatus,
    gameState,
    nextSong,
  };
}

export default useGameState;
