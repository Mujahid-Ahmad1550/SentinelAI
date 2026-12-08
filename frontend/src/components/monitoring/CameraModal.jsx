import { useRef } from 'react'
import { Maximize2, Info } from 'lucide-react'
import { Modal, Pill } from '../common/ui'
import CameraFeed from '../common/CameraFeed'
import { isDemoFeed } from '../../utils/camera'

export default function CameraModal({ camera, onClose }) {
  const ref = useRef(null)
  if (!camera) return <Modal open={false} onClose={onClose} />
  const fs = () => ref.current?.requestFullscreen?.().catch(() => {})
  return (
    <Modal open onClose={onClose} wide title={`${camera.id} · ${camera.location}`}
      footer={<button className="btn-outline" onClick={fs}><Maximize2 className="h-4 w-4" />Fullscreen</button>}>
      <div className="grid md:grid-cols-[1.6fr_1fr] gap-5">
        <div ref={ref} className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video">
          <CameraFeed camera={camera} refreshMs={5000} />
          <div className="absolute top-3 left-3 flex gap-2"><Pill online={camera.online} demo={isDemoFeed(camera)} />{camera.snapshotUrl && <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-ink">SNAPSHOT · 5 s</span>}</div>
        </div>
        <div className="space-y-3 text-sm">
          <Row k="Camera ID" v={camera.id} /><Row k="Location" v={camera.location} /><Row k="Zone" v={camera.zone} />
          <Row k="Status" v={isDemoFeed(camera) ? 'Demo (no stream set)' : camera.online ? 'Online' : 'Offline'} /><Row k="Last active" v={camera.lastActive} />
          <Row k="Resolution" v={camera.resolution} /><Row k="Frame rate" v={`${camera.fps} fps`} /><Row k="Uptime (status log)" v={`${camera.uptime.toFixed(1)}%`} />
          <p className="flex gap-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-800"><Info className="h-4 w-4 shrink-0" />{camera.snapshotUrl ? 'Snapshots are pulled from the camera stream by the server. Not continuous video.' : camera.hasStream ? 'The server cannot reach this stream right now.' : isDemoFeed(camera) ? 'Simulated DEMO clip, not real footage. Add a stream URL in Settings → Camera Configuration to see the real camera.' : 'This camera is disabled and has no stream URL.'}</p>
        </div>
      </div>
    </Modal>
  )
}
const Row = ({ k, v }) => <div className="flex justify-between gap-3 border-b border-line pb-2"><span className="text-muted">{k}</span><span className="font-semibold text-right">{v}</span></div>
