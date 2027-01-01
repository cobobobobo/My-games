import React from 'react';
import { Play, Grid2x2 } from 'lucide-react';

interface TitleScreenProps {
  completedCount: number;
  totalStages: number;
  totalRelics: number;
  maxRelics: number;
  onStart: () => void;
  onOpenStages: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  completedCount,
  totalStages,
  totalRelics,
  maxRelics,
  onStart,
  onOpenStages,
}) => {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#121820]/62 backdrop-blur-[3px] px-6">
      <div className="animate-panel-in flex flex-col items-center text-center max-w-lg">
        <p className="text-xs font-medium tracking-[0.18em] text-[#dfc078] mb-3">
          Slide Puzzle Platformer
        </p>
        <h1 className="font-display text-[clamp(3.2rem,8vw,5.25rem)] leading-[0.98] font-bold text-[#f6f1e6] tracking-[-0.02em] text-balance drop-shadow-[0_6px_28px_rgba(0,0,0,0.45)]">
          Wayframe
        </h1>
        <p className="mt-4 text-[15px] sm:text-base leading-relaxed text-[#cfd7e0] max-w-md text-balance">
          Slide the carved chambers into a connected maze, lock the frame shut, then run and jump your way to the beacon.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#d49e42] hover:bg-[#e1ae52] active:scale-[0.98] text-[#171d24] font-semibold text-sm transition-all shadow-[0_8px_24px_rgba(0,0,0,0.35)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{completedCount > 0 ? 'Continue Playing' : 'Start Playing'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenStages}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#232d3a]/90 hover:bg-[#2d3a4a] text-[#eef0f2] font-medium text-sm border border-[#e3d2ab]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Grid2x2 className="w-4 h-4" />
            <span>Select Stage</span>
          </button>
        </div>

        <div className="mt-7 flex items-center gap-3 text-xs text-[#b2beca] font-mono-num">
          <span>
            {completedCount}/{totalStages} Stages
          </span>
          <span aria-hidden="true" className="text-[#c99c45]/60">
            ·
          </span>
          <span>
            {totalRelics}/{maxRelics} Relics
          </span>
        </div>
      </div>
    </div>
  );
};
