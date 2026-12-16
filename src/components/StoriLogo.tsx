import React from 'react';

interface StoriLogoProps {
  showWordmark?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StoriLogo({
  showWordmark = true,
  size = 'md',
  className = '',
}: StoriLogoProps) {
  const iconDims =
    size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-9 w-9' : 'h-7 w-7';
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-3xl' : 'text-2xl';

  return (
    <span className={`inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap ${className}`}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${iconDims} shrink-0`}
      >
        {/* Archival square emblem with soft bookbinding corner radius */}
        <rect width="36" height="36" rx="8" fill="#1E3A5F" />
        {/* Open book left & right pages */}
        <path
          d="M8.5 11.5C11.2 10.6 14.8 11.1 18 13.1C21.2 11.1 24.8 10.6 27.5 11.5V24.8C24.8 23.9 21.2 24.4 18 26.4C14.8 24.4 11.2 23.9 8.5 24.8V11.5Z"
          fill="#FAF8F4"
        />
        {/* Crisp center book spine crease */}
        <path
          d="M18 13.1V26.4"
          stroke="#1E3A5F"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Subtle left page text lines */}
        <path
          d="M11.5 15.6H15.2M11.5 18.4H15.2M11.5 21.2H14.3"
          stroke="#1E3A5F"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        {/* Ribbon bookmark on right page */}
        <path
          d="M22.2 11.1V19.6L23.8 18.2L25.4 19.6V11.2"
          fill="#9E2A2B"
        />
      </svg>
      {showWordmark && (
        <span className={`font-editorial font-semibold tracking-tight text-[#181715] ${textSize}`}>
          Stori
        </span>
      )}
    </span>
  );
}
