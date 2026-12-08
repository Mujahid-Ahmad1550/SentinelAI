import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Video, PlaySquare, GraduationCap, Factory, AlertTriangle, BarChart3, FileText, Settings, X } from 'lucide-react'
import Logo from './Logo'
import { useApp } from '../../context/AppContext'
import { cls } from '../../utils/format'

const items = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/live-monitoring', label: 'Live Monitoring', icon: Video },
  { to: '/video-analysis', label: 'Video Analysis', icon: PlaySquare },
  { to: '/campus-security', label: 'Campus Security', icon: GraduationCap },
  { to: '/industry-security', label: 'Industry Security', icon: Factory },
  { to: '/alerts', label: 'Alerts & Incidents', icon: AlertTriangle, badge: true },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function Sidebar({ onNavigate, showClose }) {
  const { envIncidents } = useApp()
  const newCount = envIncidents.filter((i) => i.status === 'New').length
  return (
    <div className="h-full flex flex-col bg-sidebar text-white">
      <div className="px-5 pt-6 pb-4 flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <p className="text-xl font-extrabold leading-tight">Sentinel<span className="text-brand-sky">AI</span></p>
            <p className="text-xs text-slate-300">AI Security Platform</p>
          </div>
        </div>
        {showClose && <button onClick={onNavigate} aria-label="Close menu" className="p-2 -mr-2 rounded-lg hover:bg-white/10"><X className="h-5 w-5" /></button>}
      </div>
      <nav className="px-3 py-3 flex-1 overflow-y-auto scroll-thin" aria-label="Main navigation">
        <ul className="space-y-1">
          {items.map(({ to, label, icon: Icon, end, badge }) => (
            <li key={to}>
              <NavLink to={to} end={end} onClick={onNavigate}
                className={({ isActive }) => cls('flex items-center gap-3 rounded-xl px-4 py-3 text-[15px] font-medium transition-colors min-h-[44px]',
                  isActive ? 'bg-brand text-white shadow-lg shadow-blue-900/30' : 'text-slate-200 hover:bg-white/10')}>
                <Icon className="h-5 w-5 shrink-0" />
                <span className="flex-1">{label}</span>
                {badge && newCount > 0 && <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-critical text-xs font-bold flex items-center justify-center">{newCount}</span>}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="relative px-5 pb-6 pt-16 overflow-hidden">
        <svg className="absolute inset-x-0 bottom-0 opacity-70" viewBox="0 0 270 140" aria-hidden>
          <path d="M0 100 C 50 60, 90 120, 140 90 S 230 40, 270 70 V140 H0Z" fill="#2563EB" opacity=".25" />
          <path d="M0 115 C 60 80, 100 130, 150 105 S 230 70, 270 92" fill="none" stroke="#38BDF8" strokeWidth="2" />
        </svg>
        <p className="relative text-sm text-slate-100 leading-snug">Real-time AI Security<br />for Campus &amp; Industry</p>
      </div>
    </div>
  )
}
