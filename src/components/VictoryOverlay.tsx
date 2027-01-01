import React from 'react';
import { ArrowRight, Diamond, RotateCcw, SlidersHorizontal } from 'lucide-react';

interface VictoryOverlayProps {
  stageName: string;
  stageNumber: number;
  slides: number;
  par: number;
  timeSec: number;
  relics: number;
  totalRelics: number;
  hasNext: boolean;
  onNext: () => void;
  onReplay: () => void;
  onEditLayout: () => void;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  stageName,
  stageNumber,
  slides,
  par,
  timeSec,
  relics,
  totalRelics,
  hasNext,
  onNext,
  onReplay,
  onEditLayout,
}) => {
  const beatPar = slides <= par;
  const formattedTime =
    timeSec >= 60
      ? `${Math.floor(timeSec / 60)}:${(timeSec % 60).toFixed(1).padStart(4, '0')}`
      : `${timeSec.toFixed(1)}s`;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f151d]/65 backdrop-blur-[3px] px-4">
      <div className="animate-panel-in w-full max-w-md bg-[#1c2531] border border-[#d49e42]/50 rounded-xl p-6 sm:p-7 text-center shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
        <p className="text-xs font-medium tracking-[0.16em] text-[#e0bd72]">
          Stage {stageNumber} Complete
        </p>
        <h2 className="font-display text-3xl font-bold text-[#f6f1e6] mt-1">
          {stageName}
        </h2>

        <div className="flex items-center justify-center gap-2.5 my-5">
          {Array.from({ length: totalRelics }, (_, i) => (
            <Diamond
              key={i}
              className={`w-7 h-7 transition-transform ${
                i < relics
                  ? 'text-[#52cfc2] fill-[#52cfc2] drop-shadow-[0_0_10px_rgba(82,207,194,0.45)]'
                  : 'text-[#4d5e70]'
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 py-3.5 border-y border-white/10 text-center">
          <div>
            <div className="text-[11px] text-[#98a9ba]">Slides</div>
            <div className={`font-mono-num text-lg font-semibold mt-0.5 ${beatPar ? 'text-[#7fd4b7]' : 'text-[#f4efe4]'}`}>
              {slides}
              <span className="text-xs font-normal text-[#7f91a3]">/{par}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#98a9ba]">Run Time</div>
            <div className="font-mono-num text-lg font-semibold text-[#f4efe4] mt-0.5">
              {formattedTime}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#98a9ba]">Relics</div>
            <div className="font-mono-num text-lg font-semibold text-[#5fd6ca] mt-0.5">
              {relics}/{totalRelics}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          {hasNext ? (
            <button
              type="button"
              onClick={onNext}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#d49e42] hover:bg-[#e1ae52] text-[#171d24] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Next Stage</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onEditLayout}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#d49e42] hover:bg-[#e1ae52] text-[#171d24] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>All Stages Cleared · Replay</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#253140] hover:bg-[#2f3d4f] text-[#e7ebef] text-xs font-medium border border-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Run Again</span>
            </button>
            <button
              type="button"
              onClick={onEditLayout}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#253140] hover:bg-[#2f3d4f] text-[#e7ebef] text-xs font-medium border border-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Edit Layout</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
