interface Props {
  className?: string;
}

export function BrandIcon({ className = 'w-7 h-7' }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="gpsf-brand-bg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E858D" />
          <stop offset="100%" stopColor="#09585E" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#gpsf-brand-bg)" />
      <path
        d="M32 10C22.06 10 14 17.88 14 27.6C14 39.42 29.55 52.32 31.19 53.65C31.66 54.03 32.34 54.03 32.81 53.65C34.45 52.32 50 39.42 50 27.6C50 17.88 41.94 10 32 10Z"
        fill="#FFFFFF"
      />
      <circle cx="25.5" cy="23.5" r="2.7" fill="#0B6E75" />
      <circle cx="38.5" cy="23.5" r="2.7" fill="#0B6E75" />
      <circle cx="32" cy="25.8" r="2.2" fill="#E11D48" />
      <path
        d="M20.5 32.2C20.5 29.5 22.6 27.6 25.5 27.6C27.2 27.6 28.6 28.3 29.4 29.4C28.3 30.2 27.6 31.4 27.5 32.8H20.8C20.6 32.8 20.5 32.5 20.5 32.2Z"
        fill="#0B6E75"
      />
      <path
        d="M43.5 32.2C43.5 29.5 41.4 27.6 38.5 27.6C36.8 27.6 35.4 28.3 34.6 29.4C35.7 30.2 36.4 31.4 36.5 32.8H43.2C43.4 32.8 43.5 32.5 43.5 32.2Z"
        fill="#0B6E75"
      />
      <path
        d="M28.4 33.4C28.4 31.1 30 29.5 32 29.5C34 29.5 35.6 31.1 35.6 33.4C35.6 33.8 35.3 34.1 34.9 34.1H29.1C28.7 34.1 28.4 33.8 28.4 33.4Z"
        fill="#E11D48"
      />
    </svg>
  );
}
