import { cls } from '../../utils/format'

// Illustrated placeholder previews (no external images, no real footage).
const palettes = {
  gate: ['#9CC6E8', '#4F7A3F', '#2B2F36'],
  shelves: ['#7A5230', '#B98A5B', '#3B2616'],
  room: ['#BFD3E6', '#8FA9C2', '#2C3E55'],
  corridor: ['#CFD8E3', '#6C7A8C', '#1F2937'],
  yard: ['#A9D0F0', '#7FA66A', '#5B6470'],
  factory: ['#B7C4D1', '#6E7F92', '#F59E0B'],
}
export default function CameraThumb({ scene = 'room', online = true, className = '' }) {
  const [a, b, c] = palettes[scene] || palettes.room
  const id = `g-${scene}`
  return (
    <svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" className={cls('w-full h-full', className)} role="img" aria-label={`${scene} demo preview`}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <rect width="160" height="100" fill={`url(#${id})`} />
      {scene === 'gate' && <><rect y="62" width="160" height="38" fill="#5E7A4B" />{[...Array(11)].map((_, i) => <rect key={i} x={22 + i * 11} y="30" width="3" height="45" fill={c} />)}<rect x="18" y="26" width="124" height="4" fill={c} /><circle cx="14" cy="38" r="18" fill="#3E6B34" /><circle cx="148" cy="40" r="20" fill="#3E6B34" /></>}
      {scene === 'shelves' && <>{[0, 1, 2, 3].map((i) => <g key={i}><rect x={8 + i * 40} y="14" width="30" height="72" fill={c} />{[0, 1, 2, 3].map((j) => <rect key={j} x={10 + i * 40} y={20 + j * 17} width="26" height="12" fill={j % 2 ? '#C79A6B' : '#E0B98A'} />)}</g>)}<rect y="86" width="160" height="14" fill="#6B4A2B" /></>}
      {scene === 'room' && <><rect y="68" width="160" height="32" fill={c} />{[0, 1, 2].map((i) => <g key={i}><rect x={14 + i * 48} y="52" width="36" height="6" fill="#E5ECF4" /><rect x={20 + i * 48} y="40" width="24" height="14" fill="#1F2937" /></g>)}<rect x="0" y="0" width="160" height="10" fill="#EEF4FA" /></>}
      {scene === 'corridor' && <><polygon points="0,0 55,30 105,30 160,0" fill="#E5EAF0" /><polygon points="0,100 55,70 105,70 160,100" fill={c} /><polygon points="0,0 55,30 55,70 0,100" fill="#8A97A8" /><polygon points="160,0 105,30 105,70 160,100" fill="#7B889A" /><rect x="55" y="30" width="50" height="40" fill="#F8FAFC" /><rect x="70" y="38" width="20" height="32" fill="#FDE68A" /></>}
      {scene === 'yard' && <><rect y="58" width="160" height="42" fill={c} /><rect x="14" y="26" width="52" height="34" fill="#E5EAF0" /><rect x="14" y="26" width="52" height="5" fill="#94A3B8" /><rect x="84" y="40" width="40" height="20" fill="#CBD5E1" /><circle cx="140" cy="48" r="14" fill="#3E6B34" /><rect x="0" y="76" width="160" height="3" fill="#E5E7EB" /></>}
      {scene === 'factory' && <><rect y="70" width="160" height="30" fill="#54606E" />{[0, 1, 2].map((i) => <g key={i}><rect x={12 + i * 50} y="36" width="38" height="34" fill={b} /><rect x={18 + i * 50} y="28" width="12" height="10" fill={c} /><rect x={12 + i * 50} y="60" width="38" height="3" fill={c} /></g>)}<rect y="14" width="160" height="4" fill="#475569" /></>}
      {!online && <><rect width="160" height="100" fill="#0F172A" opacity="0.78" /><text x="80" y="54" textAnchor="middle" fill="#E2E8F0" fontSize="11" fontWeight="600">No signal</text></>}
    </svg>
  )
}
