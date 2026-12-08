import { cls } from '../../utils/format'

// Lightweight custom SVG isometric overview. Positions come from zone data.
const S = 34, OX = 320, OY = 50
const P = (gx, gy, z = 0) => [OX + (gx - gy) * 0.866 * S, OY + (gx + gy) * 0.5 * S - z]
const pts = (arr) => arr.map((p) => p.join(',')).join(' ')
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

const TYPE_COLORS = {
  'Public Zone': { top: '#F1F6FC', left: '#C9D9EC', right: '#A9BFDB', win: '#5B8FD6' },
  'Restricted Zone': { top: '#FDE3E3', left: '#F4B6B6', right: '#E58E8E', win: '#B94A4A' },
  'High-Security Zone': { top: '#FDE9C9', left: '#F2C27E', right: '#DE9F4E', win: '#9A6213' },
}
const STATUS_RING = { Normal: '#16A34A', Attention: '#F59E0B', Alert: '#DC2626' }

function Windows({ zone, c }) {
  const { gx, gy, w, d, h } = zone
  const rows = Math.max(2, Math.floor(h / 14)), out = []
  const faces = [
    [P(gx, gy + d), P(gx + w, gy + d), Math.max(2, Math.round(w * 1.6))],
    [P(gx + w, gy + d), P(gx + w, gy), Math.max(2, Math.round(d * 1.6))],
  ]
  faces.forEach(([a, b, cols], fi) => {
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const u0 = (k + 0.2) / cols, u1 = (k + 0.75) / cols
      const v0 = (r + 0.25) / rows, v1 = (r + 0.7) / rows
      const p = (u, v) => { const q = lerp(a, b, u); return [q[0], q[1] - v * h] }
      out.push(<polygon key={`${fi}-${r}-${k}`} points={pts([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)])} fill={c.win} opacity={fi ? 0.45 : 0.65} />)
    }
  })
  return out
}

function Block({ zone, selected, onSelect, onCamera, camera }) {
  const { gx, gy, w, d, h } = zone
  const c = TYPE_COLORS[zone.zoneType] || TYPE_COLORS['Public Zone']
  const top = [P(gx, gy, h), P(gx + w, gy, h), P(gx + w, gy + d, h), P(gx, gy + d, h)]
  const left = [P(gx, gy + d, 0), P(gx + w, gy + d, 0), P(gx + w, gy + d, h), P(gx, gy + d, h)]
  const right = [P(gx + w, gy + d, 0), P(gx + w, gy, 0), P(gx + w, gy, h), P(gx + w, gy + d, h)]
  const center = P(gx + w / 2, gy + d / 2, h)
  const [lx, ly] = [center[0], top[0][1] - 18 - (zone.status === 'Alert' ? 0 : 0)]
  const labelW = zone.name.length * 6.4 + 22
  const alert = zone.status === 'Alert'
  return (
    <g>
      <g role="button" tabIndex={0} aria-label={`${zone.name}, ${zone.zoneType}, status ${zone.status}`} className="cursor-pointer outline-none"
        onClick={() => onSelect(zone)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(zone)}>
        <polygon points={pts(left)} fill={c.left} stroke="#fff" strokeWidth="0.8" />
        <polygon points={pts(right)} fill={c.right} stroke="#fff" strokeWidth="0.8" />
        <Windows zone={zone} c={c} />
        <polygon points={pts(top)} fill={c.top} stroke={selected ? '#2563EB' : '#fff'} strokeWidth={selected ? 2.5 : 0.8} />
        <g transform={`translate(${lx - labelW / 2}, ${ly - 12})`}>
          <rect width={labelW} height="24" rx="7" fill={alert ? '#DC2626' : '#10243A'} />
          <text x={labelW / 2} y="16" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="700">{alert ? '⚠ ' : ''}{zone.name}</text>
        </g>
      </g>
      {camera && (
        <g role="button" tabIndex={0} aria-label={`Camera ${camera.id}, ${camera.online ? 'online' : 'offline'}`} className="cursor-pointer outline-none"
          onClick={() => onCamera(camera)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onCamera(camera)}
          transform={`translate(${center[0] + 14}, ${center[1] - 4})`}>
          <circle r="11" fill={camera.online ? '#2563EB' : '#64748B'} stroke="#fff" strokeWidth="2" />
          <rect x="-5.500" y="-3.500" width="7.500" height="7" rx="1.500" fill="#fff" /><polygon points="2.500,-1.500 6,-3.500 6,3.500 2.500,1.500" fill="#fff" />
        </g>
      )}
      <circle cx={P(gx, gy + d)[0] + 6} cy={P(gx, gy + d)[1] - 6} r="4" fill={STATUS_RING[zone.status] || '#16A34A'} stroke="#fff" strokeWidth="1.500" />
    </g>
  )
}

export default function IsoMap({ env, zones, cameras, selectedId, onSelectZone, onSelectCamera, height = 'h-[260px] sm:h-[300px]' }) {
  const ground = [P(-0.3, -0.3), P(9.3, -0.3), P(9.3, 9.3), P(-0.3, 9.3)]
  const quad = (gx, gy, w, d, fill) => <polygon points={pts([P(gx, gy), P(gx + w, gy), P(gx + w, gy + d), P(gx, gy + d)])} fill={fill} />
  const trees = env === 'campus' ? [[1.2, 1.2], [1.2, 2.4], [2.5, 2.8], [6.6, 1.2], [5.8, 4.8], [7, 5.2], [2.4, 6.4], [0.8, 6.2], [4.5, 4.5]] : []
  const depth = (o) => o.gx + o.w + o.gy + o.d
  const items = [...zones.map((z) => ({ ...z, kind: 'zone' })), ...trees.map(([gx, gy]) => ({ gx, gy, w: 0, d: 0, kind: 'tree' }))].sort((a, b) => depth(a) - depth(b))
  return (
    <svg viewBox="20 -30 600 410" className={cls('w-full', height)} role="group" aria-label={`${env === 'campus' ? 'Campus' : 'Factory'} isometric overview (sample layout)`}>
      <polygon points={pts(ground)} fill={env === 'campus' ? '#DCEBD5' : '#E3E8EF'} stroke="#CBD5E1" />
      {env === 'campus' ? <>{quad(0, 2.8, 6.1, 0.6, '#C9CED6')}{quad(3, 3.4, 0.4, 2.4, '#C9CED6')}
        <ellipse cx={P(4.700, 4.600)[0]} cy={P(4.700, 4.600)[1]} rx="22" ry="11" fill="#9CCB86" stroke="#F1F5F9" strokeWidth="3" /></>
        : <>{quad(0, 3.5, 9, 0.8, '#CBD2DC')}{quad(5.2, 0, 0.1, 3.5, '#CBD2DC')}</>}
      {items.map((it, i) => {
        if (it.kind === 'tree') {
          const [x, y] = P(it.gx, it.gy)
          return <g key={i}><rect x={x - 1.500} y={y - 8} width="3" height="9" fill="#7A5230" /><circle cx={x} cy={y - 14} r="9" fill="#3F8F4E" /><circle cx={x - 3} cy={y - 17} r="5" fill="#59AE66" /></g>
        }
        return <Block key={it.id} zone={it} selected={selectedId === it.id} onSelect={onSelectZone} onCamera={onSelectCamera} camera={cameras.find((c) => c.id === it.camId)} />
      })}
    </svg>
  )
}
