export function Trophy({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 130 170" className={className} aria-hidden="true">
      {/* sparkles */}
      <circle cx="104" cy="30" r="2" fill="#696cff" opacity="0.85" />
      <circle cx="113" cy="45" r="1.4" fill="#696cff" opacity="0.6" />
      <circle cx="97" cy="19" r="1.2" fill="#9ae7f7" opacity="0.85" />
      {/* handles */}
      <path d="M38 54 C 14 54 12 84 40 90" fill="none" stroke="#f0b445" strokeWidth="7" strokeLinecap="round" />
      <path d="M92 54 C 116 54 118 84 90 90" fill="none" stroke="#f0b445" strokeWidth="7" strokeLinecap="round" />
      {/* cup */}
      <path d="M36 40 H94 V64 C 94 90 78 106 65 108 C 52 106 36 90 36 64 Z" fill="#ffcc66" />
      <path d="M65 40 H94 V64 C 94 90 78 106 65 108 Z" fill="#f2b74a" opacity="0.5" />
      <rect x="31" y="33" width="68" height="11" rx="5.5" fill="#ffd98a" />
      {/* stem and base */}
      <rect x="60" y="106" width="10" height="18" fill="#f0b445" />
      <rect x="46" y="121" width="38" height="9" rx="3" fill="#ffcc66" />
      <rect x="40" y="130" width="50" height="16" rx="4" fill="#778392" />
      <rect x="40" y="130" width="50" height="6" rx="3" fill="#8d99a8" />
      {/* badge ribbon and medal */}
      <path d="M56 68 L 50 90 L 59 85 L 65 92 Z" fill="#4f52e6" />
      <path d="M74 68 L 80 90 L 71 85 L 65 92 Z" fill="#5c5ff0" />
      <circle cx="65" cy="58" r="14" fill="#696cff" />
      <circle cx="65" cy="58" r="14" fill="none" stroke="#8f92ff" strokeWidth="2" />
      <path
        d="M58 58 l 4.5 4.5 l 9 -9"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* hands and arms */}
      <path d="M20 170 V150 C 20 140 28 134 38 133 L 44 132 C 50 132 52 140 48 146 L 40 148 V 170 Z" fill="#ffd8d1" />
      <path d="M110 170 V150 C 110 140 102 134 92 133 L 86 132 C 80 132 78 140 82 146 L 90 148 V 170 Z" fill="#ffd8d1" />
      <path d="M20 170 V150 C 20 140 28 134 38 133" fill="none" stroke="#e9b6ad" strokeWidth="1.5" opacity="0.7" />
      <path d="M110 170 V150 C 110 140 102 134 92 133" fill="none" stroke="#e9b6ad" strokeWidth="1.5" opacity="0.7" />
    </svg>
  )
}
