import { useEffect, useState } from 'react';

interface BrandLogoProps {
  compact?: boolean;
  title?: string;
  logoUrl?: string;
}

export function BrandLogo({ compact = false, title = 'ARIXA', logoUrl = '' }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const showCustom = Boolean(logoUrl && !imgFailed);

  return (
    <div className="flex items-center gap-3 shrink-0 min-w-0">
      {showCustom ? (
        <img
          src={logoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-8 w-8 shrink-0 rounded-lg object-cover border border-blue-400/25 bg-[#07122c]"
        />
      ) : (
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0"
        >
          <defs>
            <linearGradient id="arixaMarkGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="8" fill="url(#arixaMarkGrad)" fillOpacity="0.2" stroke="url(#arixaMarkGrad)" strokeWidth="1.5" />
          <path d="M16 7L24 23H20.2L16 14.3L11.8 23H8L16 7Z" fill="#E6EEFC" />
          <path d="M13 19.5H19" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap truncate max-w-[160px]">
          {title || 'ARIXA'}
        </span>
      )}
    </div>
  );
}
