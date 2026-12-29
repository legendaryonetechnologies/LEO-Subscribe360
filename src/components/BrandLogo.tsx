import React, { useState } from 'react';

interface BrandLogoProps {
  compact?: boolean;
  darkSurface?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, darkSurface = true }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
          darkSurface
            ? 'border-white/15 bg-white/10'
            : 'border-[var(--border-subtle)] bg-[var(--brand-purple-soft)]'
        } overflow-hidden`}
      >
        {!imgError ? (
          <img
            src="https://www.legendaryone.in/logo.png"
            alt="Legendary One logo"
            className="h-7 w-7 object-contain"
            onError={() => setImgError(true)}
          />
        ) : (
          <span className="font-display text-sm font-extrabold text-cyan-400">L1</span>
        )}
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={`truncate font-display text-sm font-extrabold tracking-tight ${
              darkSurface ? 'text-white' : 'text-[var(--text-primary)]'
            }`}
          >
            LEO Subscribe<span className="text-cyan-400">360</span>
          </div>
          <div
            className={`truncate text-[10px] font-medium ${
              darkSurface ? 'text-purple-200/75' : 'text-[var(--text-muted)]'
            }`}
          >
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
};
