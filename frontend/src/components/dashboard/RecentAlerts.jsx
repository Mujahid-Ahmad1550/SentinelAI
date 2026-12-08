import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Card, CardHeader, SeverityBadge, EmptyState } from '../common/ui'
import CameraThumb from '../common/CameraThumb'
import IncidentModal from '../alerts/IncidentModal'
import { useApp } from '../../context/AppContext'
import { timeAgo } from '../../utils/format'

export default function RecentAlerts() {
  const { envIncidents } = useApp()
  const [sel, setSel] = useState(null)
  const list = envIncidents.slice(0, 4)
  return (
    <Card className="p-5 h-full">
      <CardHeader title="Recent Alerts" action={<Link to="/alerts" className="text-sm font-semibold text-brand flex items-center gap-1">View All <ArrowRight className="h-4 w-4" /></Link>} />
      {list.length === 0 ? <EmptyState title="No alerts" text="New AI alerts will appear here." /> : (
        <ul className="divide-y divide-line">
          {list.map((i) => (
            <li key={i.id}>
              <button onClick={() => setSel(i)} className="w-full flex items-center gap-3 py-3 text-left hover:bg-slate-50 rounded-xl px-1 -mx-1" aria-label={`View details for ${i.title}`}>
                <div className="h-14 w-20 rounded-lg overflow-hidden shrink-0"><CameraThumb scene={i.scene} /></div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm truncate">{i.title}</p>
                  <p className="text-xs text-muted truncate">{i.cameraId} | {i.location}</p>
                  <p className="text-xs text-muted">{timeAgo(i.at)}</p>
                </div>
                <SeverityBadge severity={i.severity} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <IncidentModal incident={sel} onClose={() => setSel(null)} />
    </Card>
  )
}
