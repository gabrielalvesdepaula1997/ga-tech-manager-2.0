'use client';

import { cn } from '@/lib/utils';

export function GATechLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={cn('h-8 w-8', className)}
      aria-hidden
    >
      <path
        d="M16 2.5 3.5 9.25v13.5L16 29.5l12.5-6.75V9.25L16 2.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        opacity="0.4"
      />
      <path
        d="M16 8 9 12v8l7 4 7-4v-8l-7-4Z"
        fill="currentColor"
        opacity="0.18"
      />
      <path
        d="M11 13.5h10M11 17h10M11 20.5h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="22" cy="20.5" r="1.6" fill="currentColor" />
    </svg>
  );
}
