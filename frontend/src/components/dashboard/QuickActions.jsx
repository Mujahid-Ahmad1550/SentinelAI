import { useNavigate } from 'react-router-dom'
import { Play, MapPinned, BarChart3, Settings, Zap } from 'lucide-react'
import { Card, CardHeader } from '../common/ui'
import { useApp } from '../../context/AppContext'

export default function QuickActions() {
  const nav = useNavigate(); const { mode } = useApp()
  const actions = [
    { label: 'Analyze Video', icon: Play, to: '/video-analysis' },
    { label: 'Manage Zones', icon: MapPinned, to: mode === 'campus' ? '/campus-security' : '/industry-security' },
    { label: 'View Reports', icon: BarChart3, to: '/reports' },
    { label: 'Configure System', icon: Settings, to: '/settings' },
  ]
  return (
    <Card className="p-5 h-full">
      <CardHeader icon={Zap} title="Quick Actions" />
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4 gap-3">
        {actions.map(({ label, icon: Icon, to }) => (
          <button key={label} onClick={() => nav(to)} className="flex flex-col items-center gap-2 rounded-xl border border-line bg-white p-4 text-center text-sm font-semibold hover:border-brand hover:bg-blue-50/50 transition-colors min-h-[104px]">
            <Icon className="h-8 w-8 text-brand" />{label}
          </button>
        ))}
      </div>
    </Card>
  )
}
