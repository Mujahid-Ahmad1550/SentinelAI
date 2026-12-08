import { useNavigate } from 'react-router-dom'
import { Video, AlertTriangle, Layers, Target, Server } from 'lucide-react'
import StatCard from '../components/dashboard/StatCard'
import IncidentDistribution from '../components/dashboard/IncidentDistribution'
import CampusOverview from '../components/dashboard/CampusOverview'
import RecentAlerts from '../components/dashboard/RecentAlerts'
import IncidentTrend from '../components/dashboard/IncidentTrend'
import LiveCameras from '../components/dashboard/LiveCameras'
import QuickActions from '../components/dashboard/QuickActions'
import { useEffect, useState } from 'react'
import { Skeleton, ErrorState } from '../components/common/ui'
import { api } from '../services/api'
import { useApp } from '../context/AppContext'

export default function Dashboard() {
  const { user, mode, loading, error, refetch, envIncidents, envCameras } = useApp()
  const [health, setHealth] = useState(null)
  useEffect(() => { let on = true; const f = () => api.health().then((h) => on && setHealth(h)).catch(() => on && setHealth({ status: 'down' })); f(); const t = setInterval(f, 30000); return () => { on = false; clearInterval(t) } }, [])
  const nav = useNavigate()
  const first = (user?.name || 'Admin').split(' ').slice(-1)[0]
  if (error) return <ErrorState message={error} onRetry={refetch} />
  const active = envIncidents.filter((i) => i.status === 'New' || i.status === 'Under Review').length
  const today = envIncidents.filter((i) => i.at.toDateString() === new Date().toDateString()).length
  const online = envCameras.filter((c) => c.online).length

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-3xl font-extrabold">Welcome back, {first} <span aria-hidden>👋</span></h1>
        <p className="text-brand font-medium mt-1 flex flex-wrap items-center gap-2">Real-time AI security for Campus &amp; Industry</p>
      </div>
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard icon={Video} label="Total Cameras" value={envCameras.length} trend={`${online} online`} onClick={() => nav('/live-monitoring')} />
          <StatCard icon={AlertTriangle} label="Active Alerts" value={active} trend="needs review" trendUp={false} tone="red" onClick={() => nav('/alerts')} />
          <StatCard icon={Layers} label="Incidents Today" value={today} trend="since 12 AM" onClick={() => nav('/alerts')} />
          <StatCard icon={Target} label="Human-verified" value={`${envIncidents.length ? Math.round((envIncidents.filter((i) => i.verifiedBy).length / envIncidents.length) * 100) : 0}%`} trend={`${envIncidents.filter((i) => i.verifiedBy).length} of ${envIncidents.length}`} onClick={() => nav('/analytics')} />
          <StatCard icon={Server} label="System Status" status={!health ? 'Checking…' : health.status === 'ok' && health.database === 'ok' ? `Online · ${health.databaseType}` : 'Backend problem'} tone={health?.status === 'ok' && health?.database === 'ok' ? 'green' : 'amber'} onClick={() => nav('/settings', { state: { tab: 'system' } })} />
        </div>
      )}
      <div className="grid gap-4 mt-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,1fr)]">
        {loading ? <><Skeleton className="h-[340px]" /><Skeleton className="h-[340px]" /><Skeleton className="h-[340px]" /></> : <><IncidentDistribution /><CampusOverview /><RecentAlerts /></>}
      </div>
      <div className="grid gap-4 mt-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
        {loading ? <><Skeleton className="h-[260px]" /><Skeleton className="h-[260px]" /><Skeleton className="h-[260px]" /></> : <><IncidentTrend /><LiveCameras /><QuickActions /></>}
      </div>
    </div>
  )
}
