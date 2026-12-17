import React from 'react';

interface TalentAILogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
}

export const TalentAILogo: React.FC<TalentAILogoProps> = ({
  variant = 'light',
  size = 'md',
  showText = true,
}) => {
  const iconDimensions =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  const textColor = variant === 'dark' ? 'text-white' : 'text-slate-900';
  const aiAccentColor = variant === 'dark' ? 'text-violet-300' : 'text-violet-700';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDimensions} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={`talentai-bg-${variant}`}
            x1="6"
            y1="6"
            x2="58"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="52%" stopColor="#4C1D95" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient
            id={`talentai-stroke-${variant}`}
            x1="18"
            y1="14"
            x2="46"
            y2="50"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#EDE9FE" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="15"
          fill={`url(#talentai-bg-${variant})`}
          stroke={variant === 'dark' ? 'rgba(196,181,253,0.35)' : 'rgba(91,33,182,0.18)'}
          strokeWidth="1.5"
        />
        {/* AI neural network filaments */}
        <path
          d="M18 21L32 15.5L46 21M18 21L23 34M46 21L41 34M23 34L32 48L41 34"
          stroke="#A78BFA"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.7"
        />
        {/* Letter T */}
        <path
          d="M17.5 21H46.5"
          stroke={`url(#talentai-stroke-${variant})`}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M32 21V48"
          stroke={`url(#talentai-stroke-${variant})`}
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Human profile silhouette integrated cleanly into T axis */}
        <circle cx="32" cy="14.5" r="3.4" fill="#FFFFFF" />
        <path
          d="M23 43.5C23 38.2 27 34.8 32 34.8C37 34.8 41 38.2 41 43.5"
          stroke="#DDD6FE"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Neural network nodes */}
        <circle cx="18" cy="21" r="2.7" fill="#C4B5FD" />
        <circle cx="46" cy="21" r="2.7" fill="#C4B5FD" />
        <circle cx="23" cy="34" r="2.2" fill="#A78BFA" />
        <circle cx="41" cy="34" r="2.2" fill="#A78BFA" />
        <circle cx="32" cy="48" r="2.6" fill="#FFFFFF" />
      </svg>

      {showText && (
        <span className={`font-display font-bold tracking-tight ${textSize} ${textColor}`}>
          Talent<span className={aiAccentColor}>AI</span>
        </span>
      )}
    </span>
  );
};
