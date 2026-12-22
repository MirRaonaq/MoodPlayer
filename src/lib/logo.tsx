export const LOGO_GRADIENT = ["#8b5cf6", "#d946ef", "#fb7185"] as const;

// An "M" drawn as a waveform whose middle dips into a smile.
export const LOGO_WAVE_PATH = "M24 68 L35 33 Q50 82 65 33 L76 68";

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  const id = "moodplayer-logo-gradient";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="MoodPlayer"
      className={className}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={LOGO_GRADIENT[0]} />
          <stop offset="0.55" stopColor={LOGO_GRADIENT[1]} />
          <stop offset="1" stopColor={LOGO_GRADIENT[2]} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="23" fill={`url(#${id})`} />
      <path
        d={LOGO_WAVE_PATH}
        fill="none"
        stroke="white"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
