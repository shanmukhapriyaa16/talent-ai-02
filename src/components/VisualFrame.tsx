import React, { useState } from 'react';
import { Layers } from 'lucide-react';

interface VisualFrameProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  className?: string;
  imgClassName?: string;
  darkFallback?: boolean;
}

export const VisualFrame: React.FC<VisualFrameProps> = ({
  src,
  alt,
  fallbackTitle,
  fallbackSubtitle,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  darkFallback = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center p-8 text-center ${
          darkFallback
            ? 'bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 text-white'
            : 'bg-gradient-to-br from-violet-50 via-indigo-50 to-slate-100 text-slate-900'
        } ${className}`}
      >
        <div
          className={`mb-3 flex h-12 w-12 items-center justify-center rounded-xl border ${
            darkFallback
              ? 'border-violet-400/30 bg-violet-500/10 text-violet-300'
              : 'border-violet-200 bg-white text-violet-700'
          }`}
        >
          <Layers className="h-6 w-6" />
        </div>
        <p className="font-display text-sm font-semibold">{fallbackTitle}</p>
        {fallbackSubtitle && (
          <p
            className={`mt-1 max-w-xs text-xs ${
              darkFallback ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            {fallbackSubtitle}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    </div>
  );
};
