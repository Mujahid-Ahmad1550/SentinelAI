import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Video, ArrowRight } from 'lucide-react'
import { Card, CardHeader, Pill } from '../common/ui'
import CameraFeed from '../common/CameraFeed'
import CameraModal from '../monitoring/CameraModal'
import { useApp } from '../../context/AppContext'
import { isDemoFeed } from '../../utils/camera'

export default function LiveCameras() {
  const { envCameras } = useApp()
  const [sel, setSel] = useState(null)
  const list = envCameras.filter((c) => c.online || isDemoFeed(c)).slice(0, 3)
  return (
    <Card className="p-5 h-full">
      <CardHeader icon={Video} title="Live Cameras" sub="(snapshots / demo)" action={<Link to="/live-monitoring" className="text-sm font-semibold text-brand flex items-center gap-1">View All <ArrowRight className="h-4 w-4" /></Link>} />
      <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3">
        {list.map((c) => (
          <button key={c.id} onClick={() => setSel(c)} className="group text-left" aria-label={`View camera ${c.id}, ${c.location}`}>
            <div className="relative aspect-[4/3] rounded-xl overflow-hidden"><CameraFeed camera={c} refreshMs={15000} />
              <div className="absolute top-2 right-2"><Pill online={c.online} demo={isDemoFeed(c)} /></div>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2.5 text-white"><p className="text-sm font-bold">{c.id}</p><p className="text-xs">{c.location}</p></div>
            </div>
          </button>
        ))}
      </div>
      <CameraModal camera={sel} onClose={() => setSel(null)} />
    </Card>
  )
}
