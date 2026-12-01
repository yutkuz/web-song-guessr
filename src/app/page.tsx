'use client';

import { useEffect, useRef, useState } from 'react';
import { useGameState } from '@/hooks/useGameState';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';
import { ProgressBar } from '@/components/ProgressBar';
import { SearchAutocomplete } from '@/components/SearchAutocomplete';
import { GameControls } from '@/components/GameControls';
import { DIFFICULTY_CONFIG, MAX_STAGES } from '@/constants/game';
import { SONG_CATALOG } from '@/constants/songs';
import { GameDifficulty } from '@/types';

export default function GamePage() {
  const [selectedDifficulty, setSelectedDifficulty] = useState<GameDifficulty>('easy');
  const [activeDifficulty, setActiveDifficulty] = useState<GameDifficulty | null>(null);

  const config = DIFFICULTY_CONFIG[activeDifficulty ?? selectedDifficulty];
  const gameState = useGameState('unlimited', activeDifficulty);
  const audio = useAudioPlayer({ duration: config.totalDuration });
  const [volume, setVolume] = useState(0.4);
  const [showVolume, setShowVolume] = useState(false);
  const [showCatalog, setShowCatalog] = useState(false);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    audio.setVolume(0.4);
  }, [audio.setVolume]);

  useEffect(() => {
    if (gameState.track?.previewUrl) audio.loadTrack(gameState.track.previewUrl);
  }, [gameState.track?.previewUrl, audio.loadTrack]);

  const stageDurations = config.stageDurations;
  const stageStart = gameState.currentStageIndex === 0 ? 0 : stageDurations[gameState.currentStageIndex - 1];
  const duration = stageDurations[gameState.currentStageIndex] ?? config.totalDuration;

  useEffect(() => {
    audio.seek(stageStart);
  }, [gameState.currentStageIndex, gameState.track?.id, stageStart, audio.seek]);

  useEffect(() => {
    if (!gameState.roundComplete || !gameState.track) return;
    audio.seek(0);
    audio.play(10);
    previewTimer.current = setTimeout(() => {
      audio.stop();
      gameState.nextSong();
    }, 10000);
    return () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
    };
  }, [gameState.roundComplete, gameState.track?.id]);

  useEffect(() => {
    if (gameState.status === 'won' || gameState.status === 'lost') audio.stop();
  }, [gameState.status, audio.stop]);

  const handleBackToMenu = () => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    audio.stop();
    setActiveDifficulty(null);
  };

  const handleStartGame = () => {
    setActiveDifficulty(selectedDifficulty);
  };

  const isOver = gameState.status === 'won' || gameState.status === 'lost';
  const changeVolume = (value: number) => { setVolume(value); audio.setVolume(value); };
  const revealVolume = () => {
    setShowVolume(true);
    window.setTimeout(() => setShowVolume(false), 1600);
  };

  return (
    <div className="relative w-full flex-1 flex flex-col gap-6 py-2 select-none">
      {gameState.feedback && <div className={`fixed inset-0 z-50 pointer-events-none ${gameState.feedback === 'correct' ? 'bg-emerald-400/30' : 'bg-rose-400/30'} motion-safe:animate-pulse`} aria-hidden="true" />}

      {activeDifficulty === null ? (
        <div className="float-in mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-center gap-6 py-4">
          <div className="space-y-2 text-center">
            <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
              Kulaklarını <span className="text-gradient">test et.</span>
            </h2>
            <p className="text-sm text-neutral-400 sm:text-base">
              Modunu seç, kısa kesitleri dinle ve şarkıyı tahmin et.
            </p>
          </div>

          <div className="glass-panel neon-ring rounded-[28px] p-5 sm:p-7 space-y-5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {(['easy', 'hard'] as const).map((diff) => {
                const item = DIFFICULTY_CONFIG[diff];
                const isSelected = selectedDifficulty === diff;
                const isHard = diff === 'hard';
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setSelectedDifficulty(diff)}
                    aria-pressed={isSelected}
                    className={`mode-select-card group relative flex flex-col items-start gap-2 rounded-2xl border p-5 text-left transition-all duration-200 ${
                      isSelected
                        ? isHard
                          ? 'border-amber-400/70 bg-amber-500/15 ring-2 ring-amber-400/30 shadow-lg shadow-amber-950/30'
                          : 'border-emerald-400/70 bg-emerald-500/15 ring-2 ring-emerald-400/30 shadow-lg shadow-emerald-950/30'
                        : 'border-white/10 bg-white/[.03] hover:border-white/25 hover:bg-white/[.06]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className={`text-xl font-black tracking-tight ${
                        isSelected
                          ? isHard ? 'text-amber-300' : 'text-emerald-300'
                          : 'text-white'
                      }`}>
                        {item.label}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                        isHard
                          ? 'bg-amber-400/15 text-amber-300 border border-amber-400/25'
                          : 'bg-emerald-400/15 text-emerald-300 border border-emerald-400/25'
                      }`}>
                        {item.totalSongs} Şarkı
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-neutral-400">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleStartGame}
              className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-400 py-4 text-lg font-extrabold text-[#07120f] shadow-lg shadow-emerald-950/40 transition hover:from-emerald-300 hover:to-teal-300 active:scale-[0.99]"
            >
              Oyna
            </button>
          </div>
        </div>
      ) : (
        <>
          {gameState.isLoading && <div className="flex-1 grid place-items-center text-neutral-400">Şarkı hazırlanıyor...</div>}
          {!gameState.isLoading && gameState.error && !gameState.track && (
            <div role="alert" className="m-auto text-center space-y-4">
              <p className="text-rose-300">{gameState.error}</p>
              <div className="flex items-center justify-center gap-3">
                <button onClick={handleBackToMenu} className="rounded-xl border border-white/15 bg-white/[.06] px-5 py-2.5 font-semibold text-white">Ana Menü</button>
                <button onClick={() => gameState.resetGame()} className="rounded-xl bg-emerald-500 px-5 py-2.5 font-semibold text-neutral-950">Tekrar Dene</button>
              </div>
            </div>
          )}
          {!gameState.isLoading && gameState.track && (
            <div className="relative w-full min-h-[520px]">
              <div className="float-in mx-auto flex w-full max-w-[760px] min-w-0 flex-col gap-6">
                <div className="space-y-3 text-center sm:text-left">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                    <div className="flex items-center justify-center gap-3 sm:justify-start">
                      <button
                        type="button"
                        onClick={handleBackToMenu}
                        aria-label="Ana menüye dön"
                        title="Ana menüye dön"
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[.06] text-neutral-300 transition hover:border-white/25 hover:bg-white/[.12] hover:text-white"
                      >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M19 12H5" />
                          <path d="M12 19l-7-7 7-7" />
                        </svg>
                      </button>
                      <div className="text-left">
                        <div className="flex items-center gap-2.5">
                          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
                            Kulaklarını <span className="text-gradient">test et.</span>
                          </h2>
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider border ${
                            activeDifficulty === 'hard'
                              ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                              : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                          }`}>
                            {config.label}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-neutral-400">Kısa bir kesit dinle, şarkıyı bilmeye çalış.</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="glass-panel neon-ring rounded-[28px] p-4 sm:p-7 space-y-4">
                  <div className="game-status-row flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2" aria-label={`${gameState.livesLeft} hak kaldı`}>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Hakların</span>
                      <div className="flex items-center gap-1.5 text-2xl">
                        {Array.from({ length: MAX_STAGES }, (_, heart) => (
                          <span key={heart} className={heart < gameState.livesLeft ? 'text-rose-400' : 'text-neutral-700'}>♥</span>
                        ))}
                      </div>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/[.04] px-3 py-1 text-xs font-semibold text-neutral-300">
                      Şarkı {gameState.songNumber}<span className="text-neutral-600"> / </span>{gameState.totalSongs}
                    </span>
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                      Skor: {gameState.score}
                    </span>
                    <label htmlFor="volume-slider" className="game-volume relative flex items-center gap-2 text-neutral-400" onClick={revealVolume} onFocus={revealVolume}>
                      {showVolume && <span className="absolute -top-6 right-0 rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-200">{Math.round(volume * 100)}%</span>}
                      <span className="text-lg">🔊</span>
                      <input id="volume-slider" type="range" min="0" max="1" step="0.01" value={volume} aria-valuetext={`${Math.round(volume * 100)}%`} onChange={(e) => { changeVolume(Number(e.target.value)); revealVolume(); }} className="w-24 accent-emerald-500" />
                    </label>
                  </div>

                  <ProgressBar
                    currentTime={audio.currentTime}
                    duration={config.totalDuration}
                    marks={config.marks}
                    currentStageIndex={gameState.currentStageIndex}
                    stageStart={stageStart}
                    stageLimit={duration}
                    isPlaying={audio.isPlaying}
                    onSeek={audio.seek}
                  />

                  {activeDifficulty === 'hard' && gameState.jokerHint && !isOver && (
                    <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">🃏 Joker İpucu</p>
                      <div className="space-y-1 font-mono text-neutral-100">
                        <p className="break-words tracking-[0.18em]">
                          <span className="font-sans text-xs font-semibold tracking-normal text-neutral-400 mr-2">Sanatçı:</span>
                          {gameState.jokerHint.artist}
                        </p>
                        <p className="break-words tracking-[0.18em]">
                          <span className="font-sans text-xs font-semibold tracking-normal text-neutral-400 mr-2">Şarkı:</span>
                          {gameState.jokerHint.title}
                        </p>
                      </div>
                    </div>
                  )}

                  {!isOver && (
                    <div className="space-y-4 pt-2">
                      <SearchAutocomplete
                        key={`${gameState.songNumber}-${gameState.currentStageIndex}`}
                        disabled={gameState.roundComplete}
                        onSelect={gameState.selectTrack}
                        placeholder="Şarkı veya sanatçı ara..."
                      />
                      <GameControls
                        disabled={gameState.roundComplete}
                        isPlaying={audio.isPlaying && !gameState.roundComplete}
                        currentStageIndex={gameState.currentStageIndex}
                        livesLeft={gameState.livesLeft}
                        difficulty={activeDifficulty}
                        hasSelectedTrack={gameState.selectedTrack !== null}
                        gameStatus={audio.isPlaying ? 'playing' : gameState.status}
                        onPlay={() => audio.play(duration)}
                        onStop={audio.stop}
                        onSkip={() => { audio.stop(); gameState.skipStage(); }}
                        onSkipSong={() => { audio.stop(); gameState.skipSong(); }}
                        onJoker={gameState.useJoker}
                        jokerUsed={gameState.jokerUsed}
                        onGuess={() => { audio.stop(); gameState.submitGuess(); }}
                      />
                    </div>
                  )}

                  {isOver && (
                    <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/40 p-6 text-center space-y-4">
                      <h2 className="text-xl font-bold text-emerald-300">Tebrikler, {gameState.totalSongs} şarkıyı tamamladın! 🎉</h2>
                      <p className="text-lg text-white">Toplam skorun: <strong>{gameState.score}</strong></p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <button onClick={handleBackToMenu} className="w-full rounded-xl border border-white/15 bg-white/[.06] py-3 font-semibold text-white transition hover:bg-white/[.12]">Ana Menü</button>
                        <button onClick={gameState.resetGame} className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-neutral-950 transition hover:bg-emerald-400">Yeni Oyun</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {gameState.roundComplete && !isOver && (
                <aside className="glass-panel rounded-[26px] p-5 space-y-5 lg:absolute lg:left-[calc(50%+400px)] lg:top-0 lg:w-[360px]">
                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-neutral-900">
                    <div className="noise aspect-square w-full bg-gradient-to-br from-indigo-950 to-neutral-900">
                      {gameState.track.albumCover ? <img src={gameState.track.albumCover} alt={`${gameState.track.artist} - ${gameState.track.title}`} width={500} height={500} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-6xl">🎵</div>}
                    </div>
                    <div className="p-5">
                      <p className="text-xs uppercase tracking-wider text-neutral-500">Cevap</p>
                      <h2 className="mt-1 text-2xl font-bold text-white">{gameState.track.title}</h2>
                      <p className="mt-1 text-lg text-neutral-300">{gameState.track.artist}</p>
                      {gameState.track.album && <p className="mt-1 text-sm text-neutral-500">{gameState.track.album}</p>}
                      {gameState.track.difficulty && <span className="mt-3 inline-block rounded-full border border-white/10 bg-white/[.05] px-2.5 py-1 text-xs text-neutral-300">{gameState.track.difficulty === 'easy' ? 'Kolay' : gameState.track.difficulty === 'medium' ? 'Orta' : 'Zor'}</span>}
                    </div>
                  </div>
                  <button onClick={() => audio.isPlaying ? audio.stop() : audio.play(10)} className="w-full rounded-xl bg-emerald-400 py-4 text-lg font-semibold text-[#07120f] shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-300">{audio.isPlaying ? 'Durdur' : '▶ Önizlemeyi oynat'}</button>
                  <button onClick={() => { if (previewTimer.current) clearTimeout(previewTimer.current); audio.stop(); gameState.nextSong(); }} className="w-full rounded-xl border border-white/10 bg-white/[.06] py-3 font-semibold text-white transition hover:bg-white/[.1]">Sonraki şarkı</button>
                </aside>
              )}
            </div>
          )}
        </>
      )}

      <div className="mx-auto mt-10 w-full max-w-[760px] border-t border-white/10 pt-6 text-center">
        <button type="button" onClick={() => setShowCatalog(true)} className="rounded-full border border-white/10 bg-white/[.04] px-5 py-2.5 text-sm font-semibold text-neutral-300 transition hover:border-indigo-400/50 hover:bg-indigo-400/10 hover:text-white">
          {SONG_CATALOG.length} Şarkılık Listeyi Gör
        </button>
      </div>
      {showCatalog && <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-labelledby="song-catalog-title" onClick={() => setShowCatalog(false)}>
        <div className="glass-panel max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-[26px] p-5 text-left" onClick={(event) => event.stopPropagation()}>
          <div className="mb-4 flex items-center justify-between">
            <h2 id="song-catalog-title" className="text-xl font-bold text-white">Oyundaki {SONG_CATALOG.length} Türkçe Şarkı</h2>
            <button type="button" onClick={() => setShowCatalog(false)} aria-label="Şarkı listesini kapat" className="rounded-lg px-2 py-1 text-neutral-400 hover:bg-white/10 hover:text-white">✕</button>
          </div>
          <ol className="max-h-[65vh] space-y-1 overflow-y-auto pr-2">
            {SONG_CATALOG.map((song, index) => <li key={`${song.title}-${song.artist}`} className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[.03] px-3 py-2.5 text-sm"><span className="w-7 shrink-0 text-right font-mono text-neutral-500">{index + 1}</span><span className="min-w-0 flex-1"><strong className="text-neutral-100">{song.title}</strong><span className="text-neutral-400"> — {song.artist}</span></span><span className="hidden text-xs text-neutral-500 sm:inline">{song.year} · {song.genre}</span></li>)}
          </ol>
        </div>
      </div>}
    </div>
  );
}
