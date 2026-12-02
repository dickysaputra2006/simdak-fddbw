export interface PavilionSvgFallbackProps {
  compact?: boolean;
  className?: string;
}

/**
 * Siluet bangunan kampus beratap tingkat beserta garis lengkung emas di bawahnya
 * sebagai tampilan pengganti ringan bila WebGL tidak aktif, gerakan dikurangi, atau di perangkat seluler.
 */
export function PavilionSvgFallback({ compact = false, className = "" }: PavilionSvgFallbackProps) {
  return (
    <svg
      aria-hidden="true"
      data-testid="pavilion-svg-fallback"
      viewBox="0 0 360 140"
      fill="none"
      className={`pointer-events-none select-none ${
        compact ? "h-24 w-44" : "h-full w-72 sm:w-80 lg:w-96"
      } ${className}`.trim()}
    >
      <defs>
        <linearGradient
          id="pavilion-gold-wave"
          x1="0"
          y1="120"
          x2="360"
          y2="138"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#EAB308" stopOpacity="0" />
          <stop offset="38%" stopColor="#EAB308" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#D97706" stopOpacity="1" />
        </linearGradient>
        <linearGradient
          id="pavilion-roof-shade"
          x1="180"
          y1="12"
          x2="180"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#DCF5EA" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#073828" stopOpacity="0.55" />
        </linearGradient>
      </defs>

      {/* Halo cahaya lembut di belakang siluet bangunan */}
      <ellipse cx="238" cy="78" rx="98" ry="52" fill="#DCF5EA" fillOpacity="0.08" />

      {/* Sayap bangunan kiri & kanan */}
      <g opacity="0.68">
        <polygon
          points="108,82 146,64 184,82"
          fill="#083B2B"
          stroke="#DCF5EA"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <rect x="118" y="82" width="56" height="34" fill="#073526" />
        <polygon
          points="284,82 322,64 356,82"
          fill="#083B2B"
          stroke="#DCF5EA"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <rect x="292" y="82" width="54" height="34" fill="#073526" />
      </g>

      {/* Bangunan utama beratap tiga tingkat (geometri arsitektural) */}
      <g>
        {/* Puncak menara */}
        <line
          x1="236"
          y1="12"
          x2="236"
          y2="21"
          stroke="#EAB308"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="236" cy="11" r="2.2" fill="#EAB308" />

        {/* Atap tingkat 3 (atas) */}
        <polygon
          points="196,38 236,19 276,38"
          fill="url(#pavilion-roof-shade)"
          stroke="#EAB308"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
        <rect x="208" y="38" width="56" height="8" fill="#083D2C" />

        {/* Atap tingkat 2 (tengah) */}
        <polygon
          points="170,60 236,39 302,60"
          fill="url(#pavilion-roof-shade)"
          stroke="#DCF5EA"
          strokeOpacity="0.32"
          strokeWidth="1.2"
        />
        <rect x="186" y="60" width="100" height="10" fill="#083D2C" />

        {/* Atap tingkat 1 (bawah utama) */}
        <polygon
          points="146,82 236,59 326,82"
          fill="url(#pavilion-roof-shade)"
          stroke="#EAB308"
          strokeOpacity="0.45"
          strokeWidth="1.3"
        />

        {/* Badan pavilion & deretan pilar */}
        <rect x="162" y="82" width="148" height="34" fill="#073325" fillOpacity="0.88" />
        <g fill="#DCF5EA" fillOpacity="0.22">
          <rect x="174" y="85" width="5" height="28" rx="1" />
          <rect x="194" y="85" width="5" height="28" rx="1" />
          <rect x="214" y="85" width="5" height="28" rx="1" />
          <rect x="253" y="85" width="5" height="28" rx="1" />
          <rect x="273" y="85" width="5" height="28" rx="1" />
          <rect x="293" y="85" width="5" height="28" rx="1" />
        </g>

        {/* Gerbang tengah */}
        <rect
          x="225"
          y="87"
          width="22"
          height="29"
          rx="3"
          fill="#05271C"
          stroke="#EAB308"
          strokeOpacity="0.45"
          strokeWidth="1"
        />

        {/* Podium dasar */}
        <rect x="104" y="115" width="248" height="5" rx="2" fill="#05271C" />
      </g>

      {/* Garis lengkung emas khas di bagian kanan bawah banner sesuai mockup */}
      <path
        d="M110 136 C 185 112, 275 106, 360 126 L 360 140 L 110 140 Z"
        fill="url(#pavilion-gold-wave)"
      />
      <path
        d="M92 137 C 178 110, 272 104, 360 123"
        stroke="#EAB308"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
