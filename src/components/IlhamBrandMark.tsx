import type { SVGProps } from 'react';

export function IlhamBrandMark({ className = 'h-12 w-12', ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <defs>
        <linearGradient id="ilham-mark-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="52%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
      </defs>
      {/* Left neural node links */}
      <path
        d="M11 23L19 18L24 27L12 31L18 41L25 36"
        stroke="url(#ilham-mark-grad)"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="11" cy="23" r="2.2" fill="#38bdf8" />
      <circle cx="19" cy="18" r="2" fill="#60a5fa" />
      <circle cx="12" cy="31" r="2.2" fill="#3b82f6" />
      <circle cx="18" cy="41" r="2" fill="#818cf8" />

      {/* Central crisp geometric "I" pillar */}
      <path
        d="M27 14H39V19.5H35.6V44.5H39V50H27V44.5H30.4V19.5H27V14Z"
        fill="url(#ilham-mark-grad)"
      />

      {/* Right clean chat spark bubble */}
      <path
        d="M42.5 24C42.5 21.7909 44.2909 20 46.5 20H52.5C54.7091 20 56.5 21.7909 56.5 24V31.5C56.5 33.7091 54.7091 35.5 52.5 35.5H48L43.5 39.2V35.2C42.88 34.48 42.5 33.54 42.5 32.5V24Z"
        fill="url(#ilham-mark-grad)"
      />
      <circle cx="46.4" cy="27.8" r="1.45" fill="#ffffff" />
      <circle cx="49.5" cy="27.8" r="1.45" fill="#ffffff" />
      <circle cx="52.6" cy="27.8" r="1.45" fill="#ffffff" />
    </svg>
  );
}

export function GoogleGIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}
