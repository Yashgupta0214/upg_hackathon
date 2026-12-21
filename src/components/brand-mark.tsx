"use client";

import { useId } from "react";

export function BrandMark({ className = "size-10" }: { className?: string }) {
  const uid = useId().replaceAll(":", "");
  const bgId = `surakshit-bg-${uid}`;
  const sheenId = `surakshit-sheen-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="55%" stopColor="#c8372d" />
          <stop offset="100%" stopColor="#8f1d1d" />
        </linearGradient>
        <linearGradient id={sheenId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${bgId})`} />
      <rect x="2" y="2" width="60" height="30" rx="12" fill={`url(#${sheenId})`} />
      {/* Subtle live broadcast rings */}
      <path d="M47.5 12.5a11 11 0 0 1 4 4" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeLinecap="round" strokeWidth="2.5" />
      <path d="M45 8a17 17 0 0 1 11 11" fill="none" stroke="#ffffff" strokeOpacity="0.3" strokeLinecap="round" strokeWidth="2.5" />
      {/* Bold sculpted shield */}
      <path
        d="M32 13 49 19.2v12.4c0 10.6-7.2 18.7-17 22.9-9.8-4.2-17-12.3-17-22.9V19.2L32 13Z"
        fill="#ffffff"
      />
      {/* Live SOS emergency pulse inside the shield */}
      <path
        d="M20 33h5.2l2.9-6.5 4.2 13 3.4-9.3 2.1 2.8H44"
        fill="none"
        stroke="#c8372d"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.6"
      />
    </svg>
  );
}
