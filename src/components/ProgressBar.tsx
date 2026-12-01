'use client';

import { TOTAL_DURATION } from '@/constants/game';

export interface ProgressBarProps {
  currentTime: number;
  duration?: number;
  marks?: readonly number[];
  currentStageIndex?: number;
  isPlaying?: boolean;
  stageLimit?: number;
  stageStart?: number;
  onSeek?: (time: number) => void;
}

const DEFAULT_MARKS = [0.7, 2.7];

export function ProgressBar({
  currentTime,
  duration = TOTAL_DURATION,
  marks = DEFAULT_MARKS,
  isPlaying = false,
  stageLimit = duration,
  stageStart = 0,
  onSeek,
}: ProgressBarProps) {
  const safeDuration = duration > 0 ? duration : TOTAL_DURATION;
  const safeTime = Math.min(safeDuration, Math.max(0, currentTime));
  const fill = `${(safeTime / safeDuration) * 100}%`;

  const handleChange = (value: number) => {
    onSeek?.(Math.min(stageLimit, Math.max(stageStart, value)));
  };

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
        <span className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${isPlaying ? 'bg-emerald-400 motion-safe:animate-pulse' : 'bg-neutral-600'}`} />
          {safeTime.toFixed(2)}s
        </span>
        <span>{safeDuration}s</span>
      </div>

      <div className="relative h-7 flex items-center">
        <div className="absolute inset-x-0 h-3 rounded-full border border-neutral-800 bg-neutral-900" />
        <div className="absolute left-0 h-3 rounded-full bg-emerald-500 pointer-events-none" style={{ width: fill }} />
        {marks.map((mark) => (
          <span
            key={mark}
            className="absolute top-2 h-3 w-px bg-neutral-950 pointer-events-none"
            style={{ left: `${(mark / safeDuration) * 100}%` }}
          />
        ))}
        <input
          type="range"
          min={0}
          max={safeDuration}
          step={0.01}
          value={safeTime}
          onChange={(event) => handleChange(Number(event.target.value))}
          aria-label="Şarkı içinde ilerle"
          className="progress-range relative z-10 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-emerald-400 focus-visible:outline-offset-4"
        />
      </div>

      <div className="relative h-4 text-[10px] text-neutral-500">
        <span className="absolute left-0">0s</span>
        {marks.map((mark) => (
          <span
            key={mark}
            className="absolute -translate-x-1/2"
            style={{ left: `${(mark / safeDuration) * 100}%` }}
          >
            {mark}s
          </span>
        ))}
        <span className="absolute right-0">{safeDuration}s</span>
      </div>
    </div>
  );
}

export default ProgressBar;
