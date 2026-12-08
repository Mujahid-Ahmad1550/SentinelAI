import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Search, X, Maximize2 } from 'lucide-react'
import { PageHeader, Card, Pill, EmptyState, Skeleton } from '../components/common/ui'
import CameraFeed from '../components/common/CameraFeed'
import CameraModal from '../components/monitoring/CameraModal'
import PublicWebcams from '../components/monitoring/PublicWebcams'
import { isDemoFeed } from '../utils/camera'
import { useApp } from '../context/AppContext'

export default function LiveMonitoring() {
  const { cameras, loading, mode } = useApp()
  const loc = useLocation(); const nav = useNavigate()
  const st = loc.state || {}
  const [q, setQ] = useState(st.q || ''), [env, setEnv] = useState('all'), [status, setStatus] = useState('all'), [zone, setZone] = useState('all')
  const [ids, setIds] = useState(st.cameraIds || null), [label] = useState(st.label)
  const [sel, setSel] = useState(null)
  const [publicWebcamCount, setPublicWebcamCount] = useState(0)

  const zones = useMemo(() => [...new Set(cameras.map((c) => c.zone))], [cameras])
  const list = cameras.filter((c) => (env === 'all' ? true : c.env === env) && (status === 'all' ? true : status === 'online' ? c.online : !c.online)
    && (zone === 'all' || c.zone === zone) && (!ids || ids.includes(c.id)) && `${c.id} ${c.location}`.toLowerCase().includes(q.toLowerCase()))
  const siteCameras = list.filter((camera) => !isDemoFeed(camera))
  const clear = () => { setQ(''); setEnv('all'); setStatus('all'); setZone('all'); setIds(null); nav('/live-monitoring', { replace: true, state: null }) }

  return (
    <div>
      <PageHeader title="Live Monitoring" sub="Public webcams load automatically. Configured site cameras show their available feed; demo clips are hidden." />
      <Card className="p-4 mb-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
          <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" /><input className="input pl-9" placeholder="Search camera ID or location" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cameras" /></div>
          <select className="input" value={env} onChange={(e) => setEnv(e.target.value)} aria-label="Environment"><option value="all">Campus + Industry</option><option value="campus">Campus</option><option value="industry">Industry</option></select>
          <select className="input" value={zone} onChange={(e) => setZone(e.target.value)} aria-label="Location type"><option value="all">All locations</option>{zones.map((z) => <option key={z}>{z}</option>)}</select>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Camera status"><option value="all">All statuses</option><option value="online">Online</option><option value="offline">Offline</option></select>
          <button className="btn-outline" onClick={clear}>Reset</button>
        </div>
        {ids && <p className="mt-3 text-sm text-brand font-semibold flex items-center gap-2">Showing cameras for {label || 'selected zone'} <button onClick={() => setIds(null)} aria-label="Clear zone filter"><X className="h-4 w-4" /></button></p>}
      </Card>
      <PublicWebcams onWebcamsLoaded={(webcams) => setPublicWebcamCount(webcams.length)} />
      <p className="text-sm text-muted mb-3">{siteCameras.length} configured cameras shown · current mode: {mode === 'campus' ? 'Campus' : 'Industry'}{publicWebcamCount > 0 ? ` · ${publicWebcamCount} public webcams loaded` : ''}{list.some(isDemoFeed) ? ' · demo clips hidden' : ''}</p>
      {loading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-60" />)}</div>
        : list.length === 0 ? <Card><EmptyState title="No cameras match" text="Try a different search or reset the filters." action={<button className="btn-primary" onClick={clear}>Reset filters</button>} /></Card>
          : siteCameras.length === 0 ? <Card className="p-4 text-sm text-muted">Public webcams are shown above. Demo clips are hidden; add a real camera stream in Settings → Camera Configuration to show your site CCTV here.</Card>
        : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {siteCameras.map((c) => (
            <Card key={c.id} className="overflow-hidden">
              <button onClick={() => setSel(c)} className="relative block w-full aspect-video" aria-label={`Open ${c.id} ${c.location}`}>
                <CameraFeed camera={c} refreshMs={10000} />
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between"><Pill online={c.online} demo={isDemoFeed(c)} />{c.snapshotUrl && <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold">SNAPSHOT</span>}</div>
              </button>
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0"><p className="font-bold">{c.id}</p><p className="text-sm text-muted truncate">{c.location}</p><p className="text-xs text-muted mt-0.5">{c.env === 'campus' ? 'Campus' : 'Industry'} · {c.zone} · last active {c.lastActive}</p></div>
                <button className="btn-outline shrink-0" onClick={() => setSel(c)}><Maximize2 className="h-4 w-4" />View</button>
              </div>
            </Card>
          ))}
        </div>}
      <CameraModal camera={sel} onClose={() => setSel(null)} />
    </div>
  )
}
