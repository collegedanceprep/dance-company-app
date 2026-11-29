const MEDALS = [
  { face: "#e6b422", rim: "#a67c00", ribbon: ["#b8860b", "#8f6a08"] }, // gold
  { face: "#c9ccd1", rim: "#8a8f97", ribbon: ["#9aa0a8", "#767c85"] }, // silver
  { face: "#cd7f3a", rim: "#8c4f1c", ribbon: ["#a5612a", "#7d4519"] }, // bronze
]

/** A small ribboned medal for 1st–3rd place (same as the mobile app). */
export function RankMedal({ rank, size = 22 }: { rank: 1 | 2 | 3; size?: number }) {
  const m = MEDALS[rank - 1]
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 32 40" role="img" aria-label={`Rank ${rank}`}>
      <path d="M8 0 L15 0 L19 16 L12 16 Z" fill={m.ribbon[0]} />
      <path d="M24 0 L17 0 L13 16 L20 16 Z" fill={m.ribbon[1]} />
      <circle cx="16" cy="26" r="12" fill={m.rim} />
      <circle cx="16" cy="26" r="9.5" fill={m.face} />
      <text x="16" y="30.5" fontSize="12" fontWeight="800" fill="#ffffff" textAnchor="middle">{rank}</text>
    </svg>
  )
}
