import React from 'react';
import { X, Check, Diamond } from 'lucide-react';
import { getTotalRelics, LEVELS } from '../game/levels';
import type { StageRecord } from '../game/types';

interface StageSelectProps {
  currentLevelId: number;
  records: Record<number, StageRecord>;
  onSelect: (levelId: number) => void;
  onClose: () => void;
}

function formatTime(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}s`;
}

export const StageSelect: React.FC<StageSelectProps> = ({
  currentLevelId,
  records,
  onSelect,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d1218]/78 backdrop-blur-sm p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Select stage"
      onClick={onClose}
    >
      <div
        className="animate-panel-in w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#1b242f] border border-[#c99c45]/35 rounded-xl shadow-[0_24px_60px_rgba(0,0,0,0.55)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f6f1e6] leading-tight">
              Stages
            </h2>
            <p className="text-xs text-[#9fb0c0] mt-0.5">
              Choose any architectural chamber to arrange and play
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#b7c4d1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close stage selector"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {LEVELS.map((lvl) => {
            const rec = records[lvl.id];
            const totalRelics = getTotalRelics(lvl);
            const earned = rec?.bestRelics ?? 0;
            const isCurrent = lvl.id === currentLevelId;

            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onSelect(lvl.id)}
                className={`text-left p-4 rounded-lg border transition-all cursor-pointer flex flex-col gap-2 ${
                  isCurrent
                    ? 'bg-[#263344] border-[#d49e42]/80 shadow-[0_0_0_1px_rgba(212,158,66,0.28)]'
                    : 'bg-[#202b38] border-white/10 hover:bg-[#263343] hover:border-[#d49e42]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#c7b07e] font-medium truncate">
                      {lvl.id}. {lvl.chapter}
                    </div>
                    <div className="font-display text-lg font-semibold text-[#f5efe2] leading-snug truncate">
                      {lvl.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 pt-1">
                    {Array.from({ length: totalRelics }, (_, i) => (
                      <Diamond
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < earned
                            ? 'text-[#52cfc2] fill-[#52cfc2]'
                            : 'text-[#6c7d8f]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[#9fb0c0] font-mono-num pt-1 border-t border-white/5">
                  <span>
                    {lvl.cols}×{lvl.rows} grid
                  </span>
                  <div className="flex items-center gap-2">
                    {rec?.completed ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-[#78cbb2]">
                          <Check className="w-3.5 h-3.5" />
                          <span>{rec.bestSlides} slides</span>
                        </span>
                        <span aria-hidden="true" className="text-white/20">
                          ·
                        </span>
                        <span>{formatTime(rec.bestTime)}</span>
                      </>
                    ) : (
                      <span className="text-[#7f90a2]">Unplayed</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
