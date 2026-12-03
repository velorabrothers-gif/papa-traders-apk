import React from 'react';

export const BrandMark: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="40" height="40" rx="10" fill="#18181F" />
    <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#8B5CF6" strokeOpacity="0.45" strokeWidth="1.5" />
    <path
      d="M10 26.5V13.5L20 8.5L30 13.5V26.5L20 31.5L10 26.5Z"
      fill="#09090B"
      stroke="#8B5CF6"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M10 13.5L20 18.5L30 13.5" stroke="#A78BFA" strokeWidth="1.75" strokeLinejoin="round" />
    <path d="M20 18.5V31.5" stroke="#7C3AED" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);
